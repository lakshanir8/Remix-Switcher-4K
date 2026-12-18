import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FakeObs } from '../testkit/fake-obs.js';
import { createEngine } from '../src/index.js';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'remux-m2-'));

async function boot(dataDir, obsPort) {
  const engine = await createEngine({
    dataDir,
    bind: '127.0.0.1',
    port: 0,
    token: null,
    graphics: { port: 0 },
    obs: { host: '127.0.0.1', port: obsPort, password: '', exe: null, args: [], autostart: false, healthIntervalMs: 60000, connectTimeoutMs: 3000 },
    mediamtx: { exe: null, apiPort: 19997, programPath: 'program', autostart: false },
  });
  const handle = await engine.start();
  return { engine, base: 'http://127.0.0.1:' + handle.server.address().port + '/v1', cgPort: handle.graphicsServer.port };
}

const post = async (base, body) => {
  const res = await fetch(base + '/commands', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
};

test('show save and load round trip, and graphics reach the CG page over SSE', async () => {
  const fake = await new FakeObs().start();
  const dataDir = tmp();
  const { engine, base, cgPort } = await boot(dataDir, fake.port);

  await post(base, { commandId: 's-0', type: 'session.open', params: { title: 'M2' } });

  const saved = await post(base, { commandId: 's-1', type: 'show.save', params: { path: 'Wedding A' } });
  assert.equal(saved.status, 200);
  const file = path.join(dataDir, 'shows', 'Wedding A.json');
  assert.ok(fs.existsSync(file), 'the show file must be written');
  const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(doc.version, 1);
  assert.equal(doc.scenes.length, 3);
  assert.ok(doc.sources.length >= 3);

  const loaded = await post(base, { commandId: 's-2', type: 'show.load', params: { path: 'Wedding A' } });
  assert.equal(loaded.status, 200);
  const journal = await (await fetch(base + '/journal?since=0&limit=300')).json();
  assert.ok(journal.some((e) => e.detail && e.detail.event === 'show.loaded'));

  const missing = await post(base, { commandId: 's-3', type: 'show.load', params: { path: 'nope' } });
  assert.equal(missing.status, 404);

  const page = await fetch('http://127.0.0.1:' + cgPort + '/cg/lower-third-1');
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.ok(html.includes('CG lower-third-1'), 'the page must be keyed to the graphic');

  const ctl = new AbortController();
  const sse = await fetch('http://127.0.0.1:' + cgPort + '/cg/lower-third-1/events', { signal: ctl.signal });
  const reader = sse.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  const readOnce = async () => {
    const { value } = await reader.read();
    buffer += decoder.decode(value, { stream: true });
    return buffer;
  };
  await readOnce();

  const trig = await post(base, { commandId: 'g-1', type: 'graphics.trigger', params: { key: 'lower-third-1', data: { headline: 'Asha', subhead: 'Bride' } } });
  assert.equal(trig.status, 200);
  await readOnce();
  await readOnce();
  assert.ok(buffer.includes('Asha'), 'the pushed data must reach the page: ' + buffer.slice(0, 300));
  const g = engine.state.state.graphics.find((x) => x.key === 'lower-third-1');
  assert.equal(g.state, 'in');
  assert.equal(g.data.headline, 'Asha');

  const upd = await post(base, { commandId: 'g-2', type: 'graphics.update', params: { key: 'lower-third-1', data: { subhead: 'Groom' } } });
  assert.equal(upd.status, 200);
  assert.equal(engine.state.state.graphics.find((x) => x.key === 'lower-third-1').data.headline, 'Asha', 'update merges rather than replaces');

  const tick = await post(base, { commandId: 'g-3', type: 'graphics.ticker.set', params: { text: 'Welcome to the reception', speed: 45, active: true } });
  assert.equal(tick.status, 200);
  assert.equal(engine.state.state.graphics.find((x) => x.key === 'ticker').state, 'in');

  const cleared = await post(base, { commandId: 'g-4', type: 'graphics.clear', params: { key: 'lower-third-1' } });
  assert.equal(cleared.status, 200);
  assert.equal(engine.state.state.graphics.find((x) => x.key === 'lower-third-1').state, 'off');

  await reader.cancel().catch(() => {});
  ctl.abort();
  await engine.stop();
  await fake.stop();
});
