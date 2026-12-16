import { describe, it, expect } from 'vitest';
import { createHash } from 'crypto';
import { planObsFetch, downloadObs, fetchObsAtRuntime, ObsFetchRefused, OBS_FETCH_ENABLED } from '../src/main/obs-fetch';

const body = Buffer.from('pretend this is the OBS zip');
const digest = 'sha256:' + createHash('sha256').update(body).digest('hex');
const other = 'sha256:' + '0'.repeat(64);

const release = (assetDigest?: string) => ({
  ok: true,
  status: 200,
  json: async () => ({
    tag_name: '33.0.3',
    assets: [
      { name: 'OBS-Studio-33.0.3-Windows-x64.zip', browser_download_url: 'https://example.invalid/obs.zip', ...(assetDigest ? { digest: assetDigest } : {}) },
      { name: 'OBS-Studio-33.0.3-macOS.dmg', browser_download_url: 'https://example.invalid/obs.dmg' },
    ],
  }),
});
const fetchReturning = (res: any) => (async () => res) as unknown as typeof fetch;
const fetchBody = (buf: Buffer) => (async () => ({ ok: true, status: 200, arrayBuffer: async () => buf })) as unknown as typeof fetch;

describe('runtime OBS fetch is dormant', () => {
  it('is off by default and refuses to run', async () => {
    expect(OBS_FETCH_ENABLED).toBe(false);
    await expect(fetchObsAtRuntime()).rejects.toBeInstanceOf(ObsFetchRefused);
  });
});

describe('planObsFetch', () => {
  it('resolves the Windows x64 asset for a pinned tag and digest', async () => {
    const plan = await planObsFetch({ tag: '33.0.3', digest, fetchImpl: fetchReturning(release(digest)) });
    expect(plan.name).toBe('OBS-Studio-33.0.3-Windows-x64.zip');
    expect(plan.url).toContain('obs.zip');
    expect(plan.digest).toBe(digest);
  });

  it('refuses without a pinned digest', async () => {
    await expect(planObsFetch({ tag: '33.0.3', digest: '', fetchImpl: fetchReturning(release()) })).rejects.toThrow(/pinned sha256/);
  });

  it('refuses without a pinned tag', async () => {
    await expect(planObsFetch({ tag: '', digest, fetchImpl: fetchReturning(release()) })).rejects.toThrow(/pinned OBS tag/);
  });

  it('refuses when the pinned digest disagrees with the release', async () => {
    await expect(planObsFetch({ tag: '33.0.3', digest: other, fetchImpl: fetchReturning(release(digest)) })).rejects.toThrow(/does not match/);
  });

  it('refuses a release that has no Windows x64 zip', async () => {
    const r = { ok: true, status: 200, json: async () => ({ tag_name: '33.0.3', assets: [{ name: 'x.dmg', browser_download_url: 'u' }] }) };
    await expect(planObsFetch({ tag: '33.0.3', digest, fetchImpl: fetchReturning(r) })).rejects.toThrow(/no Windows x64 zip/);
  });
});

describe('downloadObs', () => {
  it('writes the file when the bytes match the pinned digest', async () => {
    const plan = { tag: '33.0.3', name: 'obs.zip', url: 'https://example.invalid/obs.zip', digest };
    const out = await downloadObs(plan, '/tmp/obs-fetch-test', fetchBody(body));
    expect(out.digest).toBe(digest);
  });

  it('refuses and writes nothing when the bytes do not match', async () => {
    const plan = { tag: '33.0.3', name: 'obs-bad.zip', url: 'https://example.invalid/obs.zip', digest: other };
    await expect(downloadObs(plan, '/tmp/obs-fetch-test', fetchBody(body))).rejects.toThrow(/checksum mismatch/);
  });
});
