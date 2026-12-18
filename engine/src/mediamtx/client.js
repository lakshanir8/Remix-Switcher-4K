export class MediaMtxClient {
  constructor({ host = '127.0.0.1', apiPort = 9997, timeoutMs = 4000 } = {}) {
    this.base = 'http://' + host + ':' + apiPort + '/v3';
    this.timeoutMs = timeoutMs;
  }

  async req(method, path, body) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), this.timeoutMs);
    try {
      const res = await fetch(this.base + path, {
        method,
        headers: body ? { 'content-type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
        signal: ctl.signal,
      });
      const text = await res.text();
      if (!res.ok) {
        throw Object.assign(new Error('mediamtx ' + method + ' ' + path + ' -> ' + res.status + ': ' + text.slice(0, 300)), { status: res.status });
      }
      return text ? JSON.parse(text) : {};
    } finally {
      clearTimeout(timer);
    }
  }

  async health() {
    try {
      await this.req('GET', '/config/global/get');
      return { healthy: true };
    } catch (err) {
      return { healthy: false, detail: err.message };
    }
  }

  paths() {
    return this.req('GET', '/paths/list');
  }

  async pathReady(name) {
    const list = await this.paths();
    const p = (list.items || []).find((i) => i.name === name);
    return Boolean(p && p.ready);
  }

  async ensurePath(name, conf) {
    try {
      await this.req('POST', '/config/paths/add/' + encodeURIComponent(name), conf);
    } catch (err) {
      if (err.status === 400 || err.status === 409) {
        await this.req('PATCH', '/config/paths/patch/' + encodeURIComponent(name), conf);
      } else {
        throw err;
      }
    }
    return true;
  }

  recordings(pathName) {
    return this.req('GET', '/recordings/list?path=' + encodeURIComponent(pathName));
  }

  /** MediaMTX v1.x wants forward entries as objects, not bare URL strings. */
  setForward(name, urls) {
    const forward = (urls || []).map((dest) => ({ dest }));
    return this.ensurePath(name, { forward });
  }
}
