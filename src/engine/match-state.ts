
import {
  applyMove,
  createGame,
  getGameLegalMoves,
} from './game-state';

import type {
  GameState,
  MoveError,
  MoveRecord,
  WinReason,
} from './game-state';

import type {
  PlayerColor,
  Position,
} from './types';

export type PlayerId =
  | 'PLAYER_A'
  | 'PLAYER_B';

export type RoundNumber = 1 | 2;

export type MatchStatus =
  | 'PLAYING'
  | 'BETWEEN_ROUNDS'
  | 'FINISHED';

export type MatchWinReason =
  | 'ROUND_WINS'
  | 'CAPTURE_COUNT'
  | 'DRAW';

export type PlayerColors =
  Record<PlayerId, PlayerColor>;

export type PlayerScores =
  Record<PlayerId, number>;

export interface RoundResult {
  roundNumber: RoundNumber;
  playerColors: PlayerColors;

  winner: PlayerId;
  winnerColor: PlayerColor;
  winReason: WinReason;

  capturedPieces: PlayerScores;

  moveCount: number;
  finalGame: GameState;
}

export interface MatchResult {
  winner: PlayerId | null;
  winReason: MatchWinReason;

  roundWins: PlayerScores;
  capturedPieces: PlayerScores;
}

export interface MatchState {
  seed: number;

  status: MatchStatus;
  roundNumber: RoundNumber;

  playerColors: PlayerColors;

  game: GameState;

  roundResults: RoundResult[];

  roundWins: PlayerScores;
  capturedPieces: PlayerScores;

  result: MatchResult | null;
}

export type MatchMoveError =
  | MoveError
  | 'MATCH_FINISHED'
  | 'ROUND_NOT_ACTIVE';

export type MatchMoveResult =
  | {
      success: true;
      state: MatchState;
      move: MoveRecord;
    }
  | {
      success: false;
      state: MatchState;
      error: MatchMoveError;
    };

export type NextRoundError =
  | 'MATCH_FINISHED'
  | 'ROUND_NOT_FINISHED'
  | 'NO_MORE_ROUNDS';

export type NextRoundResult =
  | {
      success: true;
      state: MatchState;
    }
  | {
      success: false;
      state: MatchState;
      error: NextRoundError;
    };

function createEmptyScores(): PlayerScores {
  return {
    PLAYER_A: 0,
    PLAYER_B: 0,
  };
}

export function getPlayerColor(
  match: MatchState,
  playerId: PlayerId,
): PlayerColor {
  return match.playerColors[playerId];
}

export function getPlayerId(
  match: MatchState,
  color: PlayerColor,
): PlayerId {
  return match.playerColors.PLAYER_A === color
    ? 'PLAYER_A'
    : 'PLAYER_B';
}

export function getCurrentPlayerId(
  match: MatchState,
): PlayerId | null {
  if (match.status !== 'PLAYING') {
    return null;
  }

  return getPlayerId(
    match,
    match.game.currentPlayer,
  );
}

export function createMatch(
  seed: number,
  firstPlayerColor: PlayerColor = 'WHITE',
): MatchState {
  return {
    seed,

    status: 'PLAYING',
    roundNumber: 1,

    playerColors: {
      PLAYER_A: firstPlayerColor,
      PLAYER_B:
        firstPlayerColor === 'WHITE'
          ? 'BLACK'
          : 'WHITE',
    },

    game: createGame(seed),

    roundResults: [],

    roundWins: createEmptyScores(),
    capturedPieces: createEmptyScores(),

    result: null,
  };
}

export function getMatchLegalMoves(
  match: MatchState,
  from: Position,
): Position[] {
  if (match.status !== 'PLAYING') {
    return [];
  }

  return getGameLegalMoves(
    match.game,
    from,
  );
}

function createRoundResult(
  match: MatchState,
  game: GameState,
): RoundResult {
  if (
    game.status !== 'FINISHED' ||
    game.winner === null ||
    game.winReason === null
  ) {
    throw new Error(
      'Cannot create result for an unfinished round.',
    );
  }

  return {
    roundNumber: match.roundNumber,

    playerColors: {
      ...match.playerColors,
    },

    winner: getPlayerId(
      match,
      game.winner,
    ),

    winnerColor: game.winner,
    winReason: game.winReason,

    capturedPieces: {
      PLAYER_A:
        game.capturedPieces[
          match.playerColors.PLAYER_A
        ],

      PLAYER_B:
        game.capturedPieces[
          match.playerColors.PLAYER_B
        ],
    },

    moveCount: game.moveNumber,

    finalGame: game,
  };
}

function addScores(
  first: PlayerScores,
  second: PlayerScores,
): PlayerScores {
  return {
    PLAYER_A:
      first.PLAYER_A + second.PLAYER_A,

    PLAYER_B:
      first.PLAYER_B + second.PLAYER_B,
  };
}

export function calculateMatchResult(
  roundWins: PlayerScores,
  capturedPieces: PlayerScores,
): MatchResult {
  let winner: PlayerId | null = null;
  let winReason: MatchWinReason;

  // Round victories have priority.
  if (
    roundWins.PLAYER_A !==
    roundWins.PLAYER_B
  ) {
    winner =
      roundWins.PLAYER_A >
      roundWins.PLAYER_B
        ? 'PLAYER_A'
        : 'PLAYER_B';

    winReason = 'ROUND_WINS';
  }

  // Captures are the tie-breaker.
  else if (
    capturedPieces.PLAYER_A !==
    capturedPieces.PLAYER_B
  ) {
    winner =
      capturedPieces.PLAYER_A >
      capturedPieces.PLAYER_B
        ? 'PLAYER_A'
        : 'PLAYER_B';

    winReason = 'CAPTURE_COUNT';
  }

  // Equal victories and captures.
  else {
    winReason = 'DRAW';
  }

  return {
    winner,
    winReason,

    roundWins: {
      ...roundWins,
    },

    capturedPieces: {
      ...capturedPieces,
    },
  };
}

function finishRound(
  match: MatchState,
  game: GameState,
): MatchState {
  const roundResult = createRoundResult(
    match,
    game,
  );

  const roundWins: PlayerScores = {
    ...match.roundWins,
  };

  roundWins[roundResult.winner] += 1;

  const capturedPieces = addScores(
    match.capturedPieces,
    roundResult.capturedPieces,
  );

  const roundResults = [
    ...match.roundResults,
    roundResult,
  ];

  if (match.roundNumber === 1) {
    return {
      ...match,

      game,
      roundResults,
      roundWins,
      capturedPieces,

      status: 'BETWEEN_ROUNDS',

      result: null,
    };
  }

  return {
    ...match,

    game,
    roundResults,
    roundWins,
    capturedPieces,

    status: 'FINISHED',

    result: calculateMatchResult(
      roundWins,
      capturedPieces,
    ),
  };
}

export function applyMatchMove(
  match: MatchState,
  from: Position,
  to: Position,
): MatchMoveResult {
  if (match.status === 'FINISHED') {
    return {
      success: false,
      state: match,
      error: 'MATCH_FINISHED',
    };
  }

  if (match.status !== 'PLAYING') {
    return {
      success: false,
      state: match,
      error: 'ROUND_NOT_ACTIVE',
    };
  }

  const moveResult = applyMove(
    match.game,
    from,
    to,
  );

  if (!moveResult.success) {
    return {
      success: false,
      state: match,
      error: moveResult.error,
    };
  }

  const game = moveResult.state;

  const nextMatch =
    game.status === 'FINISHED'
      ? finishRound(match, game)
      : {
          ...match,
          game,
        };

  return {
    success: true,
    state: nextMatch,
    move: moveResult.move,
  };
}

export function startNextRound(
  match: MatchState,
): NextRoundResult {
  if (match.status === 'FINISHED') {
    return {
      success: false,
      state: match,
      error: 'MATCH_FINISHED',
    };
  }

  if (match.roundNumber === 2) {
    return {
      success: false,
      state: match,
      error: 'NO_MORE_ROUNDS',
    };
  }

  if (
    match.status !== 'BETWEEN_ROUNDS' ||
    match.game.status !== 'FINISHED'
  ) {
    return {
      success: false,
      state: match,
      error: 'ROUND_NOT_FINISHED',
    };
  }

  return {
    success: true,

    state: {
      ...match,

      status: 'PLAYING',
      roundNumber: 2,

      // Swap player colors.
      playerColors: {
        PLAYER_A:
          match.playerColors.PLAYER_B,

        PLAYER_B:
          match.playerColors.PLAYER_A,
      },

      // Restore the exact initial layout.
      game: createGame(match.seed),

      result: null,
    },
  };
}
