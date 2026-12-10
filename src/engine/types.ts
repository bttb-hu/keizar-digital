export type PlayerColor = 'BLACK' | 'WHITE';
export type TileColor = PlayerColor;

export type TileType =
  | 'KING'
  | 'QUEEN'
  | 'BISHOP'
  | 'KNIGHT'
  | 'ROOK'
  | 'PLAIN'
  | 'KEIZAR';

export interface Position {
  row: number;
  col: number;
}

export interface Tile {
  id: string;
  type: TileType;
  color: TileColor | 'SPECIAL';
}

export interface Piece {
  id: string;
  color: PlayerColor;
  position: Position;
}

export interface BoardCell {
  position: Position;
  squareColor: TileColor;
  tile: Tile;
  piece: Piece | null;
}

export interface InitialPosition {
  seed: number;
  board: BoardCell[][];
}
