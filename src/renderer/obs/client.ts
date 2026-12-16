// obs-websocket v5 client for Remux UltraHD.
// Hello + Identify with SHA-256 challenge auth, event subscriptions scoped to what the UI needs,
// per-request timeouts, RequestBatch support, and reconnect with exponential backoff and jitter.
export type ObsEvent = (type: string, data: any) => void;
export type ObsState = 'idle' | 'connecting' | 'open' | 'auth-failed' | 'closed';
export type ObsOpenInfo = { reconnected: boolean; attempts: number; error?: string };

const sha64 = async (t: string) => { const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t))); let b = ''; h.forEach((x) => (b += String.fromCharCode(x))); return btoa(b); };

// General, Scenes, Inputs, Transitions, Outputs and InputVolumeMeters. Nothing else is subscribed, so OBS
// does not send scene-item, filter, media or vendor events the UI never reads.
export const EVENT_SUBSCRIPTIONS = (1 << 0) | (1 << 2) | (1 << 3) | (1 << 4) | (1 << 6) | (1 << 16);
export const REQUEST_TIMEOUT_MS = 10000;
const MAX_BACKOFF_MS = 15000;

type Pending = { res: (v: any) => void; rej: (e: string) => void; timer: ReturnType<typeof setTimeout> };

export class ObsClient {
  private ws?: WebSocket;
  private id = 1;
  private pend = new Map<string, Pending>();
  private closedByUser = false;
  private attempt = 0;
  private retryTimer?: ReturnType<typeof setTimeout>;
  authFailed = false; // OBS wants a password and none (or a wrong one) was given
  state: ObsState = 'idle';
  reconnects = 0; // successful reconnects after a drop
  lastError = '';
  constructor(private url: string, private onEvent: ObsEvent, private onState: (open: boolean, info?: ObsOpenInfo) => void, private password?: string) {}

  setPassword(p?: string) { this.password = p; }

  connect() {
    this.closedByUser = false;
    this.authFailed = false;
    this.open();
  }

  private open() {
    clearTimeout(this.retryTimer);
    this.state = 'connecting';
    let ws: WebSocket;
    try { ws = new WebSocket(this.url); } catch (e) { this.lastError = 'bad address'; this.scheduleRetry(); return; }
    this.ws = ws;
    ws.onclose = (ev: CloseEvent) => {
      this.rejectAll('offline');
      this.ws = undefined;
      if (this.closedByUser) { this.state = 'closed'; return; }
      // 4009 is obs-websocket AuthenticationFailed: stop, do not hammer OBS with retries.
      if (ev && ev.code === 4009) {
        this.authFailed = true;
        this.state = 'auth-failed';
        this.lastError = 'OBS refused the WebSocket password';
        this.onState(false, { reconnected: false, attempts: this.reconnects, error: this.lastError });
        return;
      }
      if (this.authFailed) { this.state = 'auth-failed'; return; }
      this.scheduleRetry();
    };
    ws.onerror = () => { /* onclose follows and owns the retry */ };
    ws.onmessage = (e) => {
      let msg: any;
      try { msg = JSON.parse(String(e.data)); } catch { return; }
      const { op, d } = msg;
      if (op === 0) return void this.hello(d, ws);
      if (op === 2) { this.attempt = 0; this.state = 'open'; this.lastError = ''; this.onState(true, { reconnected: this.reconnects > 0, attempts: this.reconnects }); return; }
      if (op === 7) return void this.settle(d);
      if (op === 9) return void this.settleBatch(d);
      if (op === 5) this.onEvent(d.eventType, d.eventData);
    };
  }

  private hello(d: any, ws: WebSocket) {
    const identify: any = { rpcVersion: 1, eventSubscriptions: EVENT_SUBSCRIPTIONS };
    if (!d.authentication) { ws.send(JSON.stringify({ op: 1, d: identify })); return; }
    if (!this.password) {
      this.authFailed = true;
      this.state = 'auth-failed';
      this.lastError = 'OBS wants a WebSocket password';
      this.onState(false, { reconnected: false, attempts: this.reconnects, error: this.lastError });
      ws.close();
      return;
    }
    sha64(this.password + d.authentication.salt)
      .then((sec) => sha64(sec + d.authentication.challenge))
      .then((auth) => { identify.authentication = auth; ws.send(JSON.stringify({ op: 1, d: identify })); })
      .catch(() => { this.lastError = 'could not hash the password'; ws.close(); });
  }

  private scheduleRetry() {
    const backoff = Math.min(MAX_BACKOFF_MS, 1000 * Math.pow(2, this.attempt));
    const delay = backoff + Math.round(Math.random() * 250);
    this.attempt += 1;
    this.reconnects += 1;
    this.state = 'connecting';
    this.lastError = 'OBS connection lost, retrying';
    this.onState(false, { reconnected: false, attempts: this.reconnects, error: this.lastError });
    this.retryTimer = setTimeout(() => this.open(), delay);
  }

  private rejectAll(why: string) {
    this.pend.forEach((p) => { clearTimeout(p.timer); p.rej(why); });
    this.pend.clear();
  }

  private settle(d: any) {
    const p = this.pend.get(d.requestId);
    if (!p) return;
    this.pend.delete(d.requestId);
    clearTimeout(p.timer);
    if (d.requestStatus?.result) p.res(d.responseData || {});
    else p.rej(d.requestStatus?.code === 207 ? 'not-ready' : d.requestStatus?.comment || 'request failed');
  }

  private settleBatch(d: any) {
    const p = this.pend.get(d.requestId);
    if (!p) return;
    this.pend.delete(d.requestId);
    clearTimeout(p.timer);
    const results = Array.isArray(d.results) ? d.results : [];
    const failed = results.filter((r: any) => !r.requestStatus?.result);
    if (failed.length) p.rej(failed.map((r: any) => r.requestStatus?.comment || r.requestType).join('; '));
    else p.res(results.map((r: any) => r.responseData || {}));
  }

  // A request that cannot be sent fails at once instead of hanging: callers get 'offline'.
  async request<T = any>(type: string, data: object = {}, timeoutMs = REQUEST_TIMEOUT_MS): Promise<T> {
    for (let i = 0; ; i++) {
      try { return await this.once<T>(type, data, timeoutMs); }
      catch (e) {
        if (e !== 'not-ready' || i >= 20) throw e === 'not-ready' ? 'OBS is not ready' : e;
        await new Promise((r) => setTimeout(r, 500));
      }
    }
  }

  private once<T>(type: string, data: object, timeoutMs: number): Promise<T> {
    return new Promise<T>((res, rej) => {
      const ws = this.ws;
      if (!ws || ws.readyState !== 1) return rej('offline');
      const id = String(this.id++);
      const timer = setTimeout(() => { this.pend.delete(id); rej('timeout'); }, timeoutMs);
      this.pend.set(id, { res, rej, timer });
      ws.send(JSON.stringify({ op: 6, d: { requestType: type, requestId: id, requestData: data } }));
    });
  }

  // One round trip for several requests (obs-websocket RequestBatch). Resolves with the response data in order.
  async batch<T = any[]>(requests: { type: string; data?: object }[], timeoutMs = REQUEST_TIMEOUT_MS * 2): Promise<T> {
    return new Promise<T>((res, rej) => {
      const ws = this.ws;
      if (!ws || ws.readyState !== 1) return rej('offline');
      const id = String(this.id++);
      const timer = setTimeout(() => { this.pend.delete(id); rej('timeout'); }, timeoutMs);
      this.pend.set(id, { res, rej, timer });
      ws.send(JSON.stringify({ op: 8, d: { requestId: id, requests: requests.map((r, i) => ({ requestType: r.type, requestId: `${id}-${i}`, requestData: r.data || {} })) } }));
    });
  }

  close() { this.closedByUser = true; clearTimeout(this.retryTimer); this.rejectAll('closed'); this.ws?.close(); this.state = 'closed'; }
}
