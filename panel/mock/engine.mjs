#!/usr/bin/env node
/**
 * Development stand-in for the Remux engine (contract/openapi.yaml, API v1.0.0).
 *
 * It exists so the panel can be walked through on a laptop with no OBS, MediaMTX or
 * CasparCG. It is not the product and it never pretends to be: engine.version is
 * "0.5.0-mock", and the panel draws a "Dev mock" chip when it sees that. Frames are
 * SVG here; the real engine returns JPEG from /sources/{id}/snapshot.
 *
 * Run: node mock/engine.mjs [--port 4199]
 */
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { WebSocketServer } from 'ws';

const port = Number(process.argv.includes('--port') ? process.argv[process.argv.indexOf('--port') + 1] : process.env.PORT || 4199);
const BASE = '/v1';
const startedAt = new Date().toISOString();
const t0 = Date.now();

let stateVersion = 1;
let journalSeq = 0;
const journal = [];
const sockets = new Set();

const sourceSeed = [
  ['cam-1', 'CAM 1 · FX6', 'decklink', '1080p50', true],
  ['cam-2', 'CAM 2 · FX3', 'decklink', '1080p50', true],
  ['cam-3', 'CAM 3 · Wide', 'hdmi', '1080p50', true],
  ['cam-4', 'CAM 4 · Handheld', 'ndi', '1080p25', true],
  ['media-1', 'MEDIA A · Reel', 'media', '1080p25', true],
  ['media-2', 'MEDIA B · Titles', 'media', '1080p25', true],
  ['remote-1', 'REMOTE · SRT venue', 'srt', '1080p25', false],
  ['browser-1', 'BROWSER · Scoreboard', 'browser', null, true],
];

const nowIso = () => new Date().toISOString();

const state = {
  stateVersion,
  engine: {
    version: '0.5.0-mock',
    startedAt,
    uptimeMs: 0,
    host: 'dev-laptop',
    boundAddress: `127.0.0.1:${port}`,
    journalPath: '/var/lib/remux/journal/session.jsonl',
  },
  session: {
    id: randomUUID(),
    title: 'Rehearsal, 18 December',
    openedAt: startedAt,
    closedAt: null,
    resumed: false,
    dir: 'D:/Remux/sessions/2026-12-18-rehearsal',
    showFile: null,
  },
  scenes: [],
  capabilities: {
    engine: { version: '0.5.0-mock', startedAt, host: 'dev-laptop', boundAddress: `127.0.0.1:${port}`, journalPath: '/var/lib/remux/journal/session.jsonl' },
    // A dev machine without SplitRecordFile: the panel must not draw the split control.
    obs: { recordSplit: false, isoFilter: 'iso_recording_filter' },
    graphics: { port: 8738, pageTemplate: 'http://127.0.0.1:8738/cg/{key}' },
    recording: { segments: true, iso: true },
    destinations: { mediamtxForward: true },
  },
  transitions: [
    { id: 'cut', name: 'Cut', kind: 'Cut', durationMs: 0, family: 'cut', available: true, settings: null },
    { id: 'fade-500', name: 'Fade 500', kind: 'Fade', durationMs: 500, family: 'fade', available: true, settings: null },
    { id: 'fade-1000', name: 'Slow fade', kind: 'Fade', durationMs: 1000, family: 'fade', available: true, settings: null },
    { id: 'wipe-left', name: 'Wipe left', kind: 'Wipe', durationMs: 600, family: 'wipe', available: true, settings: { direction: 'left' } },
    { id: 'move-in', name: 'Move in', kind: 'Move', durationMs: 700, family: 'move', available: true, settings: null },
    // No stinger is installed on this machine, so the panel must not offer it.
    { id: 'stinger-a', name: 'Stinger', kind: 'Stinger', durationMs: 800, family: 'stinger', available: false, settings: null },
  ],
  program: { sceneId: 'CAM 1 · FX6', sceneName: 'CAM 1 · FX6', since: startedAt },
  preview: { sceneId: 'CAM 2 · FX3', sceneName: 'CAM 2 · FX3', since: startedAt },
  transition: { kind: 'fade', durationMs: 500, inProgress: false, tbar: 0, fadeToBlack: false },
  sources: sourceSeed.map(([id, name, kind, format, online], i) => ({
    id,
    name,
    kind,
    format,
    online,
    lastFrameAt: online ? nowIso() : new Date(Date.now() - 42000).toISOString(),
    framesPerSecond: online ? (format === '1080p25' ? 25 : 50) : 0,
    droppedFrames: i === 2 ? 3 : 0,
    visible: true,
    audio: null,
    isoRecording: false,
  })),
  audio: {
    masterDb: -1.5,
    tracks: [],
  },
  graphics: [
    { id: 'g1', key: 'lower-third-1', state: 'off', data: { line1: 'Ananya & Karthik', line2: 'Reception · Hall A' }, updatedAt: nowIso() },
    { id: 'g2', key: 'scoreboard', state: 'off', data: { home: 'Home', away: 'Away', homeScore: 0, awayScore: 0 }, updatedAt: nowIso() },
    { id: 'g3', key: 'corner-bug', state: 'off', data: {}, updatedAt: nowIso() },
    { id: 'g4', key: 'ticker', state: 'off', data: { text: 'Follow the reception on the big screen', speed: 1 }, updatedAt: nowIso() },
  ],
  recording: {
    active: false,
    sessionDir: 'D:/Remux/sessions/2026-12-18-rehearsal/record',
    format: 'mkv → mp4 at close',
    segmentSeconds: 600,
    segments: [],
    iso: [],
    diskFreeBytes: 734_003_200_000,
    estimatedRemainingMinutes: 410,
    lastError: null,
  },
  streaming: {
    active: false,
    destinations: [
      { id: 'd1', name: 'YouTube', protocol: 'rtmp', state: 'idle', bitrateKbps: null, uptimeMs: null, lastError: null },
      { id: 'd2', name: 'Backup · venue', protocol: 'srt', state: 'idle', bitrateKbps: null, uptimeMs: null, lastError: null },
    ],
  },
  processes: [
    { name: 'obs', state: 'running', pid: 4242, restarts: 0, lastHealthAt: nowIso(), lastError: null, healthy: true },
    { name: 'mediamtx', state: 'running', pid: 4243, restarts: 0, lastHealthAt: nowIso(), lastError: null, healthy: true },
    { name: 'casparcg', state: 'running', pid: 4244, restarts: 1, lastHealthAt: nowIso(), lastError: null, healthy: true },
  ],
  health: {
    ok: true,
    degraded: false,
    reasons: [],
    diskFreeBytes: 734_003_200_000,
    journalWritable: true,
    lastOutputGapMs: null,
    checkedAt: nowIso(),
  },
};

// A scene per source, named the way OBS names them. Scene ids and source ids are
// different namespaces in the contract; here they happen to read alike.
state.scenes = state.sources.map((s, i) => ({ id: s.name, name: s.name, index: i }));

state.audio.tracks = state.sources
  .filter((s) => s.kind !== 'browser')
  .map((s, i) => ({ sourceId: s.id, volumeDb: i === 0 ? 0 : -2 - i, muted: false, afv: true, delayMs: 0, peakDb: -100 }));

function journalAdd(entry) {
  journalSeq += 1;
  const e = { seq: journalSeq, at: nowIso(), sessionId: state.session?.id ?? null, actor: null, type: 'state', commandId: null, commandType: null, params: null, outcome: null, stateVersion, detail: null, ...entry };
  journal.push(e);
  if (journal.length > 500) journal.shift();
  broadcast({ type: 'journal', entry: e });
  return e;
}

function clone(v) {
  return JSON.parse(JSON.stringify(v));
}

function diff(a, b, path = '', out = []) {
  if (a === b) return out;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) {
    out.push({ path, value: b });
    return out;
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) {
      out.push({ path, value: b });
      return out;
    }
    for (let i = 0; i < a.length; i += 1) diff(a[i], b[i], path ? `${path}.${i}` : String(i), out);
    return out;
  }
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) diff(a[k], b[k], path ? `${path}.${k}` : k, out);
  return out;
}

// Every mutation ends with flush(): diff against the last broadcast state, bump the
// version once, and send exactly the paths that changed.
let lastBroadcast = null;
function flush() {
  if (!lastBroadcast) {
    lastBroadcast = clone(state);
    return [];
  }
  const changes = diff(lastBroadcast, state).filter((c) => c.path !== 'stateVersion');
  if (changes.length) {
    stateVersion += 1;
    state.stateVersion = stateVersion;
    lastBroadcast = clone(state);
    broadcast({ type: 'delta', stateVersion, changes });
  }
  return changes;
}

function broadcast(msg) {
  const text = JSON.stringify(msg);
  for (const ws of sockets) if (ws.readyState === 1) ws.send(text);
}

function apply(type, params = {}, actor = null) {
  const src = (id) => state.sources.find((s) => s.id === id) || (() => { throw new Error(`No source ${id}`); })();
  const scene = (id) => state.scenes.find((s) => s.id === id) || (() => { throw new Error(`No scene ${id}`); })();
  switch (type) {
    case 'preview.setScene': {
      const s = scene(params.sceneId);
      state.preview = { sceneId: s.id, sceneName: s.name, since: nowIso() };
      return;
    }
    case 'program.setScene': {
      const s = scene(params.sceneId);
      state.program = { sceneId: s.id, sceneName: s.name, since: nowIso() };
      return;
    }
    case 'transition.setPreset': {
      const preset = state.transitions.find((p) => p.id === params.presetId);
      if (!preset) throw Object.assign(new Error(`No preset ${params.presetId}`), { code: 'NOT_FOUND' });
      if (!preset.available) throw Object.assign(new Error(`${preset.name} is not available on this OBS`), { code: 'NOT_READY' });
      state.transition.kind = preset.kind.toLowerCase();
      state.transition.durationMs = preset.durationMs;
      return;
    }
    case 'transition.cut': {
      if (!state.preview.sceneId) throw new Error('Preview is empty');
      state.program = { ...state.preview, since: nowIso() };
      return;
    }
    case 'audio.setMaster': {
      const target = Math.max(-60, Math.min(6, Number(params.volumeDb)));
      const delta = target - state.audio.masterDb;
      for (const t of state.audio.tracks) t.volumeDb = Math.max(-60, Math.min(6, t.volumeDb + delta));
      state.audio.masterDb = target;
      return;
    }
    case 'transition.set':
      state.transition.kind = String(params.kind);
      return;
    case 'transition.setDuration':
      state.transition.durationMs = Math.max(0, Number(params.durationMs));
      return;
    case 'transition.setTbar':
      state.transition.tbar = Math.min(1, Math.max(0, Number(params.position)));
      return;
    case 'transition.fadeToBlack':
      state.transition.fadeToBlack = !!params.enabled;
      return;
    case 'transition.trigger': {
      if (!state.preview.sceneId) throw new Error('Preview is empty');
      if (state.transition.inProgress) throw new Error('A transition is already running');
      const to = state.preview;
      if (state.transition.kind === 'cut' || state.transition.durationMs === 0) {
        state.program = { ...to, since: nowIso() };
        return;
      }
      state.transition.inProgress = true;
      const dur = state.transition.durationMs;
      const started = Date.now();
      const timer = setInterval(() => {
        const p = Math.min(1, (Date.now() - started) / dur);
        state.transition.tbar = p;
        if (p >= 1) {
          clearInterval(timer);
          state.program = { ...to, since: nowIso() };
          state.transition.inProgress = false;
          state.transition.tbar = 0;
        }
        flush();
      }, 80);
      return;
    }
    case 'source.visibility.set': {
      const s = src(params.sourceId);
      s.visible = !!params.visible;
      return;
    }
    case 'source.audio.setVolume': {
      const t = state.audio.tracks.find((x) => x.sourceId === params.sourceId);
      if (!t) throw new Error(`No audio track for ${params.sourceId}`);
      t.volumeDb = Math.max(-60, Math.min(6, Number(params.volumeDb)));
      return;
    }
    case 'source.audio.setMute': {
      const t = state.audio.tracks.find((x) => x.sourceId === params.sourceId);
      if (!t) throw new Error(`No audio track for ${params.sourceId}`);
      t.muted = !!params.muted;
      return;
    }
    case 'source.audio.setAfv': {
      const t = state.audio.tracks.find((x) => x.sourceId === params.sourceId);
      if (!t) throw new Error(`No audio track for ${params.sourceId}`);
      t.afv = !!params.afv;
      return;
    }
    case 'source.audio.setDelay': {
      const t = state.audio.tracks.find((x) => x.sourceId === params.sourceId);
      if (!t) throw new Error(`No audio track for ${params.sourceId}`);
      t.delayMs = Math.round(Number(params.delayMs));
      return;
    }
    case 'graphics.trigger': {
      const g = state.graphics.find((x) => x.key === params.key);
      if (!g) throw new Error(`No graphic ${params.key}`);
      if (params.data) g.data = { ...g.data, ...params.data };
      g.state = 'in';
      g.updatedAt = nowIso();
      return;
    }
    case 'graphics.update': {
      const g = state.graphics.find((x) => x.key === params.key);
      if (!g) throw new Error(`No graphic ${params.key}`);
      g.data = { ...g.data, ...(params.data || {}) };
      g.updatedAt = nowIso();
      return;
    }
    case 'graphics.clear': {
      const g = state.graphics.find((x) => x.key === params.key);
      if (!g) throw new Error(`No graphic ${params.key}`);
      g.state = 'off';
      g.updatedAt = nowIso();
      return;
    }
    case 'graphics.ticker.set': {
      const g = state.graphics.find((x) => x.key === 'ticker');
      if (!g) throw new Error('No ticker graphic');
      g.data = { ...g.data, text: String(params.text), speed: params.speed ?? g.data.speed ?? 1 };
      g.state = params.active ? 'in' : 'off';
      g.updatedAt = nowIso();
      return;
    }
    case 'recording.start': {
      if (state.recording.active) throw new Error('Already recording');
      state.recording.active = true;
      state.recording.lastError = null;
      state.recording.segments.push({ index: state.recording.segments.length + 1, path: `${state.recording.sessionDir}/seg-${String(state.recording.segments.length + 1).padStart(3, '0')}.mkv`, startedAt: nowIso(), endedAt: null, bytes: null, state: 'writing' });
      state.recording.iso = state.sources
        .filter((s) => s.isoRecording)
        .map((s) => ({
          sourceId: s.id,
          active: true,
          path: `${state.recording.sessionDir}/iso/${s.id}.mkv`,
          bytes: 0,
          state: 'starting',
          error: null,
          startedAt: nowIso(),
          lastGrewAt: nowIso(),
        }));
      return;
    }
    case 'recording.split': {
      if (!state.recording.active) throw new Error('Not recording');
      const open = state.recording.segments.find((s) => s.state === 'writing');
      if (open) {
        open.state = 'closed';
        open.endedAt = nowIso();
      }
      state.recording.segments.push({ index: state.recording.segments.length + 1, path: `${state.recording.sessionDir}/seg-${String(state.recording.segments.length + 1).padStart(3, '0')}.mkv`, startedAt: nowIso(), endedAt: null, bytes: null, state: 'writing' });
      return;
    }
    case 'recording.stop': {
      if (!state.recording.active) throw new Error('Not recording');
      state.recording.active = false;
      for (const s of state.recording.segments) {
        if (s.state === 'writing') {
          s.state = 'closed';
          s.endedAt = nowIso();
        }
      }
      return;
    }
    case 'recording.setIso': {
      const s = src(params.sourceId);
      s.isoRecording = !!params.enabled;
      const existing = state.recording.iso.find((i) => i.sourceId === s.id);
      if (existing) existing.active = s.isoRecording;
      else if (s.isoRecording)
        state.recording.iso.push({
          sourceId: s.id,
          active: true,
          path: `${state.recording.sessionDir}/iso/${s.id}.mkv`,
          bytes: 0,
          state: 'starting',
          error: null,
          startedAt: nowIso(),
          lastGrewAt: nowIso(),
        });
      return;
    }
    case 'streaming.start': {
      if (state.streaming.active) throw new Error('Already streaming');
      state.streaming.active = true;
      const ids = Array.isArray(params.destinationIds) ? params.destinationIds : state.streaming.destinations.map((d) => d.id);
      for (const d of state.streaming.destinations) {
        if (ids.includes(d.id)) {
          d.state = 'live';
          d.bitrateKbps = d.protocol === 'rtmp' ? 6000 : 8000;
          d.uptimeMs = 0;
          d.lastError = null;
        }
      }
      return;
    }
    case 'streaming.stop': {
      if (!state.streaming.active) throw new Error('Not streaming');
      state.streaming.active = false;
      for (const d of state.streaming.destinations) {
        d.state = 'idle';
        d.bitrateKbps = null;
        d.uptimeMs = null;
      }
      return;
    }
    case 'session.open': {
      if (state.session && !state.session.closedAt) throw new Error('A session is already open');
      state.session = { id: randomUUID(), title: String(params.title || 'Untitled'), openedAt: nowIso(), closedAt: null, resumed: false, dir: `D:/Remux/sessions/${new Date().toISOString().slice(0, 10)}-${String(params.title || 'session').toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, showFile: params.showFile ?? null };
      state.recording.segments = [];
      state.recording.iso = [];
      return;
    }
    case 'session.close': {
      if (!state.session) throw new Error('No session is open');
      if (state.recording.active) apply('recording.stop', {});
      state.session.closedAt = nowIso();
      return;
    }
    case 'show.save':
      state.session.showFile = String(params.path);
      return;
    case 'show.load':
      state.session.showFile = String(params.path);
      return;
    case 'engine.reconcile':
      return;
    case 'playback.load':
    case 'playback.play':
    case 'playback.pause':
    case 'playback.restart':
      throw new Error('No playback engine is configured in the dev mock');
    default:
      throw Object.assign(new Error(`Unknown command ${type}`), { code: 'UNKNOWN_COMMAND' });
  }
}

function runCommand(msg, actor) {
  const { commandId, type, params = {}, expectedVersion } = msg;
  const commandType = type;
  if (!commandId || !commandType) {
    return { commandId: commandId ?? '', accepted: false, stateVersion, error: { code: 'INVALID_PARAMS', message: 'commandId and type are required' } };
  }
  if (expectedVersion !== undefined && expectedVersion !== stateVersion) {
    journalAdd({ type: 'command', commandId, commandType, params, actor, outcome: 'refused', detail: { reason: 'STALE_VERSION' } });
    return { commandId, accepted: false, stateVersion, error: { code: 'STALE_VERSION', message: `Engine is at ${stateVersion}, command expected ${expectedVersion}` } };
  }
  journalAdd({ type: 'command', commandId, commandType, params, actor });
  try {
    apply(commandType, params, actor);
  } catch (err) {
    const code = err.code ?? 'INVALID_PARAMS';
    journalAdd({ type: 'result', commandId, commandType, outcome: 'failed', detail: { reason: err.message }, actor });
    return { commandId, accepted: false, stateVersion, error: { code, message: err.message } };
  }
  flush();
  const entry = journalAdd({ type: 'result', commandId, commandType, outcome: 'ok', actor });
  return { commandId, accepted: true, stateVersion, journalSeq: entry.seq, appliedAt: nowIso() };
}

const server = createServer((req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${port}`);
  const json = (code, body) => {
    res.writeHead(code, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(body));
  };
  if (req.method === 'OPTIONS') {
    res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'GET, POST' });
    return res.end();
  }
  if (url.pathname === `${BASE}/state`) return json(200, state);
  if (url.pathname === `${BASE}/health`) return json(200, state.health);
  if (url.pathname === `${BASE}/session`) return json(200, state.session);
  if (url.pathname === `${BASE}/journal`) {
    const since = Number(url.searchParams.get('since') ?? 0);
    const limit = Number(url.searchParams.get('limit') ?? 200);
    return json(200, journal.filter((e) => e.seq > since).slice(-limit));
  }
  const snap = url.pathname.match(new RegExp(`^${BASE}/sources/([\\w-]+)/snapshot$`));
  if (snap) {
    const src = state.sources.find((s) => s.id === snap[1]);
    if (!src || !src.online) return json(503, { error: { code: 'PROCESS_UNAVAILABLE', message: 'No frames for this source' } });
    const hue = (src.id.length * 47) % 360;
    const t = (Date.now() / 40) % 640;
    res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' });
    return res.end(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360">
      <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue} 45% 26%)"/><stop offset="1" stop-color="hsl(${(hue + 40) % 360} 40% 10%)"/></linearGradient></defs>
      <rect width="640" height="360" fill="url(#g)"/>
      <circle cx="${t}" cy="180" r="26" fill="hsl(${hue} 80% 62%)" opacity="0.85"/>
      <rect x="0" y="300" width="640" height="60" fill="rgba(0,0,0,0.45)"/>
      <text x="24" y="338" font-family="monospace" font-size="24" fill="#fff">${src.name}</text>
    </svg>`);
  }
  const frame = url.pathname.match(new RegExp(`^${BASE}/frames/(program|preview)$`));
  if (frame) {
    const bus = frame[1] === 'program' ? state.program : state.preview;
    const src = state.sources.find((x) => x.name === bus.sceneName);
    if (!bus.sceneId || !src || !src.online) return json(409, { error: { code: 'CONFLICT', message: 'Nothing on that bus' } });
    const hue = (src.id.length * 47) % 360;
    const t = (Date.now() / 40) % 640;
    res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' });
    return res.end(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360">
      <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue} 45% 26%)"/><stop offset="1" stop-color="hsl(${(hue + 40) % 360} 40% 10%)"/></linearGradient></defs>
      <rect width="640" height="360" fill="url(#g)"/>
      <circle cx="${t}" cy="180" r="26" fill="hsl(${hue} 80% 62%)" opacity="0.85"/>
      <rect x="0" y="300" width="640" height="60" fill="rgba(0,0,0,0.45)"/>
      <text x="24" y="338" font-family="monospace" font-size="24" fill="#fff">${bus.sceneName}</text>
    </svg>`);
  }
  if (url.pathname === `${BASE}/capabilities`) return json(200, state.capabilities);
  if (url.pathname === `${BASE}/transitions`) return json(200, state.transitions);
  if (url.pathname === `${BASE}/shows`) {
    return json(200, [
      { name: 'Wedding A', path: '/shows/wedding-a.json', modifiedAt: '2026-12-14T10:12:00.000Z', bytes: 18_400 },
      { name: 'Corporate keynote', path: '/shows/corporate-keynote.json', modifiedAt: '2026-12-11T16:40:00.000Z', bytes: 21_120 },
    ]);
  }
  const restart = url.pathname.match(new RegExp(`^${BASE}/processes/(\\w+)/restart$`));
  if (restart && req.method === 'POST') {
    const p = state.processes.find((x) => x.name === restart[1]);
    if (!p) return json(404, { error: { code: 'NOT_FOUND', message: 'No such process' } });
    p.state = 'restarting';
    p.restarts += 1;
    flush();
    setTimeout(() => {
      p.state = 'running';
      p.pid = Math.floor(1000 + Math.random() * 4000);
      p.healthy = true;
      p.lastHealthAt = nowIso();
      state.health.lastOutputGapMs = 1200;
      flush();
    }, 1500);
    const entry = journalAdd({ type: 'process', commandType: 'process.restart', params: { name: p.name }, outcome: 'ok' });
    return json(202, { commandId: randomUUID(), accepted: true, stateVersion, journalSeq: entry.seq });
  }
  if (url.pathname === `${BASE}/commands` && req.method === 'POST') {
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      let body;
      try {
        body = JSON.parse(raw || '{}');
      } catch {
        return json(422, { error: { code: 'INVALID_PARAMS', message: 'Body is not JSON' } });
      }
      const result = runCommand(body, body.actor ?? 'script');
      if (result.accepted) return json(200, result);
      const code = result.error.code;
      return json(code === 'STALE_VERSION' ? 409 : code === 'UNKNOWN_COMMAND' || code === 'INVALID_PARAMS' ? 422 : 503, result.error);
    });
    return;
  }
  json(404, { error: { code: 'NOT_FOUND', message: 'No such path' } });
});

const wss = new WebSocketServer({ server, path: `${BASE}/events` });
wss.on('connection', (ws) => {
  sockets.add(ws);
  ws.send(JSON.stringify({ type: 'hello', protocol: 1, engineVersion: state.engine.version, stateVersion }));
  ws.send(JSON.stringify({ type: 'snapshot', stateVersion, state }));
  for (const e of journal.slice(-40)) ws.send(JSON.stringify({ type: 'journal', entry: e }));
  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(String(raw));
    } catch {
      return;
    }
    if (msg.type === 'resync') {
      ws.send(JSON.stringify({ type: 'snapshot', stateVersion, state }));
      return;
    }
    const result = runCommand(msg, msg.actor ?? 'panel');
    ws.send(JSON.stringify({ type: 'commandResult', ...result }));
  });
  ws.on('close', () => sockets.delete(ws));
});

setInterval(() => {
  for (const ws of sockets) if (ws.readyState === 1) ws.send(JSON.stringify({ type: 'ping', at: nowIso() }));
}, 10000);

setInterval(() => {
  state.engine.uptimeMs = Date.now() - t0;
  for (const s of state.sources) {
    if (s.online) {
      s.lastFrameAt = nowIso();
      s.framesPerSecond = s.format === '1080p25' ? 25 : 50;
    }
  }
  if (state.recording.active) {
    const open = state.recording.segments.find((x) => x.state === 'writing');
    if (open) open.bytes = Math.round((Date.now() - Date.parse(open.startedAt)) / 1000) * 3_000_000;
    for (const row of state.recording.iso) {
      if (!row.active) continue;
      row.state = 'writing';
      row.bytes = (row.bytes ?? 0) + 2_400_000;
      row.lastGrewAt = nowIso();
    }
  }
  if (state.streaming.active) {
    for (const d of state.streaming.destinations) if (d.state === 'live') d.uptimeMs = (d.uptimeMs ?? 0) + 1000;
  }
  flush();
}, 1000);

setInterval(() => {
  for (const t of state.audio.tracks) {
    const base = t.muted ? -100 : Math.max(-60, t.volumeDb - 14 + Math.sin(Date.now() / 400 + t.sourceId.length) * 7);
    t.peakDb = Math.round(base * 10) / 10;
  }
  flush();
}, 250);

lastBroadcast = clone(state);

server.listen(port, '127.0.0.1', () => {
  console.log(`Remux engine dev mock on http://127.0.0.1:${port}${BASE}  (ws ${BASE}/events, mode: mock)`);
});
