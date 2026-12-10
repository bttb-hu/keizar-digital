
import { useMemo, useState } from 'react';

import {
  applyMatchMove,
  createMatch,
  getMatchLegalMoves,
  getPlayerColor,
  getPlayerId,
  startNextRound,
} from './engine/match-state';

import type {
  MatchState,
  MatchWinReason,
  PlayerId,
  RoundNumber,
} from './engine/match-state';

import type {
  GameState,
  WinReason,
} from './engine/game-state';

import type {
  BoardCell,
  PlayerColor,
  Position,
  TileType,
} from './engine/types';

const DEFAULT_SEED = 20261210;

const PLAYER_IDS: PlayerId[] = [
  'PLAYER_A',
  'PLAYER_B',
];

const ROUND_NUMBERS: RoundNumber[] = [1, 2];

const tileSymbols: Record<TileType, string> = {
  KING: '♚',
  QUEEN: '♛',
  BISHOP: '♝',
  KNIGHT: '♞',
  ROOK: '♜',
  PLAIN: '•',
  KEIZAR: '✦',
};

const winReasonLabels: Record<WinReason, string> = {
  KEIZAR_HELD:
    'Keizár held for three opponent moves.',
  OPPONENT_NO_LEGAL_MOVES:
    'The opponent has no legal moves.',
  KEIZAR_OWNER_NO_LEGAL_MOVES:
    'The Keizár owner has no legal moves.',
};

const matchWinReasonLabels: Record<
  MatchWinReason,
  string
> = {
  ROUND_WINS:
    'Both rounds won by the same player.',
  CAPTURE_COUNT:
    'Equal round wins. Total captures decide.',
  DRAW:
    'Equal round wins and total captures.',
};

function samePosition(
  first: Position | null,
  second: Position,
): boolean {
  return (
    first !== null &&
    first.row === second.row &&
    first.col === second.col
  );
}

function coordinate(position: Position): string {
  return (
    String.fromCharCode(97 + position.col) +
    String(8 - position.row)
  );
}

function colorName(color: PlayerColor): string {
  return color === 'WHITE' ? 'White' : 'Black';
}

function playerName(playerId: PlayerId): string {
  return playerId === 'PLAYER_A'
    ? 'Player A'
    : 'Player B';
}

function coloredPlayerName(
  match: MatchState,
  color: PlayerColor,
): string {
  return `${playerName(
    getPlayerId(match, color),
  )} (${colorName(color)})`;
}

function movementName(type: TileType): string {
  return type === 'PLAIN' ? 'PAWN' : type;
}

function countPieces(
  board: BoardCell[][],
  color: PlayerColor,
): number {
  return board.flat().filter(
    (cell) => cell.piece?.color === color,
  ).length;
}

function totalCaptures(
  match: MatchState,
  playerId: PlayerId,
): number {
  const completedCaptures =
    match.capturedPieces[playerId];

  // Completed rounds have already been aggregated.
  // Only add the current round while it is active.
  if (match.status !== 'PLAYING') {
    return completedCaptures;
  }

  const color = getPlayerColor(
    match,
    playerId,
  );

  return (
    completedCaptures +
    match.game.capturedPieces[color]
  );
}

interface BoardSquareProps {
  cell: BoardCell;
  selected: boolean;
  legalTarget: boolean;
  captureTarget: boolean;
  selectable: boolean;
  disabled: boolean;
  onClick: (position: Position) => void;
}

function BoardSquare({
  cell,
  selected,
  legalTarget,
  captureTarget,
  selectable,
  disabled,
  onClick,
}: BoardSquareProps) {
  const {
    position,
    squareColor,
    tile,
    piece,
  } = cell;

  const classes = [
    'square',
    `square-${squareColor.toLowerCase()}`,
    `tile-${tile.color.toLowerCase()}`,
    piece ? 'occupied' : '',
    selected ? 'selected' : '',
    legalTarget ? 'legal-target' : '',
    captureTarget ? 'capture-target' : '',
    selectable ? 'selectable' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const description = [
    coordinate(position),
    tile.type,
    `${tile.color} tile`,
    piece ? `${piece.color} piece` : 'Empty',
    captureTarget
      ? 'Legal capture'
      : legalTarget
        ? 'Legal move'
        : '',
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <button
      type="button"
      className={classes}
      title={description}
      aria-label={description}
      aria-pressed={selected}
      disabled={disabled}
      onClick={() => onClick(position)}
    >
      {piece ? (
        <span
          className={`piece ${piece.color.toLowerCase()}`}
        >
          <span className="piece-symbol">
            {tileSymbols[tile.type]}
          </span>
        </span>
      ) : (
        <span className="tile-symbol">
          {tileSymbols[tile.type]}
        </span>
      )}

      {legalTarget && !captureTarget && (
        <span className="move-marker" />
      )}

      {captureTarget && (
        <span className="capture-marker" />
      )}

      <span className="coordinate">
        {coordinate(position)}
      </span>
    </button>
  );
}

interface MatchProgressProps {
  match: MatchState;
}

function MatchProgress({
  match,
}: MatchProgressProps) {
  return (
    <section className="panel match-progress">
      <div className="panel-heading">
        <h2>Match progress</h2>

        <span className="muted">
          Round {match.roundNumber} of 2
        </span>
      </div>

      <div className="round-grid">
        {ROUND_NUMBERS.map((roundNumber) => {
          const result = match.roundResults.find(
            (round) =>
              round.roundNumber === roundNumber,
          );

          const active =
            match.status === 'PLAYING' &&
            match.roundNumber === roundNumber;

          return (
            <div
              key={roundNumber}
              className={[
                'round-card',
                result ? 'round-completed' : '',
                active ? 'round-active' : '',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              <div className="round-card-heading">
                <strong>
                  Round {roundNumber}
                </strong>

                <span className="round-state">
                  {result
                    ? 'COMPLETED'
                    : active
                      ? 'PLAYING'
                      : 'PENDING'}
                </span>
              </div>

              {result ? (
                <>
                  <strong className="green-text">
                    {playerName(result.winner)}
                    {' wins'}
                  </strong>

                  <p className="muted">
                    Captures: A{' '}
                    {result.capturedPieces.PLAYER_A}
                    {' · B '}
                    {result.capturedPieces.PLAYER_B}
                  </p>

                  <p className="muted">
                    {result.moveCount} moves
                  </p>
                </>
              ) : active ? (
                <p className="muted">
                  A: {colorName(
                    match.playerColors.PLAYER_A,
                  )}
                  {' · B: '}
                  {colorName(
                    match.playerColors.PLAYER_B,
                  )}
                </p>
              ) : (
                <p className="muted">
                  Colors will be swapped.
                </p>
              )}
            </div>
          );
        })}
      </div>

      <div className="match-score-strip">
        <span>Player A</span>

        <strong>
          {match.roundWins.PLAYER_A}
          {' : '}
          {match.roundWins.PLAYER_B}
        </strong>

        <span>Player B</span>
      </div>
    </section>
  );
}

interface PlayerPanelProps {
  playerId: PlayerId;
  match: MatchState;
}

function PlayerPanel({
  playerId,
  match,
}: PlayerPanelProps) {
  const game = match.game;

  const color = getPlayerColor(
    match,
    playerId,
  );

  const active =
    match.status === 'PLAYING' &&
    game.currentPlayer === color;

  const roundWinner =
    game.status === 'FINISHED' &&
    game.winner === color;

  const matchWinner =
    match.status === 'FINISHED' &&
    match.result?.winner === playerId;

  return (
    <div
      className={[
        'player-card',
        active ? 'active-player' : '',
        roundWinner || matchWinner
          ? 'winning-player'
          : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className="player-heading">
        <span
          className={`player-dot ${color.toLowerCase()}`}
        />

        <div className="player-identity">
          <strong>
            {playerName(playerId)}
          </strong>

          <small>{colorName(color)}</small>
        </div>

        {active && (
          <span className="turn-badge">
            TURN
          </span>
        )}

        {!active && matchWinner && (
          <span className="winner-badge">
            MATCH WINNER
          </span>
        )}

        {!active &&
          !matchWinner &&
          roundWinner && (
            <span className="winner-badge">
              ROUND WINNER
            </span>
          )}
      </div>

      <div className="player-stat">
        <span>Remaining pieces</span>

        <strong>
          {countPieces(game.board, color)} / 16
        </strong>
      </div>

      <div className="player-stat">
        <span>Round captures</span>

        <strong>
          {game.capturedPieces[color]}
        </strong>
      </div>

      <div className="player-match-stats">
        <div className="player-stat">
          <span>Round wins</span>

          <strong>
            {match.roundWins[playerId]} / 2
          </strong>
        </div>

        <div className="player-stat">
          <span>Total captures</span>

          <strong>
            {totalCaptures(match, playerId)}
          </strong>
        </div>
      </div>
    </div>
  );
}

interface KeizarPanelProps {
  match: MatchState;
}

function KeizarPanel({
  match,
}: KeizarPanelProps) {
  const game = match.game;

  return (
    <section className="panel">
      <h2>Keizár control</h2>

      <div className="keizar-heading">
        <div className="keizar-icon">
          ✦
        </div>

        <div>
          <strong>Keizár · d5</strong>

          <p className="muted">
            {game.keizarOwner
              ? `${coloredPlayerName(
                  match,
                  game.keizarOwner,
                )} controls Keizár`
              : 'Unoccupied'}
          </p>
        </div>
      </div>

      <div
        className="keizar-counter"
        aria-label={`${game.keizarCounter} of 3 opponent moves`}
      >
        {[1, 2, 3].map((number) => (
          <span
            key={number}
            className={[
              'counter-token',
              game.keizarCounter >= number
                ? 'completed'
                : '',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            {number}
          </span>
        ))}

        <strong>
          {game.keizarCounter} / 3
        </strong>
      </div>

      <p className="muted">
        Survive three opponent moves while
        controlling the Keizár tile.
      </p>
    </section>
  );
}

interface MatchResultPanelProps {
  match: MatchState;
  onNextRound: () => void;
  onRestart: () => void;
}

function MatchResultPanel({
  match,
  onNextRound,
  onRestart,
}: MatchResultPanelProps) {
  if (match.status === 'PLAYING') {
    return null;
  }

  if (match.status === 'BETWEEN_ROUNDS') {
    const result = match.roundResults[0];

    if (!result) {
      return null;
    }

    return (
      <section
        className="panel round-transition"
        aria-label="First round result"
      >
        <p className="eyebrow">
          ROUND 1 COMPLETED
        </p>

        <h2>
          {playerName(result.winner)}
          {' wins round 1!'}
        </h2>

        <p className="muted">
          {winReasonLabels[result.winReason]}
        </p>

        <div className="result-score-grid">
          {PLAYER_IDS.map((playerId) => (
            <div
              className="result-score-card"
              key={playerId}
            >
              <strong>
                {playerName(playerId)}
              </strong>

              <span className="result-score-value">
                {result.capturedPieces[playerId]}
              </span>

              <small>Captured pieces</small>
            </div>
          ))}
        </div>

        <div className="color-swap">
          <strong>
            Round 2 color assignment
          </strong>

          {PLAYER_IDS.map((playerId) => {
            const oldColor =
              match.playerColors[playerId];

            const newColor =
              oldColor === 'WHITE'
                ? 'BLACK'
                : 'WHITE';

            return (
              <div
                className="color-swap-row"
                key={playerId}
              >
                <span>
                  {playerName(playerId)}
                </span>

                <span className="color-swap-values">
                  <i
                    className={`player-dot small ${oldColor.toLowerCase()}`}
                  />

                  {colorName(oldColor)}

                  <span>→</span>

                  <i
                    className={`player-dot small ${newColor.toLowerCase()}`}
                  />

                  {colorName(newColor)}
                </span>
              </div>
            );
          })}
        </div>

        <p className="muted">
          The original board layout will be
          restored. Both players start with
          16 pieces. White moves first.
        </p>

        <button
          type="button"
          className="next-round-button"
          onClick={onNextRound}
        >
          Start round 2 →
        </button>
      </section>
    );
  }

  const result = match.result;

  if (!result) {
    return null;
  }

  const draw = result.winner === null;

  return (
    <section
      className={[
        'panel',
        'match-result',
        draw ? 'match-draw' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      aria-label="Final match result"
    >
      <p className="eyebrow">
        MATCH COMPLETED
      </p>

      <div className="match-result-icon">
        {draw ? '=' : '★'}
      </div>

      <h2 className="match-result-title">
        {result.winner
          ? `${playerName(result.winner)} wins the match!`
          : 'Match drawn!'}
      </h2>

      <p className="muted">
        {matchWinReasonLabels[result.winReason]}
      </p>

      <div className="result-score-grid">
        {PLAYER_IDS.map((playerId) => (
          <div
            className={[
              'result-score-card',
              result.winner === playerId
                ? 'result-winner'
                : '',
            ]
              .filter(Boolean)
              .join(' ')}
            key={playerId}
          >
            <strong>
              {playerName(playerId)}
            </strong>

            <span className="result-score-value">
              {result.roundWins[playerId]}
            </span>

            <small>Round wins</small>

            <span className="result-capture-value">
              {result.capturedPieces[playerId]}
            </span>

            <small>Total captures</small>
          </div>
        ))}
      </div>

      <button
        type="button"
        className="next-round-button"
        onClick={onRestart}
      >
        Play again
      </button>
    </section>
  );
}

interface MoveHistoryProps {
  match: MatchState;
  historyRound: RoundNumber;
  onRoundChange: (round: RoundNumber) => void;
}

function MoveHistory({
  match,
  historyRound,
  onRoundChange,
}: MoveHistoryProps) {
  const completedRound =
    match.roundResults.find(
      (round) =>
        round.roundNumber === historyRound,
    );

  const historyGame: GameState =
    completedRound?.finalGame ?? match.game;

  const historyColors =
    completedRound?.playerColors ??
    match.playerColors;

  return (
    <section className="panel">
      <div className="panel-heading">
        <h2>Move history</h2>

        <span className="muted">
          {historyGame.moveNumber}
        </span>
      </div>

      <div className="history-round-tabs">
        {ROUND_NUMBERS.map((roundNumber) => (
          <button
            type="button"
            key={roundNumber}
            disabled={
              roundNumber > match.roundNumber
            }
            aria-pressed={
              historyRound === roundNumber
            }
            className={[
              'history-round-tab',
              historyRound === roundNumber
                ? 'history-round-active'
                : '',
            ]
              .filter(Boolean)
              .join(' ')}
            onClick={() =>
              onRoundChange(roundNumber)
            }
          >
            Round {roundNumber}
          </button>
        ))}
      </div>

      <p className="muted">
        A: {colorName(historyColors.PLAYER_A)}
        {' · B: '}
        {colorName(historyColors.PLAYER_B)}
      </p>

      {historyGame.history.length === 0 ? (
        <p className="muted">
          No moves yet.
        </p>
      ) : (
        <div className="move-history">
          {[...historyGame.history]
            .reverse()
            .map((move) => {
              const playerId: PlayerId =
                historyColors.PLAYER_A ===
                move.player
                  ? 'PLAYER_A'
                  : 'PLAYER_B';

              return (
                <div
                  className="history-entry"
                  key={move.moveNumber}
                >
                  <span className="history-number">
                    {move.moveNumber}.
                  </span>

                  <span
                    className={`player-dot small ${move.player.toLowerCase()}`}
                  />

                  <span
                    className="history-player"
                    title={playerName(playerId)}
                  >
                    {playerId === 'PLAYER_A'
                      ? 'A'
                      : 'B'}
                  </span>

                  <span
                    className="history-symbol"
                    title={movementName(
                      move.sourceTile,
                    )}
                  >
                    {tileSymbols[move.sourceTile]}
                  </span>

                  <strong
                    className={
                      move.capturedPiece
                        ? 'red-text'
                        : ''
                    }
                  >
                    {coordinate(move.from)}
                    {' '}
                    {move.capturedPiece
                      ? '×'
                      : '→'}
                    {' '}
                    {coordinate(move.to)}
                  </strong>

                  {move.destinationTile ===
                    'KEIZAR' && (
                      <span
                        className="history-keizar"
                        title="Keizár occupied"
                      >
                        ✦
                      </span>
                    )}
                </div>
              );
            })}
        </div>
      )}
    </section>
  );
}

function App() {
  const [match, setMatch] =
    useState<MatchState>(
      () => createMatch(DEFAULT_SEED),
    );

  const [seedInput, setSeedInput] =
    useState(String(DEFAULT_SEED));

  const [selectedPosition, setSelectedPosition] =
    useState<Position | null>(null);

  const [errorMessage, setErrorMessage] =
    useState<string | null>(null);

  const [historyRound, setHistoryRound] =
    useState<RoundNumber>(1);

  const game = match.game;

  const roundFinished =
    match.status !== 'PLAYING';

  const matchFinished =
    match.status === 'FINISHED';

  const selectedCell = selectedPosition
    ? game.board[selectedPosition.row][
        selectedPosition.col
      ]
    : null;

  const legalMoves = useMemo(
    () =>
      selectedPosition
        ? getMatchLegalMoves(
            match,
            selectedPosition,
          )
        : [],
    [match, selectedPosition],
  );

  const captureCount = legalMoves.filter(
    (position) =>
      game.board[position.row][position.col]
        .piece !== null,
  ).length;

  function startMatch(seed: number) {
    setMatch(createMatch(seed));
    setSeedInput(String(seed));
    setSelectedPosition(null);
    setErrorMessage(null);
    setHistoryRound(1);
  }

  function generate() {
    const seed = Number(seedInput);

    if (
      seedInput.trim() === '' ||
      !Number.isSafeInteger(seed) ||
      seed < 0 ||
      seed > 0xffffffff
    ) {
      setErrorMessage(
        'Enter an integer seed between 0 and 4294967295.',
      );

      return;
    }

    startMatch(seed);
  }

  function randomize() {
    const values = new Uint32Array(1);

    window.crypto.getRandomValues(values);

    startMatch(values[0]);
  }

  function restart() {
    startMatch(match.seed);
  }

  function clearSelection() {
    setSelectedPosition(null);
    setErrorMessage(null);
  }

  function handleNextRound() {
    const result = startNextRound(match);

    if (!result.success) {
      setErrorMessage(
        `Round rejected: ${result.error}`,
      );

      return;
    }

    setMatch(result.state);
    setSelectedPosition(null);
    setErrorMessage(null);
    setHistoryRound(2);
  }

  function handleSquareClick(
    position: Position,
  ) {
    if (roundFinished) {
      return;
    }

    setErrorMessage(null);

    // Execute legal moves before selection.
    // This also handles captures.
    if (
      selectedPosition &&
      legalMoves.some((target) =>
        samePosition(target, position),
      )
    ) {
      const result = applyMatchMove(
        match,
        selectedPosition,
        position,
      );

      if (result.success) {
        setMatch(result.state);
        setSelectedPosition(null);
      } else {
        setErrorMessage(
          `Move rejected: ${result.error}`,
        );
      }

      return;
    }

    if (
      samePosition(selectedPosition, position)
    ) {
      clearSelection();
      return;
    }

    const cell =
      game.board[position.row][position.col];

    if (
      cell.piece?.color === game.currentPlayer
    ) {
      setSelectedPosition(position);
      return;
    }

    clearSelection();
  }

  return (
    <main className="app">
      <header className="app-header">
        <div>
          <p className="eyebrow">
            PROTOTYPE 0.5
          </p>

          <h1>
            Keizár <span>Digital</span>
          </h1>

          <p className="subtitle">
            Local two-player match
          </p>
        </div>

        <div className="seed-controls">
          <label htmlFor="seed">
            Board seed
          </label>

          <div className="seed-actions">
            <input
              id="seed"
              type="text"
              inputMode="numeric"
              value={seedInput}
              onChange={(event) =>
                setSeedInput(event.target.value)
              }
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  generate();
                }
              }}
            />

            <button
              type="button"
              onClick={generate}
            >
              Generate
            </button>

            <button
              type="button"
              onClick={randomize}
            >
              Random
            </button>

            <button
              type="button"
              className="secondary-button"
              onClick={restart}
            >
              Restart match
            </button>
          </div>
        </div>
      </header>

      {errorMessage && (
        <div
          className="error-message"
          role="alert"
        >
          {errorMessage}
        </div>
      )}

      <MatchProgress match={match} />

      <div className="game-layout">
        <section className="board-panel">
          <div
            className={[
              'game-status',
              roundFinished ? 'finished' : '',
            ]
              .filter(Boolean)
              .join(' ')}
            role="status"
          >
            {roundFinished && game.winner ? (
              <>
                <span className="victory-icon">
                  ★
                </span>

                <div>
                  <strong>
                    {coloredPlayerName(
                      match,
                      game.winner,
                    )}
                    {' wins round '}
                    {match.roundNumber}!
                  </strong>

                  <p>
                    {game.winReason
                      ? winReasonLabels[game.winReason]
                      : 'Round finished.'}
                  </p>
                </div>
              </>
            ) : (
              <>
                <span
                  className={`player-dot ${game.currentPlayer.toLowerCase()}`}
                />

                <div>
                  <strong>
                    {coloredPlayerName(
                      match,
                      game.currentPlayer,
                    )}
                    {' to move'}
                  </strong>

                  <p>
                    Round {match.roundNumber}
                    {' · Move '}
                    {game.moveNumber + 1}
                  </p>
                </div>
              </>
            )}
          </div>

          <MatchResultPanel
            match={match}
            onNextRound={handleNextRound}
            onRestart={restart}
          />

          <div className="board-frame">
            <div
              className={[
                'board',
                roundFinished
                  ? 'board-finished'
                  : '',
              ]
                .filter(Boolean)
                .join(' ')}
              role="group"
              aria-label="Keizár game board"
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  clearSelection();
                }
              }}
            >
              {game.board.flat().map((cell) => {
                const legalTarget =
                  legalMoves.some((position) =>
                    samePosition(
                      position,
                      cell.position,
                    ),
                  );

                return (
                  <BoardSquare
                    key={cell.tile.id}
                    cell={cell}
                    selected={samePosition(
                      selectedPosition,
                      cell.position,
                    )}
                    legalTarget={legalTarget}
                    captureTarget={
                      legalTarget &&
                      cell.piece !== null
                    }
                    selectable={
                      !roundFinished &&
                      cell.piece?.color ===
                        game.currentPlayer
                    }
                    disabled={roundFinished}
                    onClick={handleSquareClick}
                  />
                );
              })}
            </div>
          </div>

          <div className="board-legend">
            <span>
              <i className="legend-selected" />
              Selected
            </span>

            <span>
              <i className="legend-move" />
              Legal move
            </span>

            <span>
              <i className="legend-capture" />
              Capture
            </span>
          </div>

          <section className="panel tile-legend">
            <h2>Movement symbols</h2>

            <div className="symbol-list">
              {(
                Object.keys(tileSymbols) as TileType[]
              ).map((type) => (
                <div
                  className="symbol-item"
                  key={type}
                >
                  <span>{tileSymbols[type]}</span>

                  <small>
                    {movementName(type)}
                  </small>
                </div>
              ))}
            </div>
          </section>
        </section>

        <aside className="sidebar">
          <section className="panel">
            <h2>Players</h2>

            <div className="players">
              {PLAYER_IDS.map((playerId) => (
                <PlayerPanel
                  key={playerId}
                  playerId={playerId}
                  match={match}
                />
              ))}
            </div>
          </section>

          <KeizarPanel match={match} />

          <section className="panel">
            <h2>Selected piece</h2>

            {selectedCell?.piece &&
            selectedPosition ? (
              <>
                <div className="detail-row">
                  <span>Position</span>

                  <strong>
                    {coordinate(selectedPosition)}
                  </strong>
                </div>

                <div className="detail-row">
                  <span>Player</span>

                  <strong>
                    {coloredPlayerName(
                      match,
                      selectedCell.piece.color,
                    )}
                  </strong>
                </div>

                <div className="detail-row">
                  <span>Tile color</span>

                  <strong>
                    {selectedCell.tile.color}
                  </strong>
                </div>

                <div className="detail-row">
                  <span>Movement</span>

                  <strong>
                    {movementName(
                      selectedCell.tile.type,
                    )}
                  </strong>
                </div>

                <div className="detail-row">
                  <span>Legal moves</span>

                  <strong className="green-text">
                    {legalMoves.length}
                  </strong>
                </div>

                <div className="detail-row">
                  <span>Possible captures</span>

                  <strong className="red-text">
                    {captureCount}
                  </strong>
                </div>

                <div className="move-chips">
                  {legalMoves.map((position) => {
                    const capture =
                      game.board[position.row][
                        position.col
                      ].piece !== null;

                    return (
                      <span
                        key={coordinate(position)}
                        className={[
                          'move-chip',
                          capture
                            ? 'capture-chip'
                            : '',
                        ]
                          .filter(Boolean)
                          .join(' ')}
                      >
                        {coordinate(position)}
                      </span>
                    );
                  })}
                </div>

                {legalMoves.length === 0 && (
                  <p className="muted">
                    This piece has no legal moves.
                  </p>
                )}

                <button
                  type="button"
                  className="secondary-button clear-button"
                  onClick={clearSelection}
                >
                  Clear selection
                </button>
              </>
            ) : (
              <p className="muted">
                {matchFinished
                  ? 'The match has finished.'
                  : roundFinished
                    ? 'The round has finished.'
                    : `Select a ${colorName(
                        game.currentPlayer,
                      ).toLowerCase()} piece.`}
              </p>
            )}
          </section>

          <MoveHistory
            match={match}
            historyRound={historyRound}
            onRoundChange={setHistoryRound}
          />

          <section className="panel">
            <h2>Match information</h2>

            <div className="detail-row">
              <span>Seed</span>
              <strong>{match.seed}</strong>
            </div>

            <div className="detail-row">
              <span>Current round</span>

              <strong>
                {match.roundNumber} / 2
              </strong>
            </div>

            <div className="detail-row">
              <span>Completed moves</span>

              <strong>
                {game.moveNumber}
              </strong>
            </div>

            <div className="detail-row">
              <span>Status</span>

              <strong>
                {matchFinished
                  ? 'Finished'
                  : roundFinished
                    ? 'Between rounds'
                    : 'Playing'}
              </strong>
            </div>

            <button
              type="button"
              className="restart-button"
              onClick={restart}
            >
              Restart current match
            </button>
          </section>
        </aside>
      </div>

      <footer className="app-footer">
        Keizár Digital · Local match prototype · v0.5
      </footer>
    </main>
  );
}

export default App;
