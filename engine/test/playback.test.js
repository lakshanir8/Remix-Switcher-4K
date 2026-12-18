import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FakeObs } from '../testkit/fake-obs.js';
import { createEngine } from '../src/index.js';

// Playback and transport: the clip players are OBS media inputs, driven through the
// engine's own commands. Runs against the OBS double; real OBS 33 is the release gate.

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'remux-playback-'));

async function boot({ players = [] } = {}) {
  const fake = await new FakeObs({ media: true }).start();
  const engine = await createEngine({
    dataDir: tmp(),
    bind: '127.0.0.1',
    port: 0,
    token: null,
    graphics: { port: 0 },
    obs: { host: '127.0.0.1', port: fake.port, password: '', exe: null, args: [], autostart: false, healthIntervalMs: 60000, connectTimeoutMs: 3000 },
    mediamtx: { exe: null, apiPort: 19996, programPath: 'program', autostart: false },
    players,
  });
  const handle = await engine.start();
  return { fake, engine, base: 'http://127.0.0.1:' + handle.server.address().port + '/v1' };
}

const post = async (base, body) => {
  const res = await fetch(base + '/commands', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
};

const clipFile = () => {
  const dir = tmp();
  const file = path.join(dir, 'opener.mkv');
  fs.writeFileSync(file, Buffer.alloc(1024, 7));
  return file;
};

test('players come from config and from media inputs, and the playback commands no longer answer NOT_READY', async () => {
  const clip = clipFile();
  const { fake, engine, base } = await boot({ players: [{ id: 'player-a', name: 'Opener', sourceName: 'CLIP 1' }] });
  try {
    const ids = engine.state.state.players.map((p) => p.id).sort();
    assert.deepEqual(ids, ['CLIP 2', 'player-a'], 'the configured player plus the unconfigured media input');
    assert.deepEqual(engine.state.state.players.map((p) => p.sourceName).sort(), ['CLIP 1', 'CLIP 2'], 'both OBS media inputs are addressable');

    const loaded = await post(base, { commandId: 'p1', type: 'playback.load', params: { playerId: 'player-a', path: clip } });
    assert.equal(loaded.status, 200, JSON.stringify(loaded.body));
    assert.notEqual(loaded.body.error?.code, 'NOT_READY');
    assert.equal(loaded.body.details.path, clip);
    assert.equal(fake.media.get('CLIP 1').file, clip, 'the path reached the OBS source');

    for (const [id, type] of [['p2', 'playback.play'], ['p3', 'playback.pause'], ['p4', 'playback.restart']]) {
      const res = await post(base, { commandId: id, type, params: { playerId: 'player-a' } });
      assert.equal(res.status, 200, type + ': ' + JSON.stringify(res.body));
      assert.notEqual(res.body.error?.code, 'NOT_READY', type + ' still answers NOT_READY');
    }
  } finally {
    await engine.stop();
    await new Promise((r) => fake.wss.close(r));
  }
});

test('transport state follows OBS: play, pause, restart rewinds, duration is reported', async () => {
  const { fake, engine, base } = await boot({ players: [{ id: 'player-a', sourceName: 'CLIP 1' }] });
  try {
    const played = await post(base, { commandId: 'q1', type: 'playback.play', params: { playerId: 'player-a' } });
    assert.equal(played.body.details.state, 'playing');
    assert.equal(played.body.details.durationMs, 120000);
    assert.equal(fake.media.get('CLIP 1').state, 'playing');

    const paused = await post(base, { commandId: 'q2', type: 'playback.pause', params: { playerId: 'player-a' } });
    assert.equal(paused.body.details.state, 'paused');
    assert.equal(fake.media.get('CLIP 1').state, 'paused');

    fake.media.get('CLIP 1').cursor = 90000;
    const restarted = await post(base, { commandId: 'q3', type: 'playback.restart', params: { playerId: 'player-a' } });
    assert.equal(restarted.body.details.state, 'playing');
    assert.equal(restarted.body.details.positionMs, 0, 'restart rewinds the clip');
    assert.equal(fake.media.get('CLIP 1').cursor, 0);

    // a media input that is not configured as a player is still addressable by its source name
    const other = await post(base, { commandId: 'q4', type: 'playback.play', params: { playerId: 'CLIP 2' } });
    assert.equal(other.status, 200, JSON.stringify(other.body));
    assert.equal(fake.media.get('CLIP 2').state, 'playing');
  } finally {
    await engine.stop();
    await new Promise((r) => fake.wss.close(r));
  }
});

test('a missing clip and an unknown player are refused, and OBS is not touched', async () => {
  const { fake, engine, base } = await boot({ players: [{ id: 'player-a', sourceName: 'CLIP 1' }] });
  try {
    const before = fake.calls.filter((c) => c.requestType === 'SetInputSettings').length;
    const missing = await post(base, { commandId: 'r1', type: 'playback.load', params: { playerId: 'player-a', path: path.join(tmp(), 'nope.mkv') } });
    assert.equal(missing.status, 422, 'INVALID_PARAMS');
    assert.match(missing.body.error.message, /clip not found/);

    const ghost = await post(base, { commandId: 'r2', type: 'playback.play', params: { playerId: 'ghost' } });
    assert.equal(ghost.status, 404);
    assert.match(ghost.body.error.message, /unknown player/);

    const after = fake.calls.filter((c) => c.requestType === 'SetInputSettings').length;
    assert.equal(after, before, 'a refused command makes no OBS call');
  } finally {
    await engine.stop();
    await new Promise((r) => fake.wss.close(r));
  }
});

test('every transport action is journalled with the player and the OBS source', async () => {
  const clip = clipFile();
  const { fake, engine, base } = await boot({ players: [{ id: 'player-a', sourceName: 'CLIP 1' }] });
  try {
    for (const [id, type, params] of [
      ['j1', 'playback.load', { playerId: 'player-a', path: clip }],
      ['j2', 'playback.play', { playerId: 'player-a' }],
      ['j3', 'playback.pause', { playerId: 'player-a' }],
      ['j4', 'playback.restart', { playerId: 'player-a' }],
    ]) {
      const res = await post(base, { commandId: id, type, params });
      assert.equal(res.status, 200, type + ': ' + JSON.stringify(res.body));
    }
    const events = engine.journal.read().filter((e) => e.type === 'action' && String(e.detail?.event || '').startsWith('playback.'));
    const names = new Set(events.map((e) => e.detail.event));
    for (const n of ['playback.loaded', 'playback.play', 'playback.pause', 'playback.restart']) assert.ok(names.has(n), 'journalled ' + n);
    const played = events.find((e) => e.detail.event === 'playback.play');
    assert.equal(played.detail.playerId, 'player-a');
    assert.equal(played.detail.sourceName, 'CLIP 1');
  } finally {
    await engine.stop();
    await new Promise((r) => fake.wss.close(r));
  }
});
