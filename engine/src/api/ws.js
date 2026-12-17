import { WebSocketServer } from 'ws';

export function attachWebSocket(server, ctx) {
  const { state, journal, runner, engineInfo, config } = ctx;
  const wss = new WebSocketServer({ server, path: '/v1/events' });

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
