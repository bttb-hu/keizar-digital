import {
  applyHistoryMove,
  createMatchHistory,
  getActiveMatch,
  getReplayMatch,
  jumpToMove,
  startHistoryNextRound,
} from './match-history';

import type {
  HistoryMoveError,
  MatchHistory,
  TimedMoveRecord,
} from './match-history';

import type { MatchState, NextRoundError, RoundNumber } from './match-state';
import type { Position } from './types';

import {
  createStoppedTurnClock,
  createTurnClock,
  getElapsedMs,
  pauseClock,
  resumeClock,
} from './turn-clock';

import type { TurnClock } from './turn-clock';

export interface ReplayPosition {
  readonly round: RoundNumber;
  readonly moveNumber: number;
}

export interface PlaySession {
  readonly history: MatchHistory;
  readonly clock: TurnClock;
  readonly manuallyPaused: boolean;
  readonly replay: ReplayPosition | null;
}

export type SessionMoveResult =
  | { success: true; state: PlaySession; move: TimedMoveRecord }
  | {
      success: false;
      state: PlaySession;
      error: HistoryMoveError | 'SESSION_PAUSED' | 'REPLAY_ACTIVE';
    };

export type SessionNextRoundResult =
  | { success: true; state: PlaySession }
  | { success: false; state: PlaySession; error: NextRoundError | 'REPLAY_ACTIVE' };

function clockFor(
  history: MatchHistory,
  manuallyPaused: boolean,
  nowMs: number,
): TurnClock {
  return getActiveMatch(history).status === 'PLAYING' && !manuallyPaused
    ? createTurnClock(nowMs)
    : createStoppedTurnClock();
}

export function createPlaySession(match: MatchState, nowMs: number): PlaySession {
  return {
    history: createMatchHistory(match),
    clock: createTurnClock(nowMs),
    manuallyPaused: false,
    replay: null,
  };
}

export function getDisplayedMatch(session: PlaySession): MatchState {
  return session.replay
    ? getReplayMatch(session.history, session.replay.round, session.replay.moveNumber)
        ?? getActiveMatch(session.history)
    : getActiveMatch(session.history);
}

export function isBoardLocked(session: PlaySession): boolean {
  return session.replay !== null ||
    session.manuallyPaused ||
    getActiveMatch(session.history).status !== 'PLAYING';
}

export function pauseSession(session: PlaySession, nowMs: number): PlaySession {
  if (
    session.replay ||
    session.manuallyPaused ||
    getActiveMatch(session.history).status !== 'PLAYING'
  ) return session;

  return {
    ...session,
    manuallyPaused: true,
    clock: pauseClock(session.clock, nowMs),
  };
}

export function resumeSession(session: PlaySession, nowMs: number): PlaySession {
  if (
    session.replay ||
    !session.manuallyPaused ||
    getActiveMatch(session.history).status !== 'PLAYING'
  ) return session;

  return {
    ...session,
    manuallyPaused: false,
    clock: resumeClock(session.clock, nowMs),
  };
}

/** Navigation changes the editable position within the current round only.
 * An unfinished turn's time is discarded when changing position.
 */
export function navigateSession(
  session: PlaySession,
  moveNumber: number,
  nowMs: number,
): PlaySession {
  if (session.replay) return session;

  const history = jumpToMove(session.history, moveNumber);
  if (history === session.history) return session;

  return {
    ...session,
    history,
    clock: clockFor(history, session.manuallyPaused, nowMs),
  };
}

/** Read-only replay freezes the live clock, but retains its elapsed time. */
export function enterReplay(
  session: PlaySession,
  round: RoundNumber,
  moveNumber: number,
  nowMs: number,
): PlaySession {
  if (!getReplayMatch(session.history, round, moveNumber)) return session;
  if (session.replay?.round === round && session.replay.moveNumber === moveNumber) {
    return session;
  }

  return {
    ...session,
    replay: { round, moveNumber },
    clock: session.replay ? session.clock : pauseClock(session.clock, nowMs),
  };
}

export function exitReplay(session: PlaySession, nowMs: number): PlaySession {
  if (!session.replay) return session;

  const shouldRun =
    !session.manuallyPaused && getActiveMatch(session.history).status === 'PLAYING';

  return {
    ...session,
    replay: null,
    clock: shouldRun ? resumeClock(session.clock, nowMs) : session.clock,
  };
}

/** Only the replay of the current round can become editable.
 * Future moves remain available for redo until an authorised new move.
 */
export function continueFromReplay(session: PlaySession, nowMs: number): PlaySession {
  if (!session.replay || session.replay.round !== session.history.active.roundNumber) {
    return session;
  }

  const moveNumber = session.replay.moveNumber;
  return navigateSession(exitReplay(session, nowMs), moveNumber, nowMs);
}

/** Invalid attempts and refused history replacement leave clock and state intact. */
export function playSessionMove(
  session: PlaySession,
  from: Position,
  to: Position,
  nowMs: number,
  replaceFuture = false,
): SessionMoveResult {
  if (session.replay) {
    return { success: false, state: session, error: 'REPLAY_ACTIVE' };
  }

  if (session.manuallyPaused) {
    return { success: false, state: session, error: 'SESSION_PAUSED' };
  }

  const durationMs = getElapsedMs(session.clock, nowMs);
  const result = applyHistoryMove(session.history, from, to, durationMs, replaceFuture);

  if (!result.success) {
    return { success: false, state: session, error: result.error };
  }

  return {
    success: true,
    move: result.move,
    state: {
      ...session,
      history: result.state,
      clock: clockFor(result.state, false, nowMs),
    },
  };
}

export function startSessionNextRound(
  session: PlaySession,
  nowMs: number,
): SessionNextRoundResult {
  if (session.replay) {
    return { success: false, state: session, error: 'REPLAY_ACTIVE' };
  }

  const result = startHistoryNextRound(session.history);
  if (!result.success) {
    return { success: false, state: session, error: result.error };
  }

  return {
    success: true,
    state: {
      history: result.state,
      clock: createTurnClock(nowMs),
      manuallyPaused: false,
      replay: null,
    },
  };
}
