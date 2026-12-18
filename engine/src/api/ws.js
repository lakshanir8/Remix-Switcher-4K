import { WebSocketServer } from 'ws';

export function createEventSocket(ctx) {
  const { state, journal, runner, engineInfo, config } = ctx;
  const wss = new WebSocketServer({ noServer: true });

  wss.on('connection', (ws, req) => {
    if (config.token) {
      const url = new URL(req.url, 'http://localhost');
      const header = req.headers.authorization || '';
      const token = header.replace(/^Bearer\s+/i, '') || url.searchParams.get('token');
      if (token !== config.token) {
        ws.send(JSON.stringify({ type: 'error', error: { code: 'UNAUTHORIZED', message: 'bearer token required' } }));
        ws.close(1008, 'unauthorized');
        return;
      }
    }
    const send = (msg) => {
      if (ws.readyState === 1) ws.send(JSON.stringify(msg));
    };
    send({ type: 'hello', protocol: 1, engineVersion: engineInfo().version, stateVersion: state.version });
    send({ type: 'snapshot', stateVersion: state.version, state: state.snapshot() });

    const onDelta = (d) => send({ type: 'delta', stateVersion: d.stateVersion, changes: d.changes });
    const onJournal = (entry) => send({ type: 'journal', entry });
    state.on('delta', onDelta);
    journal.on('entry', onJournal);
    const keepalive = setInterval(() => send({ type: 'ping', at: new Date().toISOString() }), 10000);

    ws.on('message', async (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }
      if (msg.type === 'resync') {
        send({ type: 'snapshot', stateVersion: state.version, state: state.snapshot() });
        return;
      }
      if (msg.commandId && msg.type !== 'command') {
        try {
          const result = await runner.run(msg);
          send({ type: 'commandResult', commandId: msg.commandId, accepted: true, stateVersion: result.stateVersion, replayed: result.replayed });
        } catch (e) {
          send({ type: 'commandResult', commandId: msg.commandId, accepted: false, stateVersion: state.version, error: { code: e.code || 'INTERNAL', message: e.message, details: e.details } });
        }
      }
    });

    ws.on('close', () => {
      clearInterval(keepalive);
      state.off('delta', onDelta);
      journal.off('entry', onJournal);
    });
  });

  return wss;
}

/** The tally socket: read-only, tiny, and honest about being invalid. */
export function createTallySocket({ tally, config }) {
  const wss = new WebSocketServer({ noServer: true });
  wss.on('connection', (ws, req) => {
    if (config.token) {
      const url = new URL(req.url, 'http://localhost');
      const header = req.headers.authorization || '';
      const token = header.replace(/^Bearer\s+/i, '') || url.searchParams.get('token');
      if (token !== config.token) {
        ws.send(JSON.stringify({ type: 'error', error: { code: 'UNAUTHORIZED', message: 'bearer token required' } }));
        ws.close(1008, 'unauthorized');
        return;
      }
    }
    tally.addClient(ws);
    const keepalive = setInterval(() => {
      if (ws.readyState === 1) ws.send(JSON.stringify({ type: 'ping', at: new Date().toISOString() }));
    }, 10000);
    keepalive.unref?.();
    ws.on('close', () => clearInterval(keepalive));
  });
  return wss;
}

/**
 * Two sockets, one HTTP server. A ws server that is given `server` and a path answers every
 * other upgrade with 400, so both are created without a server and routed here by path.
 */
export function attachSockets(server, ctx) {
  const events = createEventSocket(ctx);
  const tally = createTallySocket(ctx);
  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/v1/events') return events.handleUpgrade(req, socket, head, (ws) => events.emit('connection', ws, req));
    if (url.pathname === '/v1/tally') return tally.handleUpgrade(req, socket, head, (ws) => tally.emit('connection', ws, req));
    socket.destroy();
  });
  return { events, tally };
}
