import { create } from 'zustand';
import { ObsClient } from './obs/client';
import { setupObs } from './obs/setup';
import { preflight, repair, Check } from './preflight';
import { raiseFromRequest, makeWatcher } from './alerts';
export type BootStep = { label: string; info: string; status: 'run' | 'ok' | 'warn' | 'block'; fix?: 'setup' | 'recq' | 'restart'; help?: string };
export type Boot = { steps: BootStep[]; pct: number; phase: 'idle' | 'running' | 'ready' | 'blocked' };

export const INPUTS = ['Input 1', 'Input 2', 'Input 3', 'Input 4'] as const;
export const MEDIA = ['Media Clip', 'Media Sequencer'] as const;
export const TRANSITIONS: [string, string][] = [['Cut', 'CUT'], ['Fade', 'FADE'], ['Swipe', 'SWIPE'], ['Slide', 'SLIDE'], ['Stinger', 'STINGER'], ['Luma Wipe', 'LUMA'], ['Fade to Color', 'COLOR']];
export const THEMES = [['bluegrey', 'Studio blue-grey'], ['oled', 'OLED black'], ['glass', 'Glassmorphic']] as const;
export const RES = { '4K': [3840, 2160], '2K': [2560, 1440], '1080P': [1920, 1080] } as const;
export type ResKey = keyof typeof RES;
export type Enc = 'auto' | 'nvenc' | 'amd' | 'qsv' | 'apple_h264' | 'x264';
export const ENC_LABEL: Record<Enc, string> = { auto: 'Auto (best fit for this computer)', nvenc: 'NVIDIA NVENC', amd: 'AMD (AMF)', qsv: 'Intel QuickSync (integrated GPU)', apple_h264: 'Apple VideoToolbox', x264: 'CPU (x264, works everywhere)' };
// Auto pick from the hardware check. Hybrid laptops: a dedicated card beats the integrated GPU.
export function autoEnc(gpus: string[], platform: string): Enc { const g = gpus.join(' ').toLowerCase(); if (/nvidia|geforce|rtx|gtx|quadro/.test(g)) return 'nvenc'; if (/amd|radeon/.test(g)) return 'amd'; if (platform === 'darwin') return 'apple_h264'; if (/intel/.test(g)) return 'qsv'; return 'x264'; }
export type Format = '16:9' | '9:16' | 'both';

type S = {
  boot: Boot; openApp: () => void; fixStep: (i: number) => Promise<void>;
  obsNote: string; obsState: string; obsManaged: boolean;
  online: boolean; launched: boolean; res: ResKey; res2: ResKey; format: Format; enc: Enc; vertical: boolean; theme: number; error: string | null; checking: string | null;
  prog: string; prev: string; trans: string; rate: number;
  trStart: number; lastRecPath: string; rec: boolean; paused: boolean; recT0: number; stream: boolean; streamT0: number;
  overlays: Record<string, boolean>; dockOpen: boolean; faders: Record<string, number>;
  start: (url?: string) => Promise<void>; connect: (url?: string) => Promise<void>;
  preview: (s: string) => void; program: (s: string) => void; cut: () => void; mix: () => void; ftb: () => void;
  setTrans: (t: string) => void; setRate: (ms: number) => void;
  toggleRec: () => void; togglePause: () => void; toggleStream: () => void;
  setVolume: (input: string, f: number) => void; setAudio: (input: string, mute: boolean, f: number, gainDb: number) => void; toggleOverlay: (n: string) => void;
  setTheme: (i: number) => void; set: (p: Partial<S>) => void;
};
// Meter levels live outside the main store so 10 updates a second do not re-render everything.
export const useLevels = create<{ lv: Record<string, number> }>(() => ({ lv: {} }));
let client: ObsClient | undefined;
export const CAPLOG = 'remix-caplog';
export const addCapLog = (m: string) => { try { const a = JSON.parse(localStorage.getItem(CAPLOG) || '[]'); a.push(new Date().toLocaleTimeString('en-GB') + '  ' + m); localStorage.setItem(CAPLOG, JSON.stringify(a.slice(-300))); window.dispatchEvent(new Event('remix-caplog')); } catch { /* ignore */ } };
const q = (type: string, data: object = {}) => client ? client.request(type, data).catch(e => { console.warn('OBS request failed:', type, e); raiseFromRequest(e, type); return undefined; }) : Promise.resolve(undefined);
const dbOf = (f: number) => (f <= 0.02 ? -100 : Math.round(f * 60 - 60));

export const useStore = create<S>((set, get) => ({
  boot: { steps: [], pct: 0, phase: 'idle' }, online: false, launched: false, obsNote: '', obsState: '', obsManaged: false, res: (localStorage.getItem('remix-res') as ResKey) || '1080P', res2: (localStorage.getItem('remix-res2') as ResKey) || '1080P', format: (localStorage.getItem('remix-format') as Format) || '16:9', enc: (localStorage.getItem('remix-enc') as Enc) || 'auto', vertical: localStorage.getItem('remix-format') === '9:16', theme: +(localStorage.getItem('theme3') || 0), error: null, checking: null,
  prog: '', prev: '', trans: 'Fade', rate: 500, trStart: 0, lastRecPath: '', rec: false, paused: false, recT0: 0, stream: false, streamT0: 0,
  overlays: {}, dockOpen: false, faders: {},
  set: p => set(p),
  connect: async (url = new URLSearchParams(location.search).get('ws') || 'ws://127.0.0.1:4455') => {
    client?.close();
    // Bundled/managed OBS: the app starts it and gives us its password. Otherwise use the password the user typed (or ?pw=).
    const bridge = (window as any).remixObs; let pw = new URLSearchParams(location.search).get('pw') || localStorage.getItem('remix-obs-pw') || undefined;
    if (bridge && !new URLSearchParams(location.search).get('ws')) { try { const i = await bridge.ensure(); set({ obsNote: i.note, obsState: i.state, obsManaged: i.managed }); if (i.password) { pw = i.password; localStorage.setItem('remix-obs-pw', pw!); } } catch (e) { console.warn('OBS launcher failed', e); } }
    const mine = new ObsClient(url, (t, d) => {
      if (t === 'CurrentProgramSceneChanged') set({ prog: d.sceneName });
      else if (t === 'CurrentPreviewSceneChanged') set({ prev: d.sceneName });
      else if (t === 'SceneTransitionStarted') set({ trStart: Date.now() });
      else if (t === 'SceneTransitionEnded') set({ trStart: 0 });
      else if (t === 'StreamStateChanged') set({ stream: d.outputActive, streamT0: d.outputActive ? Date.now() : 0 });
      else if (t === 'RecordStateChanged') { set({ rec: d.outputActive, paused: false, recT0: d.outputActive ? Date.now() : 0 }); if (d.outputState === 'OBS_WEBSOCKET_OUTPUT_STARTED') addCapLog('OBS: recording started'); else if (d.outputState === 'OBS_WEBSOCKET_OUTPUT_STOPPED') { addCapLog('OBS: recording stopped' + (d.outputPath ? ', file ' + d.outputPath : '')); if (d.outputPath) set({ lastRecPath: String(d.outputPath) }); } }
      else if (t === 'InputVolumeMeters') { const lv: Record<string, number> = {}; for (const i of d.inputs) lv[i.inputName] = Math.max(0, ...i.inputLevelsMul.map((c: number[]) => c[0] || 0)); useLevels.setState({ lv }); }
    }, async open => {
      set({ online: open }); if (!open) return;
      const sl = await q('GetSceneList'); if (sl) set({ prog: sl.currentProgramSceneName, prev: sl.currentPreviewSceneName });
      const t = await q('GetSceneTransitionList'); if (t) set({ trans: t.currentSceneTransitionName });
      const r = await q('GetRecordStatus'); if (r) set({ rec: r.outputActive, paused: r.outputPaused, recT0: r.outputActive ? Date.now() - (r.outputDuration || 0) : 0 });
      const s = await q('GetStreamStatus'); if (s) set({ stream: s.outputActive, streamT0: s.outputActive ? Date.now() - (s.outputDuration || 0) : 0 });
    }, pw);
    client = mine; mine.connect();
  },
  // Startup check ("mini installer"): live list of steps with info and a real progress bar. Ends in phase ready (no blockers) or blocked.
  start: async () => {
    const { res, res2, format } = get(); const vertical = format === '9:16'; localStorage.setItem('remix-format', format); localStorage.setItem('remix-res', res); localStorage.setItem('remix-res2', res2); const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
    let planned = 7 + (get().format === 'both' ? 1 : 0); const steps: BootStep[] = [];
    const pctNow = () => Math.min(99, Math.round(steps.filter(x => x.status !== 'run').length / planned * 100));
    const push = (label: string, info = '', status: BootStep['status'] = 'run') => { steps.push({ label, info, status }); set({ boot: { steps: [...steps], pct: pctNow(), phase: 'running' } }); return steps.length - 1; };
    const fin = (i: number, status: BootStep['status'], info?: string) => { steps[i] = { ...steps[i], status, info: info ?? steps[i].info }; set({ boot: { steps: [...steps], pct: pctNow(), phase: 'running' } }); };
    set({ checking: null, error: null, boot: { steps: [], pct: 0, phase: 'running' } });
    const bridge = (window as any).remixObs;
    let i = push('OBS program files', bridge ? 'Looking for the bundled OBS...' : 'Browser mode: using an OBS that is already running'); await wait(300);
    const inf = bridge ? await bridge.info().catch(() => null) : null;
    fin(i, inf && ['bad-bundle', 'missing'].includes(inf.state) ? 'block' : 'ok', inf ? (inf.exe ? inf.exe + ' | ' : '') + (inf.note || inf.state) : 'No launcher bridge');
    i = push('OBS integrity (SHA-256)', ''); await wait(250); fin(i, inf?.state === 'bad-bundle' ? 'block' : inf?.managed ? 'ok' : 'warn', inf?.managed ? 'Bundled OBS binary matches its manifest' : 'Not the bundled OBS, integrity not checked');
    i = push('Starting OBS and connecting to WebSocket', 'port 4455');
    for (let k = 0; k < 60 && !get().online && !['missing', 'bad-bundle'].includes(get().obsState); k++) { await wait(500); if (k % 4 === 3) fin(i, 'run', `Waiting for OBS... ${Math.round((k + 1) / 2)} s`); if (client?.authFailed) break; }
    if (!get().online) { fin(i, 'block', client?.authFailed ? 'OBS wants a password. Open the app anyway, then type it in Pre-Flight (top bar).' : get().obsNote || 'OBS WebSocket is not reachable on 127.0.0.1:4455'); steps[i].fix = 'restart'; steps[i].help = 'Steps: 1) press Restart OBS. 2) If it still fails, close other OBS windows and press Retry. 3) With your own OBS: Tools > WebSocket Server Settings > Enable (port 4455). You can also press Open anyway and fix it later from Pre-Flight.'; return set({ boot: { steps: [...steps], pct: get().boot.pct, phase: 'blocked' } }); }
    fin(i, 'ok', 'Connected' + (get().obsManaged ? ' (private password)' : ''));
    i = push('Creating missing scenes and sources', 'adds only, never deletes');
    
    if (client) { try { const r = await setupObs(client); for (let k = 0; k < 10; k++) { const m = await q('GetStudioModeEnabled'); if (m?.studioModeEnabled) break; await wait(300); } fin(i, r.skipped.length ? 'warn' : 'ok', r.added.length ? `Added ${r.added.length} items: ${r.added.slice(0, 4).join(', ')}${r.added.length > 4 ? '...' : ''}` : 'Everything already there' + (r.skipped.length ? ', skipped ' + r.skipped.length : '')); } catch (e) { console.error('[remix] setup failed', e); fin(i, 'warn', 'Some scenes or sources could not be added. Press Retry. If it repeats, open Pre-Flight in the app for details.'); } } else fin(i, 'ok', 'Everything already there');
    const sl = await q('GetSceneList'); set({ prog: sl?.currentProgramSceneName ?? get().prog, prev: sl?.currentPreviewSceneName ?? get().prev });
    i = push('Video size', `${res}${vertical ? ' vertical' : ''}`); const [w, h] = RES[res];
    const vs = await q('SetVideoSettings', { baseWidth: vertical ? h : w, baseHeight: vertical ? w : h, outputWidth: vertical ? h : w, outputHeight: vertical ? w : h });
    fin(i, vs === undefined ? 'warn' : 'ok', vs === undefined ? 'OBS refused (is it recording or streaming?)' : `${vertical ? h : w}x${vertical ? w : h}`);
    if (format === 'both') {
      const [vw, vh] = RES[res2]; i = push('Vertical canvas (9:16)', `${vh}x${vw} next to ${w}x${h}`);
      const v = await q('CallVendorRequest', { vendorName: 'aitum-vertical-canvas', requestType: 'version', requestData: {} });
      if (v === undefined) fin(i, 'warn', 'Vertical canvas plugin not found in OBS. Running 16:9 only. Install the Aitum Vertical plugin (free, GPL v2) to get both.');
      else { fin(i, 'ok', `Plugin answers (${JSON.stringify(v.responseData?.version ?? v.responseData ?? 'ok').slice(0, 30)}). Canvas size is set in the plugin: ${vh}x${vw}`); }
    }
    { const e = get().enc; localStorage.setItem('remix-enc', e); const hw = await (window as any).remixHw?.info().catch(() => null); const pick: Enc = e === 'auto' ? autoEnc(hw?.gpus || [], hw?.platform || '') : e; i = push('Video encoder', `${ENC_LABEL[e]}${e === 'auto' ? ' -> ' + ENC_LABEL[pick] : ''}`);
      const a = await q('SetProfileParameter', { parameterCategory: 'SimpleOutput', parameterName: 'StreamEncoder', parameterValue: pick }); const b = await q('SetProfileParameter', { parameterCategory: 'SimpleOutput', parameterName: 'RecEncoder', parameterValue: pick });
      fin(i, a === undefined || b === undefined ? 'warn' : 'ok', a === undefined ? 'OBS refused the encoder setting. Left as it was.' : `Set to ${ENC_LABEL[pick]}. Not proven to work until a test record runs (Test my computer).`); }
    let checks = await Promise.race([preflight(), new Promise<Check[]>(r => setTimeout(() => r([{ level: 'block', label: 'OBS answers in time', note: 'OBS did not answer within 20 seconds. It may be busy or frozen.', fix: 'restart', help: 'Press Restart OBS, then Retry. Your files are not touched.' }]), 20000))]);
    // Auto repair: fixes that only touch OBS setup run by themselves, once.
    const auto = [...new Set(checks.filter(c => c.level !== 'ok' && (c.fix === 'setup' || c.fix === 'recq')).map(c => c.fix!))];
    for (const f of auto) { const j = push('Auto repair: ' + (f === 'setup' ? 'scenes, sources, Studio Mode' : 'record quality for pause'), ''); const msg = await repair(f); await wait(400); fin(j, 'ok', msg); }
    if (auto.length) { await wait(500); checks = await preflight(); }
    let blocked = false;
    planned = steps.length + checks.length;
    for (const c of checks) { const j = push(c.label, c.note || ''); await wait(140); steps[j] = { ...steps[j], status: c.level, info: c.note || '', fix: c.fix, help: c.help }; set({ boot: { steps: [...steps], pct: pctNow(), phase: 'running' } }); if (c.level === 'block') blocked = true; }
    set({ boot: { steps: [...steps], pct: 100, phase: blocked ? 'blocked' : 'ready' } });
  },
  fixStep: async (i: number) => { const st = get().boot.steps[i]; if (!st?.fix) return; const steps = get().boot.steps.map((x, k) => k === i ? { ...x, status: 'run' as const, info: 'Repairing...' } : x); set({ boot: { ...get().boot, steps } }); const msg = await repair(st.fix); const done = get().boot.steps.map((x, k) => k === i ? { ...x, info: msg } : x); set({ boot: { ...get().boot, steps: done } }); },
  openApp: () => set({ launched: true, boot: { steps: [], pct: 0, phase: 'idle' } }),
  preview: s => { q('SetCurrentPreviewScene', { sceneName: s }); },
  program: s => { q('SetCurrentProgramScene', { sceneName: s }); },
  mix: () => { if (localStorage.getItem('remix-dir-alt') === '1') { const d = localStorage.getItem('remix-dir-last') === 'left' ? 'right' : 'left'; localStorage.setItem('remix-dir-last', d); q('SetCurrentSceneTransitionSettings', { transitionSettings: { direction: d }, overlay: true }); } set({ trStart: Date.now() }); setTimeout(() => set({ trStart: 0 }), get().rate + 300); q('TriggerStudioModeTransition'); },
  cut: async () => { const t = get().trans; await q('SetCurrentSceneTransition', { transitionName: 'Cut' }); await q('TriggerStudioModeTransition'); q('SetCurrentSceneTransition', { transitionName: t }); },
  ftb: () => { q('SetCurrentProgramScene', { sceneName: 'Black' }); },
  setTrans: t => { set({ trans: t }); q('SetCurrentSceneTransition', { transitionName: t }); },
  setRate: ms => { set({ rate: ms }); q('SetCurrentSceneTransitionDuration', { transitionDuration: ms }); },
  toggleRec: () => { const was = get().rec; if (was) watcher.markUserStop('rec'); addCapLog(was ? 'Stop requested' : 'Start requested'); q(was ? 'StopRecord' : 'StartRecord').then(r => { if (r === undefined) addCapLog('ERROR: OBS did not accept the ' + (was ? 'stop' : 'start') + ' request (check Output settings and disk)'); }); },
  togglePause: () => { const p = get().paused; q(p ? 'ResumeRecord' : 'PauseRecord').then(() => set({ paused: !p })); },
  toggleStream: () => { if (get().stream) watcher.markUserStop('stream'); q(get().stream ? 'StopStream' : 'StartStream'); },
  // 'Master' is not an OBS input: it means OBS's Desktop Audio (global audio device 1), found with GetSpecialInputs.
  setVolume: (input, f) => { set(s => ({ faders: { ...s.faders, [input]: f } })); (input === 'Master' ? masterName() : Promise.resolve(input)).then(n => n && q('SetInputVolume', { inputName: n, inputVolumeDb: dbOf(f) })); },
  // Mute and level in one call. gainDb (0 to 24) is added to the fader level and capped at OBS's +26 dB limit.
  setAudio: (input, mute, f, gainDb) => { q('SetInputMute', { inputName: input, inputMuted: mute }); q('SetInputVolume', { inputName: input, inputVolumeDb: Math.min(26, dbOf(f) + gainDb) }); },
  toggleOverlay: async n => { const on = !get().overlays[n]; set(s => ({ overlays: { ...s.overlays, [n]: on } }));
    const sc = get().prog; const r = await q('GetSceneItemId', { sceneName: sc, sourceName: n }); if (r) await q('SetSceneItemEnabled', { sceneName: sc, sceneItemId: r.sceneItemId, sceneItemEnabled: on }); },
  setTheme: i => { localStorage.setItem('theme3', String(i)); set({ theme: i }); },
}));

// Live picture of a scene from OBS (base64 data URL), or undefined when OBS has no video.
export const runSetup = async () => { if (!client) throw new Error('offline'); return setupObs(client); };
export const setObsPassword = (pw: string) => { localStorage.setItem('remix-obs-pw', pw); useStore.getState().connect(); };
export const obsNeedsPassword = () => !!client?.authFailed;
export const grab = async (sourceName: string): Promise<string | undefined> => {
  if (!client) return undefined;
  try { const r = await client.request('GetSourceScreenshot', { sourceName, imageFormat: 'jpg', imageWidth: 960, imageCompressionQuality: 70 }); return r.imageData; } catch { return undefined; }
};

// Plain OBS request for tools that need the real answer or error (pre-flight, scripts).
const watcher = makeWatcher(() => ({ stream: useStore.getState().stream, rec: useStore.getState().rec }), (t: string) => q(t));
let masterCache: string | undefined;
const masterName = async (): Promise<string | undefined> => { if (masterCache) return masterCache; const r = await obsCall('GetSpecialInputs'); masterCache = r.ok ? (r.data.desktop1 || undefined) : undefined; return masterCache; };
export const toggleMute = async (name: string) => { const g = await obsCall('GetInputMute', { inputName: name }); if (!g.ok) return; await obsCall('SetInputMute', { inputName: name, inputMuted: !g.data.inputMuted }); };
export const toggleMasterMute = async () => { const n = await masterName(); if (n) await toggleMute(n); };
export const obsCall = async (type: string, data: object = {}): Promise<{ ok: true; data: any } | { ok: false; err: string }> => {
  if (!client) return { ok: false, err: 'offline' };
  try { return { ok: true, data: await Promise.race([client.request(type, data), new Promise((_, rej) => setTimeout(() => rej(new Error('OBS did not answer ' + type + ' in 6 s')), 6000))]) }; } catch (e) { return { ok: false, err: String(e) }; }
};
