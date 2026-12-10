
import { generateInitialPosition } from './board-generator';

import {
  getLegalMoves,
  isLegalMove,
  hasLegalMoves,
  isInsideBoard,
} from './movement';

import type {
  BoardCell,
  Piece,
  PlayerColor,
  Position,
  TileType,
} from './types';

export type GameStatus = 'PLAYING' | 'FINISHED';

export type WinReason =
  | 'KEIZAR_HELD'
  | 'OPPONENT_NO_LEGAL_MOVES'
  | 'KEIZAR_OWNER_NO_LEGAL_MOVES';

export interface MoveRecord {
  moveNumber: number;
  player: PlayerColor;
  pieceId: string;
  from: Position;
  to: Position;
  sourceTile: TileType;
  destinationTile: TileType;
  capturedPiece: Piece | null;
  keizarOwner: PlayerColor | null;
  keizarCounter: number;
}

export interface GameState {
  seed: number;
  board: BoardCell[][];
  currentPlayer: PlayerColor;
  moveNumber: number;
  history: MoveRecord[];
  capturedPieces: Record<PlayerColor, number>;
  keizarOwner: PlayerColor | null;
  keizarCounter: number;
  status: GameStatus;
  winner: PlayerColor | null;
  winReason: WinReason | null;
}

export type MoveError =
  | 'GAME_FINISHED'
  | 'INVALID_POSITION'
  | 'NO_PIECE'
  | 'WRONG_PLAYER'
  | 'ILLEGAL_MOVE';

export type MoveResult =
  | {
      success: true;
      state: GameState;
      move: MoveRecord;
    }
  | {
      success: false;
      state: GameState;
      error: MoveError;
    };

const KEIZAR_POSITION: Position = {
  row: 3,
  col: 3,
};

const KEIZAR_WIN_COUNT = 3;

export function getOpponent(
  color: PlayerColor,
): PlayerColor {
  return color === 'WHITE' ? 'BLACK' : 'WHITE';
}

function getKeizarOwner(
  board: BoardCell[][],
): PlayerColor | null {
  const cell =
    board[KEIZAR_POSITION.row][KEIZAR_POSITION.col];

  return cell.piece?.color ?? null;
}

function clonePiece(piece: Piece): Piece {
  return {
    ...piece,
    position: { ...piece.position },
  };
}

function cloneBoard(
  board: BoardCell[][],
): BoardCell[][] {
  return board.map((row) =>
    row.map((cell) => ({
      ...cell,
      position: { ...cell.position },
      tile: { ...cell.tile },
      piece: cell.piece
        ? clonePiece(cell.piece)
        : null,
    })),
  );
}

/**
 * Creates a new game from a generated initial position.
 * White always starts.
 */
export function createGame(seed: number): GameState {
  const initialPosition = generateInitialPosition(seed);

  return {
    seed: initialPosition.seed,
    board: initialPosition.board,
    currentPlayer: 'WHITE',
    moveNumber: 0,
    history: [],
    capturedPieces: {
      WHITE: 0,
      BLACK: 0,
    },
    keizarOwner: null,
    keizarCounter: 0,
    status: 'PLAYING',
    winner: null,
    winReason: null,
  };
}

/**
 * Returns legal moves for the current player only.
 */
export function getGameLegalMoves(
  state: GameState,
  from: Position,
): Position[] {
  if (state.status !== 'PLAYING') {
    return [];
  }

  if (!isInsideBoard(from)) {
    return [];
  }

  const cell = state.board[from.row][from.col];

  if (cell.piece?.color !== state.currentPlayer) {
    return [];
  }

  return getLegalMoves(state.board, from);
}

/**
 * Checks whether a game move is valid.
 */
export function validateMove(
  state: GameState,
  from: Position,
  to: Position,
): MoveError | null {
  if (state.status !== 'PLAYING') {
    return 'GAME_FINISHED';
  }

  if (!isInsideBoard(from) || !isInsideBoard(to)) {
    return 'INVALID_POSITION';
  }

  const source = state.board[from.row][from.col];

  if (!source.piece) {
    return 'NO_PIECE';
  }

  if (source.piece.color !== state.currentPlayer) {
    return 'WRONG_PLAYER';
  }

  if (!isLegalMove(state.board, from, to)) {
    return 'ILLEGAL_MOVE';
  }

  return null;
}

/**
 * Evaluates the game after a completed move.
 */
function evaluateGameStatus(
  state: GameState,
): GameState {
  // A player wins after surviving three opponent moves
  // while occupying the Keizar tile.
  if (
    state.keizarOwner !== null &&
    state.keizarCounter >= KEIZAR_WIN_COUNT
  ) {
    return {
      ...state,
      status: 'FINISHED',
      winner: state.keizarOwner,
      winReason: 'KEIZAR_HELD',
    };
  }

  // Check whether the next player can move.
  if (!hasLegalMoves(state.board, state.currentPlayer)) {
    // A player who occupies Keizar wins if they
    // have no other legal moves.
    if (state.keizarOwner === state.currentPlayer) {
      return {
        ...state,
        status: 'FINISHED',
        winner: state.currentPlayer,
        winReason: 'KEIZAR_OWNER_NO_LEGAL_MOVES',
      };
    }

    return {
      ...state,
      status: 'FINISHED',
      winner: getOpponent(state.currentPlayer),
      winReason: 'OPPONENT_NO_LEGAL_MOVES',
    };
  }

  return state;
}

/**
 * Applies a legal move without modifying the input state.
 */
export function applyMove(
  state: GameState,
  from: Position,
  to: Position,
): MoveResult {
  const error = validateMove(state, from, to);

  if (error !== null) {
    return {
      success: false,
      state,
      error,
    };
  }

  const board = cloneBoard(state.board);

  const source = board[from.row][from.col];
  const destination = board[to.row][to.col];

  const movingPiece = source.piece!;
  const capturedPiece = destination.piece;

  const movingPlayer = state.currentPlayer;

  // Move the piece.
  source.piece = null;

  destination.piece = {
    ...movingPiece,
    position: { ...to },
  };

  // Update capture statistics.
  const capturedPieces = {
    ...state.capturedPieces,
  };

  if (capturedPiece !== null) {
    capturedPieces[movingPlayer]++;
  }

  // Determine Keizar ownership after the move.
  const keizarOwner = getKeizarOwner(board);

  let keizarCounter = state.keizarCounter;

  if (keizarOwner === null) {
    keizarCounter = 0;
  } else if (keizarOwner !== state.keizarOwner) {
    // New occupation or capture of Keizar.
    keizarCounter = 0;
  } else if (movingPlayer !== keizarOwner) {
    // Count only completed opponent moves.
    keizarCounter++;
  }

  const moveNumber = state.moveNumber + 1;

  const move: MoveRecord = {
    moveNumber,
    player: movingPlayer,
    pieceId: movingPiece.id,
    from: { ...from },
    to: { ...to },
    sourceTile: source.tile.type,
    destinationTile: destination.tile.type,
    capturedPiece: capturedPiece
      ? clonePiece(capturedPiece)
      : null,
    keizarOwner,
    keizarCounter,
  };

  const nextState: GameState = {
    ...state,
    board,
    currentPlayer: getOpponent(movingPlayer),
    moveNumber,
    history: [...state.history, move],
    capturedPieces,
    keizarOwner,
    keizarCounter,
  };

  const evaluatedState = evaluateGameStatus(nextState);

  return {
    success: true,
    state: evaluatedState,
    move,
  };
}
