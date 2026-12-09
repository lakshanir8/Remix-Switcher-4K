import { create } from 'zustand';
import { ObsClient } from './obs/client';
import { setupObs } from './obs/setup';

export const INPUTS = ['Input 1', 'Input 2', 'Input 3', 'Input 4'] as const;
export const MEDIA = ['Media Clip', 'Media Sequencer'] as const;
export const TRANSITIONS: [string, string][] = [['Cut', 'CUT'], ['Fade', 'FADE'], ['Swipe', 'SWIPE'], ['Slide', 'SLIDE'], ['Stinger', 'STINGER'], ['Luma Wipe', 'LUMA'], ['Fade to Color', 'COLOR']];
export const THEMES = [['bluegrey', 'Studio blue-grey'], ['oled', 'OLED black'], ['glass', 'Glassmorphic']] as const;
export const RES = { '4K': [3840, 2160], '2K': [2560, 1440], '1080P': [1920, 1080] } as const;
export type ResKey = keyof typeof RES;

type S = {
  obsNote: string; obsState: string; obsManaged: boolean;
  online: boolean; launched: boolean; res: ResKey; vertical: boolean; theme: number; error: string | null; checking: string | null;
  prog: string; prev: string; trans: string; rate: number;
  rec: boolean; paused: boolean; recT0: number; stream: boolean; streamT0: number;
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
const q = (type: string, data: object = {}) => client ? client.request(type, data).catch(e => { console.warn('OBS request failed:', type, e); return undefined; }) : Promise.resolve(undefined);
const dbOf = (f: number) => (f <= 0.02 ? -100 : Math.round(f * 60 - 60));

export const useStore = create<S>((set, get) => ({
  online: false, launched: false, obsNote: '', obsState: '', obsManaged: false, res: '1080P', vertical: false, theme: +(localStorage.getItem('theme3') || 0), error: null, checking: null,
  prog: '', prev: '', trans: 'Fade', rate: 500, rec: false, paused: false, recT0: 0, stream: false, streamT0: 0,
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
      else if (t === 'StreamStateChanged') set({ stream: d.outputActive, streamT0: d.outputActive ? Date.now() : 0 });
      else if (t === 'RecordStateChanged') set({ rec: d.outputActive, paused: false, recT0: d.outputActive ? Date.now() : 0 });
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
  start: async () => {
    const { res, vertical } = get(); const step = (m: string) => { set({ checking: m }); return new Promise(r => setTimeout(r, 350)); };
    await step('Checking files...'); await step('Checking codecs...'); await step('Connecting to OBS WebSocket...');
    for (let i = 0; i < 40 && !get().online; i++) { await step('Waiting for OBS to start...'); }
    if (!get().online) { const st = get(); return set({ checking: null, error: client?.authFailed ? 'OBS wants a password. Open Pre-Flight, type the OBS WebSocket password and save it.' : st.obsManaged || st.obsNote ? 'OBS is not ready: ' + (st.obsNote || st.obsState) : 'OBS WebSocket is not reachable on 127.0.0.1:4455. Open OBS, then Tools > WebSocket Server Settings > Enable.' }); }
    await step('Checking scenes...'); const sl = await q('GetSceneList');
    const names: string[] = (sl?.scenes || []).map((s: any) => s.sceneName); let miss = INPUTS.filter(n => !names.includes(n));
    if (miss.length && client) { await step('Setting up OBS scenes and sources...'); try { await setupObs(client); } catch (e) { console.warn('OBS setup failed', e); } const s2 = await q('GetSceneList'); names.splice(0, names.length, ...(s2?.scenes || []).map((x: any) => x.sceneName)); miss = INPUTS.filter(n => !names.includes(n)); }
    if (miss.length) return set({ checking: null, error: 'OBS is missing scenes: ' + miss.join(', ') + '. Create them in OBS and try again.' });
    await step('Setting video size...'); const [w, h] = RES[res];
    await q('SetVideoSettings', { baseWidth: vertical ? h : w, baseHeight: vertical ? w : h, outputWidth: vertical ? h : w, outputHeight: vertical ? w : h });
    set({ checking: null, launched: true });
  },
  preview: s => { q('SetCurrentPreviewScene', { sceneName: s }); },
  program: s => { q('SetCurrentProgramScene', { sceneName: s }); },
  mix: () => { q('TriggerStudioModeTransition'); },
  cut: async () => { const t = get().trans; await q('SetCurrentSceneTransition', { transitionName: 'Cut' }); await q('TriggerStudioModeTransition'); q('SetCurrentSceneTransition', { transitionName: t }); },
  ftb: () => { q('SetCurrentProgramScene', { sceneName: 'Black' }); },
  setTrans: t => { set({ trans: t }); q('SetCurrentSceneTransition', { transitionName: t }); },
  setRate: ms => { set({ rate: ms }); q('SetCurrentSceneTransitionDuration', { transitionDuration: ms }); },
  toggleRec: () => { q(get().rec ? 'StopRecord' : 'StartRecord'); },
  togglePause: () => { const p = get().paused; q(p ? 'ResumeRecord' : 'PauseRecord').then(() => set({ paused: !p })); },
  toggleStream: () => { q(get().stream ? 'StopStream' : 'StartStream'); },
  setVolume: (input, f) => { set(s => ({ faders: { ...s.faders, [input]: f } })); q('SetInputVolume', { inputName: input, inputVolumeDb: dbOf(f) }); },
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
export const obsCall = async (type: string, data: object = {}): Promise<{ ok: true; data: any } | { ok: false; err: string }> => {
  if (!client) return { ok: false, err: 'offline' };
  try { return { ok: true, data: await client.request(type, data) }; } catch (e) { return { ok: false, err: String(e) }; }
};
