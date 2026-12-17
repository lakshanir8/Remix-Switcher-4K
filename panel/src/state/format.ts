export function pad(n: number, len = 2): string {
  return String(Math.floor(Math.abs(n))).padStart(len, '0');
}

export function fmtElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}

export function fmtClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${pad(m)}:${pad(s)}`;
}

export function fmtDb(v: number | null | undefined): string {
  if (v === null || v === undefined || v <= -99) return '-inf';
  return `${v > 0 ? '+' : ''}${v.toFixed(1)}`;
}

export function fmtAge(ms: number): string {
  const s = Math.round(ms / 1000);
  if (s < 2) return 'just now';
  if (s < 60) return `${s}s ago`;
  return `${Math.round(s / 60)}m ago`;
}

export function meterPct(db: number): number {
  // -60 dB .. 0 dB mapped to 0..100, with a little headroom above 0.
  const pct = ((db + 60) / 60) * 100;
  return Math.max(0, Math.min(100, pct));
}

export function titleCase(s: string): string {
  return s.replace(/(^|[\s-])([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase());
}

export function fmtBytes(n: number | null | undefined): string {
  if (n === null || n === undefined) return '--';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let v = n;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i += 1;
  }
  return `${v.toFixed(v >= 10 || i === 0 ? 0 : 1)} ${units[i]}`;
}

export function fmtDuration(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return '--';
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${s % 60}s`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}
