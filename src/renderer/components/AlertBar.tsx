import { useAlerts } from '../alerts';
import { byCode } from '../errors';
// Live error codes while streaming or recording. Click a code to open message, cause and fix.
export function AlertBar() {
  const { list, toggle, clear } = useAlerts();
  if (!list.length) return null;
  return (
    <div className="fixed bottom-3 left-3 z-[150] flex w-[420px] max-w-[90vw] flex-col gap-1.5" role="alert" data-testid="alertbar">
      {list.map(a => { const e = byCode(a.code); const c = a.level === 'block' ? '#e53935' : '#f2ba36'; return (
        <div key={a.code} className="rounded-[6px] border border-[#2a3542] bg-[#11171e] p-2 text-[12px] text-[#dce3ec] shadow-lg">
          <div className="flex items-center gap-2"><button className="rounded border border-[#2a3542] px-1.5 font-mono text-[11px]" style={{ color: c }} aria-expanded={a.open} onClick={() => toggle(a.code)}>{a.code} {a.open ? '\u25B4' : '\u25BE'}</button><span className="flex-1">{e?.what ?? 'Something needs attention.'}</span><button className="text-[#8da0b5]" aria-label="Dismiss" onClick={() => clear(a.code)}>x</button></div>
          {a.open && e && <div className="mt-1 leading-5"><div><b>Why:</b> {e.cause}</div><div><b>Fix:</b> {e.fix}</div></div>}
        </div>); })}
    </div>);
}
