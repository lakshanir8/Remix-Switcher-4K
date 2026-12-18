import os from 'node:os';
import path from 'node:path';
import { readJson } from './util.js';

const DEFAULTS = {
  dataDir: path.join(os.homedir(), '.remux'),
  bind: '127.0.0.1',
  port: 8737,
  token: null,
  obs: {
    host: '127.0.0.1',
    port: 4455,
    password: '',
    exe: null,
    args: [],
    autostart: false,
    healthIntervalMs: 2000,
    connectTimeoutMs: 5000,
  },
  mediamtx: {
    exe: null,
    configPath: null,
    apiPort: 9997,
    rtmpPort: 1935,
    srtPort: 8890,
    autostart: false,
    programPath: 'program',
  },
  casparcg: { enabled: false, host: '127.0.0.1', port: 5250, exe: null, autostart: false },
  recording: { segmentSeconds: 600, minFreeBytes: 20 * 1024 ** 3, warnFreeBytes: 50 * 1024 ** 3 },
  journal: { checkpointIntervalMs: 30000 },
  destinations: [],
  players: [],
};

function merge(base, over) {
  if (!over || typeof over !== 'object') return base;
  const out = Array.isArray(base) ? over : { ...base };
  for (const [k, v] of Object.entries(over)) {
    out[k] = v && typeof v === 'object' && !Array.isArray(v) ? merge(base?.[k] ?? {}, v) : v;
  }
  return out;
}

export function loadConfig(argv = process.argv.slice(2)) {
  let cfg = structuredClone(DEFAULTS);
  const flags = {};
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const key = a.slice(2);
    const next = argv[i + 1];
    if (next && !next.startsWith('--')) {
      flags[key] = next;
      i += 1;
    } else flags[key] = true;
  }
  if (flags.config) cfg = merge(cfg, readJson(flags.config, {}));
  if (flags['data-dir']) cfg.dataDir = flags['data-dir'];
  if (flags.bind) cfg.bind = flags.bind;
  if (flags.port) cfg.port = Number(flags.port);
  if (flags.token) cfg.token = flags.token;
  if (flags['obs-port']) cfg.obs.port = Number(flags['obs-port']);
  if (flags['obs-password']) cfg.obs.password = flags['obs-password'];
  if (flags['obs-exe']) {
    cfg.obs.exe = flags['obs-exe'];
    cfg.obs.autostart = true;
  }
  if (flags['mediamtx-exe']) {
    cfg.mediamtx.exe = flags['mediamtx-exe'];
    cfg.mediamtx.autostart = true;
  }
  if (flags['mediamtx-api-port']) cfg.mediamtx.apiPort = Number(flags['mediamtx-api-port']);
  if (flags['no-token']) cfg.token = null;
  cfg.loopbackOnly = cfg.bind === '127.0.0.1' || cfg.bind === '::1' || cfg.bind === 'localhost';
  if (!cfg.loopbackOnly && !cfg.token) {
    throw new Error('refusing to bind ' + cfg.bind + ' without --token (D1 in docs/decisions.md)');
  }
  return cfg;
}
