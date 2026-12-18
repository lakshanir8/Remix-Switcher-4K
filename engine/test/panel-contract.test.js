import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';
import { FakeObs } from '../testkit/fake-obs.js';
import { createEngine } from '../src/index.js';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'remux-panel-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function boot(dataDir, obsPort) {
  const engine = await createEngine({
    dataDir,
    bind: '127.0.0.1',
    port: 0,
    token: null,
    obs: { host: '127.0.0.1', port: obsPort, password: '', exe: null, args: [], autostart: false, healthIntervalMs: 60000, connectTimeoutMs: 3000 },
    mediamtx: { exe: null, apiPort: 19997, programPath: 'program', autostart: false },
  });
  const handle = await engine.start();
  const port = handle.server.address().port;
  return { engine, base: 'http://127.0.0.1:' + port + '/v1', port };
}

const post = async (base, body) => {
  const res = await fetch(base + '/commands', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
};

test('panel contract additions: scenes, frames, cut, master, shows, ws discriminator', async () => {
  const fake = await new FakeObs().start();
  const dataDir = tmp();
  const { engine, base, port } = await boot(dataDir, fake.port);

  const state = await (await fetch(base + '/state')).json();
  assert.ok(Array.isArray(state.scenes) && state.scenes.length === 3, 'scenes must be listed');
  assert.equal(state.scenes[0].id, 'CAM 1');
  assert.equal(state.scenes[0].name, 'CAM 1');

  const frame = await fetch(base + '/frames/program');
  assert.equal(frame.status, 200);
  assert.equal(frame.headers.get('content-type'), 'image/jpeg');
  assert.ok((await frame.arrayBuffer()).byteLength > 0);
  assert.equal((await fetch(base + '/frames/preview?width=320')).status, 200);

  const before = engine.state.state.program.sceneName;
  const cut = await post(base, { commandId: 'cut-1', type: 'transition.cut' });
  assert.equal(cut.status, 200);
  assert.notEqual(engine.state.state.program.sceneName, before);
  assert.equal(engine.state.state.transition.kind, 'Fade', 'the selected transition is restored after a cut');

  const master = await post(base, { commandId: 'm-1', type: 'audio.setMaster', params: { volumeDb: -6 } });
  assert.equal(master.status, 200);
  assert.equal(engine.state.state.audio.masterDb, -6);
  assert.equal(master.body.details.applied, 'fanout');

  const showsDir = path.join(dataDir, 'shows');
  fs.mkdirSync(showsDir, { recursive: true });
  fs.writeFileSync(path.join(showsDir, 'wedding.json'), JSON.stringify({ scenes: [] }));
  const shows = await (await fetch(base + '/shows')).json();
  assert.equal(shows.length, 1);
  assert.equal(shows[0].name, 'wedding');

  const ws = new WebSocket('ws://127.0.0.1:' + port + '/v1/events');
  const received = [];
  await new Promise((resolve, reject) => {
    ws.on('message', (raw) => received.push(JSON.parse(raw.toString())));
    ws.on('open', resolve);
    ws.on('error', reject);
  });
  await sleep(150);
  assert.ok(received.some((m) => m.type === 'hello'));
  assert.ok(received.some((m) => m.type === 'snapshot'));

  ws.send(JSON.stringify({ commandId: 'ws-1', type: 'program.setScene', params: { sceneId: 'WIDE' } }));
  await sleep(300);
  const result = received.find((m) => m.type === 'commandResult' && m.commandId === 'ws-1');
  assert.ok(result, 'a bare command object must be accepted over the socket');
  assert.equal(result.accepted, true);
  assert.equal(engine.state.state.program.sceneName, 'WIDE');

  ws.send(JSON.stringify({ type: 'resync', sinceVersion: 0 }));
  await sleep(300);
  assert.ok(received.filter((m) => m.type === 'snapshot').length >= 2, 'resync must return a fresh snapshot');

  ws.close();
  await engine.stop();
  await fake.stop();
});
