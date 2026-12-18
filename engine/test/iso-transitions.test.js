import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FakeObs } from '../testkit/fake-obs.js';
import { createEngine } from '../src/index.js';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'remux-iso-'));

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
  return { engine, base: 'http://127.0.0.1:' + handle.server.address().port + '/v1' };
}

const post = async (base, body) => {
  const res = await fetch(base + '/commands', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
};

test('ISO recording is wired to a real per-source filter and reports its file growth', async () => {
  const fake = await new FakeObs().start();
  const dataDir = tmp();
  const { engine, base } = await boot(dataDir, fake.port);
  await post(base, { commandId: 'i0', type: 'session.open', params: { title: 'ISO' } });

  const caps = await (await fetch(base + '/capabilities')).json();
  assert.equal(caps.recording.iso, true);
  assert.ok(caps.graphics.port > 0);

  const started = await post(base, { commandId: 'i1', type: 'recording.start', params: { isoSourceIds: ['CAM 1'] } });
  assert.equal(started.status, 200);

  const iso = engine.state.state.recording.iso.find((r) => r.sourceId === 'CAM 1');
  assert.ok(iso && iso.active, 'ISO row must exist and be active');
  const filters = fake.filters.get('CAM 1') || [];
  const f = filters.find((x) => x.filterName === 'Remux ISO');
  assert.ok(f, 'the per-source recorder filter must be created in OBS');
  assert.equal(f.filterKind, 'source_record_filter');

  // a filter that writes nothing is not a recording: simulate the file growing
  fs.writeFileSync(iso.path, Buffer.alloc(4096));
  await engine.recorder.scan();
  const row = engine.state.state.recording.iso.find((r) => r.sourceId === 'CAM 1');
  assert.equal(row.state, 'writing');
  assert.ok(row.bytes >= 4096);

  const stopped = await post(base, { commandId: 'i2', type: 'recording.setIso', params: { sourceId: 'CAM 1', enabled: false } });
  assert.equal(stopped.status, 200);
  assert.equal(engine.state.state.recording.iso.find((r) => r.sourceId === 'CAM 1').active, false);

  await engine.stop();
  await fake.stop();
});

test('ISO is refused with a reason when the recorder filter is not installed', async () => {
  const fake = await new FakeObs({ isoFilter: false }).start();
  const dataDir = tmp();
  const { engine, base } = await boot(dataDir, fake.port);
  await post(base, { commandId: 'n0', type: 'session.open', params: { title: 'No ISO' } });

  const caps = await (await fetch(base + '/capabilities')).json();
  assert.equal(caps.recording.iso, false);

  const res = await post(base, { commandId: 'n1', type: 'recording.setIso', params: { sourceId: 'CAM 1', enabled: true } });
  assert.equal(res.status, 503);
  assert.equal(res.body.error.code, 'NOT_READY');
  const journal = await (await fetch(base + '/journal?since=0&limit=300')).json();
  assert.ok(journal.some((e) => e.detail && e.detail.event === 'iso.failed'), 'the refusal must be journalled');

  await engine.stop();
  await fake.stop();
});

test('the transition library only offers what this OBS can actually do', async () => {
  const fake = await new FakeObs().start();
  const dataDir = tmp();
  const { engine, base } = await boot(dataDir, fake.port);

  const lib = await (await fetch(base + '/transitions')).json();
  assert.ok(lib.length >= 10);
  const fade = lib.find((p) => p.id === 'fade-600');
  assert.equal(fade.available, true);
  const stinger = lib.find((p) => p.id === 'stinger');
  assert.equal(stinger.available, false, 'a preset OBS cannot do must be reported unavailable');

  const applied = await post(base, { commandId: 't1', type: 'transition.setPreset', params: { presetId: 'fade-600' } });
  assert.equal(applied.status, 200);
  assert.equal(engine.state.state.transition.durationMs, 600);

  const refused = await post(base, { commandId: 't2', type: 'transition.setPreset', params: { presetId: 'stinger' } });
  assert.equal(refused.status, 503);
  assert.equal(refused.body.error.code, 'NOT_READY');

  const missing = await post(base, { commandId: 't3', type: 'transition.setPreset', params: { presetId: 'nope' } });
  assert.equal(missing.status, 404);

  await engine.stop();
  await fake.stop();
});
