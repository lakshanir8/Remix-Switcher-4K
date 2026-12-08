// Detailed streaming controls: PGM/PRV buses, play control, audio mixer. Own layout, wired to obs-websocket.
const BUS = [['1','Input 1'],['2','Input 2'],['3','Input 3'],['4','Input 4'],['5',null],['MS','Media Sequencer'],['G1',null],['G2',null],['M1','Media Clip'],['M2',null],['NET',null]];
const CHS = [['CAM 1','Input 1'],['CAM 2','Input 2'],['CAM 3','Input 3'],['CAM 4','Input 4'],['M1','Media Clip'],['MS','Media Sequencer'],['FX',null],['MASTER','Desktop Audio']];
const busRow = (cls, lab) => `<div class="brow"><span class="bl">${lab}</span>${BUS.map(([k, s]) => `<button class="bb ${cls} ${s ? '' : 'dis'}" data-bus="${cls}" data-scene="${s || ''}">${k}</button>`).join('')}</div>`;
const chan = ([n, src]) => { const key = (src || '').replace('Media Clip', 'Media clip').replace('Media Sequencer', 'Media sequencer'); return `<div class="ach ${src ? '' : 'dis'}" data-src="${src || ''}"><div class="an">${n}</div><div class="am"><div class="dm" data-m="${key}"><i></i></div><input type="range" class="fad" min="0" max="100" value="80" orient="vertical"></div><button class="mu">MUTE</button><div class="db">-6 dB</div></div>`; };
const TRS = [['Cut','CUT'],['Fade','FADE'],['Swipe','SWIPE'],['Slide','SLIDE'],['Stinger','STINGER'],['Luma Wipe','LUMA'],['Fade to Color','COLOR']];
const PIPS = ['1|2','1|2|3','2x2','1+3','side','corner'];
const TABS = [['sw','INPUT'],['ddr','DDR'],['lay','LAYERS'],['aud','AUDIO'],['rep','REPLAY'],['rec','RECORD'],['stm','STREAM']];
const dockHTML = () => `<div class="dock">
 <div class="dsw"><div class="brow"><span class="bl">PGM</span>${BUS.map(([k, s]) => `<button class="bb pgm ${s ? '' : 'dis'}" data-bus="pgm" data-scene="${s || ''}">${k}</button>`).join('')}</div><div class="brow"><span class="bl">PRV</span>${BUS.map(([k, s]) => `<button class="bb prv ${s ? '' : 'dis'}" data-bus="prv" data-scene="${s || ''}">${k}</button>`).join('')}</div></div>
 <div class="trg">${TRS.map(([k, n]) => `<button class="trt" data-trn="${k}"><i></i><span>${n}</span></button>`).join('')}</div>
 <div class="dpc2"><div class="rate">${[[300,'0.3s'],[500,'0.5s'],[1000,'1s'],[2000,'2s'],[3000,'3s']].map(r => `<button class="mb rb" data-rate="${r[0]}">${r[1]}</button>`).join('')}</div>
  <div class="ap"><button class="mb" id="d-ap">AUTO PLAY: OFF</button><button class="mb sq2" id="d-hm">-</button><b id="d-hv">5</b><button class="mb sq2" id="d-hp">+</button><span>s</span></div></div>
</div>`;
function initDetail() {
  const tr = (k) => safe(req('SetCurrentProgramScene', { sceneName: k }));
  $$('.bb').forEach(b => b.onclick = () => { if (!b.dataset.scene) return; safe(req(b.dataset.bus === 'pgm' ? 'SetCurrentProgramScene' : 'SetCurrentPreviewScene', { sceneName: b.dataset.scene })); });
  $$('.rb').forEach(b => b.onclick = () => { safe(req('SetCurrentSceneTransitionDuration', { transitionDuration: +b.dataset.rate })); $$('.rb').forEach(x => x.classList.toggle('sel', x === b)); });
  const names = ['Input 1', 'Input 2', 'Input 3', 'Input 4']; let hold = 5, ap = null, ai = 0;
  $('#d-hm').onclick = () => { hold = Math.max(1, hold - 1); $('#d-hv').textContent = hold; }; $('#d-hp').onclick = () => { hold = Math.min(60, hold + 1); $('#d-hv').textContent = hold; };
  $('#d-ap').onclick = () => { if (ap) { clearInterval(ap); ap = null; } else { const step = () => { ai = (ai + 1) % names.length; safe(req('SetCurrentPreviewScene', { sceneName: names[ai] }).then(() => req('TriggerStudioModeTransition'))); }; ap = setInterval(step, 1000); let n = 0; clearInterval(ap); ap = setInterval(() => { if (++n >= hold) { n = 0; step(); } }, 1000); }
    $('#d-ap').textContent = 'AUTO PLAY: ' + (ap ? 'ON' : 'OFF'); $('#d-ap').classList.toggle('sel', !!ap); };
  const FD = { 'Input 1': 'Input 1', 'Input 2': 'Input 2', 'Input 3': 'Input 3', 'Input 4': 'Input 4', 'Media clip': 'Media Clip', 'Media sequencer': 'Media Sequencer' };
  $$('.ch').forEach(c => { const src = FD[c.dataset.n]; const sl = $('.sl', c); if (!src || !sl) return; sl.style.cursor = 'pointer';
    const set = e => { const r = sl.getBoundingClientRect(); const f = Math.min(1, Math.max(0, 1 - (e.clientY - r.top) / r.height)); const u = $('u', sl); if (u) u.style.top = (1 - f) * 100 + '%'; const d = f <= .02 ? -100 : Math.round(f * 60 - 60); safe(req('SetInputVolume', { inputName: src, inputVolumeDb: d })); };
    sl.onpointerdown = e => { sl.setPointerCapture(e.pointerId); set(e); sl.onpointermove = set; }; sl.onpointerup = () => { sl.onpointermove = null; }; });
  $$('.trt').forEach(b => b.onclick = () => { safe(req('SetCurrentSceneTransition', { transitionName: b.dataset.trn })); S.trans = b.dataset.trn; render(); });
  setInterval(() => { $$('.trt').forEach(b => b.classList.toggle('sel', b.dataset.trn === S.trans)); }, 400);
  const _r = render; window.detailRender = () => { $$('.bb').forEach(b => { const s = b.dataset.scene; if (!s) return; const cur = b.dataset.bus === 'pgm' ? S.prog : S.prev; b.classList.toggle('act', s.toLowerCase() === (cur || '').toLowerCase()); }); };
  render = () => { _r(); detailRender(); }; detailRender();
}
