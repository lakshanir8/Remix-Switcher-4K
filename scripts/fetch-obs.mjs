// Downloads the official OBS Studio Windows x64 build (GPL-2.0, free) into build/obs, checks its SHA-256,
// and writes the licence, version and written source offer next to it so the packaged app carries them.
//
//   node scripts/fetch-obs.mjs win                      latest release, digest from the GitHub API
//   OBS_VERSION=31.0.0 node scripts/fetch-obs.mjs win   pin a release tag
//   OBS_SHA256=sha256:... node scripts/fetch-obs.mjs win  pin the asset digest too
//
// Fails loudly with the URL when the release, the asset or the digest cannot be found.
import { execFileSync } from 'child_process';
import { createHash } from 'crypto';
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, existsSync, readdirSync } from 'fs';

const WANT = process.env.OBS_VERSION;
const API = WANT
  ? `https://api.github.com/repos/obsproject/obs-studio/releases/tags/${WANT}`
  : 'https://api.github.com/repos/obsproject/obs-studio/releases/latest';
const PAGE = 'https://github.com/obsproject/obs-studio/releases';

const rel = await (await fetch(API)).json();
if (!rel || !rel.tag_name) throw new Error(`OBS release ${WANT || 'latest'} not found: ${API}`);
const a = (rel.assets || []).find((x) => /Windows-x64\.zip$/.test(x.name));
if (!a) throw new Error(`No Windows x64 zip in OBS ${rel.tag_name}: ${PAGE}/tag/${rel.tag_name}`);
const digest = process.env.OBS_SHA256 || a.digest;
if (!digest) throw new Error(`OBS ${rel.tag_name} publishes no digest for ${a.name}; pin one with OBS_SHA256`);

const zip = `build/${a.name}`;
mkdirSync('build', { recursive: true });
try {
  execFileSync('curl', ['-L', '--fail', '--retry', '3', '-o', zip, a.browser_download_url], { stdio: 'inherit' });
} catch (e) {
  throw new Error(`Could not download OBS ${rel.tag_name} from ${a.browser_download_url}`);
}
const got = 'sha256:' + createHash('sha256').update(readFileSync(zip)).digest('hex');
if (got !== digest) throw new Error(`Checksum mismatch for ${a.name}: got ${got}, expected ${digest} (${a.browser_download_url})`);

rmSync('build/obs', { recursive: true, force: true });
mkdirSync('build/obs', { recursive: true });
// Windows runners have no unzip; PowerShell's Expand-Archive is the portable path there.
if (process.platform === 'win32') {
  execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', `Expand-Archive -LiteralPath '${zip}' -DestinationPath 'build/obs' -Force`], { stdio: 'inherit' });
} else {
  execFileSync('unzip', ['-q', zip, '-d', 'build/obs']);
}
const exe = 'bin/64bit/obs64.exe';
if (!existsSync('build/obs/' + exe)) throw new Error(`OBS ${rel.tag_name} unpacked without ${exe}; the zip layout changed`);

// OBS's own licence files are kept exactly as shipped.
const licences = readdirSync('build/obs').filter((f) => /^(COPYING|LICEN[CS]E)/i.test(f));
if (!licences.length) {
  const url = `https://raw.githubusercontent.com/obsproject/obs-studio/${rel.tag_name}/COPYING`;
  const r = await fetch(url);
  if (!r.ok) throw new Error(`OBS ${rel.tag_name} has no licence file in the zip and ${url} returned ${r.status}`);
  writeFileSync('build/obs/COPYING', Buffer.from(await r.arrayBuffer()));
  licences.push('COPYING');
}

writeFileSync('build/obs/MANIFEST.sha256', `${createHash('sha256').update(readFileSync('build/obs/' + exe)).digest('hex')}  ${exe}\n`);
writeFileSync('build/obs/OBS-VERSION.txt', [
  `OBS Studio ${rel.tag_name}`,
  `asset: ${a.name}`,
  `asset sha256: ${digest}`,
  `download: ${a.browser_download_url}`,
  `licence files: ${licences.join(', ')} (GPL-2.0-or-later, unmodified)`,
  `published: ${rel.published_at}`,
  '',
].join('\n'));
writeFileSync('build/obs/OBS-SOURCE-OFFER.txt', [
  'Written offer of corresponding source',
  '',
  `Remux UltraHD bundles OBS Studio ${rel.tag_name}, licensed under the GNU General Public License v2.0 or later.`,
  'The complete corresponding source code for exactly this build is published by the OBS Project at:',
  '',
  `  ${PAGE}/tag/${rel.tag_name}`,
  `  source tarball: https://github.com/obsproject/obs-studio/archive/refs/tags/${rel.tag_name}.tar.gz`,
  '',
  'OBS is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without even the implied',
  'warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU General Public License v2.0',
  'in COPYING next to this file. OBS is unmodified.',
  '',
].join('\n'));

cpSync('assets/obs', 'build/obs-seed', { recursive: true });
console.log(`OBS ${rel.tag_name} verified (${digest}) and unpacked into build/obs, licence files: ${licences.join(', ')}`);
