import fs from 'node:fs';
import path from 'node:path';
import { ensureDir, readJson, writeFileAtomic, sessionId, nowIso } from './util.js';

/**
 * A session is the unit of audit: it owns a directory, a recording set and a range
 * of the journal. A restart resumes the open session; it never silently starts a new one.
 */
export class SessionManager {
  constructor({ root, journal, state, segmentSeconds = 600 }) {
    this.root = root;
    this.journal = journal;
    this.state = state;
    this.segmentSeconds = segmentSeconds;
    this.current = null;
  }

  get sessionsRoot() {
    return path.join(this.root, 'sessions');
  }

  list() {
    const dir = this.sessionsRoot;
    if (!fs.existsSync(dir)) return [];
    return fs
      .readdirSync(dir)
      .map((id) => readJson(path.join(dir, id, 'session.json'), null))
      .filter(Boolean)
      .map((s) => ({
        id: s.id,
        title: s.title,
        openedAt: s.openedAt,
        closedAt: s.closedAt ?? null,
        state: s.closedAt ? 'closed' : s.recovered ? 'recovered' : 'open',
        segments: s.segments ?? 0,
      }))
      .sort((a, b) => (a.openedAt < b.openedAt ? 1 : -1));
  }

  open({ title, showFile = null } = {}) {
    if (this.current) throw Object.assign(new Error('a session is already open'), { code: 'CONFLICT' });
    const id = sessionId();
    const dir = ensureDir(path.join(this.sessionsRoot, id));
    ensureDir(path.join(dir, 'recordings'));
    const session = {
      id,
      title: title || `Session ${id}`,
      openedAt: nowIso(),
      closedAt: null,
      resumed: false,
      dir,
      showFile,
      segments: 0,
    };
    writeFileAtomic(path.join(dir, 'session.json'), JSON.stringify(session, null, 2));
    this.current = session;
    this.journal.append({ type: 'session', sessionId: id, detail: { event: 'opened', title: session.title, dir } });
    this.state.mutate((s) => {
      s.session = { ...session };
      s.recording.sessionDir = path.join(dir, 'recordings');
    });
    return session;
  }

  close() {
    if (!this.current) throw Object.assign(new Error('no session is open'), { code: 'CONFLICT' });
    const s = this.current;
    s.closedAt = nowIso();
    writeFileAtomic(path.join(s.dir, 'session.json'), JSON.stringify(s, null, 2));
    this.journal.append({ type: 'session', sessionId: s.id, detail: { event: 'closed' } });
    this.state.mutate((st) => {
      if (st.session) st.session.closedAt = s.closedAt;
    });
    this.current = null;
    return s;
  }

  /** Find an open session from a previous run and adopt it. */
  resume() {
    const dir = this.sessionsRoot;
    if (!fs.existsSync(dir)) return null;
    const open = fs
      .readdirSync(dir)
      .map((id) => readJson(path.join(dir, id, 'session.json'), null))
      .filter((s) => s && !s.closedAt)
      .sort((a, b) => (a.openedAt < b.openedAt ? 1 : -1))[0];
    if (!open) return null;
    open.resumed = true;
    open.segments = (open.segments ?? 0) + 0;
    writeFileAtomic(path.join(open.dir, 'session.json'), JSON.stringify(open, null, 2));
    this.current = open;
    this.journal.append({
      type: 'recovery',
      sessionId: open.id,
      detail: { event: 'session.resumed', openedAt: open.openedAt, dir: open.dir },
    });
    this.state.mutate((s) => {
      s.session = { ...open };
      s.recording.sessionDir = path.join(open.dir, 'recordings');
    });
    return open;
  }
}
