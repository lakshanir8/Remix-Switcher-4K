import { nowIso } from './util.js';

/**
 * Network tally. The engine reads which sources are actually on program and preview from
 * OBS scene membership and serves that to phones, lights and anything else on the LAN.
 *
 * Tally is state about the live show, so it is never allowed to go quietly stale: when the
 * source of truth is unavailable the engine says so, marks the tally invalid, clears the
 * lamp list and journals it. Consumers see `valid: false` and a reason, and lights go dark
 * rather than holding the last look.
 */
export class TallyManager {
  constructor({ adapter, state, journal, log }) {
    this.adapter = adapter;
    this.state = state;
    this.journal = journal;
    this.log = log;
    this.timer = null;
    this.clients = new Set();
    this.lastBroadcast = null;
    this.inflight = null;
    this.wasValid = false;
  }

  valid() {
    return Boolean(this.state.state.tally?.valid);
  }

  get reason() {
    return this.state.state.tally?.reason ?? 'not started';
  }

  /** Program and preview membership comes from the scene item lists, not from assumptions. */
  async compute() {
    if (!this.adapter?.client?.connected) return { ok: false, reason: 'OBS is not connected' };
    const programScene = this.state.state.program?.sceneName;
    const previewScene = this.state.state.preview?.sceneName;
    const studio = Boolean(this.state.state.studio?.enabled ?? true);
    const sources = this.state.state.sources || [];
    try {
      const programSet = programScene ? await this.enabledSources(programScene) : new Set();
      const previewSet = previewScene && studio ? await this.enabledSources(previewScene) : new Set();
      const rows = sources.map((s) => ({ id: s.id, name: s.name, program: programSet.has(s.name), preview: previewSet.has(s.name) }));
      return { ok: true, sources: rows, programScene, previewScene };
    } catch (err) {
      return { ok: false, reason: 'scene membership could not be read: ' + err.message };
    }
  }

  async enabledSources(sceneName) {
    const res = await this.adapter.client.request('GetSceneItemList', { sceneName });
    return new Set((res.sceneItems || []).filter((i) => i.sceneItemEnabled !== false).map((i) => i.sourceName));
  }

  async refresh() {
    // One compute at a time: the timer and a caller must not interleave and double-log a loss.
    if (this.inflight) return this.inflight;
    this.inflight = this._refresh().finally(() => {
      this.inflight = null;
    });
    return this.inflight;
  }

  async _refresh() {
    const result = await this.compute();
    const wasValid = this.wasValid;
    if (result.ok) {
      this.state.mutate((s) => {
        s.tally = { valid: true, reason: null, sources: result.sources, updatedAt: nowIso(), programScene: result.programScene ?? null, previewScene: result.previewScene ?? null };
      });
      this.wasValid = true;
      if (!wasValid) {
        this.journal.append({ type: 'tally', outcome: 'ok', detail: { event: 'tally.restored', sources: result.sources.filter((r) => r.program || r.preview).map((r) => r.name) } });
      }
    } else {
      this.state.mutate((s) => {
        s.tally = { valid: false, reason: result.reason, sources: [], updatedAt: nowIso(), programScene: null, previewScene: null };
      });
      if (wasValid) {
        this.journal.append({ type: 'tally', outcome: 'failed', detail: { event: 'tally.lost', reason: result.reason } });
      }
      this.wasValid = false;
    }
    this.broadcast();
    return result;
  }

  start() {
    if (this.timer) return;
    this.refresh().catch((e) => this.log?.('warn', 'tally refresh failed', { error: e.message }));
    this.timer = setInterval(() => this.refresh().catch((e) => this.log?.('warn', 'tally refresh failed', { error: e.message })), 1000);
    this.timer.unref?.();
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** A consumer connecting gets the current tally immediately, valid or not. */
  addClient(ws) {
    this.clients.add(ws);
    ws.on('close', () => this.clients.delete(ws));
    ws.on('error', () => this.clients.delete(ws));
    ws.send(JSON.stringify({ type: 'tally', ...this.state.state.tally }));
    return ws;
  }

  broadcast() {
    const payload = JSON.stringify({ type: 'tally', ...this.state.state.tally });
    this.lastBroadcast = payload;
    for (const ws of this.clients) {
      if (ws.readyState === 1) ws.send(payload);
    }
  }
}
