import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { nowIso } from './util.js';
import { findPreset } from './transitions.js';

const TYPES = {
  string: (v) => typeof v === 'string',
  number: (v) => typeof v === 'number' && Number.isFinite(v),
  integer: (v) => Number.isInteger(v),
  boolean: (v) => typeof v === 'boolean',
  object: (v) => v && typeof v === 'object' && !Array.isArray(v),
  array: (v) => Array.isArray(v),
};

export class CommandError extends Error {
  constructor(code, message, details) {
    super(message);
    this.code = code;
    this.details = details;
    this.status = { STALE_VERSION: 409, CONFLICT: 409, UNKNOWN_COMMAND: 422, INVALID_PARAMS: 422, DUPLICATE_COMMAND_MISMATCH: 409, PROCESS_UNAVAILABLE: 503, NOT_READY: 503, JOURNAL_WRITE_FAILED: 503, NOT_FOUND: 404, UNAUTHORIZED: 401 }[code] || 500;
  }
}

const hash = (v) => createHash('sha256').update(JSON.stringify(v ?? null)).digest('hex');

export class CommandRunner {
  constructor({ journal, state, session, adapter, recorder, supervisor, config, show, graphics, streaming, destinations = [] }) {
    this.journal = journal;
    this.state = state;
    this.session = session;
    this.adapter = adapter;
    this.recorder = recorder;
    this.supervisor = supervisor;
    this.config = config;
    this.show = show;
    this.streaming = streaming;
    this.graphics = graphics;
    this.destinations = destinations;
    this.specs = this.buildSpecs();
  }

  buildSpecs() {
    const A = () => this.adapter;
    return {
      'session.open': {
        params: { title: 'string', 'showFile?': 'string' },
        apply: async (p) => this.session.open({ title: p.title, showFile: p.showFile ?? null }),
      },
      'session.close': {
        params: {},
        apply: async () => {
          if (this.state.state.recording.active) await this.recorder.stop({ reason: 'session-close' });
          return this.session.close();
        },
      },
      'show.load': { params: { path: 'string' }, apply: async (p) => this.show.load(p.path) },
      'show.save': { params: { path: 'string' }, apply: async (p) => this.show.save(p.path) },
      'program.setScene': { params: { sceneId: 'string' }, apply: async (p) => { await A().setProgram(p.sceneId); await this.applyAfv(); } },
      'preview.setScene': { params: { sceneId: 'string' }, apply: async (p) => A().setPreview(p.sceneId) },
      'transition.trigger': { params: {}, apply: async () => { await A().triggerTransition(); await this.applyAfv(); } },
      'transition.cut': {
        params: {},
        apply: async () => {
          const out = await A().cut();
          await this.applyAfv();
          return out;
        },
      },
      'transition.setPreset': {
        params: { presetId: 'string' },
        apply: async (p) => {
          const preset = findPreset(p.presetId);
          if (!preset) throw new CommandError('NOT_FOUND', 'unknown preset: ' + p.presetId);
          const list = await A().client.request('GetSceneTransitionList');
          const kinds = (list.transitions || []).map((t) => t.transitionName);
          if (kinds.length && !kinds.includes(preset.kind)) {
            throw new CommandError('NOT_READY', 'OBS has no transition called ' + preset.kind);
          }
          await A().setTransition(preset.kind, preset.durationMs);
          if (preset.settings) {
            await A().client.request('SetCurrentSceneTransitionSettings', { transitionSettings: preset.settings, overlay: false }).catch(() => {});
          }
          return { presetId: preset.id, kind: preset.kind, durationMs: preset.durationMs };
        },
      },
      'transition.set': { params: { kind: 'string' }, apply: async (p) => A().setTransition(p.kind) },
      'transition.setDuration': { params: { durationMs: 'integer' }, apply: async (p) => A().setTransition(this.state.state.transition.kind, p.durationMs) },
      'transition.setTbar': { params: { position: 'number' }, apply: async (p) => A().setTbar(Math.max(0, Math.min(1, p.position))) },
      'transition.fadeToBlack': {
        params: { enabled: 'boolean' },
        apply: async (p) => {
          // Real mechanism: OBS has no fade-to-black request. We fade program to a
          // dedicated black scene and back, remembering where we came from.
          const BLACK = 'REMUX BLACK';
          const scenes = await this.adapter.client.request('GetSceneList');
          const names = (scenes.scenes || []).map((s) => s.sceneName);
          if (!names.includes(BLACK)) {
            await this.adapter.client.request('CreateScene', { sceneName: BLACK }).catch(() => {});
          }
          if (p.enabled) {
            this.state.mutate((s) => {
              s.transition.fadeToBlack = true;
              s.transition._returnTo = s.program.sceneId;
            });
            await this.adapter.setProgram(BLACK);
          } else {
            const back = this.state.state.transition._returnTo || this.state.state.preview.sceneId;
            this.state.mutate((s) => {
              s.transition.fadeToBlack = false;
            });
            if (back && back !== BLACK) await this.adapter.setProgram(back);
          }
        },
      },
      'source.visibility.set': {
        params: { sourceId: 'string', visible: 'boolean' },
        apply: async (p) => {
          const src = this.findSource(p.sourceId);
          await A().setVisibility(this.state.state.program.sceneName, src.name, p.visible);
        },
      },
      'source.audio.setVolume': { params: { sourceId: 'string', volumeDb: 'number' }, apply: async (p) => A().setVolume(this.findSource(p.sourceId).name, p.volumeDb) },
      'source.audio.setMute': { params: { sourceId: 'string', muted: 'boolean' }, apply: async (p) => A().setMute(this.findSource(p.sourceId).name, p.muted) },
      'source.audio.setAfv': {
        params: { sourceId: 'string', afv: 'boolean' },
        apply: async (p) => {
          const src = this.findSource(p.sourceId);
          this.state.mutate((s) => {
            const t = s.sources.find((x) => x.id === src.id);
            if (t) t.audio.afv = p.afv;
          });
          await this.applyAfv();
        },
      },
      'source.audio.setDelay': { params: { sourceId: 'string', delayMs: 'integer' }, apply: async (p) => A().setSyncOffset(this.findSource(p.sourceId).name, p.delayMs) },
      'audio.setMaster': {
        params: { volumeDb: 'number' },
        apply: async (p) => A().setMaster(p.volumeDb),
      },
      'graphics.trigger': { params: { key: 'string', 'data?': 'object' }, apply: async (p) => this.graphics.trigger(p.key, p.data || {}) },
      'graphics.update': { params: { key: 'string', data: 'object' }, apply: async (p) => this.graphics.update(p.key, p.data) },
      'graphics.clear': { params: { key: 'string' }, apply: async (p) => this.graphics.clear(p.key) },
      'graphics.ticker.set': { params: { text: 'string', 'speed?': 'number', active: 'boolean' }, apply: async (p) => this.graphics.setTicker({ text: p.text, speed: p.speed, active: p.active }) },
      'playback.load': {
        params: { playerId: 'string', path: 'string' },
        apply: async (p) => {
          const player = this.findPlayer(p.playerId);
          if (!fs.existsSync(p.path)) throw new CommandError('INVALID_PARAMS', 'clip not found: ' + p.path);
          const stat = fs.statSync(p.path);
          if (!stat.isFile()) throw new CommandError('INVALID_PARAMS', 'not a file: ' + p.path);
          await this.adapter.setMediaFile(player.sourceName, p.path);
          this.state.mutate((s) => {
            const row = s.players.find((x) => x.id === player.id);
            if (row) {
              row.path = p.path;
              row.durationMs = row.durationMs || 0;
            }
          });
          this.journal.append({ type: 'action', detail: { event: 'playback.loaded', playerId: player.id, sourceName: player.sourceName, path: p.path, bytes: stat.size } });
          return this.playerState(player.id);
        },
      },
      'playback.play': { params: { playerId: 'string' }, apply: async (p) => this.transport(p.playerId, 'play') },
      'playback.pause': { params: { playerId: 'string' }, apply: async (p) => this.transport(p.playerId, 'pause') },
      'playback.restart': { params: { playerId: 'string' }, apply: async (p) => this.transport(p.playerId, 'restart') },
      'recording.start': {
        params: { 'isoSourceIds?': 'array' },
        apply: async (p) => {
          if (!this.state.state.session) throw new CommandError('CONFLICT', 'open a session before recording');
          const dir = this.state.state.recording.sessionDir || this.state.state.session.dir + '/recordings';
          await this.recorder.start({ dir, segmentSeconds: this.state.state.recording.segmentSeconds, isoSourceIds: p.isoSourceIds ?? [] });
        },
      },
      'recording.stop': { params: {}, apply: async () => this.recorder.stop({ reason: 'operator' }) },
      'recording.split': { params: {}, apply: async () => this.recorder.split() },
      'recording.setIso': {
        params: { sourceId: 'string', enabled: 'boolean' },
        apply: async (p) => (p.enabled ? this.recorder.startIso(p.sourceId) : this.recorder.stopIso(p.sourceId)),
      },
      'streaming.start': {
        params: { 'destinationIds?': 'array' },
        apply: async (p) => this.streaming.start(p.destinationIds),
      },
      'streaming.stop': { params: {}, apply: async () => this.streaming.stop() },
      'engine.reconcile': { params: {}, apply: async () => { await this.adapter.adopt(); } },
    };
  }

  findPlayer(idOrName) {
    const players = this.state.state.players || [];
    const player = players.find((p) => p.id === idOrName || p.sourceName === idOrName || p.name === idOrName);
    if (!player) throw new CommandError('NOT_FOUND', 'unknown player: ' + idOrName);
    return player;
  }

  playerState(playerId) {
    const row = (this.state.state.players || []).find((p) => p.id === playerId);
    if (!row) throw new CommandError('NOT_FOUND', 'unknown player: ' + playerId);
    return { playerId: row.id, sourceName: row.sourceName, state: row.state, positionMs: row.positionMs, durationMs: row.durationMs, path: row.path };
  }

  async transport(playerId, action) {
    const player = this.findPlayer(playerId);
    if (!player.sourceName) throw new CommandError('NOT_READY', 'player has no OBS source: ' + playerId);
    await this.adapter.mediaAction(player.sourceName, action);
    this.journal.append({ type: 'action', detail: { event: 'playback.' + action, playerId: player.id, sourceName: player.sourceName } });
    return this.playerState(player.id);
  }

  findSource(idOrName) {
    const src = this.state.state.sources.find((s) => s.id === idOrName || s.name === idOrName);
    if (!src) throw new CommandError('NOT_FOUND', 'unknown source: ' + idOrName);
    return src;
  }

  validate(type, params = {}) {
    const spec = this.specs[type];
    if (!spec) throw new CommandError('UNKNOWN_COMMAND', 'unknown command type: ' + type);
    const allowed = new Map();
    for (const [key, kind] of Object.entries(spec.params)) {
      const optional = key.endsWith('?');
      allowed.set(optional ? key.slice(0, -1) : key, { kind, optional });
    }
    for (const key of Object.keys(params)) {
      if (!allowed.has(key)) {
        throw new CommandError('INVALID_PARAMS', 'unexpected param for ' + type + ': ' + key, { allowed: [...allowed.keys()] });
      }
    }
    for (const [name, meta] of allowed) {
      const value = params[name];
      if (value === undefined) {
        if (meta.optional) continue;
        throw new CommandError('INVALID_PARAMS', 'missing param for ' + type + ': ' + name);
      }
      if (!TYPES[meta.kind](value)) {
        throw new CommandError('INVALID_PARAMS', 'param ' + name + ' of ' + type + ' must be ' + meta.kind);
      }
    }
    return spec;
  }

  async run(cmd) {
    if (!cmd || typeof cmd !== 'object') throw new CommandError('INVALID_PARAMS', 'command must be an object');
    if (typeof cmd.commandId !== 'string' || !cmd.commandId) throw new CommandError('INVALID_PARAMS', 'commandId is required');
    const type = cmd.type;
    const params = cmd.params ?? {};
    const spec = this.validate(type, params);

    const prior = this.journal.commandResults.get(cmd.commandId);
    if (prior) {
      if (prior.detail && prior.detail.paramsHash && prior.detail.paramsHash !== hash({ type, params })) {
        throw new CommandError('DUPLICATE_COMMAND_MISMATCH', 'commandId reused with a different body');
      }
      return { commandId: cmd.commandId, accepted: true, replayed: true, stateVersion: prior.stateVersion ?? this.state.version, journalSeq: prior.seq, appliedAt: prior.at };
    }

    if (!this.journal.writable) throw new CommandError('JOURNAL_WRITE_FAILED', 'journal is not writable, refusing new commands');

    const intent = this.journal.append({
      type: 'command',
      sessionId: this.state.state.session?.id ?? null,
      actor: cmd.actor ?? null,
      commandId: cmd.commandId,
      commandType: type,
      params,
      stateVersion: this.state.version,
      detail: { paramsHash: hash({ type, params }) },
    });

    if (typeof cmd.expectedVersion === 'number' && cmd.expectedVersion !== this.state.version) {
      this.journal.append({ type: 'result', commandId: cmd.commandId, commandType: type, outcome: 'refused', stateVersion: this.state.version, detail: { reason: 'STALE_VERSION', expected: cmd.expectedVersion } });
      throw new CommandError('STALE_VERSION', 'state moved on: expected ' + cmd.expectedVersion + ', at ' + this.state.version);
    }

    try {
      const out = await spec.apply(params);
      const result = { commandId: cmd.commandId, accepted: true, replayed: false, stateVersion: this.state.version, appliedAt: nowIso(), details: out ?? undefined };
      const entry = this.journal.append({ type: 'result', commandId: cmd.commandId, commandType: type, outcome: 'ok', stateVersion: this.state.version, detail: { paramsHash: hash({ type, params }), journalSeq: intent.seq } });
      return { ...result, journalSeq: entry.seq };
    } catch (err) {
      this.journal.append({ type: 'result', commandId: cmd.commandId, commandType: type, outcome: 'failed', stateVersion: this.state.version, detail: { paramsHash: hash({ type, params }), reason: err.code || err.message } });
      if (err instanceof CommandError) throw err;
      const known = ['NOT_FOUND', 'INVALID_PARAMS', 'CONFLICT', 'NOT_READY', 'PROCESS_UNAVAILABLE'];
      throw new CommandError(known.includes(err.code) ? err.code : 'NOT_READY', err.message);
    }
  }

  /** Audio follows video: a source is audible only while it is on program. */
  async applyAfv() {
    const program = this.state.state.program.sceneId;
    for (const src of this.state.state.sources) {
      if (!src.audio.afv) continue;
      const onProgram = src.id === program || src.name === program;
      try {
        await this.adapter.setMute(src.name, !onProgram);
      } catch {
        /* a mute that fails is not worth failing the take for */
      }
    }
  }
}
