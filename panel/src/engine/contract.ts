/**
 * The engine contract, as the panel sees it.
 *
 * Types come from contract.generated.ts, generated from contract/openapi.yaml by
 * scripts/gen-contract.mjs. Nothing in the panel restates a schema by hand, so a
 * contract change cannot drift from what the panel compiles against:
 * `npm run contract` regenerates, `npm run test` fails when the file is stale.
 *
 * This file adds only what the OpenAPI document does not describe as a schema: the
 * shape of a message on the panel socket, and the presentation constants the UI needs.
 */
export * from './contract.generated';

import type { CommandParams, CommandType, ErrorBody, JournalEntry, Snapshot } from './contract.generated';

/** The transition block inside the snapshot; the contract inlines it rather than naming a schema. */
export type Transition = Snapshot['transition'];

/** The error body the engine returns for a refused command. */
export type ApiError = ErrorBody['error'];

/**
 * Panel socket messages.
 *
 * `x-remux-websocket` describes these in prose rather than as schemas. Server
 * messages are read by `type`. Client messages carry the command type in `type`
 * with no wrapper, which the engine side confirmed on 18 December 2026; the only
 * other client message is `{ type: 'resync', sinceVersion }`.
 */
export type ServerMessage =
  | { type: 'hello'; protocol: number; engineVersion: string; stateVersion: number }
  | { type: 'snapshot'; stateVersion: number; state: Snapshot }
  | { type: 'delta'; stateVersion: number; changes: { path: string; value: unknown }[] }
  | { type: 'commandResult'; commandId: string; accepted: boolean; stateVersion: number; error?: ApiError }
  | { type: 'journal'; entry: JournalEntry }
  | { type: 'health'; health: Snapshot['health'] }
  | { type: 'ping'; at: string };

/** A command as it goes on the wire: the contract's clientMessages.command shape. */
/** A command result, plus the error the engine attaches when it refuses one. */
export type CommandOutcome = import('./contract.generated').CommandResult & { error?: ApiError };

export interface ClientCommand<T extends CommandType = CommandType> {
  commandId: string;
  type: T;
  params?: CommandParams[T];
  expectedVersion?: number;
  actor?: string;
}

/**
 * Transition kinds named in the contract's own examples. The panel offers these and
 * also shows whatever kind the engine reports, so an unknown kind is displayed
 * rather than mapped away.
 */
export const TRANSITION_KINDS = ['cut', 'fade', 'swipe', 'stinger', 'move'] as const;

export const DURATION_STEPS = [0, 250, 500, 1000, 1500, 2000, 3000] as const;
