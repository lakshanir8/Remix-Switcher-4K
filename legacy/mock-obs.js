// Fake obs-websocket v5 server for testing the UI without OBS. Logs every request.
const { WebSocketServer } = require('ws');
const wss = new WebSocketServer({ port: 4455 });
const scenes = ['Input 1','Input 2','Input 3','Input 4','Media Clip','Media Sequencer'];
const st = { prog: 'Input 2', prev: 'Input 3', stream: false, rec: false, paused: false, trans: 'Fade', dur: 500, log: [] };
const send = (ws, op, d) => ws.send(JSON.stringify({ op, d }));
wss.on('connection', ws => {
  send(ws, 0, { obsWebSocketVersion: '5.5.0(mock)', rpcVersion: 1 });
  ws.on('message', m => {
    const { op, d } = JSON.parse(m);
    if (op === 1) return send(ws, 2, { negotiatedRpcVersion: 1 });
    if (op !== 6) return;
    const { requestType: t, requestId: id, requestData: r = {} } = d;
    console.log('REQ', t, JSON.stringify(r));
    let out = {};
    switch (t) {
      case 'GetSceneList': out = { currentProgramSceneName: st.prog, currentPreviewSceneName: st.prev, scenes: scenes.map((s,i)=>({sceneName:s,sceneIndex:i})) }; break;
      case 'GetStudioModeEnabled': out = { studioModeEnabled: true }; break;
      case 'GetSceneTransitionList': out = { currentSceneTransitionName: st.trans, transitions: ['Cut','Fade','Swipe','Slide','Stinger','Luma Wipe','Fade to Color'].map(n=>({transitionName:n})) }; break;
      case 'SetCurrentPreviewScene': st.prev = r.sceneName; wss.clients.forEach(c=>send(c,5,{eventType:'CurrentPreviewSceneChanged',eventData:{sceneName:st.prev}})); break;
      case 'SetCurrentProgramScene': st.prog = r.sceneName; wss.clients.forEach(c=>send(c,5,{eventType:'CurrentProgramSceneChanged',eventData:{sceneName:st.prog}})); break;
      case 'TriggerStudioModeTransition': { const p = st.prog; st.prog = st.prev; st.prev = p;
        setTimeout(()=>wss.clients.forEach(c=>{send(c,5,{eventType:'CurrentProgramSceneChanged',eventData:{sceneName:st.prog}});send(c,5,{eventType:'CurrentPreviewSceneChanged',eventData:{sceneName:st.prev}});}), st.trans==='Cut'?0:st.dur); break; }
      case 'SetCurrentSceneTransition': st.trans = r.transitionName; break;
      case 'SetCurrentSceneTransitionDuration': st.dur = r.transitionDuration; break;
      case 'StartStream': st.stream = true; wss.clients.forEach(c=>send(c,5,{eventType:'StreamStateChanged',eventData:{outputActive:true}})); break;
      case 'StopStream': st.stream = false; wss.clients.forEach(c=>send(c,5,{eventType:'StreamStateChanged',eventData:{outputActive:false}})); break;
      case 'StartRecord': st.rec = true; st.paused = false; wss.clients.forEach(c=>send(c,5,{eventType:'RecordStateChanged',eventData:{outputActive:true,outputState:'OBS_WEBSOCKET_OUTPUT_STARTED'}})); break;
      case 'StopRecord': st.rec = false; wss.clients.forEach(c=>send(c,5,{eventType:'RecordStateChanged',eventData:{outputActive:false,outputState:'OBS_WEBSOCKET_OUTPUT_STOPPED'}})); out={outputPath:'C:/Videos/rec.mp4'}; break;
      case 'PauseRecord': st.paused = true; break;
      case 'ResumeRecord': st.paused = false; break;
      case 'GetStreamStatus': out = { outputActive: st.stream, outputDuration: 0 }; break;
      case 'GetRecordStatus': out = { outputActive: st.rec, outputPaused: st.paused }; break;
      case 'GetSourceScreenshot': return send(ws, 7, { requestType: t, requestId: id, requestStatus: { result: false, code: 600, comment: 'mock: no video' } });
    }
    send(ws, 7, { requestType: t, requestId: id, requestStatus: { result: true, code: 100 }, responseData: out });
  });
});
setInterval(() => { const inputs = ['Input 1','Input 2','Input 3','Input 4','Media Clip','Media Sequencer'].map(n=>({inputName:n, inputLevelsMul:[[Math.random()*0.5,0,0.5],[Math.random()*0.5,0,0.5]]}));
  wss.clients.forEach(c=>send(c,5,{eventType:'InputVolumeMeters',eventData:{inputs}})); }, 100);
console.log('mock OBS on ws://127.0.0.1:4455');
