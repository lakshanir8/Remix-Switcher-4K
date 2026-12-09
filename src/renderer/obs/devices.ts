import { obsCall } from '../store';
// Capture devices as OBS itself sees them. Read from obs-websocket: GetInputKindList (which source types exist),
// then GetInputPropertiesListPropertyItems (the device dropdown of a source). Nothing is guessed here.
export type DevKind = { kind: string; label: string; prop: string; how: string };
export const DEV_KINDS: DevKind[] = [
  { kind: 'decklink-input', label: 'Blackmagic (DeckLink: HDMI/SDI cards, UltraStudio)', prop: 'device_hash', how: 'Blackmagic Desktop Video driver' },
  { kind: 'dshow_input', label: 'Video capture device (Windows, DirectShow/UVC)', prop: 'video_device_id', how: 'USB capture cards, webcams, Web Presenter in webcam mode' },
  { kind: 'v4l2_input', label: 'Video capture device (Linux, V4L2/UVC)', prop: 'device_id', how: 'USB capture cards, webcams' },
  { kind: 'av_capture_input_v2', label: 'Video capture device (macOS, AVFoundation)', prop: 'device', how: 'USB capture cards, webcams' },
  { kind: 'av_capture_input', label: 'Video capture device (macOS, older)', prop: 'device', how: 'USB capture cards, webcams' },
  { kind: 'ndi_source', label: 'NDI (network video, needs the free NDI/DistroAV plugin)', prop: 'ndi_source_name', how: 'NDI senders on the network' },
];
export type Dev = { kind: string; name: string; value: string; enabled: boolean; tag: string };
export type Scan = { ok: boolean; err?: string; obs?: string; kinds: { k: DevKind; present: boolean; items: Dev[]; note: string }[]; probed: boolean };
// A label hint from the device name only. It is a hint, not proof of the hardware.
export const tagOf = (name: string): string => /pibox|vc[-_ ]?303/i.test(name) ? 'PiBOX (by name)' : /decklink|ultrastudio|blackmagic|web ?presenter|atem|intensity/i.test(name) ? 'Blackmagic (by name)' : /cam ?link|elgato|game capture|hd60/i.test(name) ? 'Elgato (by name)' : /magewell|usb capture|pro capture/i.test(name) ? 'Magewell (by name)' : /maxtron|matrox|mura|maevex/i.test(name) ? 'Maxtron/Matrox (by name)' : '';
const items = async (inputName: string, prop: string): Promise<any[] | null> => { const r = await obsCall('GetInputPropertiesListPropertyItems', { inputName, propertyName: prop }); return r.ok ? (r.data.propertyItems ?? []) : null; };
const toDev = (k: DevKind, it: any): Dev => ({ kind: k.kind, name: String(it.itemName ?? ''), value: String(it.itemValue ?? ''), enabled: it.itemEnabled !== false, tag: tagOf(String(it.itemName ?? '')) });
// probe=false reads only sources already in OBS. probe=true adds a hidden temporary scene+source per kind, reads its list, then removes both.
export async function scanDevices(probe: boolean): Promise<Scan> {
  const v = await obsCall('GetVersion'); if (!v.ok) return { ok: false, err: 'OBS is not connected (' + v.err + ')', kinds: [], probed: probe };
  const kl = await obsCall('GetInputKindList', { unversioned: false }); const have: string[] = kl.ok ? kl.data.inputKinds : [];
  const out: Scan['kinds'] = [];
  const tmpScene = '__remix_probe_scene'; let made = false;
  try {
    for (const k of DEV_KINDS) {
      if (!have.includes(k.kind)) { out.push({ k, present: false, items: [], note: 'This OBS has no "' + k.kind + '" source type.' }); continue; }
      const il = await obsCall('GetInputList', { inputKind: k.kind }); const names: string[] = il.ok ? (il.data.inputs ?? []).map((i: any) => i.inputName) : [];
      let list: any[] | null = null; let note = '';
      for (const n of names) { list = await items(n, k.prop); if (list) { note = 'Read from the existing source "' + n + '".'; break; } }
      if (!list && probe) {
        if (!made) { const c = await obsCall('CreateScene', { sceneName: tmpScene }); made = c.ok; }
        const nm = '__remix_probe_' + k.kind;
        const c = await obsCall('CreateInput', { sceneName: tmpScene, inputName: nm, inputKind: k.kind, sceneItemEnabled: false });
        if (c.ok) { list = await items(nm, k.prop); await obsCall('RemoveInput', { inputName: nm }); note = 'Read with a temporary source, now removed.'; } else note = 'OBS refused a temporary source: ' + c.err;
      }
      if (!list && !note) note = 'No source of this type in OBS yet. Use "Scan with temporary source".';
      if (list && !list.length) note += ' No devices listed.';
      out.push({ k, present: true, items: (list ?? []).filter(i => String(i.itemValue ?? '') !== '').map(i => toDev(k, i)), note });
    }
  } finally { if (made) await obsCall('RemoveScene', { sceneName: tmpScene }); }
  return { ok: true, obs: v.data.obsVersion, kinds: out, probed: probe };
}
// Add a found device as a new source (kept disabled in no scene: it is created in the given scene, enabled).
export async function addDevice(scene: string, d: Dev, name: string) {
  const k = DEV_KINDS.find(x => x.kind === d.kind)!;
  return obsCall('CreateInput', { sceneName: scene, inputName: name, inputKind: d.kind, inputSettings: { [k.prop]: d.value }, sceneItemEnabled: true });
}
