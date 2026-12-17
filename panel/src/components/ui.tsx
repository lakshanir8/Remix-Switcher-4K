import { useEffect, useRef, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { closeSheet, usePanel, type SheetSpec } from '../state/store';

export function Panel(props: { title: string; actions?: ReactNode; children: ReactNode; flush?: boolean; className?: string }) {
  return (
    <section className={`panel ${props.className ?? ''}`}>
      <div className="panel-head">
        <h2>{props.title}</h2>
        <div className="spacer" />
        {props.actions}
      </div>
      <div className={`panel-body ${props.flush ? 'flush' : ''}`}>{props.children}</div>
    </section>
  );
}

export function Seg<T extends string>(props: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <div className="seg" role="group" aria-label={props.label}>
      {props.options.map((o) => (
        <button
          key={o.value}
          type="button"
          className="seg-item"
          aria-pressed={props.value === o.value}
          disabled={props.disabled}
          onClick={() => props.onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Meter(props: { db: number; loud?: boolean }) {
  const pct = Math.max(0, Math.min(100, ((props.db + 60) / 60) * 100));
  const cls = props.db > -1 ? 'clip' : props.db > -8 ? 'hot' : '';
  return (
    <div className="meter" role="presentation">
      <i className={cls} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Toast() {
  const s = usePanel();
  return (
    <div aria-live="polite" className="sr">
      {s.toast ? s.toast.text : ''}
    </div>
  );
}

export function Sheet() {
  const s = usePanel();
  const startY = useRef<number | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!s.sheet) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeSheet();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [s.sheet]);

  if (!s.sheet) return null;
  const spec: SheetSpec = s.sheet;

  return (
    <>
      <div className="backdrop" onClick={closeSheet} />
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sheet-title"
        ref={panelRef}
        onPointerDown={(e) => {
          startY.current = e.clientY;
          (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (startY.current === null || !panelRef.current) return;
          const dy = Math.max(0, e.clientY - startY.current);
          panelRef.current.style.transform = `translateY(${dy}px)`;
        }}
        onPointerUp={(e) => {
          if (!panelRef.current) return;
          const dy = Math.max(0, e.clientY - (startY.current ?? e.clientY));
          panelRef.current.style.transform = '';
          startY.current = null;
          if (dy > 80) closeSheet();
        }}
      >
        <div className="sheet-grab" aria-hidden="true" />
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2 id="sheet-title">{spec.title}</h2>
            <p>{spec.body}</p>
          </div>
          <button type="button" className="iconbtn" aria-label="Close" onClick={closeSheet}>
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <div className="sheet-actions">
          <button type="button" className="btn" onClick={closeSheet}>
            Cancel
          </button>
          <button
            type="button"
            className={`btn ${spec.tone === 'danger' ? 'pgm' : 'primary'}`}
            onClick={spec.onConfirm}
          >
            {spec.confirmLabel}
          </button>
        </div>
      </div>
    </>
  );
}

export function ToastNote() {
  const s = usePanel();
  if (!s.toast) return null;
  return (
    <div
      role="status"
      style={{
        position: 'fixed',
        left: '50%',
        transform: 'translateX(-50%)',
        bottom: 'calc(16px + env(safe-area-inset-bottom, 0px))',
        zIndex: 70,
        maxWidth: 'calc(100vw - 24px)',
        padding: '10px 16px',
        borderRadius: 12,
        border: '1px solid var(--line-strong)',
        background: 'var(--card)',
        color: s.toast.tone === 'err' ? 'var(--pgm)' : 'var(--ink)',
        boxShadow: 'var(--shadow-pop)',
        fontSize: 12,
        fontWeight: 600,
      }}
    >
      {s.toast.text}
    </div>
  );
}

export function Empty(props: { title: string; body: string }) {
  return (
    <div style={{ padding: '24px 8px', textAlign: 'center' }}>
      <p style={{ fontSize: 13, fontWeight: 600 }}>{props.title}</p>
      <p style={{ fontSize: 12, color: 'var(--dim)', marginTop: 4 }}>{props.body}</p>
    </div>
  );
}

/** Re-renders on a timer so a snapshot image is re-fetched. Frames come from the
 *  engine's /sources/{id}/snapshot path; this only asks for a newer one. */
export function useFrameRev(ms = 2000): number {
  const [rev, setRev] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setRev((r) => r + 1), ms);
    return () => window.clearInterval(id);
  }, [ms]);
  return rev;
}
