import net from 'node:net';

/**
 * Capability gates for the hardware tier. Each gate is decided by something the engine can
 * actually detect, and a gate the engine cannot decide from inside the process says
 * `unknown` with the check that would settle it. `no` means the engine looked and found it
 * absent or failing; it never means "the plan did not need it".
 *
 * states: yes (detected and working), no (detected absent or failing), unknown (cannot be
 * decided here; howToCheck says what must show on the bench machine).
 */

const tcpReachable = (host, port, timeoutMs = 800) =>
  new Promise((resolve) => {
    const socket = net.connect({ host, port });
    const done = (result) => {
      socket.removeAllListeners();
      socket.destroy();
      resolve(result);
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => done(true));
    socket.once('timeout', () => done(false));
    socket.once('error', () => done(false));
  });

const gate = (id, label, state, evidence, howToCheck = null) => ({ id, label, state, evidence, howToCheck });

export async function buildGates({ adapter, state, config, tally, mediamtxAvailable }) {
  const obsUp = Boolean(adapter?.client?.connected);
  const sources = state.state.sources || [];
  const decklink = sources.filter((s) => s.kind === 'decklink');
  const gates = [];

  gates.push(
    obsUp
      ? gate('inputs.sdi8', '8 SDI inputs present', decklink.length >= 8 ? 'yes' : 'no', decklink.length + ' DeckLink inputs detected in OBS: ' + (decklink.map((s) => s.name).join(', ') || 'none'))
      : gate('inputs.sdi8', '8 SDI inputs present', 'unknown', 'OBS is not connected, so no input can be counted', 'Start the engine with OBS running on the 8-input profile; the gate turns yes when OBS lists eight DeckLink inputs.'),
  );

  gates.push(
    obsUp
      ? gate('inputs.hdmi4k', '4K UHD input at 25P', 'unknown', 'OBS does not report per-source resolution over obs-websocket, so the engine cannot confirm the mode', 'OBS shows the Intensity input at 2160p25 in its source properties and the program canvas is 2160p; the engine cannot see either.')
      : gate('inputs.hdmi4k', '4K UHD input at 25P', 'unknown', 'OBS is not connected', 'Start OBS with the Intensity Pro 4K source; confirm 2160p25 in the source properties.'),
  );

  const caspar = config?.casparcg || {};
  let casparState = 'no';
  let casparEvidence = 'CasparCG is not enabled (config.casparcg.enabled is false), so there is nothing to detect; graphics run as browser sources inside OBS';
  let casparReach = false;
  if (caspar.enabled || caspar.exe) {
    casparReach = await tcpReachable(caspar.host || '127.0.0.1', caspar.port || 5250);
    casparState = casparReach ? 'yes' : 'unknown';
    casparEvidence = casparReach
      ? 'CasparCG answers on ' + (caspar.host || '127.0.0.1') + ':' + (caspar.port || 5250) + '; whether its DeckLink consumer has a card bound is not visible from here'
      : 'CasparCG is configured but did not answer on ' + (caspar.host || '127.0.0.1') + ':' + (caspar.port || 5250) + ', so a fill-and-key output cannot be confirmed or ruled out';
  }
  gates.push(gate('outputs.sdiKeyFill', 'SDI program/preview out by fill and key (CasparCG)', casparState, casparEvidence, casparReach ? 'CasparCG console shows the DeckLink consumer on the card with a fill and a key channel.' : 'Start CasparCG with a DeckLink consumer on the card, then re-check: the gate turns yes when the AMCP port answers.'));
  gates.push(gate('outputs.sdiDirectFromObs', 'SDI out directly from OBS', 'no', 'The DeckLink plugin ships an input only; OBS 33 exposes no output for it, so SDI out cannot come from OBS itself', null));

  gates.push(gate('audio.xlr4', '4-channel XLR analogue audio', 'unknown', 'A sound interface is outside anything the engine can enumerate', 'Windows sound settings show a 4-channel input device and OBS lists its four channels in the audio device properties.'));
  gates.push(gate('audio.embedded16', '16-channel embedded audio', 'no', 'Removed from the feature list: OBS mixes to one stereo program bus and has no per-channel routing to an output', null));
  gates.push(gate('timing.genlock', 'Genlock', 'no', 'Removed from the feature list: OBS neither sets nor reports genlock, so a program feed cannot be locked or its lock verified', null));
  gates.push(gate('timing.framesync', 'Frame synchronisers', 'unknown', 'OBS source buffering is not a frame synchroniser and cannot be verified as one from here', 'Feed two cameras on different clocks, switch between them for a minute, and watch for a roll at the switch; the engine cannot measure it.'));

  const tallyState = tally?.state?.state?.tally ?? null;
  if (tallyState?.valid) {
    gates.push(gate('tally.network', 'Network tally to phones and lights', 'yes', 'The tally service is computing from live OBS scene membership and answering on the network'));
  } else if (!tallyState?.updatedAt) {
    gates.push(gate('tally.network', 'Network tally to phones and lights', 'unknown', 'Tally has not computed yet, so there is nothing to judge', 'Wait for the first tally refresh with OBS running; the gate turns yes when tally is valid.'));
  } else {
    gates.push(gate('tally.network', 'Network tally to phones and lights', obsUp ? 'no' : 'unknown', 'Tally is not valid right now: ' + (tallyState.reason ?? 'no reason given'), obsUp ? null : 'Start OBS and the engine; the gate turns yes when tally is valid.'));
  }

  gates.push(gate('power.bypass', 'Power-loss bypass relay', 'unknown', 'A relay in the rack is hardware the engine cannot see or test', 'Pull mains power during a show: the program feed must pass through with the relay closed and the machine off.'));
  gates.push(gate('ports.total', 'Nine simultaneous outputs', 'unknown', 'Output count depends on cards, displays and encoders the engine cannot enumerate', 'Count the live outputs on the bench: SDI program, SDI preview, two HDMI displays, virtual camera, NDI, two streams, one record.'));
  gates.push(
    mediamtxAvailable
      ? gate('transport.srt', 'SRT ingest through MediaMTX', 'yes', 'MediaMTX is configured, so an SRT publisher has a port to publish to')
      : gate('transport.srt', 'SRT ingest through MediaMTX', 'no', 'MediaMTX is not configured (config.mediamtx.exe is empty)', null),
  );

  return { at: new Date().toISOString(), obsConnected: obsUp, gates };
}
