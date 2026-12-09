// Small obs-websocket v5 client with password (SHA-256 challenge) support. Works in the browser and in Node 22.
export type ObsEvent = (type: string, data: any) => void;
const sha64 = async (t: string) => { const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t))); let b = ''; h.forEach(x => (b += String.fromCharCode(x))); return btoa(b); };
export class ObsClient {
  private ws?: WebSocket; private id = 1; private pend = new Map<string, { res: (v: any) => void; rej: (e: any) => void }>();
  private closed = false;
  authFailed = false; // OBS wants a password and none (or a wrong one) was given
  setPassword(p?: string) { this.password = p; }
  constructor(private url: string, private onEvent: ObsEvent, private onState: (open: boolean) => void, private password?: string) {}
  connect() {
    this.closed = false; const ws = (this.ws = new WebSocket(this.url));
    ws.onclose = () => { this.onState(false); if (!this.closed) setTimeout(() => this.connect(), 2000); };
    ws.onerror = () => {};
    ws.onmessage = e => {
      const { op, d } = JSON.parse(String(e.data));
      if (op === 0) {
        const d1: any = { rpcVersion: 1, eventSubscriptions: (1 << 0) | (1 << 2) | (1 << 3) | (1 << 4) | (1 << 6) | (1 << 16) };
        if (d.authentication) {
          if (!this.password) { this.authFailed = true; ws.close(); return; }
          sha64(this.password + d.authentication.salt).then(sec => sha64(sec + d.authentication.challenge)).then(a => { d1.authentication = a; ws.send(JSON.stringify({ op: 1, d: d1 })); });
        } else ws.send(JSON.stringify({ op: 1, d: d1 }));
      }
      else if (op === 2) this.onState(true);
      else if (op === 7) { const p = this.pend.get(d.requestId); this.pend.delete(d.requestId); if (p) d.requestStatus.result ? p.res(d.responseData || {}) : p.rej(d.requestStatus.code === 207 ? 'not-ready' : Object.assign(new Error(d.requestStatus.comment), { code: d.requestStatus.code })); }
      else if (op === 5) this.onEvent(d.eventType, d.eventData);
    };
  }
  // OBS accepts websocket clients a few seconds before it is ready (status 207): retry those for up to 20 s.
  async request<T = any>(type: string, data: object = {}): Promise<T> {
    for (let i = 0; ; i++) {
      try { return await this.once<T>(type, data); } catch (e) { if (e !== 'not-ready' || i >= 40) throw e === 'not-ready' ? 'OBS is not ready' : e; await new Promise(r => setTimeout(r, 500)); }
    }
  }
  private once<T>(type: string, data: object): Promise<T> {
    return new Promise((res, rej) => {
      if (!this.ws || this.ws.readyState !== 1) return rej('offline');
      const id = String(this.id++); const to = setTimeout(() => { this.pend.delete(id); rej(new Error('OBS did not answer ' + type + ' in 10 s')); }, 10000); this.pend.set(id, { res: v => { clearTimeout(to); res(v); }, rej: e => { clearTimeout(to); rej(e); } });
      this.ws.send(JSON.stringify({ op: 6, d: { requestType: type, requestId: id, requestData: data } }));
    });
  }
  close() { this.closed = true; this.ws?.close(); }
}
