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

const cfg = (apiPort, rtmpPort) => [
  'logLevel: error',
  'api: yes',
  'apiAddress: 127.0.0.1:' + apiPort,
  'rtmp: yes',
  'rtmpAddress: 127.0.0.1:' + rtmpPort,
  'rtsp: no', 'webrtc: no', 'hls: no', 'srt: no', 'moq: no',
  'paths:',
  '  all_others:',
  '',
].join('\n');

test('one encode, two servers: MediaMTX forwards the program path to a second destination', { skip: !have && 'mediamtx binary not present' }, async () => {
  const dirA = fs.mkdtempSync(path.join(os.tmpdir(), 'remux-fwdA-'));
  const dirB = fs.mkdtempSync(path.join(os.tmpdir(), 'remux-fwdB-'));
  fs.writeFileSync(path.join(dirA, 'mediamtx.yml'), cfg(19981, 11945));
  fs.writeFileSync(path.join(dirB, 'mediamtx.yml'), cfg(19982, 11946));
  const a = spawn(MTX, [path.join(dirA, 'mediamtx.yml')], { cwd: dirA, stdio: 'ignore' });
  const b = spawn(MTX, [path.join(dirB, 'mediamtx.yml')], { cwd: dirB, stdio: 'ignore' });
  const clientA = new MediaMtxClient({ host: '127.0.0.1', apiPort: 19981 });
  const clientB = new MediaMtxClient({ host: '127.0.0.1', apiPort: 19982 });
  try {
    for (let i = 0; i < 40; i += 1) {
      const [ha, hb] = await Promise.all([clientA.health(), clientB.health()]);
      if (ha.healthy && hb.healthy) break;
      await sleep(250);
    }

    const ff = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-re',
      '-f', 'lavfi', '-i', 'testsrc=size=320x240:rate=25',
      '-c:v', 'libx264', '-preset', 'ultrafast', '-tune', 'zerolatency', '-g', '25',
      '-t', '12', '-f', 'flv', 'rtmp://127.0.0.1:11945/program']);
    ff.stderr.on('data', () => {});

    let readyA = false;
    for (let i = 0; i < 40; i += 1) {
      await sleep(250);
      if (await clientA.pathReady('program')) { readyA = true; break; }
    }
    assert.ok(readyA, 'the ingest server should have the program path');
    console.log('ingest A: path "program" ready =', readyA, 'via', 'http://127.0.0.1:19981/v3/paths/list');

    // this is exactly what StreamingManager.start does for a second destination
    await clientA.ensurePath('program', {});
    await clientA.setForward('program', ['rtmp://127.0.0.1:11946/relay']);

    let readyB = false;
    for (let i = 0; i < 60; i += 1) {
      await sleep(250);
      if (await clientB.pathReady('relay')) { readyB = true; break; }
    }
    assert.ok(readyB, 'the second server should receive the forwarded stream');
    console.log('forward  B: path "relay" ready =', readyB, 'via', 'http://127.0.0.1:19982/v3/paths/list', '| forward was set on A to rtmp://127.0.0.1:11946/relay');

    ff.kill('SIGTERM');
    await sleep(300);
  } finally {
    a.kill('SIGTERM');
    b.kill('SIGTERM');
    await sleep(300);
  }
});
