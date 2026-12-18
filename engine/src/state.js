import { EventEmitter } from 'node:events';
import { diff } from './util.js';

export class StateStore extends EventEmitter {
  constructor(initial) {
    super();
    this.state = initial;
    this.version = initial.stateVersion || 0;
  }

  snapshot() {
    return structuredClone(this.state);
  }

  mutate(fn, meta = {}) {
    const prev = structuredClone(this.state);
    fn(this.state);
    this.state.stateVersion = ++this.version;
    const changes = diff(prev, this.state).filter((c) => c.path !== 'stateVersion');
    if (changes.length) this.emit('delta', { stateVersion: this.version, changes, meta });
    return { stateVersion: this.version, changes };
  }

  replace(next, meta = {}) {
    const prev = structuredClone(this.state);
    this.state = { ...next, stateVersion: ++this.version };
    const changes = diff(prev, this.state).filter((c) => c.path !== 'stateVersion');
    if (changes.length) this.emit('delta', { stateVersion: this.version, changes, meta });
    return { stateVersion: this.version, changes };
  }

  get(pathStr) {
    return pathStr.split('.').reduce((acc, k) => (acc == null ? acc : acc[k]), this.state);
  }
}

export function emptyState(engine) {
  return {
    stateVersion: 0,
    engine,
    session: null,
    program: { sceneId: null, sceneName: null, since: null },
    preview: { sceneId: null, sceneName: null, since: null },
    scenes: [],
    studio: { enabled: false },
    transition: { kind: 'fade', durationMs: 300, inProgress: false, tbar: 0, fadeToBlack: false },
    sources: [],
    audio: { masterDb: 0, tracks: [] },
    graphics: [],
    players: [],
    tally: { valid: false, reason: 'not started', sources: [], updatedAt: null, programScene: null, previewScene: null },
    recording: {
      active: false,
      sessionDir: null,
      format: 'mkv',
      segmentSeconds: 600,
      segments: [],
      iso: [],
      diskFreeBytes: null,
      estimatedRemainingMinutes: null,
      lastError: null,
    },
    streaming: { active: false, destinations: [] },
    processes: [],
    health: {
      ok: true,
      degraded: false,
      reasons: [],
      diskFreeBytes: null,
      journalWritable: true,
      lastOutputGapMs: null,
      checkedAt: new Date().toISOString(),
    },
  };
}
