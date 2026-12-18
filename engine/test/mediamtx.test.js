import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { MediaMtxClient } from '../src/mediamtx/client.js';

const MTX = process.env.REMUX_MEDIAMTX || '/downloads/remux-vendor/mediamtx';
const have = fs.existsSync(MTX);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const CONFIG = (apiPort, rtmpPort) => [
  'logLevel: info',
  'api: yes',
  'apiAddress: 127.0.0.1:' + apiPort,
  'rtmp: yes',
  'rtmpAddress: 127.0.0.1:' + rtmpPort,
  'rtsp: no',
  'webrtc: no',
  'hls: no',
  'srt: no',
  'playback: yes',
  'pathDefaults:',
  '  record: yes',
  '  recordPath: ./recordings/%path/%Y-%m-%d_%H-%M-%S-%f',
  '  recordFormat: fmp4',
  '  recordSegmentDuration: 2s',
  '  recordPartDuration: 1s',
  '  recordDeleteAfter: 0s',
  'paths:',
  '  all_others:',
  '',
].join('\n');

test('real MediaMTX: ingest, path ready, segmented recording that plays back', { skip: !have && 'mediamtx binary not present' }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'remux-mtx-'));
  const apiPort = 19971;
  const rtmpPort = 11935;
  fs.writeFileSync(path.join(dir, 'mediamtx.yml'), CONFIG(apiPort, rtmpPort));
  const mtx = spawn(MTX, [path.join(dir, 'mediamtx.yml')], { cwd: dir, stdio: ['ignore', 'pipe', 'pipe'] });
  let mtxLog = '';
  mtx.stdout.on('data', (d) => { mtxLog += String(d); });
  mtx.stderr.on('data', (d) => { mtxLog += String(d); });
  const client = new MediaMtxClient({ host: '127.0.0.1', apiPort });
  try {
    let up = false;
    for (let i = 0; i < 40; i += 1) {
      if ((await client.health()).healthy) { up = true; break; }
      await sleep(250);
    }
    assert.ok(up, 'MediaMTX control API should answer: ' + mtxLog.slice(-400));

    const ff = spawn('ffmpeg', [
      '-hide_banner', '-loglevel', 'error', '-re',
      '-f', 'lavfi', '-i', 'testsrc=size=320x240:rate=25',
      '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000',
      '-c:v', 'libx264', '-preset', 'ultrafast', '-tune', 'zerolatency', '-g', '25',
      '-c:a', 'aac', '-t', '6',
      '-f', 'flv', 'rtmp://127.0.0.1:' + rtmpPort + '/program',
    ]);
    let ffLog = '';
    ff.stderr.on('data', (d) => { ffLog += String(d); });

    let ready = false;
    for (let i = 0; i < 40; i += 1) {
      await sleep(250);
      if (await client.pathReady('program')) { ready = true; break; }
    }
    assert.ok(ready, 'the program path should report ready: ' + ffLog.slice(-300));
    console.log('ingest: path "program" ready =', ready, 'via http://127.0.0.1:19971/v3/paths/list');

    await sleep(3500);
    const rec = await client.recordings('program');
    assert.ok((rec.items || []).length >= 1, 'MediaMTX should have recorded at least one segment');

    ff.kill('SIGTERM');
    await sleep(800);

    const files = [];
    const walk = (d) => {
      for (const f of fs.readdirSync(d, { withFileTypes: true })) {
        const full = path.join(d, f.name);
        if (f.isDirectory()) walk(full);
        else files.push(full);
      }
    };
    walk(path.join(dir, 'recordings'));
    assert.ok(files.length >= 1, 'recording files should exist on disk');

    const probe = spawn('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', files[0]]);
    let out = '';
    probe.stdout.on('data', (d) => { out += String(d); });
    await new Promise((r) => probe.on('exit', r));
    assert.ok(Number(out.trim()) > 0, 'the recorded segment must decode with a real duration, got: ' + out);
    console.log('record: segment', files[0].split('/').pop(), 'decodes to', out.trim(), 'seconds');
  } finally {
    mtx.kill('SIGTERM');
    await sleep(300);
  }
});
