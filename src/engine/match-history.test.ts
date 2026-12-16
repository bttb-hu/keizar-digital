import { describe, expect, it } from 'vitest';

import {
  createMatch,
  getMatchLegalMoves,
} from './match-state';

import type { MatchState } from './match-state';
import type { PlayerColor, Position } from './types';

import {
  applyHistoryMove,
  canRedo,
  canUndo,
  createMatchHistory,
  getActiveMatch,
  getAppliedMoves,
  getMatchTimingStats,
  getReplayMatch,
  getRoundTimingStats,
  getRoundTimeline,
  jumpToMove,
  redoMove,
  startHistoryNextRound,
  undoMove,
} from './match-history';

import type { MatchHistory } from './match-history';

const SEED = 20261210;
const a2 = { row: 6, col: 0 };
const a3 = { row: 5, col: 0 };
const h8 = { row: 0, col: 7 };
const g8 = { row: 0, col: 6 };
const d5 = { row: 3, col: 3 };

function newHistory(): MatchHistory {
  return createMatchHistory(createMatch(SEED));
}

function legalMove(match: MatchState): [Position, Position] {
  for (const cell of match.game.board.flat()) {
    const targets = getMatchLegalMoves(match, cell.position);
    if (targets.length) return [cell.position, targets[0]];
  }

  throw new Error('Expected at least one legal move.');
}

function play(
  history: MatchHistory,
  from: Position,
  to: Position,
  durationMs: number,
  replaceFuture = false,
): MatchHistory {
  const result = applyHistoryMove(history, from, to, durationMs, replaceFuture);
  if (!result.success) throw new Error(result.error);
  return result.state;
}

function playFirst(history: MatchHistory, durationMs: number): MatchHistory {
  const [from, to] = legalMove(getActiveMatch(history));
  return play(history, from, to, durationMs);
}

function emptyMatch(): MatchState {
  const match = createMatch(SEED);
  for (const row of match.game.board) {
    for (const cell of row) cell.piece = null;
  }
  return match;
}

function putKing(match: MatchState, position: Position, color: PlayerColor): void {
  const cell = match.game.board[position.row][position.col];
  cell.tile = { ...cell.tile, type: 'KING' };
  cell.piece = { id: color + '-' + position.row + '-' + position.col,
    color, position: { ...position } };
}

function captureHistory(lastBlack = false): MatchHistory {
  const match = emptyMatch();
  putKing(match, a2, 'WHITE');
  putKing(match, a3, 'BLACK');
  if (!lastBlack) putKing(match, h8, 'BLACK');
  return createMatchHistory(match);
}

function completedRound(): MatchHistory {
  return play(captureHistory(true), a2, a3, 1250);
}

function nextRound(history: MatchHistory): MatchHistory {
  const result = startHistoryNextRound(history);
  if (!result.success) throw new Error(result.error);
  return result.state;
}

describe('match history', () => {
  it('starts with the exact initial match and no moves', () => {
    const match = createMatch(SEED);
    const history = createMatchHistory(match);
    expect(getActiveMatch(history)).toEqual(match);
    expect(history.active.frames).toHaveLength(1);
    expect(history.active.cursor).toBe(0);
    expect(history.previous).toBeNull();
    expect(canUndo(history)).toBe(false);
    expect(canRedo(history)).toBe(false);
  });

  it('records a legal move, identity and measured duration', () => {
    const history = playFirst(newHistory(), 1234.5);
    expect(history.active.cursor).toBe(1);
    expect(history.active.frames).toHaveLength(2);
    expect(history.active.moves[0]).toMatchObject({
      moveNumber: 1, durationMs: 1234.5, playerId: 'PLAYER_A', player: 'WHITE',
    });
    expect(getActiveMatch(history).game.history).toEqual(history.active.moves);
  });

  it('does not modify previous history or store duplicate move lists per frame', () => {
    const original = newHistory();
    const before = structuredClone(original);
    const advanced = playFirst(playFirst(original, 100), 200);
    expect(original).toEqual(before);
    for (const frame of advanced.active.frames) {
      expect(frame.game.history).toEqual([]);
    }
    expect(advanced.active.moves).toHaveLength(2);
  });

  it('undoes multiple moves and restores the entire match', () => {
    const initial = newHistory();
    const first = playFirst(initial, 100);
    const second = playFirst(first, 200);
    const back = undoMove(second);
    expect(getActiveMatch(back)).toEqual(getActiveMatch(first));
    expect(getActiveMatch(undoMove(back))).toEqual(getActiveMatch(initial));
    expect(canRedo(back)).toBe(true);
  });

  it('redoes the exact state and original time without recalculation', () => {
    const tip = playFirst(playFirst(newHistory(), 125), 500);
    const restored = redoMove(redoMove(undoMove(undoMove(tip))));
    expect(restored).toEqual(tip);
    expect(getActiveMatch(restored)).toEqual(getActiveMatch(tip));
  });

  it('ignores invalid and out-of-range history navigation', () => {
    const initial = newHistory();
    expect(undoMove(initial)).toBe(initial);
    expect(redoMove(initial)).toBe(initial);
    for (const invalid of [-1, 1, 0.5, NaN, Infinity]) {
      expect(jumpToMove(initial, invalid)).toBe(initial);
    }
  });

  it('jumps to any saved position in the active round', () => {
    const initial = newHistory();
    const first = playFirst(initial, 100);
    const tip = playFirst(playFirst(first, 200), 300);
    expect(getActiveMatch(jumpToMove(tip, 1))).toEqual(getActiveMatch(first));
    expect(getActiveMatch(jumpToMove(tip, 0))).toEqual(getActiveMatch(initial));
    expect(getActiveMatch(jumpToMove(jumpToMove(tip, 0), 3))).toEqual(getActiveMatch(tip));
  });

  it('supports read-only replay without moving the editable cursor', () => {
    const initial = newHistory();
    const tip = playFirst(initial, 500);
    expect(getReplayMatch(tip, 1, 0)).toEqual(getActiveMatch(initial));
    expect(tip.active.cursor).toBe(1);
    expect(getReplayMatch(tip, 1, 2)).toBeNull();
    expect(getReplayMatch(tip, 2, 0)).toBeNull();
  });

  it('restores a captured piece and both capture counters', () => {
    const initial = captureHistory();
    const tip = play(initial, a2, a3, 500);
    expect(getActiveMatch(tip).game.capturedPieces.WHITE).toBe(1);
    expect(getActiveMatch(tip).game.board[5][0].piece?.color).toBe('WHITE');
    const restored = getActiveMatch(undoMove(tip));
    expect(restored).toEqual(getActiveMatch(initial));
    expect(restored.game.board[5][0].piece?.color).toBe('BLACK');
  });

  it('restores Keizár control, its counter and the winner', () => {
    const match = emptyMatch();
    const special = match.game.board[3][3];
    special.piece = { id: 'W-keizar', color: 'WHITE', position: d5 };
    putKing(match, a2, 'WHITE');
    putKing(match, h8, 'BLACK');
    match.game.currentPlayer = 'BLACK';
    match.game.keizarOwner = 'WHITE';
    match.game.keizarCounter = 2;

    const initial = createMatchHistory(match);
    const tip = play(initial, h8, g8, 900);
    expect(getActiveMatch(tip).game.keizarCounter).toBe(3);
    expect(getActiveMatch(tip).game.winner).toBe('WHITE');
    expect(getActiveMatch(undoMove(tip))).toEqual(match);
    expect(getActiveMatch(redoMove(undoMove(tip)))).toEqual(getActiveMatch(tip));
  });

  it('does not truncate future moves on an illegal attempt', () => {
    const back = undoMove(playFirst(newHistory(), 100));
    const result = applyHistoryMove(back, a2, a2, 900, true);
    expect(result.success).toBe(false);
    expect(result.state).toBe(back);
    expect(canRedo(result.state)).toBe(true);
  });

  it('requires explicit permission to replace a legal future', () => {
    const back = undoMove(playFirst(newHistory(), 100));
    const [from, to] = legalMove(getActiveMatch(back));
    const result = applyHistoryMove(back, from, to, 900);
    expect(result).toEqual({
      success: false, state: back, error: 'FUTURE_MOVES_EXIST',
    });
  });

  it('truncates the future only after a successful authorised move', () => {
    const tip = playFirst(playFirst(newHistory(), 100), 200);
    const back = jumpToMove(tip, 0);
    const [from, to] = legalMove(getActiveMatch(back));
    const replaced = play(back, from, to, 900, true);
    expect(replaced.active.moves).toHaveLength(1);
    expect(replaced.active.frames).toHaveLength(2);
    expect(replaced.active.moves[0].durationMs).toBe(900);
    expect(canRedo(replaced)).toBe(false);
    expect(tip.active.moves).toHaveLength(2);
  });

  it('rejects invalid durations without modifying the state', () => {
    const history = newHistory();
    const [from, to] = legalMove(getActiveMatch(history));
    for (const duration of [-1, NaN, Infinity]) {
      expect(applyHistoryMove(history, from, to, duration)).toEqual({
        success: false, state: history, error: 'INVALID_DURATION',
      });
    }
  });

  it('accepts a zero duration', () => {
    expect(playFirst(newHistory(), 0).active.moves[0].durationMs).toBe(0);
  });

  it('undoes and redoes a round victory, including round result and scores', () => {
    const tip = completedRound();
    const finished = getActiveMatch(tip);
    expect(finished.status).toBe('BETWEEN_ROUNDS');
    expect(finished.roundWins.PLAYER_A).toBe(1);
    expect(finished.capturedPieces.PLAYER_A).toBe(1);
    expect(finished.roundResults[0].finalGame).toEqual(finished.game);
    expect(finished.roundResults[0].finalGame.history).toEqual(tip.active.moves);

    const back = undoMove(tip);
    const playing = getActiveMatch(back);
    expect(playing.status).toBe('PLAYING');
    expect(playing.roundResults).toEqual([]);
    expect(playing.roundWins.PLAYER_A).toBe(0);
    expect(playing.capturedPieces.PLAYER_A).toBe(0);
    expect(getActiveMatch(redoMove(back))).toEqual(finished);
  });

  it('rejects starting round two prematurely or after undoing the winning move', () => {
    for (const history of [newHistory(), undoMove(completedRound())]) {
      const result = startHistoryNextRound(history);
      expect(result.success).toBe(false);
      expect(result.state).toBe(history);
    }
  });

  it('archives round one and creates a new, empty round-two timeline', () => {
    const round1 = completedRound();
    const round2 = nextRound(round1);
    const match = getActiveMatch(round2);
    expect(match.roundNumber).toBe(2);
    expect(match.playerColors).toEqual({ PLAYER_A: 'BLACK', PLAYER_B: 'WHITE' });
    expect(match.game).toEqual(createMatch(SEED).game);
    expect(match.roundResults[0].finalGame).toEqual(getActiveMatch(round1).game);
    expect(round2.previous).toBe(round1.active);
    expect(round2.active.cursor).toBe(0);
    expect(round2.active.moves).toEqual([]);
    expect(undoMove(round2)).toBe(round2);
    expect(canUndo(round2)).toBe(false);
    expect(canRedo(round2)).toBe(false);
  });

  it('allows viewing archived round one but not changing it', () => {
    const round1 = completedRound();
    const round2 = nextRound(round1);
    expect(getReplayMatch(round2, 1, 1)).toEqual(getActiveMatch(round1));
    expect(getRoundTimeline(round2, 1)).toBe(round1.active);
    expect(getActiveMatch(round2).roundNumber).toBe(2);
    const back = undoMove(playFirst(round2, 250));
    expect(undoMove(back)).toBe(back);
    expect(back.previous).toBe(round1.active);
  });
});

describe('history timing statistics', () => {
  it('returns empty statistics before the first move', () => {
    const stats = getMatchTimingStats(newHistory());
    expect(stats.totalMs).toBe(0);
    expect(stats.players.PLAYER_A).toEqual({
      moveCount: 0, totalMs: 0, averageMs: null, minMs: null, maxMs: null,
    });
  });

  it('calculates totals, averages, minimums and maximums', () => {
    const history = playFirst(playFirst(playFirst(newHistory(), 100), 700), 300);
    expect(getRoundTimingStats(history, 1)).toEqual({
      totalMs: 1100,
      players: {
        PLAYER_A: {
          moveCount: 2, totalMs: 400, averageMs: 200, minMs: 100, maxMs: 300,
        },
        PLAYER_B: {
          moveCount: 1, totalMs: 700, averageMs: 700, minMs: 700, maxMs: 700,
        },
      },
    });
  });

  it('subtracts undone time and restores it on redo', () => {
    const tip = playFirst(playFirst(newHistory(), 100), 300);
    const back = undoMove(tip);
    expect(getMatchTimingStats(back).totalMs).toBe(100);
    expect(getAppliedMoves(back, 1)).toHaveLength(1);
    expect(getMatchTimingStats(redoMove(back)).totalMs).toBe(400);
  });

  it('excludes deleted future moves after a replacement', () => {
    const back = undoMove(playFirst(newHistory(), 100));
    const [from, to] = legalMove(getActiveMatch(back));
    const replaced = play(back, from, to, 900, true);
    expect(getMatchTimingStats(replaced).totalMs).toBe(900);
  });

  it('attributes time to player identity after the round-two color swap', () => {
    const round2 = playFirst(nextRound(completedRound()), 750);
    expect(getAppliedMoves(round2, 2)[0]).toMatchObject({
      player: 'WHITE', playerId: 'PLAYER_B', durationMs: 750,
    });
    const stats = getMatchTimingStats(round2);
    expect(stats.players.PLAYER_A.totalMs).toBe(1250);
    expect(stats.players.PLAYER_B.totalMs).toBe(750);
    expect(stats.totalMs).toBe(2000);
    expect(getRoundTimingStats(round2, 2).totalMs).toBe(750);
    expect(getMatchTimingStats(undoMove(round2)).totalMs).toBe(1250);
  });

  it('handles a match in which player A initially has black', () => {
    const history = playFirst(createMatchHistory(createMatch(SEED, 'BLACK')), 42);
    expect(getAppliedMoves(history, 1)[0].playerId).toBe('PLAYER_B');
  });
});
