import { useEffect, useState } from 'react';
import { Check, ChevronRight, ShieldCheck, Package } from 'lucide-react';
import { Hero, Mark } from '../art/Art';

// First-run setup. Steps follow a classic installer (welcome, licence, components, location, ready, installing, finished).
// Honest scope: the app is already on disk, so this wizard VERIFIES components (OBS file check) and records the user's choices. It copies nothing.
const FONT = 'Inter, -apple-system, "Segoe UI Variable", "Segoe UI", system-ui, sans-serif';
const STEPS = ['Welcome', 'Licence', 'Components', 'Location', 'Ready', 'Verifying', 'Finished'] as const;
const NOTICES = `Remix Switcher is free, open-source software. It drives OBS Studio and ships these parts, each under its own licence:

OBS Studio (GNU GPL v2 or later). Bundled program files, unmodified.
FFmpeg libraries inside OBS (GNU GPL v3 or later, built with x264).
Aitum Vertical Canvas 1.6.8 (GNU GPL v2). Source is included in third_party/obs-vertical-canvas with our changes notice. It is the 9:16 route.
Inter font (SIL Open Font License 1.1).
Lucide icons (ISC licence).

Full licence texts are in the licences folder of the app. Remix does not collect or send your data. The optional Aitum update check, when on, sends the plugin version number only.`;
export function SetupWizard({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(0); const [ok, setOk] = useState(false);
  const [plugin, setPlugin] = useState(true); const [pct, setPct] = useState(0); const [res, setRes] = useState<{ obs: string; level: 'ok' | 'warn' } | null>(null);
  useEffect(() => {
    if (STEPS[i] !== 'Verifying') return; let dead = false; setPct(0);
    (async () => {
      const bridge = (window as any).remixObs; setPct(10);
      const inf = bridge ? await bridge.info().catch(() => null) : null; if (dead) return; setPct(70);
      await new Promise(r => setTimeout(r, 500)); if (dead) return; setPct(100);
      setRes(inf?.managed ? { obs: 'Bundled OBS found and its files match the manifest.', level: 'ok' } : { obs: inf ? (inf.note || inf.state) : 'No bundled OBS here (browser mode). Remix will use an OBS that is already running.', level: 'warn' });
      localStorage.setItem('remix-want-vertical', plugin ? '1' : '0'); setTimeout(() => { if (!dead) setI(6); }, 600);
    })(); return () => { dead = true; };
  }, [i]);
  const next = () => setI(Math.min(i + 1, STEPS.length - 1)); const back = () => setI(Math.max(i - 1, 0));
  const busy = STEPS[i] === 'Verifying'; const last = STEPS[i] === 'Finished';
  const finish = () => { localStorage.setItem('remix-setup-done', '1'); onDone(); };
  return (
    <div className="fixed inset-0 z-[190] flex items-center justify-center" data-testid="setup" style={{ fontFamily: FONT, background: '#0b0f14', color: '#e9eef4' }}>
      <Hero className="absolute inset-0 h-full w-full opacity-60 [animation:remix-drift_16s_ease-in-out_infinite_alternate]" />
      <div className="relative flex h-[440px] w-[760px] max-w-[96vw] overflow-hidden rounded-[14px] border border-white/10 bg-[#11171e]/95 shadow-[0_24px_80px_rgba(0,0,0,.7)] backdrop-blur-xl [animation:remix-rise_.6s_ease-out_both]">
        <div className="relative w-[210px] shrink-0 border-r border-white/[0.06] bg-[#0d1319] p-5">
          <Mark size={40} /><div className="mt-3 text-[12px] uppercase tracking-[0.2em] text-[#7f8b99]">Setup</div>
          <ol className="mt-5 space-y-2.5 text-[13px]">{STEPS.map((s, k) => <li key={s} className="flex items-center gap-2" style={{ color: k === i ? '#e9eef4' : k < i ? '#8da0b5' : '#5b6673' }}>{k < i ? <Check size={14} color="#5ec27a" /> : <span className="inline-block h-[14px] w-[14px] rounded-full border" style={{ borderColor: k === i ? '#9fb4c9' : '#33404d', background: k === i ? '#9fb4c9' : 'transparent' }} />}{s}</li>)}</ol>
        </div>
        <div className="flex min-w-0 flex-1 flex-col p-7">
          <div className="flex-1 overflow-auto">
            {STEPS[i] === 'Welcome' && <><h2 className="text-[28px] font-semibold tracking-[-0.02em]">Welcome to Remix Switcher</h2><p className="mt-3 text-[15px] leading-6 text-[#9aa7b6]">This short setup checks the parts Remix needs: the OBS engine, the optional 9:16 plugin, and your choices. Nothing is installed from the internet and nothing is sent anywhere.</p><p className="mt-3 text-[13px] text-[#7f8b99]">Press Next to continue or Cancel to leave. Remix is already on this computer, so setup only verifies it.</p></>}
            {STEPS[i] === 'Licence' && <><h2 className="text-[22px] font-semibold">Licences</h2><p className="mt-1 text-[13px] text-[#7f8b99]">Please read, then accept to continue.</p><pre className="mt-3 h-[200px] overflow-auto whitespace-pre-wrap rounded-[8px] border border-white/[0.06] bg-black/25 p-3 font-sans text-[12.5px] leading-5 text-[#c3ccd7]">{NOTICES}</pre><label className="mt-3 flex items-center gap-2 text-[13px]"><input type="checkbox" checked={ok} onChange={e => setOk(e.target.checked)} />I have read the licences and accept</label></>}
            {STEPS[i] === 'Components' && <><h2 className="text-[22px] font-semibold">Components</h2><p className="mt-1 text-[13px] text-[#7f8b99]">Choose what Remix should use.</p>
              <div className="mt-4 space-y-2 text-[14px]"><div className="flex items-center gap-3 rounded-[8px] border border-white/[0.06] bg-white/[0.03] p-3"><input type="checkbox" checked disabled /><Package size={16} /><div className="flex-1">OBS engine<div className="text-[12px] text-[#7f8b99]">Required. Records and streams.</div></div></div>
                <label className="flex items-center gap-3 rounded-[8px] border border-white/[0.06] bg-white/[0.03] p-3"><input type="checkbox" checked={plugin} onChange={e => setPlugin(e.target.checked)} /><ShieldCheck size={16} /><div className="flex-1">Vertical canvas (Aitum 1.6.8)<div className="text-[12px] text-[#7f8b99]">Optional. Needed for 9:16 next to 16:9. Not proven on real OBS yet.</div></div></label></div></>}
            {STEPS[i] === 'Location' && <><h2 className="text-[22px] font-semibold">Where things are kept</h2><p className="mt-3 text-[14px] leading-6 text-[#9aa7b6]">Remix keeps its settings in your user profile and the OBS files in its own program folder. Recordings go to the OBS record folder you choose in OBS. Nothing is moved by this setup.</p></>}
            {STEPS[i] === 'Ready' && <><h2 className="text-[22px] font-semibold">Ready to verify</h2><p className="mt-3 text-[14px] leading-6 text-[#9aa7b6]">Press Verify to check the OBS files. Back changes your choices.</p></>}
            {STEPS[i] === 'Verifying' && <><h2 className="text-[22px] font-semibold">Verifying</h2><p className="mt-1 text-[13px] text-[#7f8b99]">Please wait. This takes a few seconds.</p>
              <div className="mt-6 flex gap-1" aria-label="progress">{Array.from({ length: 16 }).map((_, k) => <span key={k} className="h-3 flex-1 rounded-[2px] transition-colors duration-300" style={{ background: k < Math.round(pct / 100 * 16) ? '#58b7e8' : '#1d2732' }} />)}</div>
              <div className="mt-2 text-[12px] tabular-nums text-[#7f8b99]">{pct}%</div>{res && <p className="mt-4 text-[13px]" style={{ color: res.level === 'ok' ? '#5ec27a' : '#e8b04a' }}>{res.obs}</p>}</>}
            {STEPS[i] === 'Finished' && <><h2 className="text-[28px] font-semibold tracking-[-0.02em]">Setup is complete</h2><p className="mt-3 text-[15px] leading-6 text-[#9aa7b6]">{res?.obs ?? 'Your choices are saved.'}</p><p className="mt-3 text-[13px] text-[#7f8b99]">Next you pick the format and size, then Remix runs its startup check.</p></>}
          </div>
          <div className="mt-4 flex items-center gap-2">
            <button className="rounded-full border border-white/15 px-4 py-1.5 text-[13px]" onClick={() => { if (confirm('Leave setup? You can run it again later.')) finish(); }}>Cancel</button><span className="flex-1" />
            {i > 0 && !busy && !last && <button className="rounded-full border border-white/15 px-4 py-1.5 text-[13px]" onClick={back}>Back</button>}
            {!busy && <button className="flex items-center gap-1 rounded-full bg-[#e9eef4] px-5 py-1.5 text-[13px] font-medium text-[#0b0f14] disabled:opacity-40" disabled={STEPS[i] === 'Licence' && !ok} onClick={last ? finish : next}>{last ? 'Open Remix' : STEPS[i] === 'Ready' ? 'Verify' : 'Next'}{!last && <ChevronRight size={14} />}</button>}
          </div>
        </div>
      </div>
    </div>);
}
