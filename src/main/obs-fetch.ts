// Dormant path for fetching OBS through GitHub's release API at runtime instead of carrying it inside the
// installer. It is OFF until the owner says otherwise: OBS_FETCH_ENABLED is false and nothing in the app calls
// fetchObsAtRuntime(). The rules are the same as the build-time fetch in scripts/fetch-obs.mjs, and stricter:
// a pinned tag AND a pinned SHA-256 are both required, and nothing is written unless the digest matches.
import { createHash } from 'crypto';
import { mkdirSync, writeFileSync } from 'fs';
import { join } from 'path';

export const OBS_FETCH_ENABLED = false;

export type ObsAsset = { tag: string; name: string; url: string; digest: string };

export class ObsFetchRefused extends Error {}

const sha = (buf: Buffer) => 'sha256:' + createHash('sha256').update(buf).digest('hex');

// Resolves the exact asset for a pinned tag through the releases API and refuses anything unpinned.
export async function planObsFetch(
  opts: { tag: string; digest: string; apiBase?: string; fetchImpl?: typeof fetch },
): Promise<ObsAsset> {
  const { tag, digest, apiBase = 'https://api.github.com', fetchImpl = fetch } = opts;
  if (!tag) throw new ObsFetchRefused('a pinned OBS tag is required');
  if (!/^sha256:[0-9a-f]{64}$/i.test(digest || '')) throw new ObsFetchRefused('a pinned sha256: digest is required');
  const res = await fetchImpl(`${apiBase}/repos/obsproject/obs-studio/releases/tags/${encodeURIComponent(tag)}`);
  if (!res.ok) throw new ObsFetchRefused(`OBS release ${tag} not found (HTTP ${res.status})`);
  const rel: any = await res.json();
  const asset = (rel.assets || []).find((a: any) => /Windows-x64\.zip$/.test(a.name));
  if (!asset) throw new ObsFetchRefused(`no Windows x64 zip in OBS ${tag}`);
  // The published digest may be absent; the pinned one is what we trust either way.
  if (asset.digest && asset.digest.toLowerCase() !== digest.toLowerCase()) {
    throw new ObsFetchRefused(`pinned digest does not match the release: ${asset.digest} vs ${digest}`);
  }
  return { tag, name: asset.name, url: asset.browser_download_url, digest };
}

// Downloads and verifies. Nothing is written to disk unless the bytes match the pinned digest.
export async function downloadObs(
  asset: ObsAsset,
  dir: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ path: string; digest: string }> {
  const res = await fetchImpl(asset.url);
  if (!res.ok) throw new ObsFetchRefused(`could not download ${asset.url} (HTTP ${res.status})`);
  const buf = Buffer.from(await res.arrayBuffer());
  const got = sha(buf);
  if (got.toLowerCase() !== asset.digest.toLowerCase()) {
    throw new ObsFetchRefused(`checksum mismatch for ${asset.name}: got ${got}, pinned ${asset.digest}`);
  }
  mkdirSync(dir, { recursive: true });
  const path = join(dir, asset.name);
  writeFileSync(path, buf);
  return { path, digest: got };
}

// The only entry point the app could ever call, and it refuses while the feature is off.
export async function fetchObsAtRuntime(): Promise<never> {
  if (!OBS_FETCH_ENABLED) {
    throw new ObsFetchRefused('runtime OBS fetch is off; OBS ships inside the installer. The owner turns this on.');
  }
  throw new ObsFetchRefused('not wired: no caller exists yet, by design');
}
