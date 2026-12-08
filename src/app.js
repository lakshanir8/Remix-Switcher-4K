// Remix Switcher v0.2: drives OBS Studio through obs-websocket v5. No OBS code bundled.
const URL_WS = new URLSearchParams(location.search).get('ws') || 'ws://127.0.0.1:4455';
const SCENES = ['Input 1','Input 2','Input 3','Input 4','Media clip','Media sequencer'];
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
let ws, rid = 1, pend = {}, S = { prog: '', prev: '', trans: 'Fade', stream: false, rec: false, paused: false, t0: 0, s0: 0 };
const TMAP = { 1:'Luma Wipe', 2:'Swipe', 3:'Slide', 4:'Stinger', 5:'Fade', 6:'Fade to Color', 7:'Cut', 8:'Luma Wipe', 9:'Slide' };
const TNAME = { 'Cut':'CUT','Fade':'FADE','Swipe':'LEFT SWIPE','Slide':'LEFT SLIDE','Stinger':'STINGER','Luma Wipe':'LUMA WIPE','Fade to Color':'FADE TO COLOR' };
function req(type, data = {}) { return new Promise((res, rej) => { if (!ws || ws.readyState !== 1) return rej('offline'); const id = String(rid++); pend[id] = { res, rej };
  ws.send(JSON.stringify({ op: 6, d: { requestType: type, requestId: id, requestData: data } })); }); }
const safe = p => p.catch(e => console.warn('OBS request failed:', e));
function connect() {
  ws = new WebSocket(URL_WS);
  ws.onclose = () => { setConn(false); setTimeout(connect, 2000); };
  ws.onmessage = async e => { const { op, d } = JSON.parse(e.data);
    if (op === 0) ws.send(JSON.stringify({ op: 1, d: { rpcVersion: 1, eventSubscriptions: (1<<0|1<<2|1<<3|1<<4|1<<6|1<<16) } })); // no password support in v0.2
    else if (op === 2) { setConn(true); init(); }
    else if (op === 7) { const p = pend[d.requestId]; delete pend[d.requestId]; if (p) d.requestStatus.result ? p.res(d.responseData || {}) : p.rej(d.requestStatus.comment); }
    else if (op === 5) onEvent(d.eventType, d.eventData); };
}
function setConn(on) { const c = $('#conn'); c.className = 'conn ' + (on ? 'on' : 'off'); c.textContent = on ? 'OBS: connected' : 'OBS: not connected'; }
async function init() {
  const sl = await req('GetSceneList'); S.prog = sl.currentProgramSceneName; S.prev = sl.currentPreviewSceneName;
  try { S.trans = (await req('GetSceneTransitionList')).currentSceneTransitionName; } catch {}
  try { const r = await req('GetRecordStatus'); S.rec = r.outputActive; S.paused = r.outputPaused; if (S.rec) S.t0 = Date.now() - (r.outputDuration || 0); const st = await req('GetStreamStatus'); S.stream = st.outputActive; if (S.stream) S.s0 = Date.now() - (st.outputDuration || 0); } catch {}
  render();
}
function onEvent(t, d) {
  if (t === 'CurrentProgramSceneChanged') { S.prog = d.sceneName; render(); }
  else if (t === 'CurrentPreviewSceneChanged') { S.prev = d.sceneName; render(); }
  else if (t === 'StreamStateChanged') { S.stream = d.outputActive; if (S.stream) S.s0 = Date.now(); render(); }
  else if (t === 'RecordStateChanged') { S.rec = d.outputActive; if (S.rec) S.t0 = Date.now(); S.paused = false; render(); }
  else if (t === 'InputVolumeMeters') meters(d.inputs);
}
function build() {
  $('#root').innerHTML = mainHTML(); $('#dlgs').innerHTML = dialogs();
  $$('[data-sel]').forEach(b => b.onclick = () => safe(req('SetCurrentPreviewScene', { sceneName: b.dataset.sel.replace('Media clip','Media Clip').replace('Media sequencer','Media Sequencer') })));
  $('#cut').onclick = async () => { await safe(req('SetCurrentSceneTransition', { transitionName: 'Cut' })); await safe(req('TriggerStudioModeTransition')); safe(req('SetCurrentSceneTransition', { transitionName: S.trans })); };
  $('#mix').onclick = $('#auto').onclick = () => safe(req('TriggerStudioModeTransition'));
  $('#ftb').onclick = () => safe(req('SetCurrentProgramScene', { sceneName: 'Black' }));
  $('#rec').onclick = () => safe(req(S.rec ? 'StopRecord' : 'StartRecord'));
  $('#stop').onclick = () => safe(req('StopRecord'));
  $('#pause').onclick = () => safe(req(S.paused ? 'ResumeRecord' : 'PauseRecord').then(() => { S.paused = !S.paused; render(); }));
  $('#s1go').onclick = () => safe(req('StartStream')); $('#s1stop').onclick = () => safe(req('StopStream'));
  $$('[data-tr]').forEach(t => t.onclick = () => { S.trans = TMAP[t.dataset.tr]; safe(req('SetCurrentSceneTransition', { transitionName: S.trans })); render(); });
  $$('[data-close]').forEach(x => x.onclick = () => $('#d-' + x.dataset.close).classList.remove('open'));
  const OVT = { Audio: 'AUDIO  ▮▮▮▮▯', Logo: '▶', Clock: '', Ticker: 'REMIX  •  Live now  •  Ticker text runs here  •', 'Roll Text': 'Credits<br>Roll text<br>scrolls up<br>here' };
  const pg = $('#pgm'); Object.keys(OVT).forEach(k => { const d = document.createElement('div'); d.className = 'ovx'; d.id = 'ov-' + k.replace(' ', '_'); d.innerHTML = OVT[k]; pg.appendChild(d); });
  window.upd = () => Object.keys(OVT).forEach(k => { const bs = $$(`.tgb[data-ov="${k}"]`), xs = $$(`.xb[data-x="${k}"]`); const shown = bs.some(b => b.classList.contains('on')), ticked = xs.some(x => x.classList.contains('on')); $('#ov-' + k.replace(' ', '_')).classList.toggle('show', shown); bs.forEach(b => { b.classList.toggle('on', shown); $('.rd', b).classList.toggle('blink', shown && ticked); }); xs.forEach(x => x.classList.toggle('on', ticked)); });
  $$('.tgb').forEach(b => b.onclick = () => { const on = !b.classList.contains('on'); $$(`.tgb[data-ov="${b.dataset.ov}"]`).forEach(c => c.classList.toggle('on', on)); upd(); });
  $$('.xb').forEach(x => x.onclick = () => { const on = !x.classList.contains('on'); $$(`.xb[data-x="${x.dataset.x}"]`).forEach(c => c.classList.toggle('on', on)); upd(); });
  setInterval(() => { $('#ov-Clock').textContent = new Date().toTimeString().slice(0, 8); }, 500);
  const menu = document.createElement('div'); menu.id = 'wm'; menu.style.cssText = 'position:fixed;top:24px;left:216px;background:#20242b;border:1px solid #000;display:none;z-index:99;font-size:12px';
  menu.innerHTML = [['playlist','Playlist'],['streaming','Streaming'],['recording','Recording'],['logo','Logo'],['ticker','Ticker'],['audio','Audio'],['trans','Transitions'],['ctl','Detailed controls']].map(([k, n]) => `<div data-open="${k}" style="padding:4px 18px;cursor:pointer">${n}</div>`).join('');
  document.body.appendChild(menu);
  $('#winmenu').onclick = () => menu.style.display = menu.style.display === 'block' ? 'none' : 'block';
  $$('[data-open]').forEach(m => m.onclick = () => { openDlg(m.dataset.open); menu.style.display = 'none'; });
}
function openDlg(k) { $$('.dlg').forEach(d => d.classList.remove('open')); $('#d-' + k).classList.add('open'); }
window.openDlg = openDlg;
const hms = ms => new Date(ms).toISOString().substr(11, 8);
function render() {
  $$('.ch[data-n], .ch.media').forEach(c => {}); 
  $$('.ch').forEach(c => { const b = $('[data-sel]', c); if (!b) return; const n = b.dataset.sel.replace('Media clip','Media Clip').replace('Media sequencer','Media Sequencer'); c.classList.toggle('onair', n === S.prog); c.classList.toggle('pvw', n === S.prev); });
  const pg = SCENES.findIndex(n => n.toLowerCase() === (S.prog || '').toLowerCase()); if (pg >= 0) $('#pgm img').src = thumb(pg);
  $('#rec').classList.toggle('live', S.rec); $('#s1go').classList.toggle('live', S.stream);
  $('#s1t').textContent = S.stream ? 'Streaming since: ' + hms(Date.now() - S.s0) : 'Streaming not started';
  $('#tname').textContent = TNAME[S.trans] || S.trans.toUpperCase();
}
setInterval(() => { if (S.rec && !S.paused) $('#rtime').textContent = hms(Date.now() - S.t0); if (S.stream) $('#s1t').textContent = 'Streaming since: ' + hms(Date.now() - S.s0); }, 500);
function meters(inputs) { inputs.forEach(i => { const key = i.inputName.replace('Media Clip','Media clip').replace('Media Sequencer','Media sequencer'); $$(`[data-m="${key}"] i`).forEach(m => m.style.height = Math.min(100, i.inputLevelsMul[0][0] * 220) + '%'); }); }
build(); connect(); initTheme(); initDetail(); initLauncher();
