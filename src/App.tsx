
import { useMemo, useState } from 'react';
import { generateInitialPosition } from './engine/board-generator';
import { getLegalMoves } from './engine/movement';

import type {
  BoardCell,
  Position,
  TileType,
} from './engine/types';

const tileSymbols: Record<TileType, string> = {
  KING: 'K',
  QUEEN: 'Q',
  BISHOP: 'B',
  KNIGHT: 'N',
  ROOK: 'R',
  PLAIN: '·',
  KEIZAR: '✦',
};

function algebraic(row: number, col: number): string {
  return `${String.fromCharCode(97 + col)}${8 - row}`;
}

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

interface BoardSquareProps {
  cell: BoardCell;
  selected: boolean;
  legalTarget: boolean;
  captureTarget: boolean;
  onClick: (position: Position) => void;
}

function BoardSquare({
  cell,
  selected,
  legalTarget,
  captureTarget,
  onClick,
}: BoardSquareProps) {
  const { position, tile, piece, squareColor } = cell;
  const { row, col } = position;

  const classes = [
    'square',
    `square-${squareColor.toLowerCase()}`,
    `tile-${tile.color.toLowerCase()}`,
    piece ? 'occupied' : '',
    selected ? 'selected' : '',
    legalTarget && !captureTarget ? 'legal-target' : '',
    captureTarget ? 'capture-target' : '',
  ].filter(Boolean).join(' ');

  const description = [
    algebraic(row, col),
    tile.type,
    tile.color,
    piece ? `${piece.color} piece` : 'Empty',
    selected ? 'Selected' : '',
    captureTarget
      ? 'Capture available'
      : legalTarget
        ? 'Legal destination'
        : '',
  ].filter(Boolean).join(' · ');

  return (
    <button
      type="button"
      className={classes}
      title={description}
      aria-label={description}
      aria-pressed={selected}
      onClick={() => onClick(position)}
    >
      {!piece && (
        <span className="tile-symbol">
          {tileSymbols[tile.type]}
        </span>
      )}

      {piece && (
        <span className={`piece ${piece.color.toLowerCase()}`}>
          <span className="piece-symbol">
            {tileSymbols[tile.type]}
          </span>
        </span>
      )}

      {legalTarget && !captureTarget && (
        <span className="move-marker" />
      )}

      {captureTarget && (
        <span className="capture-marker" />
      )}

      <span className="coordinate">
        {algebraic(row, col)}
      </span>
    </button>
  );
}

export default function App() {
  const [seed, setSeed] = useState(20261210);
  const [seedInput, setSeedInput] = useState('20261210');

  const [selectedPosition, setSelectedPosition] =
    useState<Position | null>(null);

  const position = useMemo(
    () => generateInitialPosition(seed),
    [seed],
  );

  const selectedCell = selectedPosition
    ? position.board[selectedPosition.row][selectedPosition.col]
    : null;

  const legalMoves = useMemo(
    () => selectedPosition
      ? getLegalMoves(position.board, selectedPosition)
      : [],
    [position, selectedPosition],
  );

  const captureCount = legalMoves.filter(
    (move) => position.board[move.row][move.col].piece !== null,
  ).length;

  function generate() {
    const parsed = Number.parseInt(seedInput, 10);

    if (Number.isFinite(parsed)) {
      setSelectedPosition(null);
      setSeed(parsed >>> 0);
    }
  }

  function randomize() {
    const nextSeed = Math.floor(Math.random() * 0xffffffff);

    setSelectedPosition(null);
    setSeedInput(String(nextSeed));
    setSeed(nextSeed);
  }

  function handleSquareClick(clickedPosition: Position) {
    const cell =
      position.board[clickedPosition.row][clickedPosition.col];

    // Clicking the selected piece deselects it.
    if (samePosition(selectedPosition, clickedPosition)) {
      setSelectedPosition(null);
      return;
    }

    // Preview mode: either player's pieces can be selected.
    if (cell.piece) {
      setSelectedPosition(clickedPosition);
      return;
    }

    // Clicking an empty square clears the selection.
    setSelectedPosition(null);
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">
            DIGITAL BOARD GAME · PROTOTYPE 0.2
          </p>
          <h1>Keizár <span>Digital</span></h1>
        </div>

        <div className="status-pill">
          <span /> Movement preview
        </div>
      </header>

      <section className="intro">
        <div>
          <h2>Mozgásmotor</h2>
          <p>
            Válassz ki egy bábut a szabályos lépések
            és ütési lehetőségek megjelenítéséhez.
          </p>
        </div>

        <div className="seed-controls">
          <label htmlFor="seed">Seed</label>

          <input
            id="seed"
            value={seedInput}
            onChange={(event) => setSeedInput(event.target.value)}
            inputMode="numeric"
          />

          <button onClick={generate}>
            Generálás
          </button>

          <button className="secondary" onClick={randomize}>
            Új véletlen
          </button>
        </div>
      </section>

      <section className="game-layout">
        <div className="board-frame">
          <div className="board-label black-label">
            BLACK · 16 pieces
          </div>

          <div
            className="board"
            role="group"
            aria-label="Keizár 8 by 8 board"
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                setSelectedPosition(null);
              }
            }}
          >
            {position.board.flat().map((cell) => {
              const selected = samePosition(
                selectedPosition,
                cell.position,
              );

              const legalTarget = legalMoves.some(
                (move) => samePosition(move, cell.position),
              );

              const captureTarget =
                legalTarget &&
                cell.piece !== null &&
                cell.piece.color !== selectedCell?.piece?.color;

              return (
                <BoardSquare
                  key={`${cell.position.row}-${cell.position.col}`}
                  cell={cell}
                  selected={selected}
                  legalTarget={legalTarget}
                  captureTarget={captureTarget}
                  onClick={handleSquareClick}
                />
              );
            })}
          </div>

          <div className="board-label white-label">
            WHITE · 16 pieces · starts
          </div>

          <div className="board-legend">
            <span>
              <i className="indicator selected-indicator" />
              Kiválasztott
            </span>

            <span>
              <i className="indicator legal-indicator" />
              Szabályos lépés
            </span>

            <span>
              <i className="indicator capture-indicator" />
              Ütés
            </span>
          </div>
        </div>

        <aside className="side-panel">
          <h3>Játékállás adatai</h3>

          <dl>
            <div>
              <dt>Seed</dt>
              <dd>{position.seed}</dd>
            </div>
            <div>
              <dt>Mezők</dt>
              <dd>64</dd>
            </div>
            <div>
              <dt>Fekete bábuk</dt>
              <dd>16</dd>
            </div>
            <div>
              <dt>Fehér bábuk</dt>
              <dd>16</dd>
            </div>
            <div>
              <dt>Keizár mező</dt>
              <dd>d5</dd>
            </div>
            <div>
              <dt>Kezdő játékos</dt>
              <dd>Fehér</dd>
            </div>
          </dl>

          <h3 className="legend-title">
            Kiválasztott bábu
          </h3>

          <div className="selection-panel" aria-live="polite">
            {selectedCell?.piece ? (
              <>
                <dl>
                  <div>
                    <dt>Mező</dt>
                    <dd>
                      {algebraic(
                        selectedCell.position.row,
                        selectedCell.position.col,
                      )}
                    </dd>
                  </div>

                  <div>
                    <dt>Bábu színe</dt>
                    <dd>
                      {selectedCell.piece.color === 'WHITE'
                        ? 'Fehér'
                        : 'Fekete'}
                    </dd>
                  </div>

                  <div>
                    <dt>Lapka színe</dt>
                    <dd>{selectedCell.tile.color}</dd>
                  </div>

                  <div>
                    <dt>Mozgástípus</dt>
                    <dd>
                      {selectedCell.tile.type === 'PLAIN'
                        ? 'PAWN'
                        : selectedCell.tile.type}
                    </dd>
                  </div>

                  <div>
                    <dt>Szabályos célmezők</dt>
                    <dd className="legal-count">
                      {legalMoves.length}
                    </dd>
                  </div>

                  <div>
                    <dt>Ütési lehetőségek</dt>
                    <dd className="capture-count">
                      {captureCount}
                    </dd>
                  </div>
                </dl>

                <div className="move-list">
                  {legalMoves.length > 0 ? (
                    legalMoves.map((move) => {
                      const target =
                        position.board[move.row][move.col];

                      return (
                        <span
                          key={`${move.row}-${move.col}`}
                          className={
                            target.piece
                              ? 'move-chip capture'
                              : 'move-chip'
                          }
                        >
                          {algebraic(move.row, move.col)}
                        </span>
                      );
                    })
                  ) : (
                    <p className="selection-hint">
                      A bábu nem tud szabályosan lépni.
                    </p>
                  )}
                </div>

                <button
                  className="secondary clear-selection"
                  onClick={() => setSelectedPosition(null)}
                >
                  Kiválasztás törlése
                </button>
              </>
            ) : (
              <p className="selection-hint">
                Kattints egy fehér vagy fekete bábura.
              </p>
            )}
          </div>

          <h3 className="legend-title">Mezőlapkák</h3>

          <div className="legend-grid">
            {([
              'KING',
              'QUEEN',
              'BISHOP',
              'KNIGHT',
              'ROOK',
              'PLAIN',
              'KEIZAR',
            ] as TileType[]).map((type) => (
              <div className="legend-item" key={type}>
                <span
                  className={`legend-symbol ${type.toLowerCase()}`}
                >
                  {tileSymbols[type]}
                </span>

                <span>
                  {type === 'KEIZAR'
                    ? 'Keizár'
                    : type === 'PLAIN'
                      ? 'Plain / Pawn'
                      : type}
                </span>
              </div>
            ))}
          </div>

          <p className="note">
            A lapka színe és a rajta álló bábu színe
            egymástól független tulajdonság.
            Jelenleg mindkét játékos bábui kiválaszthatók.
            A lépések végrehajtása még nem aktív.
          </p>
        </aside>
      </section>

      <footer>
        Keizár Digital · Development prototype ·
        Nem hivatalos kiadói alkalmazás
      </footer>
    </main>
  );
}
