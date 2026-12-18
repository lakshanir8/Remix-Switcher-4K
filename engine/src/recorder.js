import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { diskFreeBytes, nowIso, log as logLine } from './util.js';

const VIDEO_EXT = /\.(mkv|mp4|flv|mov|ts)$/i;

export class Recorder {
  constructor({ adapter, state, journal, config, log = logLine }) {
    this.adapter = adapter;
    this.state = state;
    this.journal = journal;
    this.config = config;
    this.log = log;
    this.dir = null;
    this.tracking = null;
    this.diskTimer = null;
    this.known = new Map();
    this.lastBytes = 0;
    this.lastBytesAt = 0;
    this.sacrificed = false;
  }

  async start({ dir, segmentSeconds, isoSourceIds = [] }) {
    this.dir = dir;
    fs.mkdirSync(dir, { recursive: true });
    const segs = segmentSeconds || this.config.recording.segmentSeconds;
    await this.adapter.startRecord(dir, { segmentSeconds: segs });
    this.state.mutate((s) => {
      s.recording.segmentSeconds = segs;
      s.recording.sessionDir = dir;
      s.recording.segments = [];
    });
    this.journal.append({ type: 'recording', detail: { event: 'started', dir, segmentSeconds: segs } });
    for (const sourceId of isoSourceIds) {
      await this.startIso(sourceId).catch(() => {});
    }
    this.startTracking();
    this.startDiskGuard();
  }

  /** ISO: a per-source recorder filter, confirmed by watching its file actually grow. */
  async startIso(sourceId) {
    const src = this.state.state.sources.find((x) => x.id === sourceId || x.name === sourceId);
    if (!src) throw Object.assign(new Error('unknown source: ' + sourceId), { code: 'NOT_FOUND' });
    const file = path.join(this.dir || '.', 'iso-' + src.name.replace(/\W+/g, '-') + '.mkv');
    try {
      await this.adapter.setIso(src.name, true, this.dir);
    } catch (err) {
      this.journal.append({ type: 'recording', outcome: 'failed', detail: { event: 'iso.failed', source: src.name, reason: err.message } });
      this.state.mutate((s) => {
        s.recording.lastError = err.message;
        if (!s.recording.iso.find((i) => i.sourceId === src.id)) {
          s.recording.iso.push({ sourceId: src.id, active: false, path: file, bytes: null, state: 'failed', error: err.message, startedAt: new Date().toISOString(), lastGrewAt: null });
        }
      });
      throw err;
    }
    this.state.mutate((s) => {
      const row = s.recording.iso.find((i) => i.sourceId === src.id);
      const next = { sourceId: src.id, active: true, path: file, bytes: null, state: 'starting', error: null, startedAt: new Date().toISOString(), lastGrewAt: null };
      if (row) Object.assign(row, next);
      else s.recording.iso.push(next);
    });
    this.journal.append({ type: 'recording', detail: { event: 'iso.started', source: src.name, path: file } });
    return { sourceId: src.id, path: file, active: true };
  }

  async stopIso(sourceId) {
    const src = this.state.state.sources.find((x) => x.id === sourceId || x.name === sourceId);
    if (!src) throw Object.assign(new Error('unknown source: ' + sourceId), { code: 'NOT_FOUND' });
    await this.adapter.setIso(src.name, false, this.dir);
    this.state.mutate((s) => {
      const row = s.recording.iso.find((i) => i.sourceId === src.id);
      if (row) {
        row.active = false;
        row.state = 'closed';
      }
    });
    this.journal.append({ type: 'recording', detail: { event: 'iso.stopped', source: src.name } });
    return { sourceId: src.id, active: false };
  }

  /** A filter that is set but writes nothing is not a recording; say so. */
  checkIso() {
    const rows = this.state.state.recording.iso;
    if (!rows.length) return;
    this.state.mutate((s) => {
      for (const row of s.recording.iso) {
        if (!row.active || !row.path) continue;
        try {
          const st = fs.statSync(row.path);
          const grew = row.bytes != null && st.size > row.bytes;
          row.bytes = st.size;
          row.state = st.size > 0 ? 'writing' : 'starting';
          if (st.size === 0 && row.startedAt && Date.now() - Date.parse(row.startedAt) > 10000) row.state = 'stalled';
          if (grew) row.lastGrewAt = new Date().toISOString();
        } catch {
          row.bytes = row.bytes ?? 0;
          if (row.state === 'writing') row.state = 'stalled';
        }
      }
    });
  }

  /** NOT WIRED: see docs/pending.md. After a crash or restart: adopt what is on disk, mark it recovered, remux what is playable. */
  async recoverSession(sessionDir) {
    if (!sessionDir || !fs.existsSync(sessionDir)) return { recovered: 0 };
    const files = fs.readdirSync(sessionDir).filter((f) => VIDEO_EXT.test(f) && f.endsWith('.mkv')).sort();
    let recovered = 0;
    for (const f of files) {
      const full = path.join(sessionDir, f);
      const mp4 = full.replace(/\.mkv$/i, '.mp4');
      const st = fs.statSync(full);
      const entry = { index: recovered, path: full, startedAt: st.birthtime.toISOString(), endedAt: st.mtime.toISOString(), bytes: st.size, state: 'recovered' };
      this.known.set(f, entry);
      if (!fs.existsSync(mp4)) {
        await this.remux(full).catch(() => {});
      } else {
        entry.state = 'remuxed';
        entry.remuxedPath = mp4;
      }
      recovered += 1;
    }
    if (recovered) {
      this.state.mutate((s) => {
        s.recording.segments = [...s.recording.segments, ...[...this.known.values()].filter((x) => x.state === 'recovered' || x.state === 'remuxed')];
        s.recording.sessionDir = sessionDir;
      });
      this.journal.append({ type: 'recovery', detail: { event: 'recording.recovered', sessionDir, segments: recovered } });
    }
    return { recovered };
  }

  startTracking() {
    if (this.tracking) return;
    this.tracking = setInterval(() => this.scan().catch((e) => this.log('error', 'segment scan failed', { error: e.message })), 2000);
    this.tracking.unref?.();
  }

  async scan() {
    if (!this.dir || !fs.existsSync(this.dir)) return;
    const files = fs.readdirSync(this.dir).filter((f) => VIDEO_EXT.test(f)).sort();
    const segments = [];
    let index = 0;
    for (const f of files) {
      const full = path.join(this.dir, f);
      const st = fs.statSync(full);
      const prior = this.known.get(f);
      const entry = {
        index: index++,
        path: full,
        startedAt: prior?.startedAt ?? st.birthtime.toISOString(),
        endedAt: null,
        bytes: st.size,
        state: prior?.state === 'remuxed' ? 'remuxed' : 'writing',
      };
      this.known.set(f, entry);
      segments.push(entry);
    }
    const total = segments.reduce((a, s) => a + (s.bytes || 0), 0);
    const now = Date.now();
    let bytesPerMinute = null;
    if (this.lastBytesAt && total > this.lastBytes) {
      const dtMin = (now - this.lastBytesAt) / 60000;
      if (dtMin > 0.2) bytesPerMinute = (total - this.lastBytes) / dtMin;
    }
    this.lastBytes = total;
    this.lastBytesAt = now;
    this.checkIso();
    const free = diskFreeBytes(this.dir);
    this.state.mutate((s) => {
      s.recording.segments = segments;
      s.recording.diskFreeBytes = free;
      s.recording.estimatedRemainingMinutes = free && bytesPerMinute ? Math.round(free / bytesPerMinute) : null;
    });
  }

  startDiskGuard() {
    if (this.diskTimer) return;
    this.diskTimer = setInterval(() => this.guard().catch((e) => this.log('error', 'disk guard failed', { error: e.message })), 5000);
    this.diskTimer.unref?.();
  }

  async guard() {
    if (!this.dir) return;
    const free = diskFreeBytes(this.dir);
    const { warnFreeBytes, minFreeBytes } = this.config.recording;
    this.state.mutate((s) => {
      s.health.diskFreeBytes = free;
      s.recording.diskFreeBytes = free;
      const reason = free != null && free < warnFreeBytes ? 'disk: ' + (free / 1024 ** 3).toFixed(1) + ' GB free' : null;
      s.health.reasons = s.health.reasons.filter((r) => !r.startsWith('disk:'));
      if (reason) s.health.reasons.push(reason);
      s.health.degraded = s.health.reasons.length > 0;
    });
    if (free != null && free < warnFreeBytes && free >= minFreeBytes) {
      this.journal.append({ type: 'health', detail: { event: 'disk.warning', freeBytes: free } });
    }
    if (free != null && free < minFreeBytes && !this.sacrificed) {
      this.sacrificed = true;
      this.journal.append({ type: 'recording', outcome: 'failed', detail: { event: 'disk.sacrifice', freeBytes: free, order: ['iso', 'program'] } });
      for (const src of this.state.state.sources.filter((s) => s.isoRecording)) {
        try {
          await this.adapter.setIso(src.name, false, this.dir);
          this.journal.append({ type: 'recording', detail: { event: 'iso.stopped.diskfull', source: src.name } });
        } catch {
          /* program is the one that matters */
        }
      }
      const stillLow = diskFreeBytes(this.dir);
      if (stillLow != null && stillLow < minFreeBytes && this.state.state.recording.active) {
        await this.stop({ reason: 'disk-full' });
      }
    }
  }

  async split() {
    await this.adapter.splitRecord();
    this.journal.append({ type: 'recording', detail: { event: 'split', at: nowIso() } });
  }

  async stop({ reason = 'operator' } = {}) {
    if (this.tracking) clearInterval(this.tracking);
    if (this.diskTimer) clearInterval(this.diskTimer);
    this.tracking = null;
    this.diskTimer = null;
    try {
      if (this.state.state.recording.active) await this.adapter.stopRecord();
    } catch (err) {
      this.journal.append({ type: 'recording', outcome: 'failed', detail: { event: 'stop.failed', reason: err.message } });
    }
    await this.scan().catch(() => {});
    this.state.mutate((s) => {
      s.recording.active = false;
      s.recording.segments = s.recording.segments.map((seg) => ({ ...seg, endedAt: seg.endedAt ?? nowIso(), state: seg.state === 'writing' ? 'closed' : seg.state }));
    });
    this.journal.append({ type: 'recording', detail: { event: 'stopped', reason, segments: this.state.state.recording.segments.length } });
    for (const seg of this.state.state.recording.segments) {
      if (seg.state === 'closed' && seg.path.endsWith('.mkv')) await this.remux(seg.path).catch(() => {});
    }
  }

  remux(file) {
    const out = file.replace(/\.mkv$/i, '.mp4');
    return new Promise((resolve, reject) => {
      const child = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', file, '-c', 'copy', '-movflags', '+faststart', out]);
      let err = '';
      child.stderr.on('data', (d) => {
        err += String(d);
      });
      child.on('exit', async (code) => {
        if (code !== 0) {
          this.journal.append({ type: 'recording', outcome: 'failed', detail: { event: 'remux.failed', file, reason: err.slice(0, 300) } });
          reject(new Error('remux failed: ' + err.slice(0, 200)));
          return;
        }
        const duration = await this.probeDuration(out);
        if (!duration) {
          this.journal.append({ type: 'recording', outcome: 'failed', detail: { event: 'remux.unverified', file: out } });
          reject(new Error('remux produced an unreadable file'));
          return;
        }
        this.state.mutate((s) => {
          const seg = s.recording.segments.find((x) => x.path === file);
          if (seg) {
            seg.state = 'remuxed';
            seg.remuxedPath = out;
          }
        });
        this.journal.append({ type: 'recording', detail: { event: 'remuxed', file: out, durationSeconds: duration } });
        resolve({ path: out, duration });
      });
    });
  }

  probeDuration(file) {
    return new Promise((resolve) => {
      const child = spawn('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', file]);
      let out = '';
      child.stdout.on('data', (d) => {
        out += String(d);
      });
      child.on('exit', () => resolve(Number(out.trim()) || null));
    });
  }
}
