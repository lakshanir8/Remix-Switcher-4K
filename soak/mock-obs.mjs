// obs-websocket v5 mock used by the soak and fault tests. No OBS needed.
// MOCK_AUTH=1 turns on password auth (MOCK_PW, default "secret") so the client's auth path is exercised.
import { createRequire } from 'module';
import crypto from 'crypto';
const require = createRequire(import.meta.url);
const { WebSocketServer } = require('ws');

const PORT = Number(process.env.PORT || 4455);
const SCENES = ['Input 1', 'Input 2', 'Input 3', 'Input 4', 'Media Clip', 'Media Sequencer'];
const TRANSITIONS = ['Cut', 'Fade', 'Swipe', 'Slide', 'Stinger', 'Luma Wipe', 'Fade to Color'];
const AUTH = process.env.MOCK_AUTH === '1';
const PW = process.env.MOCK_PW || 'secret';
const SALT = 'soaksalt';
const CHALLENGE = 'soakchallenge';
const sha = (t) => crypto.createHash('sha256').update(t).digest('base64');
const expected = () => sha(sha(PW + SALT) + CHALLENGE);

const wss = new WebSocketServer({ port: PORT });
const st = { prog: 'Input 2', prev: 'Input 3', stream: false, rec: false, paused: false, trans: 'Fade', dur: 500 };
let conns = 0;
const send = (ws, op, d) => { try { ws.send(JSON.stringify({ op, d })); } catch { } };
const all = (t, d) => wss.clients.forEach((c) => send(c, 5, { eventType: t, eventData: d }));

wss.on('connection', (ws) => {
  conns += 1;
  console.log(`CONN ${conns} ${Date.now()}`);
  send(ws, 0, AUTH
    ? { obsWebSocketVersion: '5.5.0(mock)', rpcVersion: 1, authentication: { challenge: CHALLENGE, salt: SALT } }
    : { obsWebSocketVersion: '5.5.0(mock)', rpcVersion: 1 });
  ws.on('message', (m) => {
    const { op, d } = JSON.parse(String(m));
    if (op === 1) {
      if (AUTH && (!d.authentication || d.authentication !== expected())) {
        console.log('AUTHFAIL ' + Date.now());
        try { ws.close(4009, 'Authentication failed'); } catch { }
        return;
      }
      ws.__ok = true;
      return send(ws, 2, { negotiatedRpcVersion: 1 });
    }
    if (op === 8) { // RequestBatch
      const results = (d.requests || []).map((r) => ({ requestType: r.requestType, requestId: r.requestId, requestStatus: { result: true, code: 100 }, responseData: handle(r.requestType, r.requestData || {}, ws) || {} }));
      return send(ws, 9, { requestId: d.requestId, results });
    }
    if (op !== 6) return;
    const out = handle(d.requestType, d.requestData || {}, ws);
    if (out === 'NOVIDEO') return send(ws, 7, { requestType: d.requestType, requestId: d.requestId, requestStatus: { result: false, code: 600, comment: 'mock: no video' } });
    send(ws, 7, { requestType: d.requestType, requestId: d.requestId, requestStatus: { result: true, code: 100 }, responseData: out || {} });
  });
});

function handle(t, r, ws) {
  let out = {};
  switch (t) {
    case 'GetSceneList': out = { currentProgramSceneName: st.prog, currentPreviewSceneName: st.prev, scenes: SCENES.map((s, i) => ({ sceneName: s, sceneIndex: i })) }; break;
    case 'GetStudioModeEnabled': out = { studioModeEnabled: true }; break;
    case 'GetSceneTransitionList': out = { currentSceneTransitionName: st.trans, transitions: TRANSITIONS.map((n) => ({ transitionName: n })) }; break;
    case 'SetCurrentPreviewScene': st.prev = r.sceneName; all('CurrentPreviewSceneChanged', { sceneName: st.prev }); break;
    case 'SetCurrentProgramScene': st.prog = r.sceneName; all('CurrentProgramSceneChanged', { sceneName: st.prog }); break;
    case 'TriggerStudioModeTransition': { const p = st.prog; st.prog = st.prev; st.prev = p;
      setTimeout(() => { all('CurrentProgramSceneChanged', { sceneName: st.prog }); all('CurrentPreviewSceneChanged', { sceneName: st.prev }); }, st.trans === 'Cut' ? 0 : st.dur); break; }
    case 'SetCurrentSceneTransition': st.trans = r.transitionName; break;
    case 'SetCurrentSceneTransitionDuration': st.dur = r.transitionDuration; break;
    case 'StartStream': st.stream = true; all('StreamStateChanged', { outputActive: true }); break;
    case 'StopStream': st.stream = false; all('StreamStateChanged', { outputActive: false }); break;
    case 'StartRecord': st.rec = true; st.paused = false; all('RecordStateChanged', { outputActive: true }); break;
    case 'StopRecord': st.rec = false; all('RecordStateChanged', { outputActive: false }); out = { outputPath: 'C:/Videos/RemuxUltraHD/rec-001.mp4' }; break;
    case 'PauseRecord': st.paused = true; break;
    case 'ResumeRecord': st.paused = false; break;
    case 'GetStreamStatus': out = { outputActive: st.stream, outputDuration: 0 }; break;
    case 'GetRecordStatus': out = { outputActive: st.rec, outputPaused: st.paused, outputDuration: 0 }; break;
    case 'GetSceneItemId': out = { sceneItemId: 1 }; break;
    case 'SetInputMute': break;
    case 'SetInputVolume': break;
    case 'GetSourceScreenshot': return 'NOVIDEO';
  }
  return out;
}

setInterval(() => all('InputVolumeMeters', { inputs: SCENES.map((n) => ({ inputName: n, inputLevelsMul: [[Math.random() * 0.5, 0, 0.5], [Math.random() * 0.5, 0, 0.5]] })) }), 100);
console.log(`mock OBS listening on ws://127.0.0.1:${PORT} auth=${AUTH}`);
