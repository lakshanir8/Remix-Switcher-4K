import { EventEmitter } from 'node:events';
import crypto from 'node:crypto';
import WebSocket from 'ws';

const OP = { HELLO: 0, IDENTIFY: 1, IDENTIFIED: 2, EVENT: 5, REQUEST: 6, REQUEST_RESPONSE: 7 };

const sha256b64 = (s) => crypto.createHash('sha256').update(s).digest('base64');

export class ObsClient extends EventEmitter {
  constructor({ host = '127.0.0.1', port = 4455, password = '', connectTimeoutMs = 5000, requestTimeoutMs = 8000 } = {}) {
    super();
    this.host = host;
    this.port = port;
    this.password = password;
    this.connectTimeoutMs = connectTimeoutMs;
    this.requestTimeoutMs = requestTimeoutMs;
    this.ws = null;
    this.identified = false;
    this.pending = new Map();
    this.nextId = 1;
    this.version = null;
  }

  get connected() {
    return Boolean(this.ws && this.ws.readyState === WebSocket.OPEN && this.identified);
  }

  connect() {
    if (this.ws) this.close();
    return new Promise((resolve, reject) => {
      const ws = new WebSocket('ws://' + this.host + ':' + this.port, 'obswebsocket.json');
      this.ws = ws;
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        reject(new Error('obs-websocket connect timeout after ' + this.connectTimeoutMs + 'ms'));
        this.close();
      }, this.connectTimeoutMs);
      ws.on('error', (err) => {
        this.emit('error', err);
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(err);
        }
      });
      ws.on('close', () => {
        this.identified = false;
        for (const p of this.pending.values()) p.reject(new Error('obs-websocket closed'));
        this.pending.clear();
        this.emit('closed');
      });
      ws.on('message', (raw) => {
        let msg;
        try {
          msg = JSON.parse(raw.toString());
        } catch {
          return;
        }
        if (msg.op === OP.HELLO) {
          const d = msg.d || {};
          const identify = { rpcVersion: 1, eventSubscriptions: 0x7ff };
          if (d.authentication) {
            const { challenge, salt } = d.authentication;
            identify.authentication = sha256b64(sha256b64(this.password + salt) + challenge);
          }
          this.version = { obsWebSocketVersion: d.obsWebSocketVersion, rpcVersion: d.rpcVersion };
          ws.send(JSON.stringify({ op: OP.IDENTIFY, d: identify }));
        } else if (msg.op === OP.IDENTIFIED) {
          this.identified = true;
          clearTimeout(timer);
          settled = true;
          this.emit('identified', msg.d);
          resolve(this);
        } else if (msg.op === OP.REQUEST_RESPONSE) {
          const { requestId, requestStatus, responseData } = msg.d || {};
          const p = this.pending.get(requestId);
          if (!p) return;
          this.pending.delete(requestId);
          if (requestStatus && requestStatus.result) p.resolve(responseData ?? {});
          else {
            const err = new Error((p.type || 'request') + ': ' + ((requestStatus && requestStatus.comment) || 'failed'));
            err.code = requestStatus && requestStatus.code;
            err.requestType = p.type;
            p.reject(err);
          }
        } else if (msg.op === OP.EVENT) {
          this.emit('event', msg.d || {});
          if (msg.d && msg.d.eventType) this.emit(msg.d.eventType, msg.d.eventData || {});
        }
      });
    });
  }

  request(type, requestData = {}, timeoutMs = this.requestTimeoutMs) {
    if (!this.connected) {
      return Promise.reject(Object.assign(new Error('obs-websocket is not connected'), { code: 'PROCESS_UNAVAILABLE' }));
    }
    const requestId = 'r' + this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(requestId);
        reject(Object.assign(new Error(type + ' timed out after ' + timeoutMs + 'ms'), { code: 'NOT_READY' }));
      }, timeoutMs);
      this.pending.set(requestId, {
        type,
        resolve: (v) => { clearTimeout(timer); resolve(v); },
        reject: (e) => { clearTimeout(timer); reject(e); },
      });
      this.ws.send(JSON.stringify({ op: OP.REQUEST, d: { requestType: type, requestId, requestData } }));
    });
  }

  close() {
    if (this.ws) {
      try {
        this.ws.removeAllListeners();
        this.ws.close();
      } catch {
        /* already gone */
      }
    }
    this.ws = null;
    this.identified = false;
  }
}
