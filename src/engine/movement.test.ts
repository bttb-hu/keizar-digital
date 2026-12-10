
import { describe, expect, it } from 'vitest';

import {
  getLegalMoves,
  isLegalMove,
  hasLegalMoves,
  isInsideBoard,
} from './movement';

import type {
  BoardCell,
  PlayerColor,
  Position,
  TileType,
} from './types';

function createEmptyBoard(): BoardCell[][] {
  return Array.from({ length: 8 }, (_, row) =>
    Array.from({ length: 8 }, (_, col) => {
      const color =
        (row + col) % 2 === 0 ? 'WHITE' : 'BLACK';

      return {
        position: { row, col },
        squareColor: color,
        tile: {
          id: `tile-${row}-${col}`,
          type: 'PLAIN',
          color,
        },
        piece: null,
      };
    }),
  );
}

function placePiece(
  board: BoardCell[][],
  position: Position,
  color: PlayerColor,
  type: TileType = 'PLAIN',
): void {
  const cell = board[position.row][position.col];

  cell.tile.type = type;

  if (type === 'KEIZAR') {
    cell.tile.color = 'SPECIAL';
  }

  cell.piece = {
    id: `${color}-${position.row}-${position.col}`,
    color,
    position: { ...position },
  };
}

describe('Board boundaries', () => {
  it('accepts valid coordinates', () => {
    expect(isInsideBoard({ row: 0, col: 0 })).toBe(true);
    expect(isInsideBoard({ row: 7, col: 7 })).toBe(true);
  });

  it('rejects invalid coordinates', () => {
    expect(isInsideBoard({ row: -1, col: 0 })).toBe(false);
    expect(isInsideBoard({ row: 8, col: 0 })).toBe(false);
    expect(isInsideBoard({ row: 0, col: 8 })).toBe(false);
    expect(isInsideBoard({ row: 1.5, col: 2 })).toBe(false);
  });

  it('returns no moves for an empty cell', () => {
    const board = createEmptyBoard();

    expect(getLegalMoves(board, { row: 3, col: 3 }))
      .toEqual([]);
  });

  it('returns no moves for an invalid position', () => {
    const board = createEmptyBoard();

    expect(getLegalMoves(board, { row: -1, col: 3 }))
      .toEqual([]);
  });
});

describe('KING movement', () => {
  it('moves one square in all eight directions', () => {
    const board = createEmptyBoard();
    const from = { row: 3, col: 3 };

    placePiece(board, from, 'WHITE', 'KING');

    expect(getLegalMoves(board, from)).toHaveLength(8);
  });

  it('has only three moves in a corner', () => {
    const board = createEmptyBoard();
    const from = { row: 0, col: 0 };

    placePiece(board, from, 'WHITE', 'KING');

    expect(getLegalMoves(board, from)).toHaveLength(3);
  });

  it('cannot capture its own piece', () => {
    const board = createEmptyBoard();
    const from = { row: 3, col: 3 };
    const to = { row: 3, col: 4 };

    placePiece(board, from, 'WHITE', 'KING');
    placePiece(board, to, 'WHITE');

    expect(isLegalMove(board, from, to)).toBe(false);
  });

  it('can capture an opponent piece', () => {
    const board = createEmptyBoard();
    const from = { row: 3, col: 3 };
    const to = { row: 3, col: 4 };

    placePiece(board, from, 'WHITE', 'KING');
    placePiece(board, to, 'BLACK');

    expect(isLegalMove(board, from, to)).toBe(true);
  });
});

describe('QUEEN movement', () => {
  it('has 27 destinations from a central square', () => {
    const board = createEmptyBoard();
    const from = { row: 3, col: 3 };

    placePiece(board, from, 'WHITE', 'QUEEN');

    expect(getLegalMoves(board, from)).toHaveLength(27);
  });

  it('cannot jump over another piece', () => {
    const board = createEmptyBoard();
    const from = { row: 3, col: 3 };

    placePiece(board, from, 'WHITE', 'QUEEN');
    placePiece(board, { row: 3, col: 4 }, 'BLACK');

    expect(isLegalMove(board, from, { row: 3, col: 4 }))
      .toBe(true);

    expect(isLegalMove(board, from, { row: 3, col: 5 }))
      .toBe(false);
  });
});

describe('ROOK movement', () => {
  it('has 14 destinations on an empty board', () => {
    const board = createEmptyBoard();
    const from = { row: 3, col: 3 };

    placePiece(board, from, 'WHITE', 'ROOK');

    expect(getLegalMoves(board, from)).toHaveLength(14);
  });

  it('cannot move diagonally', () => {
    const board = createEmptyBoard();
    const from = { row: 3, col: 3 };

    placePiece(board, from, 'WHITE', 'ROOK');

    expect(isLegalMove(board, from, { row: 4, col: 4 }))
      .toBe(false);
  });

  it('stops before its own piece', () => {
    const board = createEmptyBoard();
    const from = { row: 3, col: 3 };

    placePiece(board, from, 'WHITE', 'ROOK');
    placePiece(board, { row: 3, col: 5 }, 'WHITE');

    expect(isLegalMove(board, from, { row: 3, col: 4 }))
      .toBe(true);

    expect(isLegalMove(board, from, { row: 3, col: 5 }))
      .toBe(false);

    expect(isLegalMove(board, from, { row: 3, col: 6 }))
      .toBe(false);
  });
});

describe('BISHOP movement', () => {
  it('has 13 destinations from a central square', () => {
    const board = createEmptyBoard();
    const from = { row: 3, col: 3 };

    placePiece(board, from, 'WHITE', 'BISHOP');

    expect(getLegalMoves(board, from)).toHaveLength(13);
  });

  it('cannot move horizontally', () => {
    const board = createEmptyBoard();
    const from = { row: 3, col: 3 };

    placePiece(board, from, 'WHITE', 'BISHOP');

    expect(isLegalMove(board, from, { row: 3, col: 5 }))
      .toBe(false);
  });
});

describe('KNIGHT movement', () => {
  it('has eight destinations from a central square', () => {
    const board = createEmptyBoard();
    const from = { row: 3, col: 3 };

    placePiece(board, from, 'WHITE', 'KNIGHT');

    expect(getLegalMoves(board, from)).toHaveLength(8);
  });

  it('can jump over other pieces', () => {
    const board = createEmptyBoard();
    const from = { row: 3, col: 3 };

    placePiece(board, from, 'WHITE', 'KNIGHT');
    placePiece(board, { row: 2, col: 3 }, 'WHITE');
    placePiece(board, { row: 2, col: 4 }, 'BLACK');

    expect(isLegalMove(board, from, { row: 1, col: 4 }))
      .toBe(true);
  });

  it('cannot land on its own piece', () => {
    const board = createEmptyBoard();
    const from = { row: 3, col: 3 };
    const to = { row: 1, col: 4 };

    placePiece(board, from, 'WHITE', 'KNIGHT');
    placePiece(board, to, 'WHITE');

    expect(isLegalMove(board, from, to)).toBe(false);
  });
});

describe('PAWN movement', () => {
  it('moves white pieces towards row zero', () => {
    const board = createEmptyBoard();
    const from = { row: 4, col: 3 };

    placePiece(board, from, 'WHITE');

    expect(getLegalMoves(board, from))
      .toEqual([{ row: 3, col: 3 }]);
  });

  it('moves black pieces towards row seven', () => {
    const board = createEmptyBoard();
    const from = { row: 3, col: 3 };

    placePiece(board, from, 'BLACK');

    expect(getLegalMoves(board, from))
      .toEqual([{ row: 4, col: 3 }]);
  });

  it('cannot capture straight ahead', () => {
    const board = createEmptyBoard();
    const from = { row: 4, col: 3 };

    placePiece(board, from, 'WHITE');
    placePiece(board, { row: 3, col: 3 }, 'BLACK');

    expect(getLegalMoves(board, from)).toEqual([]);
  });

  it('can capture diagonally', () => {
    const board = createEmptyBoard();
    const from = { row: 4, col: 3 };
    const to = { row: 3, col: 4 };

    placePiece(board, from, 'WHITE');
    placePiece(board, to, 'BLACK');

    expect(isLegalMove(board, from, to)).toBe(true);
  });

  it('cannot move diagonally onto an empty square', () => {
    const board = createEmptyBoard();
    const from = { row: 4, col: 3 };

    placePiece(board, from, 'WHITE');

    expect(isLegalMove(board, from, { row: 3, col: 4 }))
      .toBe(false);
  });

  it('cannot capture its own piece diagonally', () => {
    const board = createEmptyBoard();
    const from = { row: 4, col: 3 };
    const to = { row: 3, col: 4 };

    placePiece(board, from, 'WHITE');
    placePiece(board, to, 'WHITE');

    expect(isLegalMove(board, from, to)).toBe(false);
  });

  it.each([6, 7])(
    'allows a white double step from row %i',
    (row) => {
      const board = createEmptyBoard();
      const from = { row, col: 0 };

      placePiece(board, from, 'WHITE');

      expect(isLegalMove(board, from, { row: row - 2, col: 0 }))
        .toBe(true);
    },
  );

  it.each([0, 1])(
    'allows a black double step from row %i',
    (row) => {
      const board = createEmptyBoard();
      const from = { row, col: 0 };

      placePiece(board, from, 'BLACK');

      expect(isLegalMove(board, from, { row: row + 2, col: 0 }))
        .toBe(true);
    },
  );

  it.each([
    { row: 0, col: 2 }, // c8
    { row: 0, col: 3 }, // d8
    { row: 0, col: 4 }, // e8
    { row: 1, col: 3 }, // d7
  ])('rejects black double step from $row,$col', (from) => {
    const board = createEmptyBoard();

    placePiece(board, from, 'BLACK');

    expect(
      isLegalMove(board, from, {
        row: from.row + 2,
        col: from.col,
      }),
    ).toBe(false);

    expect(
      isLegalMove(board, from, {
        row: from.row + 1,
        col: from.col,
      }),
    ).toBe(true);
  });

  it('rejects a double step outside the starting rows', () => {
    const board = createEmptyBoard();
    const from = { row: 5, col: 0 };

    placePiece(board, from, 'WHITE');

    expect(isLegalMove(board, from, { row: 3, col: 0 }))
      .toBe(false);
  });

  it('rejects a double step over a symbol tile', () => {
    const board = createEmptyBoard();
    const from = { row: 6, col: 0 };

    placePiece(board, from, 'WHITE');
    board[5][0].tile.type = 'ROOK';

    expect(isLegalMove(board, from, { row: 4, col: 0 }))
      .toBe(false);

    expect(isLegalMove(board, from, { row: 5, col: 0 }))
      .toBe(true);
  });

  it('allows a double step onto a symbol tile', () => {
    const board = createEmptyBoard();
    const from = { row: 6, col: 0 };

    placePiece(board, from, 'WHITE');
    board[4][0].tile.type = 'QUEEN';

    expect(isLegalMove(board, from, { row: 4, col: 0 }))
      .toBe(true);
  });

  it('rejects a double step over an occupied square', () => {
    const board = createEmptyBoard();
    const from = { row: 6, col: 0 };

    placePiece(board, from, 'WHITE');
    placePiece(board, { row: 5, col: 0 }, 'WHITE');

    expect(isLegalMove(board, from, { row: 4, col: 0 }))
      .toBe(false);
  });

  it('rejects a double step onto an occupied square', () => {
    const board = createEmptyBoard();
    const from = { row: 6, col: 0 };

    placePiece(board, from, 'WHITE');
    placePiece(board, { row: 4, col: 0 }, 'BLACK');

    expect(isLegalMove(board, from, { row: 4, col: 0 }))
      .toBe(false);
  });

  it('has no moves on the opposite final row', () => {
    const board = createEmptyBoard();
    const from = { row: 0, col: 3 };

    placePiece(board, from, 'WHITE');

    expect(getLegalMoves(board, from)).toEqual([]);
  });
});

describe('Keizár-specific rules', () => {
  it('uses the tile type regardless of tile colour', () => {
    const board = createEmptyBoard();
    const from = { row: 3, col: 3 };

    placePiece(board, from, 'WHITE', 'QUEEN');
    board[3][3].tile.color = 'BLACK';

    expect(getLegalMoves(board, from)).toHaveLength(27);
  });

  it('uses the new tile type after changing position', () => {
    const board = createEmptyBoard();
    const from = { row: 3, col: 3 };
    const to = { row: 3, col: 4 };

    placePiece(board, from, 'WHITE', 'KING');
    board[to.row][to.col].tile.type = 'ROOK';

    expect(isLegalMove(board, from, to)).toBe(true);

    const piece = board[from.row][from.col].piece!;

    board[from.row][from.col].piece = null;
    board[to.row][to.col].piece = {
      ...piece,
      position: to,
    };

    expect(getLegalMoves(board, to)).toHaveLength(14);
  });

  it('cannot move a piece standing on Keizár', () => {
    const board = createEmptyBoard();
    const from = { row: 3, col: 3 };

    placePiece(board, from, 'WHITE', 'KEIZAR');

    expect(getLegalMoves(board, from)).toEqual([]);
  });

  it('allows entering an empty Keizár tile', () => {
    const board = createEmptyBoard();
    const from = { row: 4, col: 3 };
    const to = { row: 3, col: 3 };

    placePiece(board, from, 'WHITE');

    board[3][3].tile.type = 'KEIZAR';
    board[3][3].tile.color = 'SPECIAL';

    expect(isLegalMove(board, from, to)).toBe(true);
  });

  it('allows capturing an opponent on Keizár', () => {
    const board = createEmptyBoard();
    const from = { row: 3, col: 0 };
    const to = { row: 3, col: 3 };

    placePiece(board, from, 'WHITE', 'ROOK');
    placePiece(board, to, 'BLACK', 'KEIZAR');

    expect(isLegalMove(board, from, to)).toBe(true);
  });

  it('does not apply chess check restrictions', () => {
    const board = createEmptyBoard();
    const from = { row: 3, col: 3 };
    const to = { row: 3, col: 4 };

    placePiece(board, from, 'WHITE', 'KING');
    placePiece(board, { row: 0, col: 4 }, 'BLACK', 'ROOK');

    expect(isLegalMove(board, from, to)).toBe(true);
  });

  it('does not modify the board', () => {
    const board = createEmptyBoard();
    const from = { row: 3, col: 3 };

    placePiece(board, from, 'WHITE', 'QUEEN');

    const before = JSON.stringify(board);

    getLegalMoves(board, from);
    isLegalMove(board, from, { row: 3, col: 4 });
    hasLegalMoves(board, 'WHITE');

    expect(JSON.stringify(board)).toBe(before);
  });
});

describe('Player movement availability', () => {
  it('detects a player with legal moves', () => {
    const board = createEmptyBoard();

    placePiece(board, { row: 3, col: 3 }, 'WHITE', 'KING');

    expect(hasLegalMoves(board, 'WHITE')).toBe(true);
    expect(hasLegalMoves(board, 'BLACK')).toBe(false);
  });

  it('detects a player without legal moves', () => {
    const board = createEmptyBoard();

    placePiece(board, { row: 0, col: 0 }, 'WHITE');

    expect(hasLegalMoves(board, 'WHITE')).toBe(false);
  });

  it('does not count a Keizár piece as movable', () => {
    const board = createEmptyBoard();

    placePiece(board, { row: 3, col: 3 }, 'WHITE', 'KEIZAR');

    expect(hasLegalMoves(board, 'WHITE')).toBe(false);
  });
});
