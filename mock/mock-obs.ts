// Fake obs-websocket v5 server for tests and screenshots. No OBS needed. Logs every request.
import { WebSocketServer, WebSocket } from 'ws';
export const SCENES = ['Input 1', 'Input 2', 'Input 3', 'Input 4', 'Media Clip', 'Media Sequencer'];
export const TRANSITIONS = ['Cut', 'Fade', 'Swipe', 'Slide', 'Stinger', 'Luma Wipe', 'Fade to Color'];
export function startMock(port = 4455, quiet = false) {
  const wss = new WebSocketServer({ port });
  const st = { prog: 'Input 2', prev: 'Input 3', stream: false, rec: false, paused: false, trans: 'Fade', dur: 500, rb: false, recT: 0 };
  const log: { type: string; data: any }[] = [];
  // Mock scene items / inputs so the Inputs panel can be tested (invented, UI tests only).
  const items: Record<string, { sourceName: string; inputKind: string; sceneItemId: number; sceneItemEnabled: boolean }[]> = {};
  const filters: Record<string, any> = {};
const inputs: Record<string, { kind: string; settings: any }> = {};
  let nid = 10;
  for (const s of ['Input 1', 'Input 2', 'Input 3', 'Input 4']) { items[s] = [{ sourceName: s + ' Video', inputKind: 'color_source_v3', sceneItemId: 1, sceneItemEnabled: true }]; inputs[s + ' Video'] = { kind: 'color_source_v3', settings: {} }; }
  const COL: Record<string, string> = { 'Input 1': '#b5482f', 'Input 2': '#2f7fb5', 'Input 3': '#3b9a5c', 'Input 4': '#8a6bb0' };
  const send = (ws: WebSocket, op: number, d: any) => ws.send(JSON.stringify({ op, d }));
  const all = (eventType: string, eventData: any) => wss.clients.forEach(c => send(c, 5, { eventType, eventData }));
  wss.on('connection', ws => {
    send(ws, 0, { obsWebSocketVersion: '5.5.0(mock)', rpcVersion: 1 });
    ws.on('message', m => {
      const { op, d } = JSON.parse(String(m));
      if (op === 1) return send(ws, 2, { negotiatedRpcVersion: 1 });
      if (op !== 6) return;
      const { requestType: t, requestId: id, requestData: r = {} } = d;
      log.push({ type: t, data: r }); if (!quiet) console.log('REQ', t, JSON.stringify(r));
      let out: any = {};
      switch (t) {
        case 'GetInputKindList': out = { inputKinds: ['decklink-input', 'dshow_input', 'ndi_source', 'color_source_v3', 'ffmpeg_source', 'browser_source', 'image_source', 'text_gdiplus_v3'] }; break;
        case 'GetInputList': out = { inputs: Object.entries(inputs).filter(([, v]) => !r.inputKind || v.kind === r.inputKind).map(([n, v]) => ({ inputName: n, inputKind: v.kind })) }; break;
        case 'GetSceneItemList': out = { sceneItems: items[r.sceneName] ?? [] }; break;
        case 'GetInputSettings': if (!inputs[r.inputName]) return send(ws, 7, { requestType: t, requestId: id, requestStatus: { result: false, code: 600, comment: 'no input' } }); out = { inputSettings: inputs[r.inputName]?.settings ?? {}, inputKind: inputs[r.inputName]?.kind }; break;
        case 'SetInputSettings': if (inputs[r.inputName]) inputs[r.inputName].settings = { ...inputs[r.inputName].settings, ...r.inputSettings }; break;
        case 'SetSceneItemEnabled': { const it = (items[r.sceneName] ?? []).find(i => i.sceneItemId === r.sceneItemId); if (it) it.sceneItemEnabled = r.sceneItemEnabled; break; }
        case 'TriggerMediaInputAction': case 'PressInputPropertiesButton': case 'OpenInputInteractDialog': break;
        case 'CreateScene': if (!(r.sceneName in items)) items[r.sceneName] = []; else return send(ws, 7, { requestType: t, requestId: id, requestStatus: { result: false, code: 601, comment: 'exists' } }); break;
        case 'RemoveScene': break;
        case 'GetReplayBufferStatus': out = { outputActive: !!st.rb }; break;
        case 'StartReplayBuffer': st.rb = true; break;
        case 'StopReplayBuffer': st.rb = false; break;
        case 'SaveReplayBuffer': break;
        case 'GetLastReplayBufferReplay': out = { savedReplayPath: 'C:/Videos/Replay 2026-12-09 17-40-00.mp4' }; break;
        case 'RemoveInput': delete inputs[r.inputName]; for (const k of Object.keys(items)) items[k] = items[k].filter(i => i.sourceName !== r.inputName); break;
        case 'CreateInput': { inputs[r.inputName] = { kind: r.inputKind, settings: r.inputSettings ?? {} }; const id = nid++; (items[r.sceneName] ??= []).push({ sourceName: r.inputName, inputKind: r.inputKind, sceneItemId: id, sceneItemEnabled: r.sceneItemEnabled !== false }); out = { sceneItemId: id }; break; }
        // MOCK device lists (invented names, for UI tests only)
        case 'GetInputPropertiesListPropertyItems': { const n = String(r.inputName); out = { propertyItems: n.includes('decklink') ? [{ itemName: 'DeckLink Duo (1)', itemValue: 'h1', itemEnabled: true }, { itemName: 'UltraStudio 4K Mini', itemValue: 'h2', itemEnabled: false }] : n.includes('dshow') ? [{ itemName: 'PiBOX USB3.0 Video', itemValue: 'pb:1', itemEnabled: true }, { itemName: 'Integrated Camera', itemValue: 'cam:2', itemEnabled: true }] : n.includes('ndi') ? [] : [] }; break; }
        case 'GetVideoSettings': out = { fpsNumerator: 30, fpsDenominator: 1, baseWidth: 1920, baseHeight: 1080, outputWidth: 1920, outputHeight: 1080 }; break;
        case 'SetVideoSettings': break;
        case 'GetSceneList': out = { currentProgramSceneName: st.prog, currentPreviewSceneName: st.prev, scenes: SCENES.map((s, i) => ({ sceneName: s, sceneIndex: i })) }; break;
        case 'CreateSceneItem': { const id = nid++; (items[r.sceneName] ??= []).push({ sourceName: r.sourceName, inputKind: 'scene', sceneItemId: id, sceneItemEnabled: true }); out = { sceneItemId: id }; break; }
        case 'SetSceneItemTransform': break;
        case 'GetSceneItemTransform': out = { sceneItemTransform: { sourceWidth: 400, sourceHeight: 200, scaleX: 1, scaleY: 1 } }; break;
        case 'GetSourceFilter': { const f = filters[r.sourceName + '/' + r.filterName]; if (!f) return send(ws, 7, { requestType: t, requestId: id, requestStatus: { result: false, code: 600, comment: 'no filter' } }); out = { filterEnabled: true, filterSettings: f }; break; }
        case 'CreateSourceFilter': filters[r.sourceName + '/' + r.filterName] = r.filterSettings ?? {}; break;
        case 'SetSourceFilterSettings': filters[r.sourceName + '/' + r.filterName] = { ...(filters[r.sourceName + '/' + r.filterName] ?? {}), ...r.filterSettings }; break;
        case 'SetSourceFilterEnabled': break;
        case 'GetMediaInputStatus': out = { mediaState: 'OBS_MEDIA_STATE_PLAYING', mediaDuration: 60000, mediaCursor: (Date.now() % 60000) }; break;
        case 'SetMediaInputCursor': case 'SetInputVolume': break;
        case 'GetRecordDirectory': out = { recordDirectory: '/tmp' }; break;
        case 'GetProfileParameter': out = { parameterValue: '5000' }; break;
        case 'GetInputMute': out = { inputMuted: false }; break;
        case 'SetInputMute': case 'CreateRecordChapter': break;
        case 'GetSpecialInputs': out = { desktop1: 'Desktop Audio', mic1: null }; break;
        case 'GetStudioModeEnabled': out = { studioModeEnabled: true }; break;
        case 'GetSceneTransitionList': out = { currentSceneTransitionName: st.trans, transitions: TRANSITIONS.map(n => ({ transitionName: n })) }; break;
        case 'SetCurrentPreviewScene': st.prev = r.sceneName; all('CurrentPreviewSceneChanged', { sceneName: st.prev }); break;
        case 'SetCurrentProgramScene': st.prog = r.sceneName; all('CurrentProgramSceneChanged', { sceneName: st.prog }); break;
        case 'TriggerStudioModeTransition': { const p = st.prog; st.prog = st.prev; st.prev = p;
          setTimeout(() => { all('CurrentProgramSceneChanged', { sceneName: st.prog }); all('CurrentPreviewSceneChanged', { sceneName: st.prev }); }, st.trans === 'Cut' ? 0 : st.dur); break; }
        case 'SetCurrentSceneTransition': st.trans = r.transitionName; break;
        case 'SetCurrentSceneTransitionSettings': break;
        case 'SetCurrentSceneTransitionDuration': st.dur = r.transitionDuration; break;
        case 'StartStream': st.stream = true; all('StreamStateChanged', { outputActive: true }); break;
        case 'StopStream': st.stream = false; all('StreamStateChanged', { outputActive: false }); break;
        case 'StartRecord': st.rec = true; st.paused = false; st.recT = Date.now(); all('RecordStateChanged', { outputActive: true, outputState: 'OBS_WEBSOCKET_OUTPUT_STARTED' }); break;
        case 'StopRecord': st.rec = false; all('RecordStateChanged', { outputActive: false, outputState: 'OBS_WEBSOCKET_OUTPUT_STOPPED', outputPath: 'C:/Videos/rec.mp4' }); out = { outputPath: 'C:/Videos/rec.mp4' }; break;
        case 'PauseRecord': st.paused = true; break;
        case 'ResumeRecord': st.paused = false; break;
        case 'GetStreamStatus': out = { outputActive: st.stream, outputDuration: 0 }; break;
        case 'GetRecordStatus': out = { outputActive: st.rec, outputPaused: st.paused, outputDuration: st.rec ? Date.now() - (st.recT || Date.now()) : 0, outputBytes: st.rec ? Math.round((Date.now() - (st.recT || Date.now())) * 650) : 0 }; break;
        case 'GetSceneItemId': out = { sceneItemId: 1 }; break;
        case 'GetSourceScreenshot': { const n = String(r.sourceName); if (COL[n]) { const live = (items[n] ?? []).some(i => i.inputKind === 'ffmpeg_source' && i.sceneItemEnabled); const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="${COL[n]}"/><text x="160" y="95" font-size="28" fill="#fff" text-anchor="middle" font-family="sans-serif">MOCK ${n}${live ? ' (stream)' : ''}</text></svg>`; out = { imageData: 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64') }; break; } }
        // falls through to "no video" for other sources
        case 'GetSourceScreenshotNone': return send(ws, 7, { requestType: t, requestId: id, requestStatus: { result: false, code: 600, comment: 'mock: no video' } });
      }
      send(ws, 7, { requestType: t, requestId: id, requestStatus: { result: true, code: 100 }, responseData: out });
    });
  });
  const meter = setInterval(() => all('InputVolumeMeters', { inputs: SCENES.map(n => ({ inputName: n, inputLevelsMul: [[Math.random() * 0.5, 0, 0.5], [Math.random() * 0.5, 0, 0.5]] })) }), 100);
  return { st, log, close: () => { clearInterval(meter); wss.clients.forEach(c => c.terminate()); wss.close(); } };
}
if (process.argv[1] && /mock-obs/.test(process.argv[1])) { startMock(); console.log('mock OBS on ws://127.0.0.1:4455'); }
