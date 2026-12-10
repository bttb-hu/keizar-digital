import { useMemo, useState } from 'react';
import { generateInitialPosition } from './engine/board-generator';
import type { BoardCell, TileType } from './engine/types';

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

function BoardSquare({ cell }: { cell: BoardCell }) {
  const { position, tile, piece, squareColor } = cell;
  const { row, col } = position;
  const tileClass = tile.color === 'SPECIAL' ? 'special' : tile.color.toLowerCase();
  const pieceClass = piece?.color.toLowerCase();

  return (
    <div
      className={`square ${squareColor.toLowerCase()} ${tileClass}`}
      title={`${algebraic(row, col)} · ${tile.type} · ${tile.color}`}
    >
      <span className="tile-symbol">{tileSymbols[tile.type]}</span>
      {piece && <span className={`piece ${pieceClass}`} aria-label={`${piece.color} piece`} />}
      <span className="coordinate">{algebraic(row, col)}</span>
    </div>
  );
}

export default function App() {
  const [seed, setSeed] = useState(20261210);
  const [seedInput, setSeedInput] = useState('20261210');
  const position = useMemo(() => generateInitialPosition(seed), [seed]);

  function generate() {
    const parsed = Number.parseInt(seedInput, 10);
    if (Number.isFinite(parsed)) setSeed(parsed >>> 0);
  }

  function randomize() {
    const nextSeed = Math.floor(Math.random() * 0xffffffff);
    setSeedInput(String(nextSeed));
    setSeed(nextSeed);
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">DIGITAL BOARD GAME · PROTOTYPE 0.1</p>
          <h1>Keizár <span>Digital</span></h1>
        </div>
        <div className="status-pill"><span /> Setup generator</div>
      </header>

      <section className="intro">
        <div>
          <h2>Kezdőállás-generátor</h2>
          <p>A 2025-ös szabálykönyv setup-lépései alapján készített első technikai prototípus.</p>
        </div>
        <div className="seed-controls">
          <label htmlFor="seed">Seed</label>
          <input id="seed" value={seedInput} onChange={(event) => setSeedInput(event.target.value)} inputMode="numeric" />
          <button onClick={generate}>Generálás</button>
          <button className="secondary" onClick={randomize}>Új véletlen</button>
        </div>
      </section>

      <section className="game-layout">
        <div className="board-frame">
          <div className="board-label black-label">BLACK · 16 pieces</div>
          <div className="board" role="img" aria-label="Keizár 8 by 8 board">
            {position.board.flatMap((row) => row).map((cell) => (
              <BoardSquare key={`${cell.position.row}-${cell.position.col}`} cell={cell} />
            ))}
          </div>
          <div className="board-label white-label">WHITE · 16 pieces · starts</div>
        </div>

        <aside className="side-panel">
          <h3>Játékállás adatai</h3>
          <dl>
            <div><dt>Seed</dt><dd>{position.seed}</dd></div>
            <div><dt>Mezők</dt><dd>64</dd></div>
            <div><dt>Fekete bábuk</dt><dd>16</dd></div>
            <div><dt>Fehér bábuk</dt><dd>16</dd></div>
            <div><dt>Keizár mező</dt><dd>d5</dd></div>
            <div><dt>Kezdő játékos</dt><dd>Fehér</dd></div>
          </dl>
          <h3 className="legend-title">Mezőlapkák</h3>
          <div className="legend-grid">
            {(['KING', 'QUEEN', 'BISHOP', 'KNIGHT', 'ROOK', 'PLAIN', 'KEIZAR'] as TileType[]).map((type) => (
              <div className="legend-item" key={type}>
                <span className={`legend-symbol ${type.toLowerCase()}`}>{tileSymbols[type]}</span>
                <span>{type === 'KEIZAR' ? 'Keizár' : type === 'PLAIN' ? 'Plain / Pawn' : type}</span>
              </div>
            ))}
          </div>
          <p className="note">A lapka színe és a rajta álló bábu színe egymástól független tulajdonság.</p>
        </aside>
      </section>
      <footer>Keizár Digital · Development prototype · Nem hivatalos kiadói alkalmazás</footer>
    </main>
  );
}
