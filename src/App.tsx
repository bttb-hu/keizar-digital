
import { useMemo, useState } from 'react';

import {
  applyMove,
  createGame,
  getGameLegalMoves,
} from './engine/game-state';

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

function playerName(color: PlayerColor): string {
  return color === 'WHITE' ? 'White' : 'Black';
}

function movementName(type: TileType): string {
  if (type === 'PLAIN') {
    return 'PAWN';
  }

  return type;
}

function countPieces(
  board: BoardCell[][],
  color: PlayerColor,
): number {
  return board.flat().filter(
    (cell) => cell.piece?.color === color,
  ).length;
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

interface PlayerPanelProps {
  color: PlayerColor;
  game: GameState;
}

function PlayerPanel({
  color,
  game,
}: PlayerPanelProps) {
  const active =
    game.status === 'PLAYING' &&
    game.currentPlayer === color;

  const winner = game.winner === color;

  return (
    <div
      className={[
        'player-card',
        active ? 'active-player' : '',
        winner ? 'winning-player' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className="player-heading">
        <span
          className={`player-dot ${color.toLowerCase()}`}
        />

        <strong>{playerName(color)}</strong>

        {active && (
          <span className="turn-badge">
            TURN
          </span>
        )}

        {winner && (
          <span className="winner-badge">
            WINNER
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
        <span>Captured pieces</span>

        <strong>
          {game.capturedPieces[color]}
        </strong>
      </div>
    </div>
  );
}

interface KeizarPanelProps {
  game: GameState;
}

function KeizarPanel({
  game,
}: KeizarPanelProps) {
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
              ? `${playerName(game.keizarOwner)} controls Keizár`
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

function App() {
  const [game, setGame] = useState<GameState>(
    () => createGame(DEFAULT_SEED),
  );

  const [seedInput, setSeedInput] = useState(
    String(DEFAULT_SEED),
  );

  const [selectedPosition, setSelectedPosition] =
    useState<Position | null>(null);

  const [errorMessage, setErrorMessage] =
    useState<string | null>(null);

  const finished = game.status === 'FINISHED';

  const selectedCell = selectedPosition
    ? game.board[selectedPosition.row][
        selectedPosition.col
      ]
    : null;

  const legalMoves = useMemo(
    () =>
      selectedPosition
        ? getGameLegalMoves(
            game,
            selectedPosition,
          )
        : [],
    [game, selectedPosition],
  );

  const captureCount = legalMoves.filter(
    (position) =>
      game.board[position.row][position.col]
        .piece !== null,
  ).length;

  function startGame(seed: number) {
    setGame(createGame(seed));
    setSeedInput(String(seed));
    setSelectedPosition(null);
    setErrorMessage(null);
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

    startGame(seed);
  }

  function randomize() {
    const values = new Uint32Array(1);

    window.crypto.getRandomValues(values);

    startGame(values[0]);
  }

  function restart() {
    startGame(game.seed);
  }

  function clearSelection() {
    setSelectedPosition(null);
    setErrorMessage(null);
  }

  function handleSquareClick(
    position: Position,
  ) {
    if (finished) {
      return;
    }

    setErrorMessage(null);

    // Execute a move before handling selection.
    // This also handles captures.
    if (
      selectedPosition &&
      legalMoves.some((target) =>
        samePosition(target, position),
      )
    ) {
      const result = applyMove(
        game,
        selectedPosition,
        position,
      );

      if (result.success) {
        setGame(result.state);
        setSelectedPosition(null);
      } else {
        setErrorMessage(
          `Move rejected: ${result.error}`,
        );
      }

      return;
    }

    // Clicking the selected piece again
    // clears the selection.
    if (
      samePosition(selectedPosition, position)
    ) {
      clearSelection();
      return;
    }

    const cell =
      game.board[position.row][position.col];

    // Only the current player's pieces
    // can be selected.
    if (
      cell.piece?.color === game.currentPlayer
    ) {
      setSelectedPosition(position);
      return;
    }

    // Clicking another square clears selection.
    clearSelection();
  }

  return (
    <main className="app">
      <header className="app-header">
        <div>
          <p className="eyebrow">
            PROTOTYPE 0.4
          </p>

          <h1>
            Keizár <span>Digital</span>
          </h1>

          <p className="subtitle">
            Local two-player game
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
              Restart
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

      <div className="game-layout">
        <section className="board-panel">
          <div
            className={[
              'game-status',
              finished ? 'finished' : '',
            ]
              .filter(Boolean)
              .join(' ')}
            role="status"
          >
            {finished && game.winner ? (
              <>
                <span className="victory-icon">
                  ★
                </span>

                <div>
                  <strong>
                    {playerName(game.winner)} wins!
                  </strong>

                  <p>
                    {game.winReason
                      ? winReasonLabels[game.winReason]
                      : 'Game finished.'}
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
                    {playerName(game.currentPlayer)}
                    {' to move'}
                  </strong>

                  <p>
                    Move {game.moveNumber + 1}
                  </p>
                </div>
              </>
            )}
          </div>

          <div className="board-frame">
            <div
              className={[
                'board',
                finished ? 'board-finished' : '',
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
                      !finished &&
                      cell.piece?.color ===
                        game.currentPlayer
                    }
                    disabled={finished}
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
              <PlayerPanel
                color="WHITE"
                game={game}
              />

              <PlayerPanel
                color="BLACK"
                game={game}
              />
            </div>
          </section>

          <KeizarPanel game={game} />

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
                    {playerName(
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
                {finished
                  ? 'The game has finished.'
                  : `Select a ${playerName(
                      game.currentPlayer,
                    ).toLowerCase()} piece.`}
              </p>
            )}
          </section>

          <section className="panel">
            <div className="panel-heading">
              <h2>Move history</h2>

              <span className="muted">
                {game.moveNumber}
              </span>
            </div>

            {game.history.length === 0 ? (
              <p className="muted">
                No moves yet.
              </p>
            ) : (
              <div className="move-history">
                {[...game.history]
                  .reverse()
                  .map((move) => (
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
                          title="Keizár captured"
                        >
                          ✦
                        </span>
                      )}
                    </div>
                  ))}
              </div>
            )}
          </section>

          <section className="panel">
            <h2>Game information</h2>

            <div className="detail-row">
              <span>Seed</span>
              <strong>{game.seed}</strong>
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
                {finished
                  ? 'Finished'
                  : 'Playing'}
              </strong>
            </div>

            <button
              type="button"
              className="restart-button"
              onClick={restart}
            >
              Restart current game
            </button>
          </section>
        </aside>
      </div>

      <footer className="app-footer">
        Keizár Digital · Local game prototype · v0.4
      </footer>
    </main>
  );
}

export default App;
