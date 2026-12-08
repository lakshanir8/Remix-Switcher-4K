import { describe, it, expect } from 'vitest';
import { startMock } from '../mock/mock-obs';
import { ObsClient } from '../src/renderer/obs/client';
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
describe('obs client against mock obs-websocket', () => {
  it('connects, lists scenes, switches preview, gets events', async () => {
    const m = startMock(4466, true); let open = false; const ev: string[] = [];
    const c = new ObsClient('ws://127.0.0.1:4466', t => ev.push(t), o => (open = o)); c.connect();
    for (let i = 0; i < 30 && !open; i++) await wait(50);
    expect(open).toBe(true);
    const sl = await c.request('GetSceneList'); expect(sl.scenes.length).toBe(6);
    await c.request('SetCurrentPreviewScene', { sceneName: 'Input 1' }); await wait(100);
    expect(ev).toContain('CurrentPreviewSceneChanged');
    expect(m.log.some(l => l.type === 'SetCurrentPreviewScene' && l.data.sceneName === 'Input 1')).toBe(true);
    c.close(); m.close();
  });
});
