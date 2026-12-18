import { nowIso } from './util.js';

/**
 * One encode, many destinations. OBS publishes once to MediaMTX; MediaMTX forwards the
 * same stream to each destination natively, so a second platform costs bandwidth rather
 * than a second encode.
 */
export class StreamingManager {
  constructor({ adapter, mediamtx, state, journal, config }) {
    this.adapter = adapter;
    this.mediamtx = mediamtx;
    this.state = state;
    this.journal = journal;
    this.config = config;
    this.poll = null;
  }

  get programPath() {
    return this.config.mediamtx.programPath || 'program';
  }

  destinations() {
    return this.config.destinations || [];
  }

  async start(ids) {
    const wanted = this.destinations().filter((d) => !ids || ids.includes(d.id));
    if (!wanted.length) throw Object.assign(new Error('no destinations configured'), { code: 'INVALID_PARAMS' });

    // MediaMTX owns the fan-out; make sure the ingest path exists before OBS pushes to it.
    await this.mediamtx.ensurePath(this.programPath, {});
    const urls = wanted.map((d) => d.url);
    await this.mediamtx.setForward(this.programPath, urls);

    const rtmpPort = this.config.mediamtx.rtmpPort || 1935;
    await this.adapter.client.request('SetStreamServiceSettings', {
      streamServiceType: 'rtmp_custom',
      streamServiceSettings: { server: 'rtmp://127.0.0.1:' + rtmpPort + '/' + this.programPath, key: '' },
    }).catch(() => {});
    await this.adapter.startStream();

    this.state.mutate((s) => {
      s.streaming.active = true;
      s.streaming.destinations = wanted.map((d) => ({
        id: d.id,
        name: d.name,
        protocol: d.protocol || 'rtmp',
        state: 'connecting',
        bitrateKbps: null,
        uptimeMs: 0,
        lastError: null,
        startedAt: nowIso(),
      }));
    });
    this.journal.append({ type: 'streaming', detail: { event: 'started', destinations: wanted.map((d) => d.id), programPath: this.programPath } });
    this.startPolling();
    return { destinations: wanted.map((d) => d.id), programPath: this.programPath };
  }

  startPolling() {
    if (this.poll) return;
    this.poll = setInterval(() => this.refresh().catch(() => {}), 2000);
    this.poll.unref?.();
  }

  /** Destination state is measured: it follows whether the program path is actually ready. */
  async refresh() {
    if (!this.state.state.streaming.active) return;
    let ready = false;
    try {
      ready = await this.mediamtx.pathReady(this.programPath);
    } catch (err) {
      this.state.mutate((s) => {
        for (const d of s.streaming.destinations) {
          d.state = 'reconnecting';
          d.lastError = err.message;
        }
      });
      return;
    }
    this.state.mutate((s) => {
      for (const d of s.streaming.destinations) {
        const next = ready ? 'live' : 'connecting';
        if (d.state !== next) d.state = next;
        if (d.startedAt) d.uptimeMs = Date.now() - Date.parse(d.startedAt);
      }
    });
    // A stream that dropped is not left showing live: reconcile owns the retry and the give-up.
    await this.reconcile();
  }

  /** A dropped stream is retried with backoff, journalled, and never silently left down. */
  async reconcile({ force = false } = {}) {
    if (!this.state.state.streaming.active) return { active: false };
    let live = false;
    try {
      const st = await this.adapter.client.request('GetStreamStatus');
      live = Boolean(st.outputActive);
    } catch {
      live = false;
    }
    if (live) {
      const had = this.failures || 0;
      this.failures = 0;
      this.lastAttemptAt = 0;
      if (had) {
        this.journal.append({ type: 'streaming', outcome: 'ok', detail: { event: 'stream.restored', attempts: had } });
        this.state.mutate((s) => {
          s.streaming.destinations = s.streaming.destinations.map((d) => ({ ...d, state: 'live', lastError: null }));
        });
      }
      return { active: true, live: true, restored: Boolean(had) };
    }
    this.failures = (this.failures || 0) + 1;
    if (this.failures > 6) {
      this.journal.append({ type: 'streaming', outcome: 'failed', detail: { event: 'stream.gaveup', attempts: this.failures } });
      this.state.mutate((s) => {
        s.streaming.active = false;
        s.streaming.destinations = s.streaming.destinations.map((d) => ({ ...d, state: 'failed', lastError: 'stream did not come back after 6 attempts' }));
      });
      return { active: false, gaveUp: true };
    }
    const backoffMs = Math.min(this.maxBackoffMs ?? 30000, 1000 * 2 ** (this.failures - 1));
    if (!force && this.lastAttemptAt && Date.now() - this.lastAttemptAt < backoffMs) {
      return { active: true, live: false, waiting: true, attempt: this.failures, backoffMs };
    }
    this.lastAttemptAt = Date.now();
    this.journal.append({ type: 'streaming', outcome: 'failed', detail: { event: 'stream.dropped', attempt: this.failures, backoffMs } });
    this.state.mutate((s) => {
      s.streaming.destinations = s.streaming.destinations.map((d) => ({ ...d, state: 'reconnecting' }));
    });
    try {
      await this.adapter.startStream();
    } catch (err) {
      this.state.mutate((s) => {
        s.streaming.destinations = s.streaming.destinations.map((d) => ({ ...d, lastError: err.message }));
      });
    }
    return { active: true, live: false, attempt: this.failures };
  }

  async stop() {
    if (this.poll) clearInterval(this.poll);
    this.poll = null;
    try {
      await this.adapter.stopStream();
    } catch {
      /* OBS may already be gone; the forward removal still matters */
    }
    try {
      await this.mediamtx.setForward(this.programPath, []);
    } catch {
      /* nothing to forward to any more */
    }
    this.state.mutate((s) => {
      s.streaming.active = false;
      s.streaming.destinations = s.streaming.destinations.map((d) => ({ ...d, state: 'idle', uptimeMs: d.uptimeMs }));
    });
    this.journal.append({ type: 'streaming', detail: { event: 'stopped' } });
    return { stopped: true };
  }
}
