import { useSyncExternalStore } from 'react';
import { EngineClient, type ConnStatus } from '../engine/client';
import type { Capabilities, CommandOutcome, CommandParams, CommandType, JournalEntry, Snapshot, TransitionPreset } from '../engine/wire';

export type ViewKey = 'control' | 'multiview' | 'audio' | 'graphics' | 'output' | 'show';
export type ThemePref = 'system' | 'light' | 'dark';

export interface SheetSpec {
  title: string;
  body: string;
  confirmLabel: string;
  tone?: 'default' | 'danger';
  onConfirm: () => void;
}

export interface PanelSnapshot {
  conn: { status: ConnStatus; detail: string; since: number };
  state: Snapshot | null;
  journal: JournalEntry[];
  pending: Record<string, number>;
  view: ViewKey;
  theme: ThemePref;
  sheet: SheetSpec | null;
  toast: { id: number; text: string; tone: 'ok' | 'err' } | null;
  engineBase: string;
  actor: string;
  token: string;
  capabilities: Capabilities | null;
  presets: TransitionPreset[];
  frameMode: FrameMode;
}

export type FrameMode = 'still' | 'live';

function makeStore<T>(initial: T) {
  let snap = initial;
  const subs = new Set<() => void>();
  return {
    get: () => snap,
    set: (patch: Partial<T> | ((s: T) => Partial<T>)) => {
      const p = typeof patch === 'function' ? patch(snap) : patch;
      snap = { ...snap, ...p };
      subs.forEach((f) => f());
    },
    subscribe: (f: () => void) => {
      subs.add(f);
      return () => subs.delete(f);
    },
  };
}

function readParam(name: string): string | null {
  try {
    return new URLSearchParams(location.search).get(name);
  } catch {
    return null;
  }
}

const storedTheme = (): ThemePref => {
  const q = readParam('theme');
  if (q === 'light' || q === 'dark' || q === 'system') return q;
  const v = localStorage.getItem('remux-panel-theme');
  return v === 'light' || v === 'dark' ? v : 'system';
};

/** The engine binds 127.0.0.1:8737/v1 by default. A tablet on the venue LAN passes
 *  ?engine=http://<host>:8737/v1. */
const engineBase = (): string => {
  const q = readParam('engine');
  if (q) return q.replace(/\/$/, '');
  return 'http://127.0.0.1:8737/v1';
};

const initialView = ((): ViewKey => {
  const q = readParam('view');
  const ok: ViewKey[] = ['control', 'multiview', 'audio', 'graphics', 'output', 'show'];
  return ok.includes(q as ViewKey) ? (q as ViewKey) : 'control';
})();

const readToken = (): string => readParam('token') ?? localStorage.getItem('remux-panel-token') ?? '';

const actor = ((): string => {
  const stored = localStorage.getItem('remux-panel-actor');
  if (stored) return stored;
  const name = `panel-${(navigator.platform || 'web').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Math.random().toString(36).slice(2, 6)}`;
  localStorage.setItem('remux-panel-actor', name);
  return name;
})();

export const store = makeStore<PanelSnapshot>({
  conn: { status: 'connecting', detail: 'Connecting to the engine', since: Date.now() },
  state: null,
  journal: [],
  pending: {},
  view: initialView,
  theme: storedTheme(),
  sheet: null,
  toast: null,
  engineBase: engineBase(),
  actor,
  token: readToken(),
  capabilities: null,
  presets: [],
  frameMode: (localStorage.getItem('remux-panel-frames') === 'live' ? 'live' : 'still') as FrameMode,
});

export function usePanel(): PanelSnapshot {
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

let client: EngineClient | null = null;

export function engine(): EngineClient | null {
  return client;
}

/** Apply one delta path (`program.sceneId`, `sources.3.online`) to the projection. */
function applyPath(state: Snapshot, path: string, value: unknown): Snapshot {
  const parts = path.split('.');
  if (!parts.length) return state;
  const root = { ...(state as unknown as Record<string, unknown>) };
  let cursor: Record<string, unknown> = root;
  for (let i = 0; i < parts.length - 1; i += 1) {
    const key = parts[i];
    const next = cursor[key];
    if (next === null || typeof next !== 'object') return state;
    const copy: Record<string, unknown> = Array.isArray(next)
      ? ([...next] as unknown as Record<string, unknown>)
      : { ...(next as Record<string, unknown>) };
    cursor[key] = copy;
    cursor = copy;
  }
  cursor[parts[parts.length - 1]] = value;
  return root as unknown as Snapshot;
}

export function startEngine(): void {
  if (client) return;
  client = new EngineClient(store.get().engineBase, {
    onHello: () => {
      // Capabilities and the transition library are read once per connection: the
      // machine does not gain a card or a plugin mid show.
      void client?.fetchCapabilities().then((capabilities) => store.set({ capabilities })).catch(() => undefined);
      void client?.fetchTransitions().then((presets) => store.set({ presets })).catch(() => undefined);
      // First paint of the journal comes from REST; live entries arrive on the socket.
      void client?.fetchJournal(40).then((entries) =>
        store.set({ journal: entries.slice().reverse().slice(0, 80) }),
      ).catch(() => undefined);
    },
    onSnapshot: (s) => store.set({ state: s }),
    onDelta: (version, changes) =>
      store.set((snap) => {
        if (!snap.state) return {};
        let next = snap.state;
        for (const c of changes) next = applyPath(next, c.path, c.value);
        return { state: { ...next, stateVersion: version } };
      }),
    onResult: () => undefined,
    onJournal: (entry) =>
      store.set((snap) => ({ journal: [entry, ...snap.journal.filter((j) => j.seq !== entry.seq)].slice(0, 80) })),
    onHealth: (health) => store.set((snap) => (snap.state ? { state: { ...snap.state, health } } : {})),
    onStatus: (status, detail) => store.set({ conn: { status, detail, since: Date.now() } }),
  }, store.get().token);
  client.start();
}

export function stopEngine(): void {
  client?.stop();
  client = null;
}

/** The engine needs a bearer token on a LAN bind; it is kept in this browser only. */
export function setToken(token: string): void {
  localStorage.setItem('remux-panel-token', token);
  store.set({ token });
  client?.setToken(token);
  stopEngine();
  startEngine();
}

/** Still re-requests a monitor frame every two seconds; live keeps one in flight so
 *  the picture follows the program as fast as the engine answers. */
export function setFrameMode(mode: FrameMode): void {
  localStorage.setItem('remux-panel-frames', mode);
  store.set({ frameMode: mode });
}

export function setView(view: ViewKey): void {
  store.set({ view });
  try {
    const url = new URL(location.href);
    url.searchParams.set('view', view);
    history.replaceState(null, '', url);
  } catch {
    /* a sandboxed frame may refuse history writes; the view still changed */
  }
}

export function setTheme(theme: ThemePref): void {
  store.set({ theme });
  localStorage.setItem('remux-panel-theme', theme);
  applyTheme(theme);
}

export function applyTheme(theme: ThemePref): void {
  const dark = theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.documentElement.dataset.pref = theme;
}

export function openSheet(sheet: SheetSpec): void {
  store.set({ sheet });
}

export function closeSheet(): void {
  store.set({ sheet: null });
}

let toastId = 0;
export function toast(text: string, tone: 'ok' | 'err' = 'ok'): void {
  const id = ++toastId;
  store.set({ toast: { id, text, tone } });
  window.setTimeout(() => {
    if (store.get().toast?.id === id) store.set({ toast: null });
  }, 4600);
}

/** Merge an older page of the journal in front of what the panel already holds. */
export function mergeJournal(entries: JournalEntry[]): void {
  store.set((snap) => {
    const seen = new Set(snap.journal.map((j) => j.seq));
    const older = entries.filter((e) => !seen.has(e.seq));
    return { journal: [...snap.journal, ...older].sort((a, b) => b.seq - a.seq).slice(0, 2000) };
  });
}

export function controlsLocked(s: PanelSnapshot): boolean {
  return s.conn.status !== 'live' || !s.state;
}

/** Destructive or air-affecting actions ask first. This guard belongs to the panel,
 *  not the engine, so it is never drawn as engine state. */
const GUARDED: CommandType[] = ['recording.stop', 'streaming.start', 'streaming.stop', 'session.close', 'show.load'];

export async function command<T extends CommandType>(
  type: T,
  params: CommandParams[T],
  opts: { expectedVersion?: number } = {},
): Promise<CommandOutcome | null> {
  const snap = store.get();
  if (!client) return null;
  if (snap.conn.status !== 'live') {
    toast('The panel is not connected, so nothing was sent', 'err');
    return null;
  }
  store.set((s) => ({ pending: { ...s.pending, [type]: (s.pending[type] ?? 0) + 1 } }));
  try {
    // Every command carries the version the operator was looking at, so a tap made
    // on a stale panel is refused with STALE_VERSION instead of landing out of order.
    const expectedVersion = opts.expectedVersion ?? store.get().state?.stateVersion;
    const res = await client.send(type, params, expectedVersion);
    if (!res.accepted) {
      const code = res.error?.code;
      if (code === 'STALE_VERSION') {
        toast('The engine moved on, so the panel resynced. Try again.', 'err');
        client.resync();
      } else if (code === 'PROCESS_UNAVAILABLE') {
        toast(res.error?.message || 'A supervised process is down, so the engine refused', 'err');
      } else {
        toast(res.error?.message || `The engine refused ${type}`, 'err');
      }
    }
    return res;
  } finally {
    store.set((s) => {
      const next = { ...s.pending };
      const n = (next[type] ?? 1) - 1;
      if (n <= 0) delete next[type];
      else next[type] = n;
      return { pending: next };
    });
  }
}

export function guarded<T extends CommandType>(
  s: PanelSnapshot,
  type: T,
  params: CommandParams[T],
  question: string,
): void {
  if (GUARDED.includes(type)) {
    openSheet({
      title: 'Confirm',
      body: question,
      confirmLabel: 'Send to the engine',
      tone: 'danger',
      onConfirm: () => {
        closeSheet();
        void command(type, params);
      },
    });
  } else {
    void command(type, params);
  }
}

export function sourceById(s: Snapshot | null, id: string | null | undefined) {
  if (!s || !id) return null;
  return s.sources.find((x) => x.id === id) ?? null;
}

export function trackFor(s: Snapshot | null, sourceId: string) {
  return (s?.audio.tracks ?? []).find((t) => t.sourceId === sourceId) ?? null;
}
