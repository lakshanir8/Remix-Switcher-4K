import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FakeObs } from '../testkit/fake-obs.js';
import { createEngine } from '../src/index.js';
import { Journal } from '../src/journal.js';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'remux-test-'));

const obsCfg = (port) => ({ host: '127.0.0.1', port, password: '', exe: null, args: [], autostart: false, healthIntervalMs: 60000, connectTimeoutMs: 3000 });

async function boot(dataDir, obsPort) {
  const engine = await createEngine({
    dataDir,
    bind: '127.0.0.1',
    port: 0,
    token: null,
    obs: obsCfg(obsPort),
    mediamtx: { exe: null, apiPort: 19997, programPath: 'program', autostart: false },
  });
  const handle = await engine.start();
  return { engine, base: 'http://127.0.0.1:' + handle.server.address().port + '/v1' };
}

const post = async (base, body) => {
  const res = await fetch(base + '/commands', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
};

test('journal keeps sequence across restart and drops a torn final line', () => {
  const dir = tmp();
  const j1 = new Journal({ dir });
  j1.load();
  j1.append({ type: 'state', detail: { event: 'a' } });
  j1.append({ type: 'state', detail: { event: 'b' } });
  fs.appendFileSync(j1.file, '{"seq":99,"type":"state"');
  const j2 = new Journal({ dir });
  const res = j2.load();
  assert.equal(res.truncatedLines, 1);
  assert.equal(j2.seq, 2);
  assert.equal(j2.append({ type: 'state', detail: { event: 'c' } }).seq, 3);
});

test('engine adopts a running OBS, journals commands, and is idempotent', async () => {
  const fake = await new FakeObs().start();
  const dataDir = tmp();
  const { engine, base } = await boot(dataDir, fake.port);

  const state = await (await fetch(base + '/state')).json();
  assert.equal(state.sources.length, 3);
  assert.equal(state.program.sceneName, 'CAM 1');
  assert.equal(state.processes.find((p) => p.name === 'obs').state, 'adopted');

  const opened = await post(base, { commandId: 'c-open', type: 'session.open', params: { title: 'Wedding test' }, actor: 'test' });
  assert.equal(opened.status, 200);
  assert.ok(engine.state.state.session.id);

  const take = await post(base, { commandId: 'c-1', type: 'transition.trigger' });
  assert.equal(take.status, 200);
  assert.equal(engine.state.state.program.sceneName, 'CAM 2');

  const replay = await post(base, { commandId: 'c-1', type: 'transition.trigger' });
  assert.equal(replay.body.replayed, true);
  const commands = engine.journal.read({ since: 0, limit: 500 }).filter((e) => e.type === 'command' && e.commandId === 'c-1');
  assert.equal(commands.length, 1, 'a replayed command must not be applied or journalled twice');

  const stale = await post(base, { commandId: 'c-2', type: 'transition.trigger', expectedVersion: 1 });
  assert.equal(stale.status, 409);
  assert.equal(stale.body.error.code, 'STALE_VERSION');

  const unknown = await post(base, { commandId: 'c-3', type: 'nope.nothing' });
  assert.equal(unknown.status, 422);
  assert.equal(unknown.body.error.code, 'UNKNOWN_COMMAND');

  const badParam = await post(base, { commandId: 'c-4', type: 'program.setScene', params: { scene: 'CAM 2' } });
  assert.equal(badParam.status, 422);

  const journal = await (await fetch(base + '/journal?since=0&limit=200')).json();
  assert.ok(journal.some((e) => e.type === 'command' && e.commandType === 'session.open'));
  assert.ok(journal.some((e) => e.type === 'result' && e.outcome === 'ok'));

  await engine.stop();
  await fake.stop();
});

test('a restart resumes the same session and continues the journal', async () => {
  const fake = await new FakeObs().start();
  const dataDir = tmp();
  const first = await boot(dataDir, fake.port);
  await post(first.base, { commandId: 'r-open', type: 'session.open', params: { title: 'Resume me' } });
  const sessionId = first.engine.state.state.session.id;
  const seqBefore = first.engine.journal.seq;
  await first.engine.stop();

  const second = await boot(dataDir, fake.port);
  const state = await (await fetch(second.base + '/state')).json();
  assert.equal(state.session.id, sessionId, 'the same session must be resumed, not replaced');
  assert.equal(state.session.resumed, true);
  assert.ok(second.engine.journal.seq > seqBefore, 'journal sequence continues');
  const recovery = second.engine.journal.read({ since: 0, limit: 500 }).filter((e) => e.type === 'recovery');
  assert.ok(recovery.some((e) => e.detail.event === 'session.resumed'));

  await second.engine.stop();
  await fake.stop();
});

test('a command refused because OBS died is journalled with its reason', async () => {
  const fake = await new FakeObs().start();
  const dataDir = tmp();
  const { engine, base } = await boot(dataDir, fake.port);
  await post(base, { commandId: 'f-open', type: 'session.open', params: { title: 'Failure' } });
  await fake.stop();
  const res = await post(base, { commandId: 'f-1', type: 'transition.trigger' });
  assert.notEqual(res.status, 200);
  const failed = engine.journal.read({ since: 0, limit: 500 }).filter((e) => e.type === 'result' && e.outcome === 'failed');
  assert.ok(failed.length >= 1, 'the refusal must be in the journal');
  await engine.stop();
});
