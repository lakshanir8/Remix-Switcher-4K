// Downloads the official OBS Studio Windows x64 build (GPL-2.0, free), checks its SHA-256 against the value GitHub publishes
// for the release asset, unpacks it to build/obs and writes MANIFEST.sha256 for the launcher's integrity check.
// Usage: node scripts/fetch-obs.mjs win
import { execFileSync } from 'child_process';
import { createHash } from 'crypto';
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync } from 'fs';
const rel = await (await fetch('https://api.github.com/repos/obsproject/obs-studio/releases/latest')).json();
const a = rel.assets.find(x => /Windows-x64\.zip$/.test(x.name)); if (!a || !a.digest) throw new Error('OBS Windows zip or digest not found');
const zip = `build/${a.name}`; mkdirSync('build', { recursive: true });
execFileSync('curl', ['-L', '--fail', '-o', zip, a.browser_download_url], { stdio: 'inherit' });
const got = 'sha256:' + createHash('sha256').update(readFileSync(zip)).digest('hex');
if (got !== a.digest) throw new Error(`Checksum mismatch: ${got} vs ${a.digest}`);
rmSync('build/obs', { recursive: true, force: true }); mkdirSync('build/obs', { recursive: true });
// Windows runners have no unzip; PowerShell's Expand-Archive is the portable path there.
if (process.platform === 'win32') {
  execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', `Expand-Archive -LiteralPath '${zip}' -DestinationPath 'build/obs' -Force`], { stdio: 'inherit' });
} else {
  execFileSync('unzip', ['-q', zip, '-d', 'build/obs']);
}
const exe = 'bin/64bit/obs64.exe';
writeFileSync('build/obs/MANIFEST.sha256', `${createHash('sha256').update(readFileSync('build/obs/' + exe)).digest('hex')}  ${exe}\n`);
cpSync('assets/obs', 'build/obs-seed', { recursive: true });
console.log('OBS', rel.tag_name, 'verified and unpacked:', a.digest);
