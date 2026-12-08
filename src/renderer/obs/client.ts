// Small obs-websocket v5 client (no password support yet). Works in the browser and in Node 22.
export type ObsEvent = (type: string, data: any) => void;
export class ObsClient {
  private ws?: WebSocket; private id = 1; private pend = new Map<string, { res: (v: any) => void; rej: (e: string) => void }>();
  private closed = false;
  constructor(private url: string, private onEvent: ObsEvent, private onState: (open: boolean) => void) {}
  connect() {
    this.closed = false; const ws = (this.ws = new WebSocket(this.url));
    ws.onclose = () => { this.onState(false); if (!this.closed) setTimeout(() => this.connect(), 2000); };
    ws.onerror = () => {};
    ws.onmessage = e => {
      const { op, d } = JSON.parse(String(e.data));
      if (op === 0) ws.send(JSON.stringify({ op: 1, d: { rpcVersion: 1, eventSubscriptions: (1 << 0) | (1 << 2) | (1 << 3) | (1 << 4) | (1 << 6) | (1 << 16) } }));
      else if (op === 2) this.onState(true);
      else if (op === 7) { const p = this.pend.get(d.requestId); this.pend.delete(d.requestId); if (p) d.requestStatus.result ? p.res(d.responseData || {}) : p.rej(d.requestStatus.comment); }
      else if (op === 5) this.onEvent(d.eventType, d.eventData);
    };
  }
  request<T = any>(type: string, data: object = {}): Promise<T> {
    return new Promise((res, rej) => {
      if (!this.ws || this.ws.readyState !== 1) return rej('offline');
      const id = String(this.id++); this.pend.set(id, { res, rej });
      this.ws.send(JSON.stringify({ op: 6, d: { requestType: type, requestId: id, requestData: data } }));
    });
  }
  close() { this.closed = true; this.ws?.close(); }
}
