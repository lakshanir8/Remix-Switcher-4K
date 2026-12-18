import fs from 'node:fs';
import path from 'node:path';
import { nowIso } from '../util.js';

const KIND_MAP = [
  [/decklink/i, 'decklink'],
  [/ndi/i, 'ndi'],
  [/browser/i, 'browser'],
  [/ffmpeg_source|vlc_source|media/i, 'media'],
  [/image_source/i, 'image'],
  [/color_source/i, 'colour'],
  [/v4l2|dshow_input|av_capture/i, 'hdmi'],
];
const kindOf = (inputKind = '') => (KIND_MAP.find(([re]) => re.test(inputKind)) || [null, 'other'])[1];

export class ObsAdapter {
  constructor({ client, state, journal, log, config }) {
    this.client = client;
    this.config = config || { players: [] };
    this.state = state;
    this.journal = journal;
    this.log = log;
    this.capabilities = { recordSplit: null, isoFilter: null };
  }

  async probeCapabilities() {
    try {
      const v = await this.client.request('GetVersion');
      const available = v.availableRequests || [];
      this.capabilities.recordSplit = available.includes('SplitRecordFile');
      const filters = await this.client.request('GetSourceFilterKindList').catch(() => ({ sourceFilterKinds: [] }));
      const kinds = filters.sourceFilterKinds || [];
      this.capabilities.isoFilter = kinds.find((k) => /source_record/i.test(k)) || null;
      return { ...this.capabilities, obsVersion: v.obsVersion, obsWebSocketVersion: v.obsWebSocketVersion };
    } catch (err) {
      return { ...this.capabilities, error: err.message };
    }
  }

  async adopt() {
    const scenes = await this.client.request('GetSceneList');
    const studio = await this.client.request('GetStudioModeEnabled').catch(() => ({ studioModeEnabled: false }));
    const inputs = await this.client.request('GetInputList');
    const rec = await this.client.request('GetRecordStatus').catch(() => ({ outputActive: false }));
    const str = await this.client.request('GetStreamStatus').catch(() => ({ outputActive: false }));
    const transition = await this.client.request('GetCurrentSceneTransition').catch(() => null);

    const sourceRows = [];
    for (const input of inputs.inputs || []) {
      const audio = await this.readAudio(input.inputName);
      const active = await this.client.request('GetSourceActive', { sourceName: input.inputName }).catch(() => null);
      const live = Boolean(active && (active.videoActive || active.videoShowing));
      sourceRows.push({
        id: input.inputName,
        name: input.inputName,
        kind: kindOf(input.inputKind),
        format: null,
        online: live,
        lastFrameAt: live ? nowIso() : null,
        framesPerSecond: null,
        droppedFrames: null,
        visible: true,
        audio,
        isoRecording: false,
      });
    }

    const playerRows = this.playerRowsFor(sourceRows);
    this.state.mutate((s) => {
      s.program = { sceneId: scenes.currentProgramSceneName ?? null, sceneName: scenes.currentProgramSceneName ?? null, since: s.program.since ?? nowIso() };
      s.preview = { sceneId: scenes.currentPreviewSceneName ?? null, sceneName: scenes.currentPreviewSceneName ?? null, since: nowIso() };
      s.sources = sourceRows;
      s.scenes = (scenes.scenes || []).map((sc) => ({ id: sc.sceneName, name: sc.sceneName, index: sc.sceneIndex }));
      s.audio.tracks = sourceRows.map((r) => ({ ...r.audio, sourceId: r.id }));
      s.players = playerRows;
      if (transition && transition.transitionName) {
        s.transition.kind = transition.transitionName;
        s.transition.durationMs = transition.transitionDuration ?? s.transition.durationMs;
      }
      s.studio = { enabled: Boolean(studio.studioModeEnabled) };
      s.recording.active = Boolean(rec.outputActive);
      s.streaming.active = Boolean(str.outputActive);
    });
    this.journal.append({
      type: 'state',
      detail: { event: 'obs.adopted', scenes: (scenes.scenes || []).length, inputs: sourceRows.length, studioMode: Boolean(studio.studioModeEnabled), program: scenes.currentProgramSceneName ?? null },
    });
    for (const row of playerRows) await this.refreshPlayer(row.sourceName);
    return { scenes: scenes.scenes || [], studioMode: Boolean(studio.studioModeEnabled) };
  }

  /** The clip players are OBS media inputs. Configured players win; other media inputs are picked up too. */
  playerRowsFor(sourceRows) {
    const configured = Array.isArray(this.config.players) ? this.config.players : [];
    const rows = [];
    const seen = new Set();
    for (const p of configured) {
      const sourceName = p.sourceName || p.source || p.id;
      seen.add(sourceName);
      rows.push({ id: p.id || sourceName, name: p.name || p.id || sourceName, sourceName, path: p.path || null, state: 'idle', positionMs: 0, durationMs: 0, updatedAt: null });
    }
    for (const src of sourceRows) {
      if (src.kind !== 'media' || seen.has(src.name)) continue;
      rows.push({ id: src.name, name: src.name, sourceName: src.name, path: null, state: 'idle', positionMs: 0, durationMs: 0, updatedAt: null });
    }
    return rows;
  }

  async refreshPlayers() {
    const rows = this.state.state.players || [];
    for (const row of rows) await this.refreshPlayer(row.sourceName);
    return rows.length;
  }

  async readAudio(inputName) {
    const vol = await this.client.request('GetInputVolume', { inputName }).catch(() => null);
    const mute = await this.client.request('GetInputMute', { inputName }).catch(() => null);
    return {
      volumeDb: vol ? Number(vol.inputVolumeDb) : 0,
      muted: mute ? Boolean(mute.inputMuted) : false,
      afv: false,
      delayMs: 0,
      peakDb: null,
    };
  }

  async refresh() {
    const rec = await this.client.request('GetRecordStatus').catch(() => null);
    const str = await this.client.request('GetStreamStatus').catch(() => null);
    const updates = [];
    for (const src of this.state.state.sources) {
      const active = await this.client.request('GetSourceActive', { sourceName: src.name }).catch(() => null);
      const online = Boolean(active && (active.videoActive || active.videoShowing));
      if (online !== src.online) {
        updates.push({ id: src.id, online, lastFrameAt: online ? nowIso() : src.lastFrameAt });
        this.journal.append({ type: 'source', outcome: online ? 'ok' : 'lost', detail: { event: online ? 'source.restored' : 'source.lost', sourceId: src.id, sourceName: src.name } });
      }
    }
    if (updates.length || rec || str) {
      this.state.mutate((s) => {
        for (const u of updates) {
          const src = s.sources.find((x) => x.id === u.id);
          if (src) {
            src.online = u.online;
            src.lastFrameAt = u.lastFrameAt;
          }
        }
        if (rec) s.recording.active = Boolean(rec.outputActive);
        if (str) s.streaming.active = Boolean(str.outputActive);
      });
    }
    return { record: rec, stream: str };
  }

  async setProgram(sceneName) {
    await this.client.request('SetCurrentProgramScene', { sceneName });
    this.state.mutate((s) => {
      s.program = { sceneId: sceneName, sceneName, since: nowIso() };
    });
  }

  async setPreview(sceneName) {
    await this.client.request('SetCurrentPreviewScene', { sceneName });
    this.state.mutate((s) => {
      s.preview = { sceneId: sceneName, sceneName, since: nowIso() };
    });
  }

  async triggerTransition() {
    await this.client.request('TriggerStudioModeTransition');
    const p = this.state.state.preview;
    this.state.mutate((s) => {
      const prev = s.program;
      s.program = { sceneId: p.sceneId, sceneName: p.sceneName, since: nowIso() };
      s.preview = { sceneId: prev.sceneId, sceneName: prev.sceneName, since: nowIso() };
    });
  }

  async setTransition(kind, durationMs) {
    await this.client.request('SetCurrentSceneTransition', { transitionName: kind });
    if (typeof durationMs === 'number') await this.client.request('SetCurrentSceneTransitionDuration', { transitionDuration: durationMs });
    this.state.mutate((s) => {
      s.transition.kind = kind;
      if (typeof durationMs === 'number') s.transition.durationMs = durationMs;
    });
  }

  async setTbar(position) {
    await this.client.request('SetTBarPosition', { position, release: false });
    this.state.mutate((s) => {
      s.transition.tbar = position;
    });
  }

  async setVolume(inputName, volumeDb) {
    await this.client.request('SetInputVolume', { inputName, inputVolumeDb: volumeDb });
    this.state.mutate((s) => {
      const src = s.sources.find((x) => x.name === inputName);
      if (src) src.audio.volumeDb = volumeDb;
      const tr = s.audio.tracks.find((t) => t.sourceId === (src ? src.id : inputName));
      if (tr) tr.volumeDb = volumeDb;
    });
  }

  async setMute(inputName, muted) {
    await this.client.request('SetInputMute', { inputName, inputMuted: muted });
    this.state.mutate((s) => {
      const src = s.sources.find((x) => x.name === inputName);
      if (src) src.audio.muted = muted;
    });
  }

  async setSyncOffset(inputName, delayMs) {
    await this.client.request('SetInputAudioSyncOffset', { inputName, inputAudioSyncOffset: delayMs });
    this.state.mutate((s) => {
      const src = s.sources.find((x) => x.name === inputName);
      if (src) src.audio.delayMs = delayMs;
    });
  }

  async setVisibility(sceneName, sourceName, visible) {
    const { sceneItemId } = await this.client.request('GetSceneItemId', { sceneName, sourceName });
    await this.client.request('SetSceneItemEnabled', { sceneName, sceneItemId, sceneItemEnabled: visible });
    this.state.mutate((s) => {
      const src = s.sources.find((x) => x.name === sourceName);
      if (src) src.visible = visible;
    });
  }

  async screenshot(sourceName, width = 320) {
    const res = await this.client.request('GetSourceScreenshot', { sourceName, imageFormat: 'jpg', imageWidth: width });
    const data = res.imageData || '';
    const comma = data.indexOf(',');
    return Buffer.from(comma >= 0 ? data.slice(comma + 1) : data, 'base64');
  }

  async startRecord(dir, { segmentSeconds } = {}) {
    fs.mkdirSync(dir, { recursive: true });
    await this.client.request('SetRecordDirectory', { recordDirectory: dir });
    if (segmentSeconds) {
      const params = [
        ['RecSplitFile', 'true'],
        ['RecSplitFileType', 'Time'],
        ['RecSplitFileTime', String(Math.max(1, Math.round(segmentSeconds / 60)))],
        ['RecFormat2', 'mkv'],
      ];
      for (const [parameterName, parameterValue] of params) {
        await this.client.request('SetProfileParameter', { parameterCategory: 'AdvOut', parameterName, parameterValue }).catch(() => {});
      }
    }
    await this.client.request('StartRecord');
    this.state.mutate((s) => {
      s.recording.active = true;
      s.recording.sessionDir = dir;
      s.recording.lastError = null;
    });
  }

  async stopRecord() {
    await this.client.request('StopRecord');
    this.state.mutate((s) => {
      s.recording.active = false;
    });
  }

  async splitRecord() {
    await this.client.request('SplitRecordFile');
  }

  async startStream() {
    await this.client.request('StartStream');
    this.state.mutate((s) => {
      s.streaming.active = true;
    });
  }

  async stopStream() {
    await this.client.request('StopStream');
    this.state.mutate((s) => {
      s.streaming.active = false;
    });
  }

  async cut() {
    const current = await this.client.request('GetCurrentSceneTransition').catch(() => null);
    const previous = current?.transitionName ?? this.state.state.transition.kind;
    await this.client.request('SetCurrentSceneTransition', { transitionName: 'Cut' });
    try {
      await this.triggerTransition();
    } finally {
      if (previous && previous !== 'Cut') {
        await this.client.request('SetCurrentSceneTransition', { transitionName: previous }).catch(() => {});
      }
    }
    return { cut: true, restoredTransition: previous };
  }

  async setMaster(volumeDb) {
    const delta = volumeDb - Number(this.state.state.audio.masterDb ?? 0);
    const moved = [];
    for (const src of this.state.state.sources) {
      const next = Math.max(-60, Math.min(12, Number(src.audio.volumeDb ?? 0) + delta));
      await this.client.request('SetInputVolume', { inputName: src.name, inputVolumeDb: next }).catch(() => {});
      moved.push({ sourceId: src.id, volumeDb: next });
    }
    this.state.mutate((s) => {
      s.audio.masterDb = volumeDb;
      for (const m of moved) {
        const src = s.sources.find((x) => x.id === m.sourceId);
        if (src) src.audio.volumeDb = m.volumeDb;
        const tr = s.audio.tracks.find((t) => t.sourceId === m.sourceId);
        if (tr) tr.volumeDb = m.volumeDb;
      }
    });
    return { masterDb: volumeDb, deltaDb: delta, applied: 'fanout', sources: moved.length };
  }

  /** Media transport. The two clip players are OBS media inputs, driven by their own actions. */
  async mediaAction(inputName, action) {
    const ACTIONS = { none: 0, play: 1, pause: 2, stop: 3, restart: 4, next: 5, previous: 6 };
    const mediaAction = ACTIONS[action];
    if (mediaAction === undefined) throw Object.assign(new Error('unknown media action: ' + action), { code: 'INVALID_PARAMS' });
    await this.client.request('TriggerMediaInputAction', { inputName, mediaAction });
    await this.refreshPlayer(inputName);
    return { inputName, action };
  }

  async setMediaFile(inputName, file) {
    await this.client.request('SetInputSettings', { inputName, inputSettings: { local_file: file, is_local_file: true }, overlay: true });
    await this.client.request('TriggerMediaInputAction', { inputName, mediaAction: 4 }).catch(() => {});
    await this.refreshPlayer(inputName);
    return { inputName, file };
  }

  async refreshPlayer(inputName) {
    const status = await this.client.request('GetMediaInputStatus', { inputName }).catch(() => null);
    if (!status) return null;
    const map = { OBS_WEBSOCKET_MEDIA_INPUT_STATE_NONE: 'idle', OBS_WEBSOCKET_MEDIA_INPUT_STATE_PLAYING: 'playing', OBS_WEBSOCKET_MEDIA_INPUT_STATE_PAUSED: 'paused', OBS_WEBSOCKET_MEDIA_INPUT_STATE_STOPPED: 'stopped', OBS_WEBSOCKET_MEDIA_INPUT_STATE_ENDED: 'ended', OBS_WEBSOCKET_MEDIA_INPUT_STATE_ERROR: 'error' };
    const state = map[status.mediaState] || 'idle';
    this.state.mutate((s) => {
      const row = s.players.find((p) => p.sourceName === inputName);
      if (row) {
        row.state = state;
        row.positionMs = Number(status.mediaCursor ?? 0);
        row.durationMs = Number(status.mediaDuration ?? 0);
        row.updatedAt = nowIso();
      }
    });
    return { state, positionMs: status.mediaCursor, durationMs: status.mediaDuration };
  }

  async ensureIsoFilter(sourceName) {
    if (!this.capabilities.isoFilter) {
      throw Object.assign(new Error('ISO recording unavailable: no per-source recorder filter installed in OBS'), { code: 'NOT_READY' });
    }
    const list = await this.client.request('GetSourceFilterList', { sourceName });
    const found = (list.filters || []).find((f) => f.filterKind === this.capabilities.isoFilter);
    if (!found) {
      await this.client.request('CreateSourceFilter', { sourceName, filterName: 'Remux ISO', filterKind: this.capabilities.isoFilter, filterSettings: {} });
    }
    return true;
  }

  async setIso(sourceName, enabled, dir) {
    await this.ensureIsoFilter(sourceName);
    const settings = enabled
      ? { enabled: true, path: path.join(dir || '', 'iso-' + sourceName.replace(/\W+/g, '-') + '.mkv') }
      : { enabled: false };
    await this.client.request('SetSourceFilterSettings', { sourceName, filterName: 'Remux ISO', filterSettings: settings });
    this.state.mutate((s) => {
      const src = s.sources.find((x) => x.name === sourceName);
      if (src) src.isoRecording = enabled;
    });
  }
}
