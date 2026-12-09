// Best-fit check. Measured part: record to a temp file at each size for a few seconds and read OBS stats.
// Estimated part: "Both" is not measured, it is worked out from the measured single-format result.
import { obsCall, RES, ResKey } from './store';
export type Fit = { size: ResKey; fps: number | null; cpu: number | null; skipped: number; dropped: number; clean: boolean; note: string };
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
const CPU_LIMIT = 45; // our own rule: a clean single test under this CPU % leaves room for a second format (judgement, not measured)
export async function fitTest(sizes: ResKey[], seconds: number, on: (m: string) => void): Promise<Fit[]> {
  const out: Fit[] = [];
  const st0 = await obsCall('GetRecordStatus'); if (st0.ok && st0.data.outputActive) throw new Error('OBS is already recording. Stop it first.');
  const vs0 = await obsCall('GetVideoSettings'); if (!vs0.ok) throw new Error('OBS video settings not readable');
  const fn0 = await obsCall('GetProfileParameter', { parameterCategory: 'Output', parameterName: 'FilenameFormatting' });
  const keepName = fn0.ok ? fn0.data.parameterValue ?? fn0.data.defaultParameterValue : null;
  await obsCall('SetProfileParameter', { parameterCategory: 'Output', parameterName: 'FilenameFormatting', parameterValue: 'remix-fit-test-%CCYY%MM%DD-%hh%mm%ss' });
  try {
    for (const size of sizes) {
      const [w, h] = RES[size]; on(`Testing ${size} (${w}x${h}) for ${seconds} s`);
      const set = await obsCall('SetVideoSettings', { baseWidth: w, baseHeight: h, outputWidth: w, outputHeight: h });
      if (!set.ok) { out.push({ size, fps: null, cpu: null, skipped: 0, dropped: 0, clean: false, note: 'OBS refused this size' }); continue; }
      await wait(600);
      let s0 = await obsCall('GetStats'); const base = s0.ok ? s0.data : { outputSkippedFrames: 0, renderSkippedFrames: 0 };
      let rec = await obsCall('StartRecord'); for (let k = 0; !rec.ok && k < 5; k++) { await wait(500); rec = await obsCall('StartRecord'); }
      if (!rec.ok) { out.push({ size, fps: null, cpu: null, skipped: 0, dropped: 0, clean: false, note: 'Could not start the test recording: ' + (rec as any).err }); continue; }
      const cpus: number[] = [], fps: number[] = [];
      for (let k = 0; k < seconds; k++) { await wait(1000); const g = await obsCall('GetStats'); if (g.ok) { cpus.push(g.data.cpuUsage); fps.push(g.data.activeFps); } }
      const end = await obsCall('GetStats'); const stop = await obsCall('StopRecord');
      await wait(800); if (stop.ok && stop.data?.outputPath) await (window as any).remixHw?.rmTest?.(stop.data.outputPath);
      const e = end.ok ? end.data : base;
      const skipped = (e.outputSkippedFrames - base.outputSkippedFrames) + (e.renderSkippedFrames - base.renderSkippedFrames);
      const cpu = cpus.length ? Math.round(cpus.reduce((a, b) => a + b, 0) / cpus.length * 10) / 10 : null;
      const f = fps.length ? Math.round(fps.reduce((a, b) => a + b, 0) / fps.length * 10) / 10 : null;
      const clean = skipped === 0 && cpu !== null && cpu < 95;
      out.push({ size, fps: f, cpu, skipped, dropped: 0, clean, note: clean ? 'Ran clean' : skipped ? `${skipped} skipped frames` : 'No data' });
    }
  } finally {
    await obsCall('SetVideoSettings', { baseWidth: vs0.data.baseWidth, baseHeight: vs0.data.baseHeight, outputWidth: vs0.data.outputWidth, outputHeight: vs0.data.outputHeight });
    if (keepName) await obsCall('SetProfileParameter', { parameterCategory: 'Output', parameterName: 'FilenameFormatting', parameterValue: keepName });
  }
  return out;
}
// Recommend from measured single results. Returns the label and whether it is measured or estimated.
export function recommend(fits: Fit[]): { single?: ResKey; both?: ResKey; text: string } {
  const order: ResKey[] = ['4K', '2K', '1080P'];
  const ok = (f: Fit) => f.clean && f.cpu !== null;
  const single = order.find(k => { const f = fits.find(x => x.size === k); return f && ok(f); });
  const both = order.find(k => { const f = fits.find(x => x.size === k); return f && ok(f) && (f.cpu as number) < CPU_LIMIT; });
  if (!single) return { text: 'No tested size ran clean. Start with 1080P and close other programs.' };
  return { single, both, text: `Measured: ${single} 16:9 runs clean. ` + (both ? `Estimated: ${both} Both should fit (single used under ${CPU_LIMIT}% CPU, we double it).` : `Estimated: Both may not fit at ${single}; try 1080P Both.`) };
}
