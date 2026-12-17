/**
 * Types for the Remux engine contract (API v1.0.0), transcribed from
 * contract/openapi.yaml. The engine is the only writer: this panel keeps a
 * projection of `Snapshot`, applies `delta` changes to it, and sends commands.
 *
 * Rules from the contract that this file encodes:
 *  - every command carries a commandId; the same id replays the stored result
 *  - stateVersion increases monotonically; a gap means resync, never a merge
 *  - a capability the stack cannot deliver is absent here, so the panel draws
 *    no control for it
 */

export interface Bus {
  sceneId: string | null;
  sceneName: string | null;
  since: string | null;
}

export interface AudioChannel {
  sourceId: string;
  volumeDb: number;
  muted: boolean;
  afv: boolean;
  delayMs: number;
  peakDb: number | null;
}

export interface Source {
  id: string;
  name: string;
  kind: string;
  format: string | null;
  /** measured: frames arrived inside the staleness window */
  online: boolean;
  lastFrameAt: string | null;
  framesPerSecond: number | null;
  droppedFrames: number | null;
  visible: boolean;
  audio: AudioChannel | null;
  isoRecording: boolean;
}

export type GraphicState = 'off' | 'in' | 'out' | 'error';

export interface Graphic {
  id: string;
  key: string;
  state: GraphicState;
  data: Record<string, unknown>;
  updatedAt: string;
}

export interface RecordingSegment {
  index: number;
  path: string;
  startedAt: string;
  endedAt: string | null;
  bytes: number | null;
  state: 'writing' | 'closed' | 'recovered' | 'remuxed' | 'failed';
}

export interface Recording {
  active: boolean;
  sessionDir: string | null;
  format: string;
  segmentSeconds: number;
  segments: RecordingSegment[];
  iso: { sourceId: string; active: boolean; path: string | null }[];
  diskFreeBytes: number | null;
  estimatedRemainingMinutes: number | null;
  lastError: string | null;
}

export interface Destination {
  id: string;
  name: string;
  protocol: 'rtmp' | 'srt';
  state: 'idle' | 'connecting' | 'live' | 'reconnecting' | 'failed';
  bitrateKbps: number | null;
  uptimeMs: number | null;
  lastError: string | null;
}

export interface Streaming {
  active: boolean;
  destinations: Destination[];
}

export interface ProcessInfo {
  name: 'obs' | 'mediamtx' | 'casparcg';
  state: 'running' | 'starting' | 'restarting' | 'stopping' | 'stopped' | 'failed' | 'adopted';
  pid: number | null;
  restarts: number;
  lastHealthAt: string | null;
  lastError: string | null;
  healthy: boolean;
}

export interface Health {
  ok: boolean;
  degraded: boolean;
  reasons: string[];
  diskFreeBytes: number | null;
  journalWritable: boolean;
  lastOutputGapMs: number | null;
  checkedAt: string;
}

export interface Session {
  id: string;
  title: string;
  openedAt: string;
  closedAt: string | null;
  resumed: boolean;
  dir: string;
  showFile: string | null;
}

export interface SessionSummary {
  id: string;
  title: string;
  openedAt: string;
  closedAt: string | null;
  state: 'open' | 'closed' | 'recovered';
  segments: number;
}

export interface JournalEntry {
  seq: number;
  at: string;
  sessionId: string | null;
  actor: string | null;
  type: 'command' | 'result' | 'state' | 'process' | 'recording' | 'streaming' | 'session' | 'health' | 'recovery' | 'error';
  commandId: string | null;
  commandType: string | null;
  params: Record<string, unknown> | null;
  outcome: 'ok' | 'failed' | 'refused' | null;
  stateVersion: number | null;
  detail: Record<string, unknown> | null;
}

export interface Transition {
  kind: string;
  durationMs: number;
  inProgress: boolean;
  tbar: number;
  fadeToBlack: boolean;
}

export interface Snapshot {
  stateVersion: number;
  engine: { version: string; startedAt: string; uptimeMs: number; host: string; boundAddress: string; journalPath: string };
  session: Session | null;
  program: Bus;
  preview: Bus;
  transition: Transition;
  sources: Source[];
  audio: { masterDb: number; tracks: AudioChannel[] };
  graphics: Graphic[];
  recording: Recording;
  streaming: Streaming;
  processes: ProcessInfo[];
  health: Health;
}

export type ErrorCode =
  | 'STALE_VERSION'
  | 'UNKNOWN_COMMAND'
  | 'INVALID_PARAMS'
  | 'DUPLICATE_COMMAND_MISMATCH'
  | 'NOT_READY'
  | 'PROCESS_UNAVAILABLE'
  | 'JOURNAL_WRITE_FAILED'
  | 'CONFLICT'
  | 'NOT_FOUND'
  | 'UNAUTHORIZED';

export interface ApiError {
  code: ErrorCode;
  message: string;
  details?: Record<string, unknown>;
}

export interface CommandResult {
  commandId: string;
  accepted: boolean;
  replayed?: boolean;
  stateVersion: number;
  journalSeq?: number;
  appliedAt?: string;
  details?: Record<string, unknown>;
  error?: ApiError;
}

export type CommandType =
  | 'session.open'
  | 'session.close'
  | 'show.load'
  | 'show.save'
  | 'program.setScene'
  | 'preview.setScene'
  | 'transition.trigger'
  | 'transition.set'
  | 'transition.setDuration'
  | 'transition.setTbar'
  | 'transition.fadeToBlack'
  | 'source.visibility.set'
  | 'source.audio.setVolume'
  | 'source.audio.setMute'
  | 'source.audio.setAfv'
  | 'source.audio.setDelay'
  | 'graphics.trigger'
  | 'graphics.update'
  | 'graphics.clear'
  | 'graphics.ticker.set'
  | 'playback.load'
  | 'playback.play'
  | 'playback.pause'
  | 'playback.restart'
  | 'recording.start'
  | 'recording.stop'
  | 'recording.split'
  | 'recording.setIso'
  | 'streaming.start'
  | 'streaming.stop'
  | 'engine.reconcile';

/** Parameters per command type, exactly as x-remux-commands lists them. */
export interface CommandParams {
  'session.open': { title: string; showFile?: string };
  'session.close': Record<string, never>;
  'show.load': { path: string };
  'show.save': { path: string };
  'program.setScene': { sceneId: string };
  'preview.setScene': { sceneId: string };
  'transition.trigger': Record<string, never>;
  'transition.set': { kind: string };
  'transition.setDuration': { durationMs: number };
  'transition.setTbar': { position: number };
  'transition.fadeToBlack': { enabled: boolean };
  'source.visibility.set': { sourceId: string; visible: boolean };
  'source.audio.setVolume': { sourceId: string; volumeDb: number };
  'source.audio.setMute': { sourceId: string; muted: boolean };
  'source.audio.setAfv': { sourceId: string; afv: boolean };
  'source.audio.setDelay': { sourceId: string; delayMs: number };
  'graphics.trigger': { key: string; data?: Record<string, unknown> };
  'graphics.update': { key: string; data: Record<string, unknown> };
  'graphics.clear': { key: string };
  'graphics.ticker.set': { text: string; speed?: number; active: boolean };
  'playback.load': { playerId: string; path: string };
  'playback.play': { playerId: string };
  'playback.pause': { playerId: string };
  'playback.restart': { playerId: string };
  'recording.start': { isoSourceIds?: string[] };
  'recording.stop': Record<string, never>;
  'recording.split': Record<string, never>;
  'recording.setIso': { sourceId: string; enabled: boolean };
  'streaming.start': { destinationIds?: string[] };
  'streaming.stop': Record<string, never>;
  'engine.reconcile': Record<string, never>;
}

export type ServerMessage =
  | { type: 'hello'; protocol: number; engineVersion: string; stateVersion: number }
  | { type: 'snapshot'; stateVersion: number; state: Snapshot }
  | { type: 'delta'; stateVersion: number; changes: { path: string; value: unknown }[] }
  | { type: 'commandResult'; commandId: string; accepted: boolean; stateVersion: number; error?: ApiError }
  | { type: 'journal'; entry: JournalEntry }
  | { type: 'health'; health: Health }
  | { type: 'ping'; at: string };

/** The transition kinds the engine names in its own examples. The panel shows the
 *  kind the engine reports and lets the operator pick from this list; an unknown
 *  kind coming back from the engine is displayed as-is rather than mapped away. */
export const TRANSITION_KINDS = ['cut', 'fade', 'swipe', 'stinger', 'move'] as const;

export const DURATION_STEPS = [0, 250, 500, 1000, 1500, 2000, 3000] as const;
