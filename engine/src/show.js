import fs from 'node:fs';
import path from 'node:path';
import { ensureDir, readJson, writeFileAtomic, nowIso } from './util.js';

export class ShowStore {
  constructor({ dir, adapter, state, journal, graphicsUrl }) {
    this.dir = ensureDir(dir);
    this.adapter = adapter;
    this.state = state;
    this.journal = journal;
    this.graphicsUrl = graphicsUrl || ((key) => 'about:blank#' + key);
  }

  list() {
    return fs
      .readdirSync(this.dir)
      .filter((f) => f.endsWith('.json'))
      .map((f) => {
        const full = path.join(this.dir, f);
        const st = fs.statSync(full);
        return { name: f.replace(/\.json$/, ''), path: full, modifiedAt: st.mtime.toISOString(), bytes: st.size };
      })
      .sort((a, b) => (a.modifiedAt < b.modifiedAt ? 1 : -1));
  }

  validate(doc) {
    const fail = (msg) => {
      throw Object.assign(new Error('invalid show file: ' + msg), { code: 'INVALID_PARAMS' });
    };
    if (!doc || typeof doc !== 'object') fail('not an object');
    if (doc.version !== 1) fail('unsupported version ' + doc.version);
    if (!Array.isArray(doc.scenes) || doc.scenes.length === 0) fail('scenes must be a non-empty array');
    for (const s of doc.scenes) if (!s || typeof s.id !== 'string') fail('every scene needs an id');
    if (doc.sources && !Array.isArray(doc.sources)) fail('sources must be an array');
    if (doc.graphics && !Array.isArray(doc.graphics)) fail('graphics must be an array');
    return true;
  }

  save(name) {
    if (!name || !/^[A-Za-z0-9._ -]+$/.test(name)) {
      throw Object.assign(new Error('show name must be a plain file name'), { code: 'INVALID_PARAMS' });
    }
    const s = this.state.state;
    const doc = {
      version: 1,
      name,
      savedAt: nowIso(),
      transition: { kind: s.transition.kind, durationMs: s.transition.durationMs },
      scenes: s.scenes.map((sc) => ({ id: sc.id, name: sc.name })),
      sources: s.sources.map((src) => ({
        id: src.id,
        name: src.name,
        kind: src.kind,
        audio: { volumeDb: src.audio.volumeDb, muted: src.audio.muted, afv: src.audio.afv, delayMs: src.audio.delayMs },
      })),
      graphics: s.graphics.map((g) => ({ key: g.key, state: g.state, data: g.data })),
      destinations: s.streaming.destinations,
    };
    const file = path.join(this.dir, name + '.json');
    writeFileAtomic(file, JSON.stringify(doc, null, 2));
    this.journal.append({ type: 'state', detail: { event: 'show.saved', name, file, scenes: doc.scenes.length, sources: doc.sources.length } });
    return { name, path: file, scenes: doc.scenes.length, sources: doc.sources.length };
  }

  async load(nameOrPath) {
    const file = nameOrPath.endsWith('.json') || nameOrPath.includes(path.sep) ? nameOrPath : path.join(this.dir, nameOrPath + '.json');
    const doc = readJson(file, null);
    if (!doc) throw Object.assign(new Error('show file not found: ' + file), { code: 'NOT_FOUND' });
    this.validate(doc);

    const sceneList = await this.adapter.client.request('GetSceneList');
    const inputList = await this.adapter.client.request('GetInputList');
    const existingScenes = new Set((sceneList.scenes || []).map((x) => x.sceneName));
    const existingInputs = new Set((inputList.inputs || []).map((x) => x.inputName));
    const created = { scenes: [], inputs: [] };

    for (const sc of doc.scenes) {
      if (!existingScenes.has(sc.id)) {
        await this.adapter.client.request('CreateScene', { sceneName: sc.id });
        created.scenes.push(sc.id);
      }
    }

    const kindMap = { decklink: 'decklink-input', ndi: 'ndi_source', browser: 'browser_source', media: 'ffmpeg_source' };
    for (const src of doc.sources || []) {
      if (existingInputs.has(src.name) || !src.kind) continue;
      await this.adapter.client.request('CreateInput', {
        sceneName: doc.scenes[0].id,
        inputName: src.name,
        inputKind: kindMap[src.kind] || src.kind,
        inputSettings: src.settings || {},
        sceneItemEnabled: true,
      }).catch(() => {});
      created.inputs.push(src.name);
    }

    for (const g of doc.graphics || []) {
      if (existingInputs.has('CG ' + g.key)) continue;
      await this.adapter.client.request('CreateInput', {
        sceneName: doc.scenes[0].id,
        inputName: 'CG ' + g.key,
        inputKind: 'browser_source',
        inputSettings: { url: this.graphicsUrl(g.key), width: 1920, height: 1080, shutdown: false },
        sceneItemEnabled: true,
      }).catch(() => {});
      created.inputs.push('CG ' + g.key);
    }

    await this.adapter.adopt();
    if (doc.transition && doc.transition.kind) {
      await this.adapter.setTransition(doc.transition.kind, doc.transition.durationMs).catch(() => {});
    }
    this.journal.append({
      type: 'state',
      detail: { event: 'show.loaded', name: doc.name || path.basename(file), file, scenes: doc.scenes.length, created },
    });
    return { name: doc.name || path.basename(file), path: file, created, scenes: doc.scenes.length };
  }
}
