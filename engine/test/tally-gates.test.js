import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { WebSocket } from 'ws';
import { FakeObs } from '../testkit/fake-obs.js';
import { createEngine } from '../src/index.js';

// Network tally and the hardware capability gates. Tally is show state served over the LAN:
// it must say lost and restored out loud, never hold a stale lamp on air.

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'remux-tally-'));

async function boot(extra = {}) {
  const fake = await new FakeObs().start();
  const engine = await createEngine({
    dataDir: tmp(),
    bind: '127.0.0.1',
    port: 0,
    token: null,
    graphics: { port: 0 },
    obs: { host: '127.0.0.1', port: fake.port, password: '', exe: null, args: [], autostart: false, healthIntervalMs: 60000, connectTimeoutMs: 3000 },
    mediamtx: { exe: null, apiPort: 19994, programPath: 'program', autostart: false },
    ...extra,
  });
  const handle = await engine.start();
  const port = handle.server.address().port;
  return { fake, engine, base: 'http://127.0.0.1:' + port + '/v1', wsBase: 'ws://127.0.0.1:' + port + '/v1' };
}

test('tally follows real scene membership: program, preview, and neither', async () => {
  const { fake, engine, base } = await boot();
  try {
    const r = await engine.tally.refresh();
    assert.equal(r.ok, true);
    const tally = await (await fetch(base + '/tally')).json();
    assert.equal(tally.valid, true);
    const byName = Object.fromEntries(tally.sources.map((s) => [s.name, s]));
    assert.equal(byName['CAM 1'].program, true, 'CAM 1 is the program scene');
    assert.equal(byName['CAM 2'].preview, true, 'CAM 2 is the preview scene');
    assert.equal(byName['WIDE'].program, false);
    assert.equal(byName['WIDE'].preview, false);
    assert.equal(tally.programScene, 'CAM 1');
    assert.equal(tally.previewScene, 'CAM 2');

    // WIDE also carries CAM 1 as an item, so a source on program through a scene item is still tallied
    fake.sceneItems.set('CAM 1', ['CAM 1', 'WIDE']);
    await engine.tally.refresh();
    const again = await (await fetch(base + '/tally')).json();
    assert.equal(again.sources.find((s) => s.name === 'WIDE').program, true, 'a source visible inside the program scene is on program');
  } finally {
    await engine.stop();
    await new Promise((r) => fake.wss.close(r));
  }
});

test('tally that cannot be computed is marked invalid, cleared and journalled, then restored', async () => {
  const { fake, engine, base } = await boot();
  try {
    await engine.tally.refresh();
    assert.equal(engine.state.state.tally.valid, true);
    assert.ok(engine.state.state.tally.sources.some((s) => s.program));

    // the source of truth stops answering
    fake.failSceneItems = true;
    const bad = await engine.tally.refresh();
    assert.equal(bad.ok, false);
    const tally = await (await fetch(base + '/tally')).json();
    assert.equal(tally.valid, false, 'an unreadable tally is not reported as valid');
    assert.match(tally.reason, /scene membership could not be read/);
    assert.deepEqual(tally.sources, [], 'no lamps are left standing on stale data');
    const lost = engine.journal.read().filter((e) => e.detail?.event === 'tally.lost');
    assert.equal(lost.length, 1, 'one loss is journalled, not one per refresh');
    assert.match(lost[0].detail.reason, /scene membership could not be read/);

    // and coming back is said out loud too
    fake.failSceneItems = false;
    await engine.tally.refresh();
    assert.equal((await (await fetch(base + '/tally')).json()).valid, true);
    const restoredAfter = engine.journal.read().filter((e) => e.detail?.event === 'tally.restored' && e.seq > lost[0].seq);
    assert.equal(restoredAfter.length, 1, 'the recovery is journalled once');
  } finally {
    await engine.stop();
    await new Promise((r) => fake.wss.close(r));
  }
});

test('a tally consumer on the socket is told when tally goes invalid and when it returns', async () => {
  const { fake, engine, wsBase } = await boot();
  await engine.tally.refresh();
  const messages = [];
  const ws = new WebSocket(wsBase + '/tally');
  try {
    await new Promise((resolve, reject) => {
      ws.on('message', (raw) => {
        const msg = JSON.parse(raw.toString());
        messages.push(msg);
        if (messages.length === 1) resolve();
      });
      ws.on('error', reject);
      setTimeout(() => reject(new Error('no tally message')), 4000);
    });
    assert.equal(messages[0].type, 'tally');
    assert.equal(messages[0].valid, true, 'a new consumer gets the current tally at once');

    fake.failSceneItems = true;
    await engine.tally.refresh();
    await new Promise((r) => setTimeout(r, 100));
    const invalid = messages.filter((m) => m.type === 'tally' && m.valid === false);
    assert.equal(invalid.length, 1, 'the consumer is told the tally is invalid');
    assert.ok(invalid[0].reason);

    fake.failSceneItems = false;
    await engine.tally.refresh();
    await new Promise((r) => setTimeout(r, 100));
    const back = messages.filter((m) => m.type === 'tally' && m.valid === true);
    assert.ok(back.length >= 2, 'and told again when it is valid');
  } finally {
    ws.close();
    await engine.stop();
    await new Promise((r) => fake.wss.close(r));
  }
});

test('capability gates are decided by detection, and say unknown when the engine cannot tell', async () => {
  const { fake, engine, base } = await boot();
  try {
    await engine.tally.refresh();
    const caps = await (await fetch(base + '/capabilities')).json();
    const gates = Object.fromEntries(caps.gates.map((g) => [g.id, g]));

    assert.equal(gates['inputs.sdi8'].state, 'no', 'two DeckLink inputs is a detected no for eight');
    assert.match(gates['inputs.sdi8'].evidence, /DeckLink inputs detected/);
    assert.equal(gates['outputs.sdiKeyFill'].state, 'no', 'CasparCG is not configured, which is a decidable no');
    assert.equal(gates['outputs.sdiDirectFromObs'].state, 'no');
    assert.equal(gates['audio.xlr4'].state, 'unknown', 'a sound interface cannot be enumerated from here');
    assert.ok(gates['audio.xlr4'].howToCheck, 'an unknown gate carries the check that would settle it');
    assert.equal(gates['timing.genlock'].state, 'no', 'genlock is off the feature list, not unknown');
    assert.equal(gates['audio.embedded16'].state, 'no');
    assert.equal(gates['tally.network'].state, 'yes', 'tally is live and valid');
    assert.equal(gates['power.bypass'].state, 'unknown');

    // with OBS gone, input gates become unknown rather than a confident no
    await engine.obs.close();
    await new Promise((r) => setTimeout(r, 100));
    const caps2 = await (await fetch(base + '/capabilities')).json();
    const g2 = Object.fromEntries(caps2.gates.map((g) => [g.id, g]));
    assert.equal(g2['inputs.sdi8'].state, 'unknown', 'OBS down means the engine cannot decide');
    assert.ok(g2['inputs.sdi8'].howToCheck);
  } finally {
    await engine.stop();
    await new Promise((r) => fake.wss.close(r));
  }
});
