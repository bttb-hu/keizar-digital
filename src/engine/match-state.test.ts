
import {
  describe,
  expect,
  it,
} from 'vitest';

import {
  applyMatchMove,
  calculateMatchResult,
  createMatch,
  getCurrentPlayerId,
  getMatchLegalMoves,
  getPlayerColor,
  getPlayerId,
  startNextRound,
} from './match-state';

import type {
  MatchState,
  PlayerId,
} from './match-state';

import type {
  PlayerColor,
  Position,
  TileType,
} from './types';

const SEED = 20261210;

function createEmptyMatch(): MatchState {
  const match = createMatch(SEED);

  for (const row of match.game.board) {
    for (const cell of row) {
      cell.piece = null;
      cell.tile.type = 'PLAIN';
      cell.tile.color = cell.squareColor;
    }
  }

  const keizar = match.game.board[3][3];

  keizar.tile.type = 'KEIZAR';
  keizar.tile.color = 'SPECIAL';

  return match;
}

function placePiece(
  match: MatchState,
  position: Position,
  color: PlayerColor,
  tileType: TileType = 'PLAIN',
): void {
  const cell =
    match.game.board[position.row][
      position.col
    ];

  cell.tile.type = tileType;

  cell.piece = {
    id: `${color}-${position.row}-${position.col}`,
    color,
    position: {
      ...position,
    },
  };

  if (tileType === 'KEIZAR') {
    cell.tile.color = 'SPECIAL';
    match.game.keizarOwner = color;
    match.game.keizarCounter = 0;
  }
}

function move(
  match: MatchState,
  from: Position,
  to: Position,
): MatchState {
  const result = applyMatchMove(
    match,
    from,
    to,
  );

  if (!result.success) {
    throw new Error(
      `Unexpected move error: ${result.error}`,
    );
  }

  return result.state;
}

function nextRound(
  match: MatchState,
): MatchState {
  const result = startNextRound(match);

  if (!result.success) {
    throw new Error(
      `Unexpected round error: ${result.error}`,
    );
  }

  return result.state;
}

/**
 * Prepare a round in which the chosen
 * color wins by capturing the last
 * remaining opponent piece.
 *
 * Only test fixtures are modified.
 */
function finishTestRound(
  match: MatchState,
  winnerColor: PlayerColor,
  whiteCaptures = 0,
  blackCaptures = 0,
): MatchState {
  const fixture: MatchState = {
    ...match,

    game: {
      ...match.game,

      board: match.game.board.map(
        (row) =>
          row.map((cell) => ({
            ...cell,

            position: {
              ...cell.position,
            },

            tile: {
              ...cell.tile,
            },

            piece: null,
          })),
      ),

      currentPlayer: winnerColor,

      capturedPieces: {
        WHITE: whiteCaptures,
        BLACK: blackCaptures,
      },

      keizarOwner: null,
      keizarCounter: 0,

      status: 'PLAYING',
      winner: null,
      winReason: null,
    },
  };

  const loserColor =
    winnerColor === 'WHITE'
      ? 'BLACK'
      : 'WHITE';

  const from = {
    row: 4,
    col: 0,
  };

  const to = {
    row: 4,
    col: 1,
  };

  placePiece(
    fixture,
    from,
    winnerColor,
    'ROOK',
  );

  placePiece(
    fixture,
    to,
    loserColor,
  );

  return move(fixture, from, to);
}

function countPieces(
  match: MatchState,
  color: PlayerColor,
): number {
  return match.game.board
    .flat()
    .filter(
      (cell) => cell.piece?.color === color,
    ).length;
}

describe('Match creation', () => {
  it('creates a match in round one', () => {
    const match = createMatch(SEED);

    expect(match.roundNumber).toBe(1);
    expect(match.status).toBe('PLAYING');
  });

  it('stores the seed', () => {
    const match = createMatch(SEED);

    expect(match.seed).toBe(SEED);
    expect(match.game.seed).toBe(SEED);
  });

  it('assigns white to player A by default', () => {
    const match = createMatch(SEED);

    expect(match.playerColors).toEqual({
      PLAYER_A: 'WHITE',
      PLAYER_B: 'BLACK',
    });
  });

  it('supports player A starting as black', () => {
    const match = createMatch(
      SEED,
      'BLACK',
    );

    expect(match.playerColors).toEqual({
      PLAYER_A: 'BLACK',
      PLAYER_B: 'WHITE',
    });
  });

  it('starts with white to move', () => {
    const match = createMatch(SEED);

    expect(match.game.currentPlayer)
      .toBe('WHITE');
  });

  it('starts with sixteen pieces per color', () => {
    const match = createMatch(SEED);

    expect(countPieces(match, 'WHITE'))
      .toBe(16);

    expect(countPieces(match, 'BLACK'))
      .toBe(16);
  });

  it('starts without completed rounds', () => {
    const match = createMatch(SEED);

    expect(match.roundResults)
      .toEqual([]);
  });

  it('starts with zero aggregate scores', () => {
    const match = createMatch(SEED);

    expect(match.roundWins).toEqual({
      PLAYER_A: 0,
      PLAYER_B: 0,
    });

    expect(match.capturedPieces).toEqual({
      PLAYER_A: 0,
      PLAYER_B: 0,
    });
  });

  it('starts without a match result', () => {
    expect(createMatch(SEED).result)
      .toBeNull();
  });

  it('creates deterministic matches', () => {
    expect(createMatch(SEED))
      .toEqual(createMatch(SEED));
  });
});

describe('Player identity', () => {
  it('resolves player A color', () => {
    const match = createMatch(SEED);

    expect(
      getPlayerColor(match, 'PLAYER_A'),
    ).toBe('WHITE');
  });

  it('resolves player B color', () => {
    const match = createMatch(SEED);

    expect(
      getPlayerColor(match, 'PLAYER_B'),
    ).toBe('BLACK');
  });

  it('resolves the white player', () => {
    const match = createMatch(SEED);

    expect(getPlayerId(match, 'WHITE'))
      .toBe('PLAYER_A');
  });

  it('resolves the black player', () => {
    const match = createMatch(SEED);

    expect(getPlayerId(match, 'BLACK'))
      .toBe('PLAYER_B');
  });

  it('resolves the current player', () => {
    const match = createMatch(SEED);

    expect(getCurrentPlayerId(match))
      .toBe('PLAYER_A');
  });

  it('starts with player B when A is black', () => {
    const match = createMatch(
      SEED,
      'BLACK',
    );

    expect(getCurrentPlayerId(match))
      .toBe('PLAYER_B');
  });
});

describe('Match moves', () => {
  it('returns legal moves for the current player', () => {
    const match = createEmptyMatch();

    placePiece(
      match,
      { row: 6, col: 0 },
      'WHITE',
    );

    expect(
      getMatchLegalMoves(
        match,
        { row: 6, col: 0 },
      ),
    ).toContainEqual({
      row: 5,
      col: 0,
    });
  });

  it('rejects moves by the wrong player', () => {
    const match = createEmptyMatch();

    placePiece(
      match,
      { row: 1, col: 0 },
      'BLACK',
    );

    const result = applyMatchMove(
      match,
      { row: 1, col: 0 },
      { row: 2, col: 0 },
    );

    expect(result.success).toBe(false);

    if (!result.success) {
      expect(result.error)
        .toBe('WRONG_PLAYER');

      expect(result.state).toBe(match);
    }
  });

  it('rejects illegal moves', () => {
    const match = createEmptyMatch();

    placePiece(
      match,
      { row: 6, col: 0 },
      'WHITE',
    );

    const result = applyMatchMove(
      match,
      { row: 6, col: 0 },
      { row: 6, col: 1 },
    );

    expect(result.success).toBe(false);

    if (!result.success) {
      expect(result.error)
        .toBe('ILLEGAL_MOVE');
    }
  });

  it('executes a legal move', () => {
    const match = createEmptyMatch();

    placePiece(
      match,
      { row: 6, col: 0 },
      'WHITE',
    );

    placePiece(
      match,
      { row: 1, col: 7 },
      'BLACK',
    );

    const updated = move(
      match,
      { row: 6, col: 0 },
      { row: 5, col: 0 },
    );

    expect(
      updated.game.board[5][0].piece?.color,
    ).toBe('WHITE');

    expect(
      updated.game.board[6][0].piece,
    ).toBeNull();

    expect(updated.status)
      .toBe('PLAYING');
  });

  it('changes the current player after a move', () => {
    const match = createEmptyMatch();

    placePiece(
      match,
      { row: 6, col: 0 },
      'WHITE',
    );

    placePiece(
      match,
      { row: 1, col: 7 },
      'BLACK',
    );

    const updated = move(
      match,
      { row: 6, col: 0 },
      { row: 5, col: 0 },
    );

    expect(getCurrentPlayerId(updated))
      .toBe('PLAYER_B');
  });

  it('does not mutate the original match', () => {
    const match = createEmptyMatch();

    placePiece(
      match,
      { row: 6, col: 0 },
      'WHITE',
    );

    placePiece(
      match,
      { row: 1, col: 7 },
      'BLACK',
    );

    const snapshot =
      JSON.stringify(match);

    const updated = move(
      match,
      { row: 6, col: 0 },
      { row: 5, col: 0 },
    );

    expect(updated).not.toBe(match);

    expect(JSON.stringify(match))
      .toBe(snapshot);
  });

  it('does not aggregate captures during an active round', () => {
    const match = createEmptyMatch();

    placePiece(
      match,
      { row: 4, col: 0 },
      'WHITE',
      'ROOK',
    );

    placePiece(
      match,
      { row: 4, col: 1 },
      'BLACK',
    );

    placePiece(
      match,
      { row: 1, col: 7 },
      'BLACK',
    );

    const updated = move(
      match,
      { row: 4, col: 0 },
      { row: 4, col: 1 },
    );

    expect(updated.game.capturedPieces.WHITE)
      .toBe(1);

    expect(updated.capturedPieces.PLAYER_A)
      .toBe(0);

    expect(updated.status)
      .toBe('PLAYING');
  });
});

describe('First round completion', () => {
  it('enters BETWEEN_ROUNDS after round one', () => {
    const match = finishTestRound(
      createMatch(SEED),
      'WHITE',
    );

    expect(match.status)
      .toBe('BETWEEN_ROUNDS');

    expect(match.roundNumber).toBe(1);
  });

  it('stores the completed round', () => {
    const match = finishTestRound(
      createMatch(SEED),
      'WHITE',
    );

    expect(match.roundResults)
      .toHaveLength(1);

    expect(
      match.roundResults[0].roundNumber,
    ).toBe(1);
  });

  it('records the winner by player identity', () => {
    const match = finishTestRound(
      createMatch(SEED),
      'WHITE',
    );

    expect(match.roundResults[0].winner)
      .toBe('PLAYER_A');

    expect(
      match.roundResults[0].winnerColor,
    ).toBe('WHITE');
  });

  it('records a black victory for player B', () => {
    const match = finishTestRound(
      createMatch(SEED),
      'BLACK',
    );

    expect(match.roundResults[0].winner)
      .toBe('PLAYER_B');
  });

  it('records the round win reason', () => {
    const match = finishTestRound(
      createMatch(SEED),
      'WHITE',
    );

    expect(
      match.roundResults[0].winReason,
    ).toBe('OPPONENT_NO_LEGAL_MOVES');
  });

  it('increments the correct round win score', () => {
    const match = finishTestRound(
      createMatch(SEED),
      'WHITE',
    );

    expect(match.roundWins).toEqual({
      PLAYER_A: 1,
      PLAYER_B: 0,
    });
  });

  it('aggregates captures by player identity', () => {
    const match = finishTestRound(
      createMatch(SEED),
      'WHITE',
      4,
      3,
    );

    expect(match.capturedPieces).toEqual({
      PLAYER_A: 5,
      PLAYER_B: 3,
    });
  });

  it('stores the final game state', () => {
    const match = finishTestRound(
      createMatch(SEED),
      'WHITE',
    );

    expect(
      match.roundResults[0].finalGame.status,
    ).toBe('FINISHED');
  });

  it('does not declare a match winner yet', () => {
    const match = finishTestRound(
      createMatch(SEED),
      'WHITE',
    );

    expect(match.result).toBeNull();
  });

  it('rejects moves between rounds', () => {
    const match = finishTestRound(
      createMatch(SEED),
      'WHITE',
    );

    const result = applyMatchMove(
      match,
      { row: 4, col: 1 },
      { row: 4, col: 2 },
    );

    expect(result.success).toBe(false);

    if (!result.success) {
      expect(result.error)
        .toBe('ROUND_NOT_ACTIVE');

      expect(result.state).toBe(match);
    }
  });

  it('returns no legal moves between rounds', () => {
    const match = finishTestRound(
      createMatch(SEED),
      'WHITE',
    );

    expect(
      getMatchLegalMoves(
        match,
        { row: 4, col: 1 },
      ),
    ).toEqual([]);
  });

  it('has no current player between rounds', () => {
    const match = finishTestRound(
      createMatch(SEED),
      'WHITE',
    );

    expect(getCurrentPlayerId(match))
      .toBeNull();
  });
});

describe('Second round initialization', () => {
  it('rejects starting round two prematurely', () => {
    const match = createMatch(SEED);

    const result = startNextRound(match);

    expect(result.success).toBe(false);

    if (!result.success) {
      expect(result.error)
        .toBe('ROUND_NOT_FINISHED');

      expect(result.state).toBe(match);
    }
  });

  it('starts the second round', () => {
    const match = nextRound(
      finishTestRound(
        createMatch(SEED),
        'WHITE',
      ),
    );

    expect(match.roundNumber).toBe(2);
    expect(match.status).toBe('PLAYING');
  });

  it('swaps the player colors', () => {
    const match = nextRound(
      finishTestRound(
        createMatch(SEED),
        'WHITE',
      ),
    );

    expect(match.playerColors).toEqual({
      PLAYER_A: 'BLACK',
      PLAYER_B: 'WHITE',
    });
  });

  it('preserves the original seed', () => {
    const match = nextRound(
      finishTestRound(
        createMatch(SEED),
        'WHITE',
      ),
    );

    expect(match.seed).toBe(SEED);
    expect(match.game.seed).toBe(SEED);
  });

  it('restores the exact original board', () => {
    const initial = createMatch(SEED);

    const match = nextRound(
      finishTestRound(initial, 'WHITE'),
    );

    expect(match.game.board)
      .toEqual(initial.game.board);
  });

  it('restores sixteen pieces per color', () => {
    const match = nextRound(
      finishTestRound(
        createMatch(SEED),
        'WHITE',
      ),
    );

    expect(countPieces(match, 'WHITE'))
      .toBe(16);

    expect(countPieces(match, 'BLACK'))
      .toBe(16);
  });

  it('starts round two with white', () => {
    const match = nextRound(
      finishTestRound(
        createMatch(SEED),
        'WHITE',
      ),
    );

    expect(match.game.currentPlayer)
      .toBe('WHITE');

    expect(getCurrentPlayerId(match))
      .toBe('PLAYER_B');
  });

  it('resets the game move history', () => {
    const match = nextRound(
      finishTestRound(
        createMatch(SEED),
        'WHITE',
      ),
    );

    expect(match.game.history).toEqual([]);
    expect(match.game.moveNumber).toBe(0);
  });

  it('resets the round capture counters', () => {
    const match = nextRound(
      finishTestRound(
        createMatch(SEED),
        'WHITE',
        4,
        3,
      ),
    );

    expect(match.game.capturedPieces)
      .toEqual({
        WHITE: 0,
        BLACK: 0,
      });
  });

  it('resets Keizar control', () => {
    const match = nextRound(
      finishTestRound(
        createMatch(SEED),
        'WHITE',
      ),
    );

    expect(match.game.keizarOwner)
      .toBeNull();

    expect(match.game.keizarCounter)
      .toBe(0);

    expect(match.game.board[3][3].tile.type)
      .toBe('KEIZAR');
  });

  it('preserves the first round results', () => {
    const first = finishTestRound(
      createMatch(SEED),
      'WHITE',
      4,
      3,
    );

    const second = nextRound(first);

    expect(second.roundResults)
      .toEqual(first.roundResults);

    expect(second.roundWins)
      .toEqual(first.roundWins);

    expect(second.capturedPieces)
      .toEqual(first.capturedPieces);
  });

  it('preserves the first round color mapping', () => {
    const match = nextRound(
      finishTestRound(
        createMatch(SEED),
        'WHITE',
      ),
    );

    expect(
      match.roundResults[0].playerColors,
    ).toEqual({
      PLAYER_A: 'WHITE',
      PLAYER_B: 'BLACK',
    });
  });

  it('does not mutate the previous match', () => {
    const first = finishTestRound(
      createMatch(SEED),
      'WHITE',
    );

    const snapshot = JSON.stringify(first);

    nextRound(first);

    expect(JSON.stringify(first))
      .toBe(snapshot);
  });

  it('does not allow a third round', () => {
    const match = nextRound(
      finishTestRound(
        createMatch(SEED),
        'WHITE',
      ),
    );

    const result = startNextRound(match);

    expect(result.success).toBe(false);

    if (!result.success) {
      expect(result.error)
        .toBe('NO_MORE_ROUNDS');
    }
  });
});

describe('Match result calculation', () => {
  it('declares player A winner after two victories', () => {
    const result = calculateMatchResult(
      {
        PLAYER_A: 2,
        PLAYER_B: 0,
      },
      {
        PLAYER_A: 2,
        PLAYER_B: 20,
      },
    );

    expect(result.winner).toBe('PLAYER_A');
    expect(result.winReason).toBe('ROUND_WINS');
  });

  it('declares player B winner after two victories', () => {
    const result = calculateMatchResult(
      {
        PLAYER_A: 0,
        PLAYER_B: 2,
      },
      {
        PLAYER_A: 20,
        PLAYER_B: 2,
      },
    );

    expect(result.winner).toBe('PLAYER_B');
    expect(result.winReason).toBe('ROUND_WINS');
  });

  it('uses captures to resolve a one-one tie for A', () => {
    const result = calculateMatchResult(
      {
        PLAYER_A: 1,
        PLAYER_B: 1,
      },
      {
        PLAYER_A: 10,
        PLAYER_B: 7,
      },
    );

    expect(result.winner).toBe('PLAYER_A');
    expect(result.winReason).toBe('CAPTURE_COUNT');
  });

  it('uses captures to resolve a one-one tie for B', () => {
    const result = calculateMatchResult(
      {
        PLAYER_A: 1,
        PLAYER_B: 1,
      },
      {
        PLAYER_A: 7,
        PLAYER_B: 10,
      },
    );

    expect(result.winner).toBe('PLAYER_B');
    expect(result.winReason).toBe('CAPTURE_COUNT');
  });

  it('declares a draw when all scores are equal', () => {
    const result = calculateMatchResult(
      {
        PLAYER_A: 1,
        PLAYER_B: 1,
      },
      {
        PLAYER_A: 8,
        PLAYER_B: 8,
      },
    );

    expect(result.winner).toBeNull();
    expect(result.winReason).toBe('DRAW');
  });

  it('stores independent score objects', () => {
    const roundWins = {
      PLAYER_A: 1,
      PLAYER_B: 1,
    };

    const captures = {
      PLAYER_A: 8,
      PLAYER_B: 8,
    };

    const result = calculateMatchResult(
      roundWins,
      captures,
    );

    expect(result.roundWins)
      .not.toBe(roundWins);

    expect(result.capturedPieces)
      .not.toBe(captures);
  });
});

describe('Complete match', () => {
  it.each([
    ['PLAYER_A', 'WHITE', 'BLACK'],
    ['PLAYER_B', 'BLACK', 'WHITE'],
  ] as [
    PlayerId,
    PlayerColor,
    PlayerColor,
  ][])(
    'declares %s winner after winning both rounds',
    (winner, firstColor, secondColor) => {
      const first = finishTestRound(
        createMatch(SEED),
        firstColor,
      );

      const second = nextRound(first);

      const finished = finishTestRound(
        second,
        secondColor,
      );

      expect(finished.status)
        .toBe('FINISHED');

      expect(finished.result?.winner)
        .toBe(winner);

      expect(finished.result?.winReason)
        .toBe('ROUND_WINS');

      expect(finished.roundWins[winner])
        .toBe(2);
    },
  );

  it('aggregates captures across swapped colors', () => {
    const first = finishTestRound(
      createMatch(SEED),
      'WHITE',
      4,
      2,
    );

    const second = nextRound(first);

    const finished = finishTestRound(
      second,
      'WHITE',
      3,
      6,
    );

    expect(finished.capturedPieces)
      .toEqual({
        PLAYER_A: 11,
        PLAYER_B: 6,
      });

    expect(finished.roundWins)
      .toEqual({
        PLAYER_A: 1,
        PLAYER_B: 1,
      });

    expect(finished.result?.winner)
      .toBe('PLAYER_A');

    expect(finished.result?.winReason)
      .toBe('CAPTURE_COUNT');
  });

  it('supports a capture-count victory for B', () => {
    const first = finishTestRound(
      createMatch(SEED),
      'WHITE',
      1,
      5,
    );

    const finished = finishTestRound(
      nextRound(first),
      'WHITE',
      4,
      1,
    );

    expect(finished.result?.winner)
      .toBe('PLAYER_B');

    expect(finished.result?.winReason)
      .toBe('CAPTURE_COUNT');
  });

  it('supports a complete match draw', () => {
    const first = finishTestRound(
      createMatch(SEED),
      'WHITE',
      3,
      2,
    );

    const finished = finishTestRound(
      nextRound(first),
      'WHITE',
      3,
      2,
    );

    expect(finished.status)
      .toBe('FINISHED');

    expect(finished.capturedPieces)
      .toEqual({
        PLAYER_A: 6,
        PLAYER_B: 6,
      });

    expect(finished.result?.winner)
      .toBeNull();

    expect(finished.result?.winReason)
      .toBe('DRAW');
  });

  it('stores exactly two completed rounds', () => {
    const first = finishTestRound(
      createMatch(SEED),
      'WHITE',
    );

    const finished = finishTestRound(
      nextRound(first),
      'BLACK',
    );

    expect(finished.roundResults)
      .toHaveLength(2);

    expect(
      finished.roundResults.map(
        (round) => round.roundNumber,
      ),
    ).toEqual([1, 2]);
  });

  it('rejects moves after match completion', () => {
    const first = finishTestRound(
      createMatch(SEED),
      'WHITE',
    );

    const finished = finishTestRound(
      nextRound(first),
      'BLACK',
    );

    const result = applyMatchMove(
      finished,
      { row: 4, col: 1 },
      { row: 4, col: 2 },
    );

    expect(result.success).toBe(false);

    if (!result.success) {
      expect(result.error)
        .toBe('MATCH_FINISHED');

      expect(result.state).toBe(finished);
    }
  });

  it('rejects another round after match completion', () => {
    const first = finishTestRound(
      createMatch(SEED),
      'WHITE',
    );

    const finished = finishTestRound(
      nextRound(first),
      'BLACK',
    );

    const result = startNextRound(finished);

    expect(result.success).toBe(false);

    if (!result.success) {
      expect(result.error)
        .toBe('MATCH_FINISHED');
    }
  });

  it('returns no legal moves after match completion', () => {
    const first = finishTestRound(
      createMatch(SEED),
      'WHITE',
    );

    const finished = finishTestRound(
      nextRound(first),
      'BLACK',
    );

    expect(
      getMatchLegalMoves(
        finished,
        { row: 4, col: 1 },
      ),
    ).toEqual([]);
  });

  it('has no current player after match completion', () => {
    const first = finishTestRound(
      createMatch(SEED),
      'WHITE',
    );

    const finished = finishTestRound(
      nextRound(first),
      'BLACK',
    );

    expect(getCurrentPlayerId(finished))
      .toBeNull();
  });
});
