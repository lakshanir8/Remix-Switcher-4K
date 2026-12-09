import { useSyncExternalStore } from 'react';
// Where the 9:16 crop sits inside the 16:9 picture: 0 = far left, 50 = centre, 100 = far right.
// Preview only for now. It moves the crop in the monitors. It does not yet move the real Aitum vertical output.
const KEY = 'remix-vcrop';
let v = Math.min(100, Math.max(0, Number(localStorage.getItem(KEY) ?? 50) || 50));
let z = Math.min(3, Math.max(1, Number(localStorage.getItem('remix-vzoom') ?? 1) || 1));
const subs = new Set<() => void>();
// Locked by default. Unlock for one adjustment: it locks again after a drag ends, or 3 s after the last change, or 8 s after unlocking with no change.
let locked = true; let timer: ReturnType<typeof setTimeout> | undefined;
const arm = (ms: number) => { if (timer) clearTimeout(timer); timer = setTimeout(() => lockVCrop(), ms); };
export const lockVCrop = () => { locked = true; if (timer) clearTimeout(timer); subs.forEach(f => f()); };
export const unlockVCrop = () => { locked = false; arm(8000); subs.forEach(f => f()); };
export const isVLocked = () => locked;
export const useVLocked = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f); }, () => locked);
export const setVCrop = (n: number) => { if (locked) return; arm(3000); v = Math.min(100, Math.max(0, Math.round(n))); localStorage.setItem(KEY, String(v)); subs.forEach(f => f()); };
export const useVCrop = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f); }, () => v);
export const nudgeVCrop = (d: number) => setVCrop(v + d);
export const setVZoom = (n: number) => { if (locked) return; arm(3000); z = Math.min(3, Math.max(1, Math.round(n * 100) / 100)); localStorage.setItem('remix-vzoom', String(z)); subs.forEach(f => f()); };
export const nudgeVZoom = (d: number) => setVZoom(z + d);
export const useVZoom = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f); }, () => z);
