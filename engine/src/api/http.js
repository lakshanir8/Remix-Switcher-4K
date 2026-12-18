import http from 'node:http';
import fs from 'node:fs';
import nodePath from 'node:path';
import { CommandError } from '../commands.js';
import { buildGates } from '../gates.js';
import { availablePresets } from '../transitions.js';

const send = (res, status, body, headers = {}) => {
  const isJson = typeof body === 'object' && !Buffer.isBuffer(body);
  res.writeHead(status, {
    'content-type': isJson ? 'application/json' : 'application/octet-stream',
    'access-control-allow-origin': '*',
    'access-control-allow-headers': 'authorization, content-type',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    ...headers,
  });
  res.end(isJson ? JSON.stringify(body) : body);
};

const err = (res, e) => {
  const status = e.status || (e instanceof CommandError ? e.status : 500);
  send(res, status, { error: { code: e.code || 'INTERNAL', message: e.message, details: e.details } });
};

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => {
      data += c;
      if (data.length > 1000000) reject(new Error('body too large'));
    });
    req.on('end', () => {
      if (!data) return resolve({});
      try {
        resolve(JSON.parse(data));
      } catch {
        reject(Object.assign(new Error('invalid JSON body'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

const matchFrame = (p) => {
  const m = p.match(/^\/v1\/frames\/(program|preview)$/);
  return m ? m[1] : null;
};

export function createServer(ctx) {
  const { state, journal, runner, session, supervisor, adapter, config, engineInfo, tally = null, graphicsPort = null, mediamtxAvailable = false } = ctx;

  return http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const path = url.pathname.replace(/\/+$/, '');
    if (req.method === 'OPTIONS') return send(res, 204, '');
    if (config.token) {
      const auth = req.headers.authorization || '';
      if (auth !== 'Bearer ' + config.token) {
        return send(res, 401, { error: { code: 'UNAUTHORIZED', message: 'bearer token required' } });
      }
    }
    try {
      if (req.method === 'GET' && (path === '/v1/health' || path === '/health')) {
        return send(res, 200, { ...state.state.health, processes: state.state.processes, engine: engineInfo() });
      }
      if (req.method === 'GET' && (path === '/v1/state' || path === '/state')) {
        const snap = state.snapshot();
        if ((url.searchParams.get('include') || '').includes('journalTail')) {
          snap.journalTail = journal.read({ since: Math.max(0, journal.seq - 50), limit: 50 });
        }
        return send(res, 200, snap);
      }
      if (req.method === 'POST' && (path === '/v1/commands' || path === '/commands')) {
        const body = await readBody(req);
        return send(res, 200, await runner.run(body));
      }
      if (req.method === 'GET' && path === '/v1/session') return send(res, 200, session.current ?? null);
      if (req.method === 'GET' && path === '/v1/sessions') {
        return send(res, 200, session.list().slice(0, Number(url.searchParams.get('limit') || 20)));
      }
      if (req.method === 'GET' && path === '/v1/journal') {
        const since = Number(url.searchParams.get('since') || 0);
        const limit = Math.min(2000, Number(url.searchParams.get('limit') || 200));
        return send(res, 200, journal.read({ since, limit }));
      }
      if (req.method === 'GET' && path === '/v1/journal/export') {
        return send(res, 200, journal.exportNdjson(), { 'content-type': 'application/x-ndjson' });
      }
      const m = path.match(/^\/v1\/processes\/([a-z]+)\/restart$/);
      if (req.method === 'POST' && m) {
        const name = m[1];
        if (!['obs', 'mediamtx', 'casparcg'].includes(name)) throw Object.assign(new Error('unknown process'), { status: 404, code: 'NOT_FOUND' });
        journal.append({ type: 'process', detail: { event: 'restart.requested', name } });
        await supervisor.start(name);
        return send(res, 202, { accepted: true, stateVersion: state.version, details: { process: name } });
      }
      const snap = path.match(/^\/v1\/sources\/([^/]+)\/snapshot$/);
      if (req.method === 'GET' && snap) {
        const id = decodeURIComponent(snap[1]);
        const src = state.state.sources.find((s) => s.id === id || s.name === id);
        if (!src) throw Object.assign(new Error('unknown source'), { status: 404, code: 'NOT_FOUND' });
        const width = Math.min(1920, Number(url.searchParams.get('width') || 320));
        return send(res, 200, await adapter.screenshot(src.name, width), { 'content-type': 'image/jpeg' });
      }
      if (req.method === 'GET' && path === '/v1/transitions') {
        return send(res, 200, await availablePresets(adapter.client));
      }
      if (req.method === 'GET' && path === '/v1/capabilities') {
        const gPort = typeof graphicsPort === 'function' ? graphicsPort() : graphicsPort;
        return send(res, 200, {
          engine: engineInfo(),
          obs: adapter.capabilities,
          graphics: { port: gPort, pageTemplate: 'http://127.0.0.1:' + gPort + '/cg/{key}' },
          recording: { segments: true, iso: Boolean(adapter.capabilities.isoFilter) },
          destinations: { mediamtxForward: Boolean(mediamtxAvailable) },
          gates: (await buildGates({ adapter, state, config, tally, mediamtxAvailable })).gates,
        });
      }
      const bus = matchFrame(path);
      if (req.method === 'GET' && bus) {
        const sceneName = bus === 'program' ? state.state.program.sceneName : state.state.preview.sceneName;
        if (!sceneName) throw Object.assign(new Error('no scene on ' + bus), { status: 409, code: 'CONFLICT' });
        const width = Math.min(1920, Number(url.searchParams.get('width') || 640));
        return send(res, 200, await adapter.screenshot(sceneName, width), { 'content-type': 'image/jpeg' });
      }
      if (req.method === 'GET' && path === '/v1/tally') return send(res, 200, state.state.tally);
      if (req.method === 'GET' && path === '/v1/shows') {
        const dir = nodePath.join(config.dataDir, 'shows');
        const items = fs.existsSync(dir)
          ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => {
              const full = nodePath.join(dir, f);
              const st = fs.statSync(full);
              return { name: f.replace(/\.json$/, ''), path: full, modifiedAt: st.mtime.toISOString(), bytes: st.size };
            }).sort((a, b) => (a.modifiedAt < b.modifiedAt ? 1 : -1))
          : [];
        return send(res, 200, items);
      }
      return send(res, 404, { error: { code: 'NOT_FOUND', message: 'no route ' + req.method + ' ' + path } });
    } catch (e) {
      return err(res, e);
    }
  });
}
