import { WebSocketServer } from 'ws';
import crypto from 'node:crypto';

const sha256b64 = (s) => crypto.createHash('sha256').update(s).digest('base64');

// Test double for OBS: faithful obs-websocket 5.x server for the request subset the
// engine uses. A double, not OBS. docs/decisions.md D5 keeps real OBS as a release gate.
export class FakeObs {
  constructor({ port = 0, password = '', isoFilter = true, media = false } = {}) {
    this.port = port;
    this.isoFilter = isoFilter;
    this.password = password;
    this.scenes = ['CAM 1', 'CAM 2', 'WIDE'];
    this.program = 'CAM 1';
    this.preview = 'CAM 2';
    this.studio = true;
    this.inputs = [
      { inputName: 'CAM 1', inputKind: 'decklink-input' },
      { inputName: 'CAM 2', inputKind: 'decklink-input' },
      { inputName: 'WIDE', inputKind: 'ndi_source' },
      ...(media ? [{ inputName: 'CLIP 1', inputKind: 'ffmpeg_source' }, { inputName: 'CLIP 2', inputKind: 'ffmpeg_source' }] : []),
    ];
    this.volumes = new Map(this.inputs.map((i) => [i.inputName, -6]));
    this.mutes = new Map(this.inputs.map((i) => [i.inputName, false]));
    this.record = { active: false, dir: null };
    this.stream = { active: false };
    this.transition = { transitionName: 'Fade', transitionDuration: 300 };
    this.filters = new Map();
    this.offline = new Set();
    this.sceneItems = new Map([['CAM 1', ['CAM 1']], ['CAM 2', ['CAM 2']], ['WIDE', ['WIDE', 'CAM 1']]]);
    this.failSceneItems = false;
    this.media = new Map(media ? [
      ['CLIP 1', { state: 'stopped', cursor: 0, duration: 120000, file: null }],
      ['CLIP 2', { state: 'stopped', cursor: 0, duration: 45000, file: null }],
    ] : []);
    this.calls = [];
  }

  start() {
    return new Promise((resolve) => {
      this.wss = new WebSocketServer({ port: this.port }, () => {
        this.port = this.wss.address().port;
        resolve(this);
      });
      this.wss.on('connection', (ws) => this.onConnection(ws));
    });
  }

  onConnection(ws) {
    const salt = crypto.randomBytes(16).toString('base64');
    const challenge = crypto.randomBytes(32).toString('base64');
    ws.send(JSON.stringify({ op: 0, d: { obsWebSocketVersion: '5.5.2', rpcVersion: 1, authentication: this.password ? { challenge, salt } : undefined } }));
    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg.op === 1) {
        if (this.password) {
          const expected = sha256b64(sha256b64(this.password + salt) + challenge);
          if (msg.d.authentication !== expected) {
            ws.close(4009, 'Authentication failed');
            return;
          }
        }
        ws.send(JSON.stringify({ op: 2, d: { negotiatedRpcVersion: 1 } }));
        this.ws = ws;
        return;
      }
      if (msg.op === 6) this.handleRequest(ws, msg.d);
    });
  }

  handleRequest(ws, d) {
    const { requestType, requestId, requestData = {} } = d;
    this.calls.push({ requestType, requestData });
    const ok = (responseData = {}) => ws.send(JSON.stringify({ op: 7, d: { requestType, requestId, requestStatus: { result: true, code: 100 }, responseData } }));
    const bad = (comment, code = 204) => ws.send(JSON.stringify({ op: 7, d: { requestType, requestId, requestStatus: { result: false, code, comment } } }));
    switch (requestType) {
      case 'GetVersion':
        return ok({ obsVersion: '33.0.3', obsWebSocketVersion: '5.5.2', availableRequests: ['GetVersion', 'SplitRecordFile', 'SetProfileParameter'] });
      case 'GetSourceFilterKindList':
        return ok({ sourceFilterKinds: this.isoFilter ? ['source_record_filter', 'chroma_key_filter_v2'] : ['chroma_key_filter_v2'] });
      case 'GetSceneList':
        return ok({ currentProgramSceneName: this.program, currentPreviewSceneName: this.preview, scenes: this.scenes.map((s, i) => ({ sceneName: s, sceneIndex: this.scenes.length - i })) });
      case 'GetStudioModeEnabled':
        return ok({ studioModeEnabled: this.studio });
      case 'SetStudioModeEnabled':
        this.studio = requestData.studioModeEnabled;
        return ok();
      case 'GetInputList':
        return ok({ inputs: this.inputs });
      case 'GetInputVolume':
        return ok({ inputVolumeDb: this.volumes.get(requestData.inputName) ?? 0, inputVolumeMul: 1 });
      case 'SetInputVolume':
        this.volumes.set(requestData.inputName, requestData.inputVolumeDb);
        return ok();
      case 'GetInputMute':
        return ok({ inputMuted: this.mutes.get(requestData.inputName) ?? false });
      case 'SetInputMute':
        this.mutes.set(requestData.inputName, requestData.inputMuted);
        return ok();
      case 'SetInputAudioSyncOffset':
        return ok();
      case 'GetSourceActive': {
        const live = !this.offline.has(requestData.sourceName);
        return ok({ videoActive: live, videoShowing: live });
      }
      case 'GetSceneTransitionList':
        return ok({ currentSceneTransitionName: this.transition.transitionName, transitions: [
          { transitionName: 'Cut', transitionKind: 'cut_transition' },
          { transitionName: 'Fade', transitionKind: 'fade_transition' },
          { transitionName: 'Fade to Color', transitionKind: 'fade_to_color_transition' },
          { transitionName: 'Luma Wipe', transitionKind: 'wipe_transition' },
          { transitionName: 'Slide', transitionKind: 'slide_transition' },
          { transitionName: 'Swipe', transitionKind: 'swipe_transition' },
        ] });
      case 'SetCurrentSceneTransitionSettings':
        this.transitionSettings = requestData.transitionSettings;
        return ok();
      case 'GetCurrentSceneTransition':
        return ok(this.transition);
      case 'SetCurrentSceneTransition':
        this.transition.transitionName = requestData.transitionName;
        return ok();
      case 'SetCurrentSceneTransitionDuration':
        this.transition.transitionDuration = requestData.transitionDuration;
        return ok();
      case 'SetTBarPosition':
        return ok();
      case 'SetCurrentProgramScene':
        if (!this.scenes.includes(requestData.sceneName)) return bad('no such scene');
        this.program = requestData.sceneName;
        return ok();
      case 'SetCurrentPreviewScene':
        if (!this.scenes.includes(requestData.sceneName)) return bad('no such scene');
        this.preview = requestData.sceneName;
        return ok();
      case 'TriggerStudioModeTransition': {
        const p = this.program;
        this.program = this.preview;
        this.preview = p;
        return ok();
      }
      case 'CreateInput':
        if (!this.inputs.find((i) => i.inputName === requestData.inputName)) {
          this.inputs.push({ inputName: requestData.inputName, inputKind: requestData.inputKind });
          this.volumes.set(requestData.inputName, 0);
          this.mutes.set(requestData.inputName, false);
        }
        return ok();
      case 'CreateScene':
        if (!this.scenes.includes(requestData.sceneName)) this.scenes.push(requestData.sceneName);
        return ok();
      case 'GetSceneItemId':
        return ok({ sceneItemId: 1 });
      case 'SetSceneItemEnabled':
        return ok();
      case 'GetMediaInputStatus': {
        const m = this.media.get(requestData.inputName);
        if (!m) return bad('no media input ' + requestData.inputName);
        const enumOf = { idle: 'OBS_WEBSOCKET_MEDIA_INPUT_STATE_NONE', playing: 'OBS_WEBSOCKET_MEDIA_INPUT_STATE_PLAYING', paused: 'OBS_WEBSOCKET_MEDIA_INPUT_STATE_PAUSED', stopped: 'OBS_WEBSOCKET_MEDIA_INPUT_STATE_STOPPED', ended: 'OBS_WEBSOCKET_MEDIA_INPUT_STATE_ENDED', error: 'OBS_WEBSOCKET_MEDIA_INPUT_STATE_ERROR' };
        return ok({ mediaState: enumOf[m.state] || enumOf.idle, mediaDuration: m.duration, mediaCursor: m.cursor });
      }
      case 'TriggerMediaInputAction': {
        const m = this.media.get(requestData.inputName);
        if (!m) return bad('no media input ' + requestData.inputName);
        const action = requestData.mediaAction;
        if (action === 1) m.state = 'playing';
        else if (action === 2) m.state = 'paused';
        else if (action === 3) { m.state = 'stopped'; m.cursor = 0; }
        else if (action === 4) { m.state = 'playing'; m.cursor = 0; }
        else return bad('unsupported media action ' + action);
        return ok();
      }
      case 'SetInputSettings': {
        const m = this.media.get(requestData.inputName);
        if (m) {
          if (requestData.inputSettings?.local_file) m.file = requestData.inputSettings.local_file;
          return ok();
        }
        const input = this.inputs.find((i) => i.inputName === requestData.inputName);
        if (!input) return bad('no input ' + requestData.inputName);
        return ok();
      }
      case 'GetSceneItemList': {
        if (this.failSceneItems) return bad('scene items unavailable');
        const names = this.sceneItems.get(requestData.sceneName);
        if (!names) return bad('no scene ' + requestData.sceneName);
        return ok({ sceneName: requestData.sceneName, sceneItems: names.map((n, i) => ({ sourceName: n, sceneItemId: i + 1, sceneItemEnabled: true })) });
      }
      case 'GetRecordStatus':
        return ok({ outputActive: this.record.active, outputPaused: false, outputTimecode: '00:00:00.000', outputDuration: 0, outputBytes: 0 });
      case 'SetRecordDirectory':
        this.record.dir = requestData.recordDirectory;
        return ok();
      case 'SetProfileParameter':
        return ok();
      case 'StartRecord':
        this.record.active = true;
        return ok();
      case 'StopRecord':
        this.record.active = false;
        return ok();
      case 'SplitRecordFile':
        return ok();
      case 'GetStreamStatus':
        return ok({ outputActive: this.stream.active, outputReconnecting: false, outputTimecode: '00:00:00.000', outputDuration: 0, outputBytes: 0 });
      case 'StartStream':
        this.stream.active = true;
        return ok();
      case 'StopStream':
        this.stream.active = false;
        return ok();
      case 'GetSourceScreenshot':
        return ok({ imageData: 'data:image/jpeg;base64,' + Buffer.from('fake-jpeg').toString('base64') });
      case 'GetSourceFilterList':
        return ok({ filters: this.filters.get(requestData.sourceName) || [] });
      case 'CreateSourceFilter': {
        const list = this.filters.get(requestData.sourceName) || [];
        list.push({ filterName: requestData.filterName, filterKind: requestData.filterKind, filterEnabled: true, filterSettings: requestData.filterSettings || {} });
        this.filters.set(requestData.sourceName, list);
        return ok();
      }
      case 'SetSourceFilterSettings': {
        const list = this.filters.get(requestData.sourceName) || [];
        const f = list.find((x) => x.filterName === requestData.filterName);
        if (f) f.filterSettings = requestData.filterSettings;
        return ok();
      }
      default:
        return bad('unknown request type ' + requestType, 204);
    }
  }

  async stop() {
    this.ws?.terminate();
    await new Promise((r) => this.wss.close(r));
  }
}
