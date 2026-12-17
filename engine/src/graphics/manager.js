import { nowIso } from '../util.js';

export class GraphicsManager {
  constructor({ server, state, journal }) {
    this.server = server;
    this.state = state;
    this.journal = journal;
  }

  ensure(key) {
    let g = this.state.state.graphics.find((x) => x.key === key);
    if (!g) {
      this.state.mutate((s) => {
        s.graphics.push({ id: key, key, state: 'off', data: {}, updatedAt: nowIso() });
      });
      g = this.state.state.graphics.find((x) => x.key === key);
    }
    return g;
  }

  publish(key, payload) {
    return this.server.push(key, payload);
  }

  trigger(key, data = {}) {
    const g = this.ensure(key);
    const payload = { key, state: 'in', data: { ...(g.data || {}), ...data } };
    this.state.mutate((s) => {
      const t = s.graphics.find((x) => x.key === key);
      t.state = 'in';
      t.data = payload.data;
      t.updatedAt = nowIso();
    });
    const listeners = this.publish(key, payload);
    this.journal.append({ type: 'state', detail: { event: 'graphics.trigger', key, listeners } });
    return { key, state: 'in', listeners };
  }

  update(key, data) {
    const g = this.ensure(key);
    const merged = { ...(g.data || {}), ...data };
    const payload = { key, state: g.state === 'in' ? 'in' : 'off', data: merged };
    this.state.mutate((s) => {
      const t = s.graphics.find((x) => x.key === key);
      t.data = merged;
      t.updatedAt = nowIso();
    });
    const listeners = this.publish(key, payload);
    this.journal.append({ type: 'state', detail: { event: 'graphics.update', key, listeners } });
    return { key, state: payload.state, listeners };
  }

  clear(key) {
    this.ensure(key);
    const payload = { key, state: 'out', data: {} };
    this.state.mutate((s) => {
      const t = s.graphics.find((x) => x.key === key);
      t.state = 'off';
      t.data = {};
      t.updatedAt = nowIso();
    });
    const listeners = this.publish(key, payload);
    this.journal.append({ type: 'state', detail: { event: 'graphics.clear', key, listeners } });
    return { key, state: 'off', listeners };
  }

  setTicker({ text, speed = 60, active }) {
    const key = 'ticker';
    this.ensure(key);
    const payload = { key, ticker: { text, speed, active } };
    this.state.mutate((s) => {
      const t = s.graphics.find((x) => x.key === key);
      t.data = { text, speed };
      t.state = active ? 'in' : 'off';
      t.updatedAt = nowIso();
    });
    const listeners = this.publish(key, payload);
    this.journal.append({ type: 'state', detail: { event: 'graphics.ticker', active, listeners } });
    return { key, active, listeners };
  }
}
