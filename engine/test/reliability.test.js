import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { FakeObs } from '../testkit/fake-obs.js';
import { createEngine } from '../src/index.js';

// The reliability tail: recovery after a crash, stream drop handling with backoff, and the
// live refresh loop that notices a source going away. All against the OBS double; the real
// OBS 33 gate is in docs/windows-release-checklist.md.

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'remux-rel-'));

// The MediaMTX control API double: enough of /v3 for the streaming manager to set up the
// program path and read it back. Real MediaMTX is covered in mediamtx.test.js.
async function fakeMediaMtx(apiPort) {
  const requests = [];
  const server = http.createServer((req, res) => {
    requests.push({ method: req.method, url: req.url });
    res.setHeader('content-type', 'application/json');
    if (req.url === '/v3/paths/list') return res.end(JSON.stringify({ items: [{ name: 'program', ready: true }] }));
    if (req.url === '/v3/config/global/get') return res.end(JSON.stringify({}));
    if (req.url.startsWith('/v3/config/paths/')) return res.end(JSON.stringify({}));
    res.statusCode = 404;
    return res.end(JSON.stringify({ error: 'no route' }));
  });
  await new Promise((r) => server.listen(apiPort, '127.0.0.1', r));
  return { server, requests, close: () => new Promise((r) => server.close(r)) };
}

async function boot({ dataDir = tmp(), fake, extra = {}, apiPort = 19995 } = {}) {
  const f = fake || (await new FakeObs().start());
  const engine = await createEngine({
    dataDir,
    bind: '127.0.0.1',
    port: 0,
    token: null,
    graphics: { port: 0 },
    obs: { host: '127.0.0.1', port: f.port, password: '', exe: null, args: [], autostart: false, healthIntervalMs: 60000, connectTimeoutMs: 3000 },
    mediamtx: { exe: null, apiPort, programPath: 'program', autostart: false },
    ...extra,
  });
  const handle = await engine.start();
  return { fake: f, engine, base: 'http://127.0.0.1:' + handle.server.address().port + '/v1' };
}

const post = async (base, body) => {
  const res = await fetch(base + '/commands', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
};

test('a session left open by a crash is recovered on start: its segments are adopted and journalled', async () => {
  // A crash: a session directory with an open session and two MKV segments, no MP4 beside them.
  const dataDir = tmp();
  const sessionDir = path.join(dataDir, 'sessions', '2026-12-17T22-00-00-abc');
  const recDir = path.join(sessionDir, 'recordings');
  fs.mkdirSync(recDir, { recursive: true });
  fs.writeFileSync(path.join(sessionDir, 'session.json'), JSON.stringify({
    id: '2026-12-17T22-00-00-abc', title: 'Crashed show', openedAt: '2026-12-17T22:00:00.000Z', closedAt: null, dir: sessionDir, resumed: false,
  }, null, 2));
  fs.writeFileSync(path.join(recDir, 'program-000.mkv'), Buffer.alloc(2048, 1));
  fs.writeFileSync(path.join(recDir, 'program-001.mkv'), Buffer.alloc(4096, 2));

  const { fake, engine } = await boot({ dataDir });
  try {
    assert.ok(engine.state.state.session, 'the open session was resumed');
    const segments = engine.state.state.recording.segments;
    assert.equal(segments.length, 2, 'both segments on disk were adopted');
    assert.deepEqual(segments.map((s) => s.bytes).sort((a, b) => a - b), [2048, 4096]);
    for (const seg of segments) assert.ok(['recovered', 'remuxed'].includes(seg.state), 'segment state is ' + seg.state);
    const recovered = engine.journal.read().filter((e) => e.type === 'recovery' && e.detail?.event === 'recording.recovered');
    assert.equal(recovered.length, 1, 'recovery is journalled once');
    assert.equal(recovered[0].detail.segments, 2);
    assert.equal(recovered[0].detail.sessionDir, recDir);
  } finally {
    await engine.stop();
    await new Promise((r) => fake.wss.close(r));
  }
});

test('a fresh data directory recovers nothing and says nothing', async () => {
  const { fake, engine } = await boot();
  try {
    assert.equal(engine.state.state.recording.segments.length, 0);
    assert.equal(engine.journal.read().filter((e) => e.detail?.event === 'recording.recovered').length, 0);
  } finally {
    await engine.stop();
    await new Promise((r) => fake.wss.close(r));
  }
});

test('a dropped stream is retried with backoff, then gives up loudly instead of showing live', async () => {
  const mtx = await fakeMediaMtx(19995);
  const { fake, engine, base } = await boot({ extra: { destinations: [{ id: 'youtube', name: 'YouTube', url: 'rtmp://127.0.0.1:1936/live/key' }] } });
  try {
    const started = await post(base, { commandId: 's1', type: 'streaming.start', params: {} });
    assert.equal(started.status, 200, JSON.stringify(started.body));
    assert.equal(fake.stream.active, true);

    // the encoder side dies: OBS reports no active stream while the engine believes it is live
    fake.stream.active = false;

    const first = await engine.streaming.reconcile({ force: true });
    assert.equal(first.live, false);
    assert.equal(first.attempt, 1);
    assert.equal(fake.stream.active, true, 'the first retry restarts the stream');
    const drops = () => engine.journal.read().filter((e) => e.detail?.event === 'stream.dropped');
    assert.equal(drops().length, 1, 'the drop is journalled');

    // a retry inside the backoff window waits instead of hammering OBS
    fake.stream.active = false;
    const waited = await engine.streaming.reconcile();
    assert.equal(waited.waiting, true, 'a second attempt inside the backoff window waits');
    assert.equal(drops().length, 1, 'no attempt, no journal entry');

    // and it keeps failing until it gives up, which clears live rather than lying
    let gaveUp = null;
    for (let i = 0; i < 8 && !gaveUp; i += 1) {
      fake.stream.active = false;
      const r = await engine.streaming.reconcile({ force: true });
      if (r.gaveUp) gaveUp = r;
    }
    assert.ok(gaveUp, 'the engine gave up after repeated failures');
    assert.equal(engine.state.state.streaming.active, false, 'a failed stream is not reported as live');
    const dest = engine.state.state.streaming.destinations.find((d) => d.id === 'youtube');
    assert.equal(dest.state, 'failed');
    assert.match(dest.lastError, /6 attempts/);
    assert.equal(engine.journal.read().filter((e) => e.detail?.event === 'stream.gaveup').length, 1);
  } finally {
    await engine.stop();
    await new Promise((r) => fake.wss.close(r));
    await mtx.close();
  }
});

test('a stream that comes back is journalled as restored and returns to live', async () => {
  const mtx = await fakeMediaMtx(19995);
  const { fake, engine, base } = await boot({ extra: { destinations: [{ id: 'youtube', name: 'YouTube', url: 'rtmp://127.0.0.1:1936/live/key' }] } });
  try {
    await post(base, { commandId: 't1', type: 'streaming.start', params: {} });
    fake.stream.active = false;
    const dropped = await engine.streaming.reconcile({ force: true });
    assert.equal(dropped.attempt, 1);

    fake.stream.active = true;
    const back = await engine.streaming.reconcile({ force: true });
    assert.equal(back.live, true);
    assert.equal(back.restored, true);
    const restored = engine.journal.read().filter((e) => e.detail?.event === 'stream.restored');
    assert.equal(restored.length, 1);
    assert.equal(restored[0].detail.attempts, 1);
  } finally {
    await engine.stop();
    await new Promise((r) => fake.wss.close(r));
    await mtx.close();
  }
});

test('the live loop notices a source lost and restored, and says so in the journal', async () => {
  const { fake, engine } = await boot({ extra: { live: { refreshIntervalMs: 60 } } });
  try {
    assert.ok(engine.state.state.sources.length >= 3);
    fake.offline.add('CAM 1');
    await engine.adapter.refresh();
    assert.equal(engine.state.state.sources.find((s) => s.name === 'CAM 1').online, false);
    const lost = engine.journal.read().filter((e) => e.detail?.event === 'source.lost');
    assert.equal(lost.length, 1);
    assert.equal(lost[0].detail.sourceName, 'CAM 1');

    fake.offline.delete('CAM 1');
    await engine.adapter.refresh();
    assert.equal(engine.state.state.sources.find((s) => s.name === 'CAM 1').online, true);
    assert.equal(engine.journal.read().filter((e) => e.detail?.event === 'source.restored').length, 1);

    // the loop itself runs without being called by hand
    fake.offline.add('CAM 2');
    await new Promise((r) => setTimeout(r, 250));
    assert.equal(engine.state.state.sources.find((s) => s.name === 'CAM 2').online, false, 'the timer picked it up');
  } finally {
    await engine.stop();
    await new Promise((r) => fake.wss.close(r));
  }
});
