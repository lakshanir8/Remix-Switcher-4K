import os from 'node:os';
import path from 'node:path';
import { loadConfig } from './config.js';
import { Journal } from './journal.js';
import { StateStore, emptyState } from './state.js';
import { SessionManager } from './session.js';
import { Supervisor } from './supervisor.js';
import { ObsClient } from './obs/client.js';
import { ObsAdapter } from './obs/adapter.js';
import { MediaMtxClient } from './mediamtx/client.js';
import { Recorder } from './recorder.js';
import { CommandRunner } from './commands.js';
import { ShowStore } from './show.js';
import { GraphicsServer } from './graphics/server.js';
import { GraphicsManager } from './graphics/manager.js';
import { TallyManager } from './tally.js';
import { StreamingManager } from './streaming.js';
import { createServer } from './api/http.js';
import { attachSockets } from './api/ws.js';
import { ensureDir, log, nowIso } from './util.js';

const VERSION = '0.2.0';

export async function createEngine(overrides = {}) {
  const config = { ...loadConfig(process.argv.slice(2)), ...overrides };
  ensureDir(config.dataDir);
  const startedAt = nowIso();
  const journal = new Journal({ dir: config.dataDir });
  const loaded = journal.load();
  const checkpoint = journal.latestCheckpoint();
  const base = checkpoint?.state ?? emptyState({
    version: VERSION,
    startedAt,
    uptimeMs: 0,
    host: os.hostname(),
    boundAddress: config.bind + ':' + config.port,
    journalPath: journal.file,
  });
  const state = new StateStore(base);
  state.state.engine = { ...state.state.engine, version: VERSION, startedAt, host: os.hostname(), boundAddress: config.bind + ':' + config.port, journalPath: journal.file };

  const session = new SessionManager({ root: config.dataDir, journal, state, segmentSeconds: config.recording.segmentSeconds });
  const resumed = session.resume();

  const obs = new ObsClient({ host: config.obs.host, port: config.obs.port, password: config.obs.password });
  const adapter = new ObsAdapter({ client: obs, state, journal, log, config });
  const mediamtx = new MediaMtxClient({ host: '127.0.0.1', apiPort: config.mediamtx.apiPort });
  const supervisor = new Supervisor({ journal, state, healthIntervalMs: config.obs.healthIntervalMs, log });

  supervisor.register('obs', {
    start: async () => {
      try {
        await obs.connect();
        const v = await obs.request('GetVersion').catch(() => null);
        return { adopted: true, pid: null, version: v };
      } catch (err) {
        if (!config.obs.autostart || !config.obs.exe) throw err;
        const child = supervisor.spawn('obs', config.obs.exe, config.obs.args);
        await new Promise((r) => setTimeout(r, 4000));
        await obs.connect();
        return { adopted: false, child, pid: child.pid };
      }
    },
    probe: async () => {
      if (!obs.connected) return { healthy: false, detail: 'obs-websocket not connected' };
      try {
        await obs.request('GetVersion', {}, 3000);
        return { healthy: true };
      } catch (e) {
        return { healthy: false, detail: e.message };
      }
    },
    stop: async () => obs.close(),
  });

  supervisor.register('mediamtx', {
    optional: !config.mediamtx.exe,
    start: async () => {
      if ((await mediamtx.health()).healthy) return { adopted: true, pid: null };
      if (!config.mediamtx.exe) throw new Error('mediamtx not configured');
      const child = supervisor.spawn('mediamtx', config.mediamtx.exe, [path.join(config.dataDir, 'mediamtx.yml')], { cwd: config.dataDir });
      for (let i = 0; i < 20; i += 1) {
        await new Promise((r) => setTimeout(r, 250));
        if ((await mediamtx.health()).healthy) return { adopted: false, child, pid: child.pid };
      }
      throw new Error('mediamtx did not answer on the control API');
    },
    probe: () => mediamtx.health(),
    stop: async () => {
      supervisor.services.get('mediamtx')?.child?.kill('SIGTERM');
    },
  });

  const graphicsServer = new GraphicsServer({ port: config.graphics?.port ?? 8738, host: '127.0.0.1', log });
  const graphics = new GraphicsManager({ server: graphicsServer, state, journal });
  const show = new ShowStore({ dir: path.join(config.dataDir, 'shows'), adapter, state, journal, graphicsUrl: (k) => graphicsServer.url(k) });
  const recorder = new Recorder({ adapter, state, journal, config, log });
  const streaming = new StreamingManager({ adapter, mediamtx, state, journal, config });
  const tally = new TallyManager({ adapter, state, journal, log });
  const runner = new CommandRunner({ journal, state, session, adapter, recorder, supervisor, config, show, graphics, streaming });
  const engineInfo = () => ({ version: VERSION, startedAt, host: os.hostname(), boundAddress: config.bind + ':' + config.port, journalPath: journal.file });
  const server = createServer({ state, journal, runner, session, supervisor, adapter, config, engineInfo, tally, graphicsPort: () => graphicsServer.port, mediamtxAvailable: Boolean(config.mediamtx.exe) });
  const { events: wss, tally: tallyWss } = attachSockets(server, { state, journal, runner, engineInfo, config, tally });
  let checkpointTimer = null;
  let liveTimer = null;

  async function start() {
    await graphicsServer.start().catch((e) => log('warn', 'graphics server failed', { error: e.message }));
    journal.append({ type: 'state', detail: { event: 'engine.start', version: VERSION, resumedSession: resumed?.id ?? null, journalEntries: loaded.entries, truncatedLines: loaded.truncatedLines } });
    await supervisor.start('obs').catch((e) => log('error', 'obs start failed', { error: e.message }));
    if (config.mediamtx.exe) await supervisor.start('mediamtx').catch((e) => log('warn', 'mediamtx start failed', { error: e.message }));
    if (obs.connected) {
      await adapter.probeCapabilities();
      await adapter.adopt().catch((e) => log('warn', 'adopt failed', { error: e.message }));
    }
    // A session that was open when the engine stopped keeps its recordings: adopt them, remux
    // what is playable, and say so in the journal rather than starting from an empty set.
    if (resumed) {
      const recDir = state.state.recording.sessionDir || path.join(resumed.dir, 'recordings');
      await recorder.recoverSession(recDir).catch((e) => log('warn', 'recording recovery failed', { error: e.message }));
    }
    if (obs.connected) tally.start();
    liveTimer = setInterval(() => {
      if (!obs.connected) return;
      adapter.refresh().catch((e) => log('warn', 'live refresh failed', { error: e.message }));
      adapter.refreshPlayers().catch(() => {});
    }, config.live?.refreshIntervalMs ?? 1000);
    liveTimer.unref?.();
    supervisor.startLoop();
    checkpointTimer = setInterval(() => {
      try {
        journal.checkpoint(state.snapshot());
      } catch (e) {
        log('error', 'checkpoint failed', { error: e.message });
      }
    }, config.journal.checkpointIntervalMs);
    checkpointTimer.unref?.();
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(config.port, config.bind, resolve);
    });
    journal.append({ type: 'state', detail: { event: 'engine.listening', address: config.bind + ':' + config.port } });
    return { config, state, journal, session, supervisor, adapter, recorder, runner, server, wss, tallyWss, show, graphics, graphicsServer, tally };
  }

  async function stop() {
    if (checkpointTimer) clearInterval(checkpointTimer);
    if (liveTimer) clearInterval(liveTimer);
    tally.stop();
    if (state.state.recording.active) {
      await recorder.stop({ reason: 'engine-stop' }).catch(() => {});
    }
    try {
      journal.checkpoint(state.snapshot());
    } catch {
      /* best effort */
    }
    journal.append({ type: 'state', detail: { event: 'engine.stop' } });
    if (state.state.streaming.active) await streaming.stop().catch(() => {});
    wss.close();
    tallyWss.close();
    await graphicsServer.stop().catch(() => {});
    await new Promise((r) => server.close(r));
    await supervisor.stopAll();
  }

  return { config, state, journal, session, supervisor, adapter, recorder, runner, server, wss, tallyWss, start, stop, obs, mediamtx, show, graphics, graphicsServer, streaming, tally };
}

if (import.meta.url === 'file://' + process.argv[1]) {
  const engine = await createEngine();
  const handle = await engine.start();
  log('info', 'engine listening', { address: handle.config.bind + ':' + handle.config.port, dataDir: handle.config.dataDir });
  const shutdown = async (sig) => {
    log('info', 'shutting down', { signal: sig });
    await engine.stop();
    process.exit(0);
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}
