import type { ApiError, Capabilities, CommandOutcome, CommandParams, CommandResult, CommandType, JournalEntry, ServerMessage, Snapshot, TransitionPreset } from './wire';

export type ConnStatus = 'connecting' | 'live' | 'stale' | 'reconnecting' | 'offline' | 'unauthorized';

export interface Handlers {
  onHello: (engineVersion: string) => void;
  onSnapshot: (s: Snapshot) => void;
  onDelta: (stateVersion: number, changes: { path: string; value: unknown }[]) => void;
  onResult: (r: CommandResult) => void;
  onJournal: (e: JournalEntry) => void;
  onHealth: (h: Snapshot['health']) => void;
  onStatus: (s: ConnStatus, detail: string) => void;
}

const STALE_AFTER_MS = 25000; // the engine pings every 10s; two missed pings is stale
const DROP_AFTER_MS = 35000;
const COMMAND_TIMEOUT_MS = 15000;

export function newCommandId(): string {
  const c = globalThis.crypto as Crypto | undefined;
  if (c && 'randomUUID' in c) return c.randomUUID();
  return `cmd-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

interface Pending {
  resolve: (r: CommandOutcome) => void;
  timer: number;
}

export class EngineClient {
  readonly httpBase: string;
  readonly wsUrl: string;
  private ws: WebSocket | null = null;
  private status: ConnStatus = 'offline';
  private lastMessageAt = 0;
  private ticker: number | null = null;
  private retry = 0;
  private retryTimer: number | null = null;
  private stopped = true;
  private pending = new Map<string, Pending>();
  private lastVersion = 0;

  private token: string;

  constructor(base: string, private handlers: Handlers, token = '') {
    this.httpBase = base.replace(/\/$/, '');
    this.token = token;
    const ws = `${this.httpBase.replace(/^http/, 'ws')}/events`;
    // The contract allows the bearer token on the socket as a query parameter,
    // because a browser cannot set an Authorization header on a WebSocket.
    this.wsUrl = token ? `${ws}?token=${encodeURIComponent(token)}` : ws;
  }

  private headers(extra: Record<string, string> = {}): Record<string, string> {
    return this.token ? { ...extra, Authorization: `Bearer ${this.token}` } : extra;
  }

  setToken(token: string): void {
    this.token = token;
  }

  /** Program or preview picture, from the contract's /frames/{bus} path. */
  frameUrl(bus: 'program' | 'preview', width = 960, rev = 0): string {
    return `${this.httpBase}/frames/${bus}?width=${width}&rev=${rev}`;
  }

  /** What this machine can actually do, read before drawing a control that needs it. */
  async fetchCapabilities(): Promise<Capabilities> {
    const r = await fetch(`${this.httpBase}/capabilities`, { headers: this.headers({ Accept: 'application/json' }) });
    if (!r.ok) throw new Error(`capabilities ${r.status}`);
    return (await r.json()) as Capabilities;
  }

  /** The transition library, each preset with whether the running OBS can perform it. */
  async fetchTransitions(): Promise<TransitionPreset[]> {
    const r = await fetch(`${this.httpBase}/transitions`, { headers: this.headers({ Accept: 'application/json' }) });
    if (!r.ok) throw new Error(`transitions ${r.status}`);
    return (await r.json()) as TransitionPreset[];
  }

  /** The show files the engine can load, newest first. */
  async fetchShows(): Promise<{ name: string; path: string; modifiedAt: string; bytes: number }[]> {
    const r = await fetch(`${this.httpBase}/shows`, { headers: this.headers({ Accept: 'application/json' }) });
    if (!r.ok) throw new Error(`shows ${r.status}`);
    return (await r.json()) as { name: string; path: string; modifiedAt: string; bytes: number }[];
  }

  /** One JPEG frame from a source, straight from the contract's snapshot path. */
  snapshotUrl(sourceId: string, width = 480, rev = 0): string {
    return `${this.httpBase}/sources/${encodeURIComponent(sourceId)}/snapshot?width=${width}&rev=${rev}`;
  }

  start(): void {
    this.stopped = false;
    this.open();
    this.ticker = window.setInterval(() => this.watch(), 1000);
  }

  stop(): void {
    this.stopped = true;
    if (this.ticker !== null) window.clearInterval(this.ticker);
    if (this.retryTimer !== null) window.clearTimeout(this.retryTimer);
    this.ws?.close();
    this.ws = null;
    this.setStatus('offline', 'Panel closed');
  }

  private setStatus(s: ConnStatus, detail: string): void {
    if (this.status === s && s !== 'live') return;
    this.status = s;
    this.handlers.onStatus(s, detail);
  }

  private watch(): void {
    if (this.status === 'unauthorized') return;
    const age = Date.now() - this.lastMessageAt;
    if (this.status === 'live' && age > STALE_AFTER_MS) {
      this.setStatus('stale', `No message from the engine for ${Math.round(age / 1000)}s`);
    }
    if (this.status !== 'offline' && age > DROP_AFTER_MS) {
      this.reconnect('The engine stopped answering');
    }
  }

  private reconnect(detail: string): void {
    this.ws?.close();
    this.ws = null;
    if (this.stopped) return;
    this.setStatus('reconnecting', detail);
    const wait = [500, 1000, 2000, 4000, 8000][Math.min(this.retry, 4)];
    this.retry += 1;
    if (this.retryTimer !== null) window.clearTimeout(this.retryTimer);
    this.retryTimer = window.setTimeout(() => this.open(), wait);
  }

  private open(): void {
    if (this.stopped) return;
    this.setStatus(this.status === 'live' ? 'live' : 'connecting', 'Connecting to the engine');
    let ws: WebSocket;
    try {
      ws = new WebSocket(this.wsUrl);
    } catch (err) {
      this.reconnect((err as Error).message);
      return;
    }
    this.ws = ws;
    ws.onopen = () => {
      this.retry = 0;
      this.lastMessageAt = Date.now();
      this.setStatus('live', 'Connected');
    };
    ws.onmessage = (ev) => {
      this.lastMessageAt = Date.now();
      if (this.status !== 'live') this.setStatus('live', 'Connected');
      let msg: ServerMessage;
      try {
        msg = JSON.parse(String(ev.data)) as ServerMessage;
      } catch {
        return;
      }
      this.handle(msg);
    };
    ws.onerror = () => {
      /* onclose follows; the reconnect path handles both */
    };
    ws.onclose = (ev) => {
      // 1008 is the engine's policy close: a missing or wrong bearer token. Retrying
      // with the same token would only loop, so the panel stops and asks for one.
      if (ev.code === 1008) {
        this.setStatus('unauthorized', 'The engine refused the token');
        return;
      }
      this.reconnect('Panel channel closed');
    };
  }

  private handle(msg: ServerMessage): void {
    switch (msg.type) {
      case 'hello':
        this.lastVersion = msg.stateVersion;
        this.handlers.onHello(msg.engineVersion);
        break;
      case 'snapshot':
        this.lastVersion = msg.stateVersion;
        this.handlers.onSnapshot(msg.state);
        break;
      case 'delta':
        if (msg.stateVersion !== this.lastVersion + 1) {
          // A gap: ask for the changes we missed instead of merging blind.
          this.resync(this.lastVersion);
        }
        this.lastVersion = msg.stateVersion;
        this.handlers.onDelta(msg.stateVersion, msg.changes);
        break;
      case 'commandResult': {
        const p = this.pending.get(msg.commandId);
        if (p) {
          window.clearTimeout(p.timer);
          this.pending.delete(msg.commandId);
          p.resolve(msg);
        }
        this.handlers.onResult(msg);
        break;
      }
      case 'journal':
        this.handlers.onJournal(msg.entry);
        break;
      case 'health':
        this.handlers.onHealth(msg.health);
        break;
      case 'ping':
      default:
        break;
    }
  }

  /** Journal tail for the first paint; live entries arrive on the socket after that. */
  async fetchJournal(limit = 40): Promise<JournalEntry[]> {
    const r = await fetch(`${this.httpBase}/journal?limit=${limit}`, { headers: this.headers({ Accept: 'application/json' }) });
    if (!r.ok) throw new Error(`journal ${r.status}`);
    return (await r.json()) as JournalEntry[];
  }

  /** POST /processes/{name}/restart, the contract's one REST action for a panel. */
  async restartProcess(name: string): Promise<CommandOutcome> {
    const r = await fetch(`${this.httpBase}/processes/${encodeURIComponent(name)}/restart`, {
      method: 'POST',
      headers: this.headers({ Accept: 'application/json' }),
    });
    const body = (await r.json()) as CommandOutcome | { error: ApiError };
    if ('error' in body) {
      return { commandId: '', accepted: false, stateVersion: 0, error: body.error };
    }
    return body;
  }

  resync(sinceVersion?: number): void {
    if (this.ws?.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'resync', sinceVersion: sinceVersion ?? this.lastVersion }));
  }

  send<T extends CommandType>(
    type: T,
    params: CommandParams[T],
    expectedVersion?: number,
  ): Promise<CommandOutcome> {
    const commandId = newCommandId();
    return new Promise<CommandOutcome>((resolve) => {
      if (this.ws?.readyState !== WebSocket.OPEN) {
        resolve({
          commandId,
          accepted: false,
          stateVersion: this.lastVersion,
          error: { code: 'NOT_READY', message: 'The panel is not connected to the engine' },
        });
        return;
      }
      const timer = window.setTimeout(() => {
        this.pending.delete(commandId);
        resolve({
          commandId,
          accepted: false,
          stateVersion: this.lastVersion,
          error: { code: 'NOT_READY', message: 'The engine did not answer the command in time' },
        });
      }, COMMAND_TIMEOUT_MS);
      this.pending.set(commandId, { resolve, timer });
      // clientMessages.command, sent as-is: the message carries the command type in
      // `type`, which is how the engine tells a command from a `resync` on the socket.
      this.ws.send(JSON.stringify({ commandId, type, params, expectedVersion }));
    });
  }
}
