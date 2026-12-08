// Launcher / splash: setup panel, Start, "Loading Devices..." checks, error dialog. Own artwork.
const LAUNCH_INPUTS = [['Input 1','Camera (HD)','Embedded'],['Input 2','Camera (HD)','Embedded'],['Input 3','Network (NDI)','Network'],['Input 4','Network (NDI)','Network'],['Input 5','Capture card','Line in'],['Input 6','Media file','Embedded']];
const VT = ['Camera (HD)','Camera (SD 4:3)','Capture card','Network (NDI)','Media file'], AT = ['Embedded','Line in','Network'];
const sel = (opts, cur) => `<select>${opts.map(o => `<option ${o === cur ? 'selected' : ''}>${o}</option>`).join('')}</select>`;
const monitor = (t, green, res, ar) => `<div class="lmon"><svg viewBox="0 0 120 90"><rect x="4" y="4" width="112" height="66" rx="3" fill="#2b2f36" stroke="#9aa1ad" stroke-width="5"/><rect x="10" y="10" width="100" height="54" fill="#1b1e24"/><path d="M45 70h30l8 14H37z" fill="#9aa1ad"/><text x="60" y="48" text-anchor="middle" font-size="30" font-weight="700" fill="${green ? '#3be0a6' : '#cfd5df'}" font-family="Arial">${t}</text></svg><div class="lt1"><span>Resolution:</span><b>${res}</b></div><div class="lt1"><span>Aspect Ratio:</span><b>${ar}</b></div></div>`;
const RES = [{k:'4K',w:3840,h:2160,label:'4K UHD',logo:true},{k:'2K',w:2560,h:1440,label:'2K QHD'},{k:'1080P',w:1920,h:1080,label:'1080P Full HD'}];
let RSEL = +(localStorage.getItem('res') || 2);
const tile = (r, i) => `<div class="rt ${i === RSEL ? 'sel' : ''}" data-i="${i}"><svg viewBox="0 0 120 90"><rect x="4" y="4" width="112" height="66" rx="3" fill="#2b2f36" stroke="#9aa1ad" stroke-width="5"/><rect x="10" y="10" width="100" height="54" fill="#1b1e24"/><path d="M45 70h30l8 14H37z" fill="#9aa1ad"/>${r.logo ? '<circle cx="34" cy="22" r="9" fill="#e8ecf2"/><path d="M31 17l8 5-8 5z" fill="#1b1e24"/>' : ''}<text x="60" y="${r.logo ? 52 : 46}" text-anchor="middle" font-size="${r.k === '1080P' ? 22 : 28}" font-weight="700" fill="#cfd5df" font-family="Arial">${r.k}</text></svg><div class="lt1"><span>Resolution:</span><b>${r.w}x${r.h}</b></div><div class="lt1"><span>Aspect Ratio:</span><b>16:9</b></div></div>`;
const device = `<svg viewBox="0 0 300 260" class="hero"><defs><radialGradient id="gl" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#27e0ff" stop-opacity=".9"/><stop offset="1" stop-color="#27e0ff" stop-opacity="0"/></radialGradient><linearGradient id="bm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#27e0ff" stop-opacity=".0"/><stop offset="1" stop-color="#27e0ff" stop-opacity=".55"/></linearGradient></defs>
 <ellipse cx="150" cy="225" rx="130" ry="26" fill="url(#gl)" opacity=".5"/><ellipse cx="150" cy="222" rx="95" ry="17" fill="none" stroke="#27e0ff" stroke-width="3"/><ellipse cx="150" cy="222" rx="60" ry="10" fill="none" stroke="#27e0ff" stroke-width="2"/>
 <path d="M115 215L95 130h110l-20 85z" fill="url(#bm)"/>
 <g fill="none" stroke="#27e0ff" stroke-width="1.6" opacity=".95"><path d="M40 60l120-22 100 20-8 70-112 22-100-18z"/><path d="M40 60l12 62 100 20M260 58l-8 70M160 38l-8 92"/>${[0,1,2,3,4].map(i => `<path d="M${52 + i * 20} ${63 + i * 3}l-4 60"/>`).join('')}${[0,1,2,3].map(i => `<circle cx="${178 + (i % 2) * 22}" cy="${86 + Math.floor(i / 2) * 20}" r="6"/>`).join('')}<rect x="52" y="112" width="40" height="8"/></g></svg>`;
const wordmark = `<div class="lword"><svg viewBox="0 0 64 64" width="58" height="58"><circle cx="32" cy="32" r="30" fill="#e8ecf2"/><path d="M24 16l26 16-26 16z" fill="#1b1e24"/><path d="M14 36l12-6-3 8 10-2-14 18 2-12z" fill="#ffc400"/></svg><div><b>REMIX</b><small>switcher</small></div></div><div class="ltag">connect. mix. stream.</div>`;
function launcherHTML() { return `<div id="launcher"><div class="dots"></div>
 <div class="lleft">${wordmark}${device}</div>
 <div class="lright"><div class="lsess"><h2>Session</h2><div class="srow"><select id="sess"><option>My event</option><option>Studio A</option></select><span class="ico">${ic('gear')}</span></div></div>
  <div class="lres" id="lres">${RES.map((r,i)=>tile(r,i)).join('')}</div>
  <div class="lbtns"><button class="lb" id="lstart">START</button><button class="lb" id="lclose">CLOSE</button></div></div>
 <div class="lload" id="lload"></div>
 <div class="lmodal" id="lmodal"><div class="lmt"><span id="mtitle">Remix Switcher</span><i class="lmx">&#10005;</i></div><div class="lmbody"><span class="lmi" id="micon">i</span><div id="mmsg"></div></div><div class="lmf"><button class="okb" id="mok">OK</button></div></div></div>`; }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const CHECKS = [
 ['Checking files', async () => { for (const f of ['style.css','theme.css','theme.js','art.js','ui.js','app.js','launcher.js']) { const r = await fetch(f); if (!r.ok) throw 'Missing file ' + f; } }],
 ['Checking codecs', async () => { const v = document.createElement('video'); const need = { 'H.264': 'video/mp4; codecs="avc1.42E01E"', 'VP8': 'video/webm; codecs="vp8"', 'Opus': 'audio/webm; codecs="opus"' }; const bad = Object.keys(need).filter(k => !v.canPlayType(need[k]) && !(window.MediaSource && MediaSource.isTypeSupported(need[k]))); if (bad.length) throw 'Codec not available: ' + bad.join(', '); }],
 ['Connecting to OBS (obs-websocket)', async () => { for (let i = 0; i < 8 && !(ws && ws.readyState === 1 && $('#conn').classList.contains('on')); i++) await sleep(300); if (!$('#conn').classList.contains('on')) throw 'OBS is not reachable on ' + URL_WS; }],
 ['Checking scenes', async () => { const l = (await req('GetSceneList')).scenes.map(s => s.sceneName.toLowerCase()); const miss = ['Input 1','Input 2','Input 3','Input 4'].filter(n => !l.includes(n.toLowerCase())); if (miss.length) throw 'Scene missing in OBS: ' + miss.join(', '); }],

 ['Setting output resolution', async () => { const r = RES[RSEL]; try { await req('SetVideoSettings', { baseWidth: r.w, baseHeight: r.h, outputWidth: r.w, outputHeight: r.h }); } catch (e) { throw 'OBS refused ' + r.w + 'x' + r.h + ' (stop streaming/recording first): ' + e; } const f = $('.fmt'); if (f) f.textContent = r.k + ' ' + r.w + 'x' + r.h + ' 16:9'; }],
];
function lmodal(msg) { $('#mmsg').textContent = msg; $('#lmodal').style.display = 'block'; }
async function runStart() {
  const L = $('#lload'); L.style.display = 'block'; $('#lstart').disabled = true; const rows = [];
  const draw = h => L.innerHTML = '<div>Loading Devices...</div><div class="st">' + rows.join('') + (h || '') + '</div>';
  draw();
  for (const [name, fn] of CHECKS) {
    rows.push(`<div>${name}...</div>`); draw(); await sleep(350);
    try { await fn(); rows[rows.length - 1] = `<div>${name}: <span class="ok">OK</span></div>`; }
    catch (e) { rows[rows.length - 1] = `<div>${name}: <span class="bad">FAILED</span></div>`; draw(); lmodal('Failed To Initialize Device. ' + name + ' failed: ' + e + ' (Error 0x0000003)'); $('#lstart').disabled = false; return; }
  }
  draw(); await sleep(500); $('#launcher').classList.add('hide');
}
function initLauncher() {
  const d = document.createElement('div'); d.innerHTML = launcherHTML(); document.body.appendChild(d.firstChild);
  $$('.rt').forEach(t => t.onclick = () => { RSEL = +t.dataset.i; localStorage.setItem('res', RSEL); $$('.rt').forEach(x => x.classList.toggle('sel', x === t)); });
  $('#lstart').onclick = runStart; $('#lclose').onclick = () => window.close(); $('#mok').onclick = () => $('#lmodal').style.display = 'none';
  if (new URLSearchParams(location.search).has('nolauncher')) $('#launcher').classList.add('hide');
}
