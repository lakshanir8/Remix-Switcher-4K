// Original artwork for Remix (made for this app). Blue / teal / amber, no purple.
export function Mark({ size = 64 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden><defs><linearGradient id="mk1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#58b7e8" /><stop offset="1" stopColor="#1f6f9e" /></linearGradient><linearGradient id="mk2" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stopColor="#e8b04a" /><stop offset="1" stopColor="#c9703a" /></linearGradient></defs>
    <rect x="3" y="3" width="58" height="58" rx="15" fill="#10171f" stroke="#2a3542" /><circle cx="26" cy="32" r="14" fill="url(#mk1)" opacity=".95" /><circle cx="39" cy="32" r="14" fill="url(#mk2)" opacity=".8" style={{ mixBlendMode: 'screen' }} /><path d="M27 24l12 8-12 8z" fill="#fff" opacity=".92" /></svg>;
}
export function Hero({ className = '' }: { className?: string }) {
  return <svg className={className} viewBox="0 0 800 600" preserveAspectRatio="xMidYMid slice" aria-hidden><defs>
    <radialGradient id="h1" cx="30%" cy="30%" r="70%"><stop offset="0" stopColor="#2f7fae" stopOpacity=".9" /><stop offset="1" stopColor="#0b0f14" stopOpacity="0" /></radialGradient>
    <radialGradient id="h2" cx="75%" cy="70%" r="60%"><stop offset="0" stopColor="#c9703a" stopOpacity=".65" /><stop offset="1" stopColor="#0b0f14" stopOpacity="0" /></radialGradient>
    <linearGradient id="h3" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#58b7e8" stopOpacity=".5" /><stop offset="1" stopColor="#58b7e8" stopOpacity="0" /></linearGradient></defs>
    <rect width="800" height="600" fill="#0b0f14" /><rect width="800" height="600" fill="url(#h1)" /><rect width="800" height="600" fill="url(#h2)" />
    <g fill="none" stroke="url(#h3)" strokeWidth="1.2">{Array.from({ length: 14 }).map((_, i) => <ellipse key={i} cx="560" cy="300" rx={60 + i * 26} ry={30 + i * 16} transform={`rotate(${-18 + i * 2} 560 300)`} />)}</g>
    <rect x="420" y="190" width="300" height="190" rx="18" fill="#10171f" stroke="#2a3542" opacity=".9" /><rect x="438" y="208" width="190" height="110" rx="8" fill="#16202b" /><g fill="#2a3a4a">{[0, 1, 2, 3].map(i => <rect key={i} x={438 + i * 48} y="330" width="40" height="30" rx="5" />)}</g><circle cx="680" cy="230" r="14" fill="#e8b04a" opacity=".85" /></svg>;
}
