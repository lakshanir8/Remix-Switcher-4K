/* eslint-disable */
/**
 * GENERATED FILE. Do not edit by hand.
 * Source: contract/openapi.yaml, API 1.4.0
 * Regenerate: npm run contract
 */

export const CONTRACT_VERSION = '1.4.0';
export const CONTRACT_TITLE = "Remux UltraHD Engine API";

export interface Command {
  /** Client-generated idempotency key, unique per intent. UUIDv4 recommended. */
  commandId: string;
  /** If set and not the current state version, the command is rejected with `STALE_VERSION`. */
  expectedVersion?: number;
  /** Who pressed it, for the journal. Panel supplies its own label, e.g. `panel-ipad-1`. */
  actor?: string;
  /** Command type, see `x-remux-commands` for the full list and per-type params. */
  type: 'session.open' | 'session.close' | 'show.load' | 'show.save' | 'program.setScene' | 'preview.setScene' | 'transition.trigger' | 'transition.cut' | 'transition.set' | 'transition.setPreset' | 'transition.setDuration' | 'transition.setTbar' | 'transition.fadeToBlack' | 'source.visibility.set' | 'source.audio.setVolume' | 'source.audio.setMute' | 'source.audio.setAfv' | 'source.audio.setDelay' | 'audio.setMaster' | 'graphics.trigger' | 'graphics.update' | 'graphics.clear' | 'graphics.ticker.set' | 'playback.load' | 'playback.play' | 'playback.pause' | 'playback.restart' | 'recording.start' | 'recording.stop' | 'recording.split' | 'recording.setIso' | 'streaming.start' | 'streaming.stop' | 'engine.reconcile';
  /** Type-specific parameters, validated per `x-remux-commands`. */
  params?: Record<string, unknown>;
}

export interface CommandResult {
  commandId: string;
  /** False only when the command was refused; the error body carries the reason. */
  accepted: boolean;
  /** True when this is the stored result of an earlier identical command. */
  replayed?: boolean;
  stateVersion: number;
  /** Sequence number of the journal entry recording this command. */
  journalSeq?: number;
  appliedAt?: string;
  details?: Record<string, unknown>;
}

export interface Snapshot {
  stateVersion: number;
  engine: {
    version?: string;
    startedAt?: string;
    uptimeMs?: number;
    host?: string;
    boundAddress?: string;
    journalPath?: string;
  };
  session: Session;
  scenes?: Scene[];
  program: Bus;
  preview: Bus;
  transition: {
    /** e.g. cut */
    kind?: string;
    durationMs?: number;
    inProgress?: boolean;
    tbar?: number;
    fadeToBlack?: boolean;
  };
  sources: Source[];
  audio: {
    masterDb?: number;
    tracks?: AudioChannel[];
  };
  graphics: Graphic[];
  recording: Recording;
  streaming: Streaming;
  processes: Process[];
  health: Health;
}

export interface Capabilities {
  engine?: {
    version?: string;
    startedAt?: string;
    host?: string;
    boundAddress?: string;
    journalPath?: string;
  };
  /** Probed from OBS at start. `isoFilter` is null when no per-source recorder filter is installed. */
  obs?: {
    /** OBS exposes SplitRecordFile */
    recordSplit?: boolean;
    /** Filter kind found for ISO recording */
    isoFilter?: string;
  };
  graphics?: {
    /** Port of the CG page server */
    port?: number;
    /** URL template with a {key} placeholder to substitute */
    pageTemplate?: string;
  };
  recording?: {
    segments?: boolean;
    /** True only when a recorder filter is present */
    iso?: boolean;
  };
  destinations?: {
    /** True when MediaMTX is configured and can fan out */
    mediamtxForward?: boolean;
  };
}

export interface TransitionPreset {
  id: string;
  name: string;
  /** The OBS transition name this preset uses */
  kind: string;
  durationMs: number;
  /** cut */
  family?: string;
  /** False when the running OBS cannot perform this kind */
  available: boolean;
  /** Transition settings applied with the preset where OBS exposes them */
  settings?: Record<string, unknown>;
}

/** A switchable scene. A panel may send a scene id to program.setScene or preview.setScene. Source ids and scene ids are different namespaces: a source is what a tile shows, a scene is what a bus carries. In a one-source-per-scene show they often look identical, but they are not interchangeable.  */
export interface Scene {
  /** Scene id. In v1 this equals the scene name, which is what OBS uses as the key. */
  id: string;
  name: string;
  index?: number;
}

export interface Bus {
  sceneId?: string;
  sceneName?: string;
  since?: string;
}

/** `online` false means the engine measured no frames inside the staleness window. The panel must render that as a measured dropout with its duration, not as a placeholder tile.  */
export interface Source {
  id: string;
  name: string;
  /** decklink, hdmi, analogue, ndi, srt, browser, media, image, colour */
  kind: string;
  /** Measured input format */
  format?: string;
  /** Frames have arrived within the staleness window. A measurement, not a guess. */
  online: boolean;
  lastFrameAt?: string;
  framesPerSecond?: number;
  droppedFrames?: number;
  visible?: boolean;
  audio?: AudioChannel;
  isoRecording?: boolean;
}

export interface AudioChannel {
  sourceId?: string;
  volumeDb?: number;
  muted?: boolean;
  /** Audio follows video: audible only while this source is on program */
  afv?: boolean;
  /** Lip-sync offset applied to this source */
  delayMs?: number;
  peakDb?: number;
}

export interface Graphic {
  id?: string;
  /** Panel-facing key */
  key?: string;
  state?: 'off' | 'in' | 'out' | 'error';
  /** Last data pushed to the template, echoed for panel re-sync. */
  data?: Record<string, unknown>;
  updatedAt?: string;
}

export interface Recording {
  active?: boolean;
  sessionDir?: string;
  /** mkv segments */
  format?: string;
  segmentSeconds?: number;
  segments?: {
    index?: number;
    path?: string;
    startedAt?: string;
    endedAt?: string;
    bytes?: number;
    state?: 'writing' | 'closed' | 'recovered' | 'remuxed' | 'failed';
  }[];
  /** One row per source being recorded separately, with the file it is writing. */
  iso?: {
    sourceId?: string;
    active?: boolean;
    path?: string;
    /** Size of the ISO file on disk */
    bytes?: number;
    /** `starting` before the file appears, `writing` while it grows, `stalled`
when a filter is set but the file has not grown for ten seconds, `closed`
when stopped, `failed` when the filter could not be set at all.
 */
    state?: 'starting' | 'writing' | 'stalled' | 'closed' | 'failed';
    error?: string;
    startedAt?: string;
    lastGrewAt?: string;
  }[];
  diskFreeBytes?: number;
  estimatedRemainingMinutes?: number;
  lastError?: string;
}

export interface Streaming {
  active?: boolean;
  destinations?: {
    id?: string;
    name?: string;
    protocol?: 'rtmp' | 'srt';
    state?: 'idle' | 'connecting' | 'live' | 'reconnecting' | 'failed';
    bitrateKbps?: number;
    uptimeMs?: number;
    lastError?: string;
  }[];
}

export interface Process {
  name?: 'obs' | 'mediamtx' | 'casparcg';
  /** `adopted` means the engine re-attached to a process that was already running. */
  state?: 'running' | 'starting' | 'restarting' | 'stopping' | 'stopped' | 'failed' | 'adopted';
  pid?: number;
  restarts?: number;
  lastHealthAt?: string;
  lastError?: string;
  healthy?: boolean;
}

export interface Health {
  ok?: boolean;
  degraded?: boolean;
  reasons?: string[];
  diskFreeBytes?: number;
  journalWritable?: boolean;
  /** Longest recent gap in program output caused by a process restart */
  lastOutputGapMs?: number;
  checkedAt?: string;
}

export type Session = {
  id?: string;
  title?: string;
  openedAt?: string;
  closedAt?: string;
  /** True when the engine re-attached to this session after a crash or restart. */
  resumed?: boolean;
  dir?: string;
  showFile?: string;
} | null;

export interface SessionSummary {
  id?: string;
  title?: string;
  openedAt?: string;
  closedAt?: string;
  state?: 'open' | 'closed' | 'recovered';
  segments?: number;
}

export interface JournalEntry {
  seq: number;
  at: string;
  sessionId?: string;
  actor?: string;
  type: 'command' | 'result' | 'state' | 'process' | 'recording' | 'streaming' | 'session' | 'health' | 'recovery' | 'error';
  commandId?: string;
  commandType?: string;
  params?: Record<string, unknown>;
  outcome?: 'ok' | 'failed' | 'refused';
  stateVersion?: number;
  /** Free-form, but every entry that records a failure carries a `reason`. */
  detail?: Record<string, unknown>;
}

export interface ErrorBody {
  error: {
    code: 'STALE_VERSION' | 'UNKNOWN_COMMAND' | 'INVALID_PARAMS' | 'DUPLICATE_COMMAND_MISMATCH' | 'NOT_READY' | 'PROCESS_UNAVAILABLE' | 'JOURNAL_WRITE_FAILED' | 'CONFLICT' | 'NOT_FOUND' | 'UNAUTHORIZED';
    message: string;
    details?: Record<string, unknown>;
  };
}

/** Every command type the contract lists. */
export type CommandType =
  | 'session.open'
  | 'session.close'
  | 'show.load'
  | 'show.save'
  | 'program.setScene'
  | 'preview.setScene'
  | 'transition.trigger'
  | 'transition.cut'
  | 'transition.set'
  | 'transition.setPreset'
  | 'transition.setDuration'
  | 'transition.setTbar'
  | 'transition.fadeToBlack'
  | 'source.visibility.set'
  | 'source.audio.setVolume'
  | 'source.audio.setMute'
  | 'source.audio.setAfv'
  | 'source.audio.setDelay'
  | 'audio.setMaster'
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

/** Per-type parameters, straight from x-remux-commands. */
export interface CommandParams {
  'session.open': {
    title: string;
    showFile?: string;
  };
  'session.close': Record<string, never>;
  'show.load': {
    path: string;
  };
  'show.save': {
    path: string;
  };
  'program.setScene': {
    sceneId: string;
  };
  'preview.setScene': {
    sceneId: string;
  };
  'transition.trigger': Record<string, never>;
  'transition.cut': Record<string, never>;
  'transition.set': {
    kind: string;
  };
  'transition.setPreset': {
    presetId: string;
  };
  'transition.setDuration': {
    durationMs: number;
  };
  'transition.setTbar': {
    position: number;
  };
  'transition.fadeToBlack': {
    enabled: boolean;
  };
  'source.visibility.set': {
    sourceId: string;
    visible: boolean;
  };
  'source.audio.setVolume': {
    sourceId: string;
    volumeDb: number;
  };
  'source.audio.setMute': {
    sourceId: string;
    muted: boolean;
  };
  'source.audio.setAfv': {
    sourceId: string;
    afv: boolean;
  };
  'source.audio.setDelay': {
    sourceId: string;
    delayMs: number;
  };
  'audio.setMaster': {
    volumeDb: number;
  };
  'graphics.trigger': {
    key: string;
    data?: Record<string, unknown>;
  };
  'graphics.update': {
    key: string;
    data: Record<string, unknown>;
  };
  'graphics.clear': {
    key: string;
  };
  'graphics.ticker.set': {
    text: string;
    speed?: number;
    active: boolean;
  };
  'playback.load': {
    playerId: string;
    path: string;
  };
  'playback.play': {
    playerId: string;
  };
  'playback.pause': {
    playerId: string;
  };
  'playback.restart': {
    playerId: string;
  };
  'recording.start': {
    isoSourceIds?: string[];
  };
  'recording.stop': Record<string, never>;
  'recording.split': Record<string, never>;
  'recording.setIso': {
    sourceId: string;
    enabled: boolean;
  };
  'streaming.start': {
    destinationIds?: string[];
  };
  'streaming.stop': Record<string, never>;
  'engine.reconcile': Record<string, never>;
}

