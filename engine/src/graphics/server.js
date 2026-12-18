import http from 'node:http';

const PAGE = (key) => `<!doctype html>
<html><head><meta charset="utf-8"><title>CG ${key}</title>
<style>
  html,body{margin:0;padding:0;background:transparent;overflow:hidden;font-family:Inter,system-ui,sans-serif}
  #root{position:absolute;left:0;right:0;bottom:8%;display:flex;justify-content:center}
  .card{min-width:38%;max-width:70%;padding:18px 28px;border-radius:10px;background:rgba(12,12,14,.86);
    color:#fff;opacity:0;transform:translateY(14px);transition:opacity .28s ease,transform .28s ease}
  .card.in{opacity:1;transform:translateY(0)}
  .head{font-size:42px;font-weight:600;line-height:1.1}
  .sub{font-size:22px;opacity:.78;margin-top:6px}
  #ticker{position:absolute;left:0;right:0;bottom:0;height:64px;background:rgba(12,12,14,.9);color:#fff;
    display:none;align-items:center;overflow:hidden}
  #ticker .track{white-space:nowrap;font-size:30px;padding-left:100%;animation:scroll linear infinite}
  @keyframes scroll{from{transform:translateX(0)}to{transform:translateX(-100%)}}
</style></head>
<body>
<div id="root"><div class="card" id="card"><div class="head" id="head"></div><div class="sub" id="sub"></div></div></div>
<div id="ticker"><div class="track" id="track"></div></div>
<script>
  const key = ${JSON.stringify(key)};
  const card = document.getElementById('card');
  const head = document.getElementById('head');
  const sub = document.getElementById('sub');
  const ticker = document.getElementById('ticker');
  const track = document.getElementById('track');
  function apply(m){
    if (!m) return;
    if (m.ticker) {
      ticker.style.display = m.ticker.active ? 'flex' : 'none';
      track.textContent = m.ticker.text || '';
      track.style.animationDuration = ((m.ticker.speed || 60)) + 's';
      return;
    }
    head.textContent = (m.data && (m.data.headline || m.data.name)) || '';
    sub.textContent = (m.data && (m.data.subhead || m.data.role)) || '';
    card.classList.toggle('in', m.state === 'in');
  }
  const es = new EventSource('/cg/' + encodeURIComponent(key) + '/events');
  es.onmessage = (e) => { try { apply(JSON.parse(e.data)); } catch (_) {} };
</script></body></html>`;

export class GraphicsServer {
  constructor({ port = 8738, host = '127.0.0.1', log }) {
    this.port = port;
    this.host = host;
    this.log = log;
    this.clients = new Map();
    this.last = new Map();
    this.server = null;
  }

  url(key) {
    return 'http://' + this.host + ':' + this.port + '/cg/' + encodeURIComponent(key);
  }

  push(key, payload) {
    this.last.set(key, payload);
    const set = this.clients.get(key);
    if (!set) return 0;
    const line = 'data: ' + JSON.stringify(payload) + '\n\n';
    for (const res of set) res.write(line);
    return set.size;
  }

  start() {
    return new Promise((resolve, reject) => {
      this.server = http.createServer((req, res) => {
        const url = new URL(req.url, 'http://localhost');
        const m = url.pathname.match(/^\/cg\/([^/]+)(\/events)?$/);
        if (!m) {
          res.writeHead(404).end('not found');
          return;
        }
        const key = decodeURIComponent(m[1]);
        if (m[2]) {
          res.writeHead(200, {
            'content-type': 'text/event-stream',
            'cache-control': 'no-cache',
            connection: 'keep-alive',
            'access-control-allow-origin': '*',
          });
          res.write('\n');
          if (!this.clients.has(key)) this.clients.set(key, new Set());
          this.clients.get(key).add(res);
          if (this.last.has(key)) res.write('data: ' + JSON.stringify(this.last.get(key)) + '\n\n');
          const beat = setInterval(() => res.write(': keepalive\n\n'), 15000);
          beat.unref?.();
          req.on('close', () => {
            clearInterval(beat);
            this.clients.get(key)?.delete(res);
          });
          return;
        }
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
        res.end(PAGE(key));
      });
      this.server.once('error', reject);
      this.server.listen(this.port, this.host, () => {
        this.port = this.server.address().port;
        resolve(this.port);
      });
    });
  }

  stop() {
    for (const set of this.clients.values()) {
      for (const res of set) {
        try {
          res.end();
        } catch {
          /* already gone */
        }
      }
    }
    this.clients.clear();
    return new Promise((resolve) => {
      if (!this.server) return resolve();
      this.server.close(() => resolve());
      this.server.closeAllConnections?.();
    });
  }
}
