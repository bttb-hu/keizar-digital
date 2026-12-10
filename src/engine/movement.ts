
import type {
  BoardCell,
  PlayerColor,
  Position,
} from './types';

const BOARD_SIZE = 8;

type Direction = readonly [number, number];

const ORTHOGONAL: readonly Direction[] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

const DIAGONAL: readonly Direction[] = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
];

const ALL_DIRECTIONS = [
  ...ORTHOGONAL,
  ...DIAGONAL,
];

const KNIGHT_DIRECTIONS: readonly Direction[] = [
  [-2, -1],
  [-2, 1],
  [-1, -2],
  [-1, 2],
  [1, -2],
  [1, 2],
  [2, -1],
  [2, 1],
];

export function isInsideBoard(position: Position): boolean {
  return (
    Number.isInteger(position.row) &&
    Number.isInteger(position.col) &&
    position.row >= 0 &&
    position.row < BOARD_SIZE &&
    position.col >= 0 &&
    position.col < BOARD_SIZE
  );
}

function offset(
  from: Position,
  row: number,
  col: number,
): Position {
  return {
    row: from.row + row,
    col: from.col + col,
  };
}

function getCell(
  board: BoardCell[][],
  position: Position,
): BoardCell | undefined {
  if (!isInsideBoard(position)) {
    return undefined;
  }

  return board[position.row]?.[position.col];
}

function getJumpMoves(
  board: BoardCell[][],
  from: Position,
  color: PlayerColor,
  directions: readonly Direction[],
): Position[] {
  const moves: Position[] = [];

  for (const [dr, dc] of directions) {
    const to = offset(from, dr, dc);
    const target = getCell(board, to);

    if (target && target.piece?.color !== color) {
      moves.push(to);
    }
  }

  return moves;
}

function getSlidingMoves(
  board: BoardCell[][],
  from: Position,
  color: PlayerColor,
  directions: readonly Direction[],
): Position[] {
  const moves: Position[] = [];

  for (const [dr, dc] of directions) {
    let to = offset(from, dr, dc);

    while (isInsideBoard(to)) {
      const target = getCell(board, to);

      if (!target) {
        break;
      }

      if (target.piece) {
        if (target.piece.color !== color) {
          moves.push(to);
        }

        break;
      }

      moves.push(to);
      to = offset(to, dr, dc);
    }
  }

  return moves;
}

function canPawnDoubleStep(
  board: BoardCell[][],
  from: Position,
  color: PlayerColor,
): boolean {
  const source = getCell(board, from);

  if (source?.tile.type !== 'PLAIN') {
    return false;
  }

  const startingRows =
    color === 'WHITE' ? [6, 7] : [0, 1];

  if (!startingRows.includes(from.row)) {
    return false;
  }

  // Black pawn exceptions: d7, d8, c8, e8.
  if (color === 'BLACK') {
    const excluded =
      (from.col === 3 &&
        (from.row === 0 || from.row === 1)) ||
      (from.row === 0 &&
        (from.col === 2 || from.col === 4));

    if (excluded) {
      return false;
    }
  }

  const direction = color === 'WHITE' ? -1 : 1;

  const intermediate = getCell(
    board,
    offset(from, direction, 0),
  );

  const destination = getCell(
    board,
    offset(from, direction * 2, 0),
  );

  return (
    intermediate !== undefined &&
    intermediate.tile.type === 'PLAIN' &&
    intermediate.piece === null &&
    destination !== undefined &&
    destination.piece === null
  );
}

function getPawnMoves(
  board: BoardCell[][],
  from: Position,
  color: PlayerColor,
): Position[] {
  const moves: Position[] = [];
  const direction = color === 'WHITE' ? -1 : 1;

  const forward = offset(from, direction, 0);
  const forwardCell = getCell(board, forward);

  // Forward movement without capture.
  if (forwardCell && forwardCell.piece === null) {
    moves.push(forward);

    if (canPawnDoubleStep(board, from, color)) {
      moves.push(offset(from, direction * 2, 0));
    }
  }

  // Diagonal captures.
  for (const dc of [-1, 1]) {
    const to = offset(from, direction, dc);
    const target = getCell(board, to);

    if (target?.piece && target.piece.color !== color) {
      moves.push(to);
    }
  }

  return moves;
}

/**
 * Returns all legal destinations for a piece.
 * Movement depends on the source tile, not its colour.
 * The board is never modified.
 */
export function getLegalMoves(
  board: BoardCell[][],
  from: Position,
): Position[] {
  const cell = getCell(board, from);

  if (!cell?.piece) {
    return [];
  }

  const color = cell.piece.color;

  switch (cell.tile.type) {
    case 'KING':
      return getJumpMoves(
        board, from, color, ALL_DIRECTIONS,
      );

    case 'QUEEN':
      return getSlidingMoves(
        board, from, color, ALL_DIRECTIONS,
      );

    case 'BISHOP':
      return getSlidingMoves(
        board, from, color, DIAGONAL,
      );

    case 'KNIGHT':
      return getJumpMoves(
        board, from, color, KNIGHT_DIRECTIONS,
      );

    case 'ROOK':
      return getSlidingMoves(
        board, from, color, ORTHOGONAL,
      );

    case 'PLAIN':
      return getPawnMoves(board, from, color);

    case 'KEIZAR':
      return [];

    default:
      return [];
  }
}

export function isLegalMove(
  board: BoardCell[][],
  from: Position,
  to: Position,
): boolean {
  return getLegalMoves(board, from).some(
    (move) =>
      move.row === to.row &&
      move.col === to.col,
  );
}

export function hasLegalMoves(
  board: BoardCell[][],
  color: PlayerColor,
): boolean {
  return board.some((row) =>
    row.some(
      (cell) =>
        cell.piece?.color === color &&
        getLegalMoves(board, cell.position).length > 0,
    ),
  );
}
