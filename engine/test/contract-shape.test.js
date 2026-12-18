import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import YAML from 'yaml';
import { FakeObs } from './fake-obs.js';
import { createEngine } from '../src/index.js';

const CONTRACT = path.join(import.meta.dirname, '..', 'contract', 'openapi.yaml');
const doc = YAML.parse(fs.readFileSync(CONTRACT, 'utf8'));

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'remux-shape-'));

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

/** Every path in the document must answer, and every field it promises must be there. */
test('the contract describes what the engine actually returns', async () => {
  const fake = await new FakeObs().start();
  const { engine, base } = await boot(tmp(), fake.port);
  try {

  const paths = Object.keys(doc.paths);
  assert.ok(paths.includes('/capabilities'));
  assert.ok(paths.includes('/transitions'));

  const caps = await (await fetch(base + '/capabilities')).json();
  const capSchema = doc.components.schemas.Capabilities.properties;
  for (const key of Object.keys(capSchema)) {
    assert.ok(key in caps, 'capabilities must carry ' + key);
  }
  assert.equal(typeof caps.recording.iso, 'boolean', 'recording.iso is the gate the panel reads');
  assert.ok(caps.graphics.port > 0, 'graphics.port must be a real port, not null');
  assert.ok(caps.graphics.pageTemplate.includes('{key}'));

  const lib = await (await fetch(base + '/transitions')).json();
  const presetSchema = doc.components.schemas.TransitionPreset.required;
  for (const item of lib) {
    for (const key of presetSchema) assert.ok(key in item, 'preset must carry ' + key);
  }
  assert.ok(lib.some((p) => p.available === false), 'an unavailable preset must be reported, not hidden');

  const refused = await post(base, { commandId: 'cs1', type: 'transition.setPreset', params: { presetId: 'stinger' } });
  assert.equal(refused.status, 503);
  assert.equal(refused.body.error.code, 'NOT_READY', 'the document promises NOT_READY for an unavailable preset');

  await post(base, { commandId: 'cs2', type: 'session.open', params: { title: 'shape' } });
  await post(base, { commandId: 'cs3', type: 'recording.setIso', params: { sourceId: 'CAM 1', enabled: true } });
  const state = await (await fetch(base + '/state')).json();
  const isoKeys = Object.keys(doc.components.schemas.Recording.properties.iso.items.properties);
  const row = state.recording.iso[0];
  assert.ok(row, 'an ISO row must exist');
  for (const key of isoKeys) assert.ok(key in row, 'iso row must carry ' + key);
  const states = doc.components.schemas.Recording.properties.iso.items.properties.state.enum;
  assert.ok(states.includes(row.state), 'iso state must be one of the documented five');

  const cmdEnum = doc.components.schemas.Command.properties.type.enum;
  for (const t of Object.keys(engine.runner.specs)) {
    assert.ok(cmdEnum.includes(t), 'every implemented command must be in the contract enum: ' + t);
    assert.ok(doc['x-remux-commands'].commands[t], 'every implemented command must be documented: ' + t);
  }

  } finally {
    await engine.stop().catch(() => {});
    await fake.stop().catch(() => {});
  }
});
