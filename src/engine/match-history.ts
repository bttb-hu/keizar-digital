import {
  applyMatchMove,
  getPlayerId,
  startNextRound,
} from './match-state';

import type {
  MatchMoveError,
  MatchState,
  NextRoundError,
  PlayerId,
  RoundNumber,
} from './match-state';

import type { MoveRecord } from './game-state';
import type { Position } from './types';

export interface TimedMoveRecord extends MoveRecord {
  playerId: PlayerId;
  durationMs: number;
}

/**
 * Frames contain the complete match state except for the current
 * round's move records, which are stored once in moves.
 * Treat all returned objects as immutable.
 */
export interface RoundTimeline {
  readonly roundNumber: RoundNumber;
  readonly frames: readonly MatchState[];
  readonly moves: readonly TimedMoveRecord[];
  readonly cursor: number;
}

export interface MatchHistory {
  readonly active: RoundTimeline;
  readonly previous: RoundTimeline | null;
}

export type HistoryMoveError =
  | MatchMoveError
  | 'INVALID_DURATION'
  | 'FUTURE_MOVES_EXIST';

export type HistoryMoveResult =
  | {
      success: true;
      state: MatchHistory;
      move: TimedMoveRecord;
    }
  | {
      success: false;
      state: MatchHistory;
      error: HistoryMoveError;
    };

export type HistoryNextRoundResult =
  | { success: true; state: MatchHistory }
  | {
      success: false;
      state: MatchHistory;
      error: NextRoundError;
    };

function compact(match: MatchState): MatchState {
  const game = { ...match.game, history: [] };

  return {
    ...match,
    game,
    roundResults: match.roundResults.map((result) =>
      result.roundNumber === match.roundNumber
        ? { ...result, finalGame: game }
        : result,
    ),
  };
}

function newTimeline(match: MatchState): RoundTimeline {
  return {
    roundNumber: match.roundNumber,
    frames: [compact(match)],
    moves: [],
    cursor: 0,
  };
}

export function createMatchHistory(match: MatchState): MatchHistory {
  if (
    match.roundNumber !== 1 ||
    match.status !== 'PLAYING' ||
    match.game.status !== 'PLAYING' ||
    match.game.moveNumber !== 0 ||
    match.game.history.length !== 0 ||
    match.roundResults.length !== 0
  ) {
    throw new Error('History must start with a new first round.');
  }

  return { active: newTimeline(match), previous: null };
}

function validIndex(timeline: RoundTimeline, index: number): boolean {
  return Number.isInteger(index) &&
    index >= 0 && index < timeline.frames.length;
}

function restore(timeline: RoundTimeline, index: number): MatchState {
  const frame = timeline.frames[index];
  const game = {
    ...frame.game,
    history: timeline.moves.slice(0, index),
  };

  return {
    ...frame,
    game,
    roundResults: frame.roundResults.map((result) =>
      result.roundNumber === frame.roundNumber
        ? { ...result, finalGame: game }
        : result,
    ),
  };
}

export function getActiveMatch(history: MatchHistory): MatchState {
  return restore(history.active, history.active.cursor);
}

export function getRoundTimeline(
  history: MatchHistory,
  round: RoundNumber,
): RoundTimeline | null {
  if (history.active.roundNumber === round) return history.active;
  if (history.previous?.roundNumber === round) return history.previous;
  return null;
}

/** Read-only replay. Does not change the active cursor. */
export function getReplayMatch(
  history: MatchHistory,
  round: RoundNumber,
  moveNumber: number,
): MatchState | null {
  const timeline = getRoundTimeline(history, round);

  return timeline && validIndex(timeline, moveNumber)
    ? restore(timeline, moveNumber)
    : null;
}

export function canUndo(history: MatchHistory): boolean {
  return history.active.cursor > 0;
}

export function canRedo(history: MatchHistory): boolean {
  return history.active.cursor < history.active.moves.length;
}

/** Editable navigation is confined to the current round. */
export function jumpToMove(
  history: MatchHistory,
  moveNumber: number,
): MatchHistory {
  if (
    !validIndex(history.active, moveNumber) ||
    moveNumber === history.active.cursor
  ) {
    return history;
  }

  return {
    ...history,
    active: { ...history.active, cursor: moveNumber },
  };
}

export function undoMove(history: MatchHistory): MatchHistory {
  return jumpToMove(history, history.active.cursor - 1);
}

export function redoMove(history: MatchHistory): MatchHistory {
  return jumpToMove(history, history.active.cursor + 1);
}

/**
 * Validate through the existing match engine.
 * Future moves are discarded only after a successful, explicitly
 * authorised replacement move. Invalid moves never alter history.
 *
 * The supplied duration is already measured by the turn clock.
 */
export function applyHistoryMove(
  history: MatchHistory,
  from: Position,
  to: Position,
  durationMs: number,
  replaceFuture = false,
): HistoryMoveResult {
  if (!Number.isFinite(durationMs) || durationMs < 0) {
    return { success: false, state: history, error: 'INVALID_DURATION' };
  }

  const match = getActiveMatch(history);
  const result = applyMatchMove(match, from, to);

  if (!result.success) {
    return { success: false, state: history, error: result.error };
  }

  if (canRedo(history) && !replaceFuture) {
    return { success: false, state: history, error: 'FUTURE_MOVES_EXIST' };
  }

  const { active } = history;
  const move: TimedMoveRecord = {
    ...result.move,
    playerId: getPlayerId(match, result.move.player),
    durationMs,
  };

  return {
    success: true,
    move,
    state: {
      ...history,
      active: {
        ...active,
        frames: [
          ...active.frames.slice(0, active.cursor + 1),
          compact(result.state),
        ],
        moves: [...active.moves.slice(0, active.cursor), move],
        cursor: active.cursor + 1,
      },
    },
  };
}

/** The completed first round becomes an immutable replay archive. */
export function startHistoryNextRound(
  history: MatchHistory,
): HistoryNextRoundResult {
  const result = startNextRound(getActiveMatch(history));

  if (!result.success) {
    return { success: false, state: history, error: result.error };
  }

  return {
    success: true,
    state: {
      previous: history.active,
      active: newTimeline(result.state),
    },
  };
}

/** Only completed moves up to the active cursor count. */
export function getAppliedMoves(
  history: MatchHistory,
  round: RoundNumber,
): readonly TimedMoveRecord[] {
  const timeline = getRoundTimeline(history, round);
  return timeline ? timeline.moves.slice(0, timeline.cursor) : [];
}

export interface PlayerTimingStats {
  moveCount: number;
  totalMs: number;
  averageMs: number | null;
  minMs: number | null;
  maxMs: number | null;
}

export interface TimingStats {
  players: Record<PlayerId, PlayerTimingStats>;
  totalMs: number;
}

function emptyPlayerStats(): PlayerTimingStats {
  return {
    moveCount: 0,
    totalMs: 0,
    averageMs: null,
    minMs: null,
    maxMs: null,
  };
}

function summarize(moves: readonly TimedMoveRecord[]): TimingStats {
  const players = {
    PLAYER_A: emptyPlayerStats(),
    PLAYER_B: emptyPlayerStats(),
  };

  for (const move of moves) {
    const stats = players[move.playerId];
    const ms = move.durationMs;
    stats.moveCount++;
    stats.totalMs += ms;
    stats.minMs = stats.minMs === null ? ms : Math.min(stats.minMs, ms);
    stats.maxMs = stats.maxMs === null ? ms : Math.max(stats.maxMs, ms);
  }

  for (const stats of Object.values(players)) {
    if (stats.moveCount > 0) stats.averageMs = stats.totalMs / stats.moveCount;
  }

  return {
    players,
    totalMs: players.PLAYER_A.totalMs + players.PLAYER_B.totalMs,
  };
}

export function getRoundTimingStats(
  history: MatchHistory,
  round: RoundNumber,
): TimingStats {
  return summarize(getAppliedMoves(history, round));
}

export function getMatchTimingStats(history: MatchHistory): TimingStats {
  return summarize([
    ...getAppliedMoves(history, 1),
    ...getAppliedMoves(history, 2),
  ]);
}
