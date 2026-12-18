import { EventEmitter } from 'node:events';
import { spawn } from 'node:child_process';
import { nowIso, log as logLine } from './util.js';

const BACKOFF_MS = [1000, 2000, 4000, 8000, 15000, 30000];

export class Supervisor extends EventEmitter {
  constructor({ journal, state, healthIntervalMs = 2000, log = logLine }) {
    super();
    this.journal = journal;
    this.state = state;
    this.healthIntervalMs = healthIntervalMs;
    this.log = log;
    this.services = new Map();
    this.timer = null;
    this.busy = new Set();
    this.outputGapStart = null;
  }

  register(name, spec) {
    this.services.set(name, {
      name,
      start: spec.start,
      probe: spec.probe,
      stop: spec.stop,
      optional: Boolean(spec.optional),
      state: 'stopped',
      pid: null,
      child: null,
      attempts: 0,
      restarts: 0,
      lastHealthAt: null,
      lastError: null,
      healthy: false,
    });
    this.publish();
  }

  publish() {
    const rows = [...this.services.values()].map((s) => ({
      name: s.name,
      state: s.state,
      pid: s.pid,
      restarts: s.restarts,
      lastHealthAt: s.lastHealthAt,
      lastError: s.lastError,
      healthy: s.healthy,
    }));
    if (JSON.stringify(rows) !== JSON.stringify(this.state.state.processes)) {
      this.state.mutate((st) => {
        st.processes = rows;
      });
    }
  }

  async start(name) {
    const svc = this.services.get(name);
    if (!svc || this.busy.has(name)) return;
    this.busy.add(name);
    try {
      svc.state = svc.attempts === 0 ? 'starting' : 'restarting';
      this.publish();
      const res = await svc.start();
      if (res && res.adopted) {
        svc.state = 'adopted';
        svc.pid = res.pid ?? null;
        this.journal.append({ type: 'process', detail: { event: 'adopted', name } });
      } else {
        svc.state = 'running';
        svc.pid = res && res.pid ? res.pid : null;
        svc.child = res && res.child ? res.child : svc.child;
        this.journal.append({ type: 'process', detail: { event: 'started', name, pid: svc.pid } });
      }
      svc.lastError = null;
      const probe = await svc.probe().catch((e) => ({ healthy: false, detail: e.message }));
      svc.healthy = Boolean(probe && probe.healthy);
      svc.lastHealthAt = nowIso();
      if (svc.healthy) {
        svc.attempts = 0;
        if (this.outputGapStart && name === 'obs') {
          const gap = Date.now() - this.outputGapStart;
          this.outputGapStart = null;
          this.state.mutate((st) => {
            st.health.lastOutputGapMs = gap;
          });
          this.journal.append({ type: 'health', detail: { event: 'output.restored', gapMs: gap } });
        }
      }
      this.publish();
      return svc.state;
    } catch (err) {
      svc.lastError = err.message;
      svc.healthy = false;
      svc.attempts += 1;
      svc.restarts += 1;
      this.journal.append({ type: 'process', outcome: 'failed', detail: { event: 'start.failed', name, attempt: svc.attempts, reason: err.message } });
      if (svc.attempts >= BACKOFF_MS.length) {
        svc.state = 'failed';
        this.state.mutate((st) => {
          st.health.degraded = true;
          const reason = `${name}: failed after ${svc.attempts} attempts`;
          if (!st.health.reasons.includes(reason)) st.health.reasons.push(reason);
        });
      } else {
        svc.state = 'restarting';
        const delay = BACKOFF_MS[Math.min(svc.attempts - 1, BACKOFF_MS.length - 1)];
        setTimeout(() => {
          this.start(name).catch(() => {});
        }, delay);
      }
      this.publish();
      throw err;
    } finally {
      this.busy.delete(name);
    }
  }

  async tick() {
    for (const svc of this.services.values()) {
      if (this.busy.has(svc.name)) continue;
      if (svc.state === 'stopped' && svc.optional) continue;
      const probe = await svc.probe().catch((e) => ({ healthy: false, detail: e.message }));
      svc.lastHealthAt = nowIso();
      const wasHealthy = svc.healthy;
      svc.healthy = Boolean(probe && probe.healthy);
      if (!svc.healthy) {
        svc.lastError = probe && probe.detail ? probe.detail : 'probe failed';
        if (svc.name === 'obs' && !this.outputGapStart) this.outputGapStart = Date.now();
        if (wasHealthy) {
          this.journal.append({ type: 'process', outcome: 'failed', detail: { event: 'health.lost', name: svc.name, reason: svc.lastError } });
        }
        this.publish();
        await this.start(svc.name).catch(() => {});
      }
      this.publish();
    }
  }

  startLoop() {
    this.timer = setInterval(() => {
      this.tick().catch((e) => this.log('error', 'supervisor tick failed', { error: e.message }));
    }, this.healthIntervalMs);
    this.timer.unref?.();
  }

  async stopAll() {
    if (this.timer) clearInterval(this.timer);
    for (const svc of this.services.values()) {
      try {
        await svc.stop?.();
      } catch {
        /* best effort */
      }
      svc.state = 'stopped';
    }
    this.publish();
  }

  spawn(name, cmd, args, opts = {}) {
    const svc = this.services.get(name);
    const child = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], ...opts });
    if (svc) svc.child = child;
    child.stdout?.on('data', (d) => this.log('info', `${name}: ${String(d).trim().slice(0, 400)}`));
    child.stderr?.on('data', (d) => this.log('warn', `${name}: ${String(d).trim().slice(0, 400)}`));
    child.on('exit', (code, signal) => {
      const ref = this.services.get(name);
      if (ref && ref.child === child) {
        ref.child = null;
        ref.healthy = false;
        if (ref.state !== 'stopping' && ref.state !== 'stopped') {
          ref.state = 'restarting';
          this.journal.append({ type: 'process', outcome: 'failed', detail: { event: 'exited', name, code, signal } });
          this.publish();
        }
      }
    });
    return child;
  }
}
