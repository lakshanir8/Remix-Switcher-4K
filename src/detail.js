// Detailed streaming controls: PGM/PRV buses, play control, audio mixer. Own layout, wired to obs-websocket.
const BUS = [['1','Input 1'],['2','Input 2'],['3','Input 3'],['4','Input 4'],['5',null],['MS','Media Sequencer'],['G1',null],['G2',null],['M1','Media Clip'],['M2',null],['NET',null]];
const CHS = [['CAM 1','Input 1'],['CAM 2','Input 2'],['CAM 3','Input 3'],['CAM 4','Input 4'],['M1','Media Clip'],['MS','Media Sequencer'],['FX',null],['MASTER','Desktop Audio']];
const busRow = (cls, lab) => `<div class="brow"><span class="bl">${lab}</span>${BUS.map(([k, s]) => `<button class="bb ${cls} ${s ? '' : 'dis'}" data-bus="${cls}" data-scene="${s || ''}">${k}</button>`).join('')}</div>`;
const chan = ([n, src]) => { const key = (src || '').replace('Media Clip', 'Media clip').replace('Media Sequencer', 'Media sequencer'); return `<div class="ach ${src ? '' : 'dis'}" data-src="${src || ''}"><div class="an">${n}</div><div class="am"><div class="dm" data-m="${key}"><i></i></div><input type="range" class="fad" min="0" max="100" value="80" orient="vertical"></div><button class="mu">MUTE</button><div class="db">-6 dB</div></div>`; };
const TRS = [['Cut','CUT'],['Fade','FADE'],['Swipe','SWIPE'],['Slide','SLIDE'],['Stinger','STINGER'],['Luma Wipe','LUMA'],['Fade to Color','COLOR']];
const PIPS = ['1|2','1|2|3','2x2','1+3','side','corner'];
const TABS = [['sw','INPUT'],['ddr','DDR'],['lay','LAYERS'],['aud','AUDIO'],['rep','REPLAY'],['rec','RECORD'],['stm','STREAM']];
const ovBtn = (k, l) => `<button class="mb ovb" data-ovs="${k}">${l}</button>`;
const detailHTML = () => `<div class="dc">
 <div class="sbars"><div class="sbar"><b class="sl2">RECORDING</b><button class="rdot" id="d-rec" title="Start / stop recording"></button><span class="tm" id="d-rt">00:00:00</span></div><div class="sbar"><b class="sl2">STREAMING</b><button class="rdot" id="d-stm" title="Start / stop streaming"></button><span class="tm" id="d-st">00:00:00</span></div></div>
 <div class="dtabs">${TABS.map(([k, n], i) => `<button class="dtab ${i ? '' : 'on'}" data-tab="${k}">${n}</button>`).join('')}</div>
 <div class="tp on" data-pane="sw"><div class="dtop"><div class="dsw"><div class="dh">SWITCHER</div>${busRow('pgm', 'PGM')}${busRow('prv', 'PRV')}<div class="dnote">Buttons without a scene (5, G1, G2, M2, NET) are not wired yet.</div></div>
 <div class="dpc"><div class="dh">PLAY CONTROL</div>
  <div class="pcb"><button class="mb" id="d-mix">CROSSFADE</button><button class="mb" id="d-ftb">FTB</button><button class="mb dis" id="d-pm">PIP</button><button class="mb cutb" id="d-cut">CUT</button><button class="mb autob" id="d-auto">TRANSITION</button></div>
  <div class="rate"><span>Rate</span>${[[300,'0.3s'],[500,'0.5s'],[1000,'1s'],[2000,'2s'],[3000,'3s']].map(r => `<button class="mb rb" data-rate="${r[0]}">${r[1]}</button>`).join('')}</div>
  <div class="ap"><button class="mb" id="d-ap">AUTO PLAY: OFF</button><span>Hold</span><button class="mb sq2" id="d-hm">-</button><b id="d-hv">5</b><button class="mb sq2" id="d-hp">+</button><span>s</span></div></div></div>
  <div class="dh">TRANSITIONS</div><div class="trg">${TRS.map(([k, n]) => `<button class="tt" data-trn="${k}"><i></i><span>${n}</span></button>`).join('')}</div></div>
 <div class="tp" data-pane="ddr"><div class="dh">DECKS (visual only, not wired to OBS media sources yet)</div><div class="decks">${[1, 2].map(n => `<div class="deck"><div class="dh">DDR ${n}</div>${['clip_001.mp4','clip_002.mp4','clip_003.mp4','clip_004.mp4'].map((f, i) => `<div class="dr ${i === 0 ? 'on' : ''}"><span>${i + 1}</span><span>${f}</span><span>00:0${i + 1}:1${i}</span></div>`).join('')}<div class="dctl">${['skip','left','play','pause','right','skipn'].map(x => ic(x)).join('')}</div></div>`).join('')}</div></div>
 <div class="tp" data-pane="lay"><div class="dh">OVERLAY SLOTS</div><div class="ovs">${[1, 2, 3, 4].map(n => `<div class="slot"><div class="sth">Slot ${n}</div></div>`).join('')}</div>
  <div class="ovrow">${ovBtn('Logo', 'LOGO')}${ovBtn('Score', 'SCORE')}${ovBtn('Ticker', 'TICKER')}${ovBtn('Lower third', 'LOWER THIRD')}</div><div class="dnote">Each button shows or hides an OBS source with the same name in the current scene (Logo, Score, Ticker, Lower third). If it does not exist in OBS, only the preview placeholder changes.</div>
  <div class="dh" style="margin-top:10px">PIP LAYOUTS (visual only)</div><div class="pipg">${PIPS.map(p => `<div class="pip"><div class="pg2 p-${p.replace(/[^a-z0-9]/g, '')}"></div><span>${p}</span></div>`).join('')}</div></div>
 <div class="tp" data-pane="aud"><div class="dh">AUDIO MIXER</div><div class="amix">${CHS.map(chan).join('')}</div></div>
 <div class="tp" data-pane="rep"><div class="dh">REPLAY (visual only, not built yet)</div><div class="dnote">Replay needs a capture buffer. Planned as a later step.</div></div>
 <div class="tp" data-pane="rec"><div class="dh">RECORD</div><div class="pcb"><button class="mb" id="d-r1">START / STOP</button><button class="mb" id="d-r2">PAUSE / RESUME</button></div><div class="dnote">Uses the OBS recording output. File name and folder are set in OBS.</div></div>
 <div class="tp" data-pane="stm"><div class="dh">STREAM</div><div class="pcb"><button class="mb" id="d-s1">START / STOP</button></div><div class="dnote">Uses the OBS stream output. Service and key are set in OBS. A second stream needs the multi-RTMP plugin (not wired).</div></div>
</div>`;
function initDetail() {
  const tr = (k) => safe(req('SetCurrentProgramScene', { sceneName: k }));
  $$('.bb').forEach(b => b.onclick = () => { if (!b.dataset.scene) return; safe(req(b.dataset.bus === 'pgm' ? 'SetCurrentProgramScene' : 'SetCurrentPreviewScene', { sceneName: b.dataset.scene })); });
  $('#d-mix').onclick = $('#d-auto').onclick = () => safe(req('TriggerStudioModeTransition'));
  $('#d-cut').onclick = () => $('#cut').click(); $('#d-ftb').onclick = () => $('#ftb').click();
  $$('.rb').forEach(b => b.onclick = () => { safe(req('SetCurrentSceneTransitionDuration', { transitionDuration: +b.dataset.rate })); $$('.rb').forEach(x => x.classList.toggle('sel', x === b)); });
  const names = ['Input 1', 'Input 2', 'Input 3', 'Input 4']; let hold = 5, ap = null, ai = 0;
  $('#d-hm').onclick = () => { hold = Math.max(1, hold - 1); $('#d-hv').textContent = hold; }; $('#d-hp').onclick = () => { hold = Math.min(60, hold + 1); $('#d-hv').textContent = hold; };
  $('#d-ap').onclick = () => { if (ap) { clearInterval(ap); ap = null; } else { const step = () => { ai = (ai + 1) % names.length; safe(req('SetCurrentPreviewScene', { sceneName: names[ai] }).then(() => req('TriggerStudioModeTransition'))); }; ap = setInterval(step, 1000); let n = 0; clearInterval(ap); ap = setInterval(() => { if (++n >= hold) { n = 0; step(); } }, 1000); }
    $('#d-ap').textContent = 'AUTO PLAY: ' + (ap ? 'ON' : 'OFF'); $('#d-ap').classList.toggle('sel', !!ap); };
  $$('.ach').forEach(c => { const src = c.dataset.src; if (!src) return; const f = $('.fad', c), db = $('.db', c);
    const dB = v => v <= 0 ? -60 : Math.round((v / 100) * 60 - 60);
    f.oninput = () => { const d = dB(+f.value); db.textContent = (d <= -60 ? '-inf' : d) + ' dB'; safe(req('SetInputVolume', { inputName: src, inputVolumeDb: d <= -60 ? -100 : d })); };
    $('.mu', c).onclick = e => { const m = !e.target.classList.contains('on'); e.target.classList.toggle('on', m); safe(req('SetInputMute', { inputName: src, inputMuted: m })); }; });

  $$('.dtab').forEach(t => t.onclick = () => { $$('.dtab').forEach(x => x.classList.toggle('on', x === t)); $$('.tp').forEach(p => p.classList.toggle('on', p.dataset.pane === t.dataset.tab)); });
  $('#d-rec').onclick = $('#d-r1').onclick = () => $('#rec').click(); $('#d-r2').onclick = () => $('#pause').click();
  $('#d-stm').onclick = $('#d-s1').onclick = () => safe(req(S.stream ? 'StopStream' : 'StartStream'));
  $$('.tt').forEach(b => b.onclick = () => { safe(req('SetCurrentSceneTransition', { transitionName: b.dataset.trn })); S.trans = b.dataset.trn; render(); });
  const MAPOV = { 'Logo': 'Logo', 'Ticker': 'Ticker' };
  $$('.ovb').forEach(b => b.onclick = async () => { const n = b.dataset.ovs, on = !b.classList.contains('on'); b.classList.toggle('on', on);
    if (MAPOV[n]) { const t = $(`.tgb[data-ov="${MAPOV[n]}"]`); if (t && t.classList.contains('on') !== on) t.click(); }
    else $('#pgm .lt').style.display = on ? '' : 'none';
    try { const id = (await req('GetSceneItemId', { sceneName: S.prog, sourceName: n })).sceneItemId; await req('SetSceneItemEnabled', { sceneName: S.prog, sceneItemId: id, sceneItemEnabled: on }); } catch (e) { console.warn('no OBS source', n); } });
  setInterval(() => { $('#d-rt').textContent = S.rec ? hms(Date.now() - S.t0) : '00:00:00'; $('#d-st').textContent = S.stream ? hms(Date.now() - S.s0) : '00:00:00'; $('#d-rec').classList.toggle('live', S.rec); $('#d-stm').classList.toggle('live', S.stream); $$('.tt').forEach(b => b.classList.toggle('sel', b.dataset.trn === S.trans)); }, 400);
  const _r = render; window.detailRender = () => { $$('.bb').forEach(b => { const s = b.dataset.scene; if (!s) return; const cur = b.dataset.bus === 'pgm' ? S.prog : S.prev; b.classList.toggle('act', s.toLowerCase() === (cur || '').toLowerCase()); }); };
  render = () => { _r(); detailRender(); }; detailRender();
}
