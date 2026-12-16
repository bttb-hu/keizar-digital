import { describe, expect, it } from 'vitest';
import { createMatch, getMatchLegalMoves } from './match-state';
import { getActiveMatch, getMatchTimingStats } from './match-history';
import { getElapsedMs } from './turn-clock';

import {
  continueFromReplay,
  createPlaySession,
  enterReplay,
  exitReplay,
  getDisplayedMatch,
  isBoardLocked,
  navigateSession,
  pauseSession,
  playSessionMove,
  resumeSession,
  startSessionNextRound,
} from './play-session';

import type { PlaySession } from './play-session';
import type { Position } from './types';

const SEED = 20261210;
const a2 = { row: 6, col: 0 };
const a3 = { row: 5, col: 0 };

function fresh(): PlaySession {
  return createPlaySession(createMatch(SEED), 0);
}

function legal(session: PlaySession): [Position, Position] {
  const match = getActiveMatch(session.history);
  for (const cell of match.game.board.flat()) {
    const targets = getMatchLegalMoves(match, cell.position);
    if (targets.length) return [cell.position, targets[0]];
  }
  throw new Error('No legal move');
}

function play(session: PlaySession, nowMs: number, replaceFuture = false): PlaySession {
  const [from, to] = legal(session);
  const result = playSessionMove(session, from, to, nowMs, replaceFuture);
  if (!result.success) throw new Error(result.error);
  return result.state;
}

function oneMoveVictory(): PlaySession {
  const match = createMatch(SEED);
  for (const cell of match.game.board.flat()) cell.piece = null;
  for (const [position, color] of [[a2, 'WHITE'], [a3, 'BLACK']] as const) {
    const cell = match.game.board[position.row][position.col];
    cell.tile = { ...cell.tile, type: 'KING' };
    cell.piece = { id: color, color, position };
  }
  return createPlaySession(match, 0);
}

function roundTwo(): PlaySession {
  const result = startSessionNextRound(play(oneMoveVictory(), 1000), 5000);
  if (!result.success) throw new Error(result.error);
  return result.state;
}

describe('play session', () => {
  it('starts the live clock and unlocks the board', () => {
    const session = fresh();
    expect(isBoardLocked(session)).toBe(false);
    expect(getElapsedMs(session.clock, 1000)).toBe(1000);
  });

  it('stores the turn duration and starts a fresh clock after a legal move', () => {
    const session = play(fresh(), 1800);
    expect(session.history.active.moves[0].durationMs).toBe(1800);
    expect(getElapsedMs(session.clock, 1800)).toBe(0);
    expect(getElapsedMs(session.clock, 2000)).toBe(200);
  });

  it('rejects illegal attempts without changing the state or stopping the clock', () => {
    const session = fresh();
    const [from] = legal(session);
    const result = playSessionMove(session, from, from, 1000);
    expect(result.success).toBe(false);
    expect(result.state).toBe(session);
    expect(getElapsedMs(session.clock, 1500)).toBe(1500);
  });

  it('pauses and locks the board', () => {
    const session = pauseSession(fresh(), 1200);
    expect(isBoardLocked(session)).toBe(true);
    expect(getElapsedMs(session.clock, 9000)).toBe(1200);
    const [from, to] = legal(session);
    expect(playSessionMove(session, from, to, 9000)).toEqual({
      success: false, state: session, error: 'SESSION_PAUSED',
    });
  });

  it('resumes without counting paused time', () => {
    const session = resumeSession(pauseSession(fresh(), 1000), 9000);
    expect(isBoardLocked(session)).toBe(false);
    const next = play(session, 9500);
    expect(next.history.active.moves[0].durationMs).toBe(1500);
  });

  it('undoes a position, discards pending turn time and starts a fresh clock', () => {
    const tip = play(fresh(), 1000);
    const back = navigateSession(tip, 0, 4000);
    expect(back.history.active.cursor).toBe(0);
    expect(getMatchTimingStats(back.history).totalMs).toBe(0);
    expect(getElapsedMs(back.clock, 4000)).toBe(0);
  });

  it('redoes with the original recorded time', () => {
    const back = navigateSession(play(fresh(), 1000), 0, 4000);
    const tip = navigateSession(back, 1, 6000);
    expect(getMatchTimingStats(tip.history).totalMs).toBe(1000);
    expect(getElapsedMs(tip.clock, 6000)).toBe(0);
  });

  it('preserves manual pause through editable navigation', () => {
    const paused = pauseSession(play(fresh(), 1000), 2000);
    const back = navigateSession(paused, 0, 3000);
    expect(isBoardLocked(back)).toBe(true);
    expect(getElapsedMs(back.clock, 9999)).toBe(0);
  });

  it('does not reset clock for a no-op navigation', () => {
    const session = fresh();
    expect(navigateSession(session, 0, 1000)).toBe(session);
    expect(navigateSession(session, -1, 1000)).toBe(session);
  });

  it('requires authorisation to replace future moves without mutating on refusal', () => {
    const back = navigateSession(play(fresh(), 1000), 0, 2000);
    const [from, to] = legal(back);
    expect(playSessionMove(back, from, to, 3000)).toEqual({
      success: false, state: back, error: 'FUTURE_MOVES_EXIST',
    });
    const replaced = play(back, 4000, true);
    expect(replaced.history.active.moves).toHaveLength(1);
    expect(replaced.history.active.moves[0].durationMs).toBe(2000);
  });

  it('replays a saved state without editing the live cursor or running the clock', () => {
    const tip = play(fresh(), 1000);
    const replay = enterReplay(tip, 1, 0, 2500);
    expect(replay.history).toBe(tip.history);
    expect(getDisplayedMatch(replay).game.moveNumber).toBe(0);
    expect(getActiveMatch(replay.history).game.moveNumber).toBe(1);
    expect(getElapsedMs(replay.clock, 9000)).toBe(1500);
    expect(isBoardLocked(replay)).toBe(true);
    const [from, to] = legal(replay);
    expect(playSessionMove(replay, from, to, 9000)).toEqual({
      success: false, state: replay, error: 'REPLAY_ACTIVE',
    });
    expect(navigateSession(replay, 0, 9000)).toBe(replay);
  });

  it('preserves the pending turn time through multiple replay positions', () => {
    const tip = play(fresh(), 1000);
    const replay = enterReplay(enterReplay(tip, 1, 0, 2500), 1, 1, 4000);
    const live = exitReplay(replay, 9000);
    expect(getElapsedMs(live.clock, 9500)).toBe(2000);
    expect(live.history).toBe(tip.history);
    expect(isBoardLocked(live)).toBe(false);
  });

  it('does not leave manual pause when returning from replay', () => {
    const paused = pauseSession(fresh(), 1000);
    const live = exitReplay(enterReplay(paused, 1, 0, 2000), 9000);
    expect(isBoardLocked(live)).toBe(true);
    expect(getElapsedMs(live.clock, 12000)).toBe(1000);
  });

  it('continues from a replay position with zero new turn time and a redo future', () => {
    const tip = play(fresh(), 1000);
    const live = continueFromReplay(enterReplay(tip, 1, 0, 2000), 9000);
    expect(live.history.active.cursor).toBe(0);
    expect(live.history.active.moves).toHaveLength(1);
    expect(live.replay).toBeNull();
    expect(getElapsedMs(live.clock, 9000)).toBe(0);
  });

  it('continues from the current replay position without losing pending time', () => {
    const tip = play(fresh(), 1000);
    const live = continueFromReplay(enterReplay(tip, 1, 1, 2000), 9000);
    expect(live.history.active.cursor).toBe(1);
    expect(getElapsedMs(live.clock, 9250)).toBe(1250);
  });

  it('ignores invalid replay positions', () => {
    const session = fresh();
    expect(enterReplay(session, 2, 0, 100)).toBe(session);
    expect(enterReplay(session, 1, 1, 100)).toBe(session);
  });

  it('stops the clock on a round win and allows undo before round two', () => {
    const tip = play(oneMoveVictory(), 1000);
    expect(getActiveMatch(tip.history).status).toBe('BETWEEN_ROUNDS');
    expect(tip.clock.startedAtMs).toBeNull();
    expect(isBoardLocked(tip)).toBe(true);
    const back = navigateSession(tip, 0, 9000);
    expect(isBoardLocked(back)).toBe(false);
    expect(getElapsedMs(back.clock, 9500)).toBe(500);
  });

  it('starts round two with a fresh clock and retains round-one timing', () => {
    const session = roundTwo();
    expect(getActiveMatch(session.history).roundNumber).toBe(2);
    expect(getElapsedMs(session.clock, 5500)).toBe(500);
    expect(getMatchTimingStats(session.history).totalMs).toBe(1000);
    expect(navigateSession(session, -1, 5500)).toBe(session);
  });

  it('allows archived replay but refuses to continue from round one', () => {
    const session = roundTwo();
    const replay = enterReplay(session, 1, 0, 5500);
    expect(getDisplayedMatch(replay).roundNumber).toBe(1);
    expect(continueFromReplay(replay, 6000)).toBe(replay);
    expect(startSessionNextRound(replay, 6000).success).toBe(false);
    const live = exitReplay(replay, 7000);
    expect(getDisplayedMatch(live).roundNumber).toBe(2);
    expect(getElapsedMs(live.clock, 7500)).toBe(1000);
  });
});
