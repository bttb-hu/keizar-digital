import { createRandom, shuffle } from './random';
import type {
  BoardCell,
  InitialPosition,
  PlayerColor,
  Piece,
  Position,
  Tile,
  TileColor,
  TileType,
} from './types';

const BOARD_SIZE = 8;
const KEIZAR_POSITION: Position = { row: 3, col: 3 }; // d5 in chess notation

function squareColor(position: Position): TileColor {
  // Standard chessboard convention: a1 is dark. Our row 7 is rank 1.
  return (position.row + position.col) % 2 === 1 ? 'BLACK' : 'WHITE';
}

function isFixedPlainPosition(position: Position, side: PlayerColor): boolean {
  const firstRow = side === 'BLACK' ? 0 : 7;
  const secondRow = side === 'BLACK' ? 1 : 6;
  const firstRowCols = new Set([0, 1, 6, 7]);
  const secondRowCols = new Set([2, 3, 4, 5]);

  return (
    (position.row === firstRow && firstRowCols.has(position.col)) ||
    (position.row === secondRow && secondRowCols.has(position.col))
  );
}

function tile(id: string, type: TileType, color: Tile['color']): Tile {
  return { id, type, color };
}

function createPlayerTileGroups(): Record<PlayerColor, Tile[]> {
  const black: Tile[] = [
    tile('B-KING-1', 'KING', 'BLACK'),
    tile('B-BISHOP-1', 'BISHOP', 'BLACK'),
    tile('B-KNIGHT-1', 'KNIGHT', 'BLACK'),
    tile('B-ROOK-1', 'ROOK', 'BLACK'),
    ...Array.from({ length: 12 }, (_, i) => tile(`B-PLAIN-${i + 1}`, 'PLAIN', 'BLACK')),
    tile('W-QUEEN-1', 'QUEEN', 'WHITE'),
    tile('W-BISHOP-1', 'BISHOP', 'WHITE'),
    tile('W-KNIGHT-1', 'KNIGHT', 'WHITE'),
    tile('W-ROOK-1', 'ROOK', 'WHITE'),
    ...Array.from({ length: 11 }, (_, i) => tile(`W-PLAIN-${i + 1}`, 'PLAIN', 'WHITE')),
    tile('KEIZAR-1', 'KEIZAR', 'SPECIAL'),
  ];

  const white: Tile[] = [
    tile('W-KING-1', 'KING', 'WHITE'),
    tile('W-BISHOP-2', 'BISHOP', 'WHITE'),
    tile('W-KNIGHT-2', 'KNIGHT', 'WHITE'),
    tile('W-ROOK-2', 'ROOK', 'WHITE'),
    ...Array.from({ length: 12 }, (_, i) => tile(`W-PLAIN-W-${i + 1}`, 'PLAIN', 'WHITE')),
    tile('B-QUEEN-1', 'QUEEN', 'BLACK'),
    tile('B-BISHOP-2', 'BISHOP', 'BLACK'),
    tile('B-KNIGHT-2', 'KNIGHT', 'BLACK'),
    tile('B-ROOK-2', 'ROOK', 'BLACK'),
    ...Array.from({ length: 12 }, (_, i) => tile(`B-PLAIN-W-${i + 1}`, 'PLAIN', 'BLACK')),
  ];

  return { BLACK: black, WHITE: white };
}

function orderedHalfPositions(side: PlayerColor): Position[] {
  const rows = side === 'BLACK' ? [0, 1, 2, 3] : [7, 6, 5, 4];
  return rows.flatMap((row) =>
    Array.from({ length: BOARD_SIZE }, (_, col) => ({ row, col })),
  );
}

function makePieces(): Piece[] {
  const pieces: Piece[] = [];

  for (const color of ['BLACK', 'WHITE'] as const) {
    const rows = color === 'BLACK' ? [0, 1] : [7, 6];
    rows.forEach((row) => {
      for (let col = 0; col < BOARD_SIZE; col += 1) {
        pieces.push({
          id: `${color}-${row}-${col}`,
          color,
          position: { row, col },
        });
      }
    });
  }

  return pieces;
}

/**
 * Builds a random initial tile layout from the two 32-tile player groups.
 * Fixed plain-tile positions and the d5 Keizár tile follow Rulebook 2025,
 * setup steps 2–5 (pages 6–8).
 */
export function generateInitialPosition(seed: number): InitialPosition {
  const random = createRandom(seed);
  const groups = createPlayerTileGroups();
  const cells: BoardCell[][] = Array.from({ length: BOARD_SIZE }, (_, row) =>
    Array.from({ length: BOARD_SIZE }, (_, col) => {
      const position = { row, col };
      return {
        position,
        squareColor: squareColor(position),
        tile: tile(`EMPTY-${row}-${col}`, 'PLAIN', squareColor(position)),
        piece: null,
      };
    }),
  );

  // The Keizár tile is fixed on d5, a white square on the black player's half.
  cells[KEIZAR_POSITION.row][KEIZAR_POSITION.col].tile = tile(
    'KEIZAR-1',
    'KEIZAR',
    'SPECIAL',
  );

  for (const side of ['BLACK', 'WHITE'] as const) {
    const group = groups[side];

    // Step 3: these 16 positions are plain tiles before the remaining tiles are shuffled.
    for (const position of orderedHalfPositions(side)) {
      if (!isFixedPlainPosition(position, side)) continue;
      const color = squareColor(position);
      const plainIndex = group.findIndex(
        (candidate) => candidate.type === 'PLAIN' && candidate.color === color,
      );
      if (plainIndex < 0) {
        throw new Error(`Missing ${color} plain tile in ${side} group`);
      }
      cells[position.row][position.col].tile = group.splice(plainIndex, 1)[0];
    }

    // Step 5: shuffle each remaining color group, then place it row-by-row toward the centre.
    for (const color of ['BLACK', 'WHITE'] as const) {
      const positions = orderedHalfPositions(side).filter((position) => {
        const cell = cells[position.row][position.col];
        return (
          cell.squareColor === color &&
          cell.tile.type !== 'KEIZAR' &&
          !isFixedPlainPosition(position, side)
        );
      });
      const matchingTiles = group.filter((candidate) => candidate.color === color);
      const shuffledTiles = shuffle(matchingTiles, random);

      if (positions.length !== shuffledTiles.length) {
        throw new Error(
          `${side} group mismatch for ${color}: ${positions.length} positions, ${shuffledTiles.length} tiles`,
        );
      }

      positions.forEach((position, index) => {
        cells[position.row][position.col].tile = shuffledTiles[index];
      });
    }
  }

  for (const piece of makePieces()) {
    cells[piece.position.row][piece.position.col].piece = piece;
  }

  validateInitialPosition(cells);
  return { seed, board: cells };
}

export function validateInitialPosition(board: BoardCell[][]): void {
  if (board.length !== BOARD_SIZE || board.some((row) => row.length !== BOARD_SIZE)) {
    throw new Error('Board must be 8 × 8');
  }

  const allTiles = board.flatMap((row) => row.map((cell) => cell.tile));
  const counts = new Map<TileType, number>();
  allTiles.forEach((item) => counts.set(item.type, (counts.get(item.type) ?? 0) + 1));

  const expected: Record<TileType, number> = {
    KING: 2,
    QUEEN: 2,
    BISHOP: 4,
    KNIGHT: 4,
    ROOK: 4,
    PLAIN: 47,
    KEIZAR: 1,
  };

  for (const [type, count] of Object.entries(expected) as [TileType, number][]) {
    if (counts.get(type) !== count) {
      throw new Error(`Invalid tile count for ${type}: expected ${count}, got ${counts.get(type) ?? 0}`);
    }
  }

  const pieces = board.flatMap((row) => row.map((cell) => cell.piece).filter(Boolean));
  const blackCount = pieces.filter((piece) => piece?.color === 'BLACK').length;
  const whiteCount = pieces.filter((piece) => piece?.color === 'WHITE').length;
  if (blackCount !== 16 || whiteCount !== 16) {
    throw new Error(`Invalid piece count: BLACK=${blackCount}, WHITE=${whiteCount}`);
  }

  const keizarCells = board.flatMap((row) => row).filter((cell) => cell.tile.type === 'KEIZAR');
  if (
    keizarCells.length !== 1 ||
    keizarCells[0].position.row !== KEIZAR_POSITION.row ||
    keizarCells[0].position.col !== KEIZAR_POSITION.col
  ) {
    throw new Error('Keizár tile must be on d5');
  }
}
