// Detailed streaming controls: PGM/PRV buses, play control, audio mixer. Own layout, wired to obs-websocket.
const BUS = [['1','Input 1'],['2','Input 2'],['3','Input 3'],['4','Input 4'],['5',null],['MS','Media Sequencer'],['G1',null],['G2',null],['M1','Media Clip'],['M2',null],['NET',null]];
const CHS = [['CAM 1','Input 1'],['CAM 2','Input 2'],['CAM 3','Input 3'],['CAM 4','Input 4'],['M1','Media Clip'],['MS','Media Sequencer'],['FX',null],['MASTER','Desktop Audio']];
const busRow = (cls, lab) => `<div class="brow"><span class="bl">${lab}</span>${BUS.map(([k, s]) => `<button class="bb ${cls} ${s ? '' : 'dis'}" data-bus="${cls}" data-scene="${s || ''}">${k}</button>`).join('')}</div>`;
const chan = ([n, src]) => { const key = (src || '').replace('Media Clip', 'Media clip').replace('Media Sequencer', 'Media sequencer'); return `<div class="ach ${src ? '' : 'dis'}" data-src="${src || ''}"><div class="an">${n}</div><div class="am"><div class="dm" data-m="${key}"><i></i></div><input type="range" class="fad" min="0" max="100" value="80" orient="vertical"></div><button class="mu">MUTE</button><div class="db">-6 dB</div></div>`; };
const detailHTML = () => `<div class="dc">
 <div class="dtop"><div class="dsw"><div class="dh">SWITCHER</div>${busRow('pgm', 'PGM')}${busRow('prv', 'PRV')}<div class="dnote">Buttons without a scene (5, G1, G2, M2, NET) are not wired yet.</div></div>
 <div class="dpc"><div class="dh">PLAY CONTROL</div>
  <div class="pcb"><button class="mb" id="d-mix">MIX</button><button class="mb" id="d-ftb">FTB</button><button class="mb dis" id="d-pm">P.MEDIA</button><button class="mb cutb" id="d-cut">CUT</button><button class="mb autob" id="d-auto">AUTO</button></div>
  <div class="rate"><span>Rate</span>${[[300,'0.3s'],[500,'0.5s'],[1000,'1s'],[2000,'2s'],[3000,'3s']].map(r => `<button class="mb rb" data-rate="${r[0]}">${r[1]}</button>`).join('')}</div>
  <div class="ap"><button class="mb" id="d-ap">AUTO PLAY: OFF</button><span>Hold</span><button class="mb sq2" id="d-hm">-</button><b id="d-hv">5</b><button class="mb sq2" id="d-hp">+</button><span>s</span></div></div></div>
 <div class="dh">AUDIO MIXER</div><div class="amix">${CHS.map(chan).join('')}</div></div>`;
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
  const _r = render; window.detailRender = () => { $$('.bb').forEach(b => { const s = b.dataset.scene; if (!s) return; const cur = b.dataset.bus === 'pgm' ? S.prog : S.prev; b.classList.toggle('act', s.toLowerCase() === (cur || '').toLowerCase()); }); };
  render = () => { _r(); detailRender(); }; detailRender();
}
