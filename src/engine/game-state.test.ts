
import { describe, expect, it } from 'vitest';

import {
  createGame,
  applyMove,
  getGameLegalMoves,
  getOpponent,
  validateMove,
} from './game-state';

import type {
  GameState,
  MoveError,
} from './game-state';

import type {
  PlayerColor,
  Position,
  TileType,
} from './types';

const KEIZAR: Position = {
  row: 3,
  col: 3,
};

function createEmptyGame(
  currentPlayer: PlayerColor = 'WHITE',
): GameState {
  const state = createGame(12345);

  for (const row of state.board) {
    for (const cell of row) {
      cell.piece = null;
      cell.tile.type = 'PLAIN';
      cell.tile.color = cell.squareColor;
    }
  }

  state.board[3][3].tile.type = 'KEIZAR';
  state.board[3][3].tile.color = 'SPECIAL';

  state.currentPlayer = currentPlayer;

  return state;
}

function placePiece(
  state: GameState,
  position: Position,
  color: PlayerColor,
  type: TileType = 'PLAIN',
): void {
  const cell =
    state.board[position.row][position.col];

  cell.tile.type = type;

  if (type === 'KEIZAR') {
    cell.tile.color = 'SPECIAL';
    state.keizarOwner = color;
    state.keizarCounter = 0;
  }

  cell.piece = {
    id: `${color}-${position.row}-${position.col}`,
    color,
    position: { ...position },
  };
}

function move(
  state: GameState,
  from: Position,
  to: Position,
): GameState {
  const result = applyMove(state, from, to);

  if (!result.success) {
    throw new Error(
      `Unexpected move error: ${result.error}`,
    );
  }

  return result.state;
}

function expectMoveError(
  state: GameState,
  from: Position,
  to: Position,
  error: MoveError,
): void {
  const result = applyMove(state, from, to);

  expect(result.success).toBe(false);

  if (result.success) {
    throw new Error('Expected move to fail');
  }

  expect(result.error).toBe(error);
  expect(result.state).toBe(state);
}

describe('Game creation', () => {
  it('creates an 8 by 8 board', () => {
    const state = createGame(12345);

    expect(state.board).toHaveLength(8);

    for (const row of state.board) {
      expect(row).toHaveLength(8);
    }
  });

  it('starts with white', () => {
    expect(createGame(12345).currentPlayer)
      .toBe('WHITE');
  });

  it('starts with 16 pieces per player', () => {
    const state = createGame(12345);

    const pieces = state.board
      .flat()
      .flatMap((cell) =>
        cell.piece ? [cell.piece] : [],
      );

    expect(
      pieces.filter((piece) => piece.color === 'WHITE'),
    ).toHaveLength(16);

    expect(
      pieces.filter((piece) => piece.color === 'BLACK'),
    ).toHaveLength(16);
  });

  it('starts without moves or captures', () => {
    const state = createGame(12345);

    expect(state.moveNumber).toBe(0);
    expect(state.history).toEqual([]);

    expect(state.capturedPieces).toEqual({
      WHITE: 0,
      BLACK: 0,
    });
  });

  it('starts without Keizar ownership', () => {
    const state = createGame(12345);

    expect(state.keizarOwner).toBeNull();
    expect(state.keizarCounter).toBe(0);
  });

  it('starts in playing status', () => {
    const state = createGame(12345);

    expect(state.status).toBe('PLAYING');
    expect(state.winner).toBeNull();
    expect(state.winReason).toBeNull();
  });

  it('creates identical states from the same seed', () => {
    expect(createGame(12345))
      .toEqual(createGame(12345));
  });
});

describe('Player management', () => {
  it('returns black as the opponent of white', () => {
    expect(getOpponent('WHITE')).toBe('BLACK');
  });

  it('returns white as the opponent of black', () => {
    expect(getOpponent('BLACK')).toBe('WHITE');
  });

  it('returns moves only for the current player', () => {
    const state = createEmptyGame();

    placePiece(
      state, { row: 6, col: 0 }, 'WHITE',
    );

    placePiece(
      state, { row: 1, col: 0 }, 'BLACK',
    );

    expect(
      getGameLegalMoves(state, { row: 6, col: 0 }),
    ).toHaveLength(2);

    expect(
      getGameLegalMoves(state, { row: 1, col: 0 }),
    ).toEqual([]);
  });

  it('returns no moves for an empty cell', () => {
    const state = createEmptyGame();

    expect(
      getGameLegalMoves(state, { row: 4, col: 4 }),
    ).toEqual([]);
  });

  it('returns no moves for invalid coordinates', () => {
    const state = createEmptyGame();

    expect(
      getGameLegalMoves(state, { row: -1, col: 0 }),
    ).toEqual([]);
  });
});

describe('Move validation', () => {
  it('rejects invalid source coordinates', () => {
    const state = createEmptyGame();

    expectMoveError(
      state,
      { row: -1, col: 0 },
      { row: 4, col: 0 },
      'INVALID_POSITION',
    );
  });

  it('rejects invalid destination coordinates', () => {
    const state = createEmptyGame();

    placePiece(
      state, { row: 6, col: 0 }, 'WHITE',
    );

    expectMoveError(
      state,
      { row: 6, col: 0 },
      { row: 8, col: 0 },
      'INVALID_POSITION',
    );
  });

  it('rejects moves from an empty square', () => {
    const state = createEmptyGame();

    expectMoveError(
      state,
      { row: 6, col: 0 },
      { row: 5, col: 0 },
      'NO_PIECE',
    );
  });

  it('rejects moves by the wrong player', () => {
    const state = createEmptyGame();

    placePiece(
      state, { row: 1, col: 0 }, 'BLACK',
    );

    expectMoveError(
      state,
      { row: 1, col: 0 },
      { row: 2, col: 0 },
      'WRONG_PLAYER',
    );
  });

  it('rejects an illegal pawn move', () => {
    const state = createEmptyGame();

    placePiece(
      state, { row: 6, col: 0 }, 'WHITE',
    );

    expectMoveError(
      state,
      { row: 6, col: 0 },
      { row: 6, col: 1 },
      'ILLEGAL_MOVE',
    );
  });

  it('rejects moving onto a friendly piece', () => {
    const state = createEmptyGame();

    placePiece(
      state, { row: 6, col: 0 }, 'WHITE', 'ROOK',
    );

    placePiece(
      state, { row: 5, col: 0 }, 'WHITE',
    );

    expectMoveError(
      state,
      { row: 6, col: 0 },
      { row: 5, col: 0 },
      'ILLEGAL_MOVE',
    );
  });

  it('accepts a legal move', () => {
    const state = createEmptyGame();

    placePiece(
      state, { row: 6, col: 0 }, 'WHITE',
    );

    expect(
      validateMove(
        state,
        { row: 6, col: 0 },
        { row: 5, col: 0 },
      ),
    ).toBeNull();
  });
});

describe('Move execution', () => {
  it('moves a piece to the destination', () => {
    const state = createEmptyGame();

    placePiece(
      state, { row: 6, col: 0 }, 'WHITE',
    );

    placePiece(
      state, { row: 1, col: 7 }, 'BLACK',
    );

    const next = move(
      state,
      { row: 6, col: 0 },
      { row: 5, col: 0 },
    );

    expect(next.board[6][0].piece).toBeNull();

    expect(next.board[5][0].piece?.color)
      .toBe('WHITE');

    expect(next.board[5][0].piece?.position)
      .toEqual({ row: 5, col: 0 });
  });

  it('preserves the piece identity', () => {
    const state = createEmptyGame();

    placePiece(
      state, { row: 6, col: 0 }, 'WHITE',
    );

    const originalId =
      state.board[6][0].piece?.id;

    const next = move(
      state,
      { row: 6, col: 0 },
      { row: 5, col: 0 },
    );

    expect(next.board[5][0].piece?.id)
      .toBe(originalId);
  });

  it('preserves the source and destination tiles', () => {
    const state = createEmptyGame();

    placePiece(
      state, { row: 4, col: 0 }, 'WHITE', 'ROOK',
    );

    state.board[4][2].tile.type = 'KNIGHT';

    const next = move(
      state,
      { row: 4, col: 0 },
      { row: 4, col: 2 },
    );

    expect(next.board[4][0].tile.type)
      .toBe('ROOK');

    expect(next.board[4][2].tile.type)
      .toBe('KNIGHT');
  });

  it('switches the current player after a move', () => {
    const state = createEmptyGame();

    placePiece(
      state, { row: 6, col: 0 }, 'WHITE',
    );

    placePiece(
      state, { row: 1, col: 7 }, 'BLACK',
    );

    const next = move(
      state,
      { row: 6, col: 0 },
      { row: 5, col: 0 },
    );

    expect(next.currentPlayer).toBe('BLACK');
  });

  it('alternates players after two moves', () => {
    let state = createEmptyGame();

    placePiece(
      state, { row: 6, col: 0 }, 'WHITE',
    );

    placePiece(
      state, { row: 1, col: 7 }, 'BLACK',
    );

    state = move(
      state,
      { row: 6, col: 0 },
      { row: 5, col: 0 },
    );

    state = move(
      state,
      { row: 1, col: 7 },
      { row: 2, col: 7 },
    );

    expect(state.currentPlayer).toBe('WHITE');
    expect(state.moveNumber).toBe(2);
  });

  it('records the move in history', () => {
    const state = createEmptyGame();

    placePiece(
      state, { row: 6, col: 0 }, 'WHITE',
    );

    const next = move(
      state,
      { row: 6, col: 0 },
      { row: 5, col: 0 },
    );

    expect(next.history).toHaveLength(1);

    expect(next.history[0]).toMatchObject({
      moveNumber: 1,
      player: 'WHITE',
      from: { row: 6, col: 0 },
      to: { row: 5, col: 0 },
      sourceTile: 'PLAIN',
      destinationTile: 'PLAIN',
      capturedPiece: null,
    });
  });

  it('does not modify the original game state', () => {
    const state = createEmptyGame();

    placePiece(
      state, { row: 6, col: 0 }, 'WHITE',
    );

    const before = JSON.stringify(state);

    const next = move(
      state,
      { row: 6, col: 0 },
      { row: 5, col: 0 },
    );

    expect(JSON.stringify(state)).toBe(before);
    expect(next).not.toBe(state);
    expect(next.board).not.toBe(state.board);
  });

  it('does not change state after an invalid move', () => {
    const state = createEmptyGame();

    placePiece(
      state, { row: 6, col: 0 }, 'WHITE',
    );

    const before = JSON.stringify(state);

    applyMove(
      state,
      { row: 6, col: 0 },
      { row: 6, col: 1 },
    );

    expect(JSON.stringify(state)).toBe(before);
  });
});

describe('Captures', () => {
  it('removes the captured opponent piece', () => {
    const state = createEmptyGame();

    placePiece(
      state, { row: 4, col: 0 }, 'WHITE', 'ROOK',
    );

    placePiece(
      state, { row: 4, col: 3 }, 'BLACK',
    );

    const next = move(
      state,
      { row: 4, col: 0 },
      { row: 4, col: 3 },
    );

    expect(next.board[4][0].piece).toBeNull();

    expect(next.board[4][3].piece?.color)
      .toBe('WHITE');

    expect(
      next.board.flat().filter(
        (cell) => cell.piece?.color === 'BLACK',
      ),
    ).toHaveLength(0);
  });

  it('increments the capturing player counter', () => {
    const state = createEmptyGame();

    placePiece(
      state, { row: 4, col: 0 }, 'WHITE', 'ROOK',
    );

    placePiece(
      state, { row: 4, col: 3 }, 'BLACK',
    );

    const next = move(
      state,
      { row: 4, col: 0 },
      { row: 4, col: 3 },
    );

    expect(next.capturedPieces.WHITE).toBe(1);
    expect(next.capturedPieces.BLACK).toBe(0);
  });

  it('records the captured piece in history', () => {
    const state = createEmptyGame();

    placePiece(
      state, { row: 4, col: 0 }, 'WHITE', 'ROOK',
    );

    placePiece(
      state, { row: 4, col: 3 }, 'BLACK',
    );

    const capturedId =
      state.board[4][3].piece?.id;

    const next = move(
      state,
      { row: 4, col: 0 },
      { row: 4, col: 3 },
    );

    expect(next.history[0].capturedPiece?.id)
      .toBe(capturedId);

    expect(next.history[0].capturedPiece?.color)
      .toBe('BLACK');
  });

  it('does not increment captures on a normal move', () => {
    const state = createEmptyGame();

    placePiece(
      state, { row: 6, col: 0 }, 'WHITE',
    );

    const next = move(
      state,
      { row: 6, col: 0 },
      { row: 5, col: 0 },
    );

    expect(next.capturedPieces).toEqual({
      WHITE: 0,
      BLACK: 0,
    });
  });
});

describe('Keizar occupation', () => {
  it('sets the owner when entering Keizar', () => {
    const state = createEmptyGame();

    placePiece(
      state, { row: 4, col: 3 }, 'WHITE',
    );

    placePiece(
      state, { row: 1, col: 7 }, 'BLACK',
    );

    placePiece(
      state, { row: 6, col: 0 }, 'WHITE',
    );

    const next = move(
      state,
      { row: 4, col: 3 },
      KEIZAR,
    );

    expect(next.keizarOwner).toBe('WHITE');
    expect(next.keizarCounter).toBe(0);
    expect(next.status).toBe('PLAYING');
  });

  it('increments the counter after an opponent move', () => {
    const state = createEmptyGame('BLACK');

    placePiece(state, KEIZAR, 'WHITE', 'KEIZAR');

    placePiece(
      state, { row: 1, col: 7 }, 'BLACK',
    );

    placePiece(
      state, { row: 6, col: 0 }, 'WHITE',
    );

    const next = move(
      state,
      { row: 1, col: 7 },
      { row: 2, col: 7 },
    );

    expect(next.keizarCounter).toBe(1);
    expect(next.status).toBe('PLAYING');
  });

  it('does not count moves by the Keizar owner', () => {
    const state = createEmptyGame();

    placePiece(state, KEIZAR, 'WHITE', 'KEIZAR');

    placePiece(
      state, { row: 6, col: 0 }, 'WHITE',
    );

    placePiece(
      state, { row: 1, col: 7 }, 'BLACK',
    );

    state.keizarCounter = 1;

    const next = move(
      state,
      { row: 6, col: 0 },
      { row: 5, col: 0 },
    );

    expect(next.keizarCounter).toBe(1);
  });

  it('resets the counter when Keizar is captured', () => {
    const state = createEmptyGame('BLACK');

    placePiece(state, KEIZAR, 'WHITE', 'KEIZAR');

    placePiece(
      state, { row: 3, col: 0 }, 'BLACK', 'ROOK',
    );

    placePiece(
      state, { row: 6, col: 0 }, 'WHITE',
    );

    state.keizarCounter = 2;

    const next = move(
      state,
      { row: 3, col: 0 },
      KEIZAR,
    );

    expect(next.keizarOwner).toBe('BLACK');
    expect(next.keizarCounter).toBe(0);
    expect(next.capturedPieces.BLACK).toBe(1);
    expect(next.status).toBe('PLAYING');
  });

  it('does not allow moving away from Keizar', () => {
    const state = createEmptyGame();

    placePiece(state, KEIZAR, 'WHITE', 'KEIZAR');

    expectMoveError(
      state,
      KEIZAR,
      { row: 2, col: 3 },
      'ILLEGAL_MOVE',
    );
  });

  it.each(['WHITE', 'BLACK'] as const)(
    'awards victory to %s after three opponent moves',
    (owner) => {
      const opponent = getOpponent(owner);

      let state = createEmptyGame(opponent);

      placePiece(state, KEIZAR, owner, 'KEIZAR');

      const ownerStart = owner === 'WHITE' ? 6 : 1;
      const opponentStart =
        opponent === 'WHITE' ? 6 : 1;

      const ownerDirection =
        owner === 'WHITE' ? -1 : 1;

      const opponentDirection =
        opponent === 'WHITE' ? -1 : 1;

      placePiece(
        state,
        { row: ownerStart, col: 0 },
        owner,
      );

      placePiece(
        state,
        { row: opponentStart, col: 7 },
        opponent,
      );

      for (let turn = 0; turn < 3; turn++) {
        const opponentRow =
          opponentStart + turn * opponentDirection;

        state = move(
          state,
          { row: opponentRow, col: 7 },
          {
            row: opponentRow + opponentDirection,
            col: 7,
          },
        );

        expect(state.keizarCounter).toBe(turn + 1);

        if (turn < 2) {
          expect(state.status).toBe('PLAYING');

          const ownerRow =
            ownerStart + turn * ownerDirection;

          state = move(
            state,
            { row: ownerRow, col: 0 },
            {
              row: ownerRow + ownerDirection,
              col: 0,
            },
          );
        }
      }

      expect(state.status).toBe('FINISHED');
      expect(state.winner).toBe(owner);
      expect(state.winReason).toBe('KEIZAR_HELD');
    },
  );

  it('prevents victory if Keizar is captured on the third move', () => {
    const state = createEmptyGame('BLACK');

    placePiece(state, KEIZAR, 'WHITE', 'KEIZAR');

    placePiece(
      state, { row: 3, col: 0 }, 'BLACK', 'ROOK',
    );

    placePiece(
      state, { row: 6, col: 0 }, 'WHITE',
    );

    state.keizarCounter = 2;

    const next = move(
      state,
      { row: 3, col: 0 },
      KEIZAR,
    );

    expect(next.status).toBe('PLAYING');
    expect(next.winner).toBeNull();
    expect(next.keizarOwner).toBe('BLACK');
    expect(next.keizarCounter).toBe(0);
  });
});

describe('Victory conditions', () => {
  it('wins when the opponent has no legal moves', () => {
    const state = createEmptyGame();

    placePiece(
      state, { row: 6, col: 0 }, 'WHITE',
    );

    placePiece(
      state, { row: 7, col: 7 }, 'BLACK',
    );

    const next = move(
      state,
      { row: 6, col: 0 },
      { row: 5, col: 0 },
    );

    expect(next.status).toBe('FINISHED');
    expect(next.winner).toBe('WHITE');

    expect(next.winReason)
      .toBe('OPPONENT_NO_LEGAL_MOVES');
  });

  it('wins after capturing the last opponent piece', () => {
    const state = createEmptyGame();

    placePiece(
      state, { row: 4, col: 0 }, 'WHITE', 'ROOK',
    );

    placePiece(
      state, { row: 4, col: 3 }, 'BLACK',
    );

    const next = move(
      state,
      { row: 4, col: 0 },
      { row: 4, col: 3 },
    );

    expect(next.status).toBe('FINISHED');
    expect(next.winner).toBe('WHITE');
  });

  it('awards victory to an immobile Keizar owner', () => {
    const state = createEmptyGame('BLACK');

    placePiece(state, KEIZAR, 'WHITE', 'KEIZAR');

    placePiece(
      state, { row: 1, col: 7 }, 'BLACK',
    );

    const next = move(
      state,
      { row: 1, col: 7 },
      { row: 2, col: 7 },
    );

    expect(next.status).toBe('FINISHED');
    expect(next.winner).toBe('WHITE');

    expect(next.winReason)
      .toBe('KEIZAR_OWNER_NO_LEGAL_MOVES');
  });

  it('rejects further moves after the game ends', () => {
    const state = createEmptyGame();

    placePiece(
      state, { row: 6, col: 0 }, 'WHITE',
    );

    state.status = 'FINISHED';
    state.winner = 'WHITE';

    expectMoveError(
      state,
      { row: 6, col: 0 },
      { row: 5, col: 0 },
      'GAME_FINISHED',
    );
  });

  it('returns no legal moves after the game ends', () => {
    const state = createEmptyGame();

    placePiece(
      state, { row: 6, col: 0 }, 'WHITE',
    );

    state.status = 'FINISHED';
    state.winner = 'WHITE';

    expect(
      getGameLegalMoves(state, { row: 6, col: 0 }),
    ).toEqual([]);
  });
});
