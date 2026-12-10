# Keizár Digital – Prototype 0.1

A React + TypeScript + Vite starter for the Keizár board-game implementation.

## Requirements

- Node.js 22 LTS (or a compatible current LTS)
- npm 10+ or pnpm

## Run locally

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (normally http://localhost:5173).

## Tests and production build

```bash
npm test
npm run build
```

## Current scope

- 8 × 8 board rendering
- Seeded initial tile layout
- 32 identical player pieces placed on the first two rows of each half
- d5 Keizár tile
- Basic tile/piece separation in the data model

## Rulebook interpretation implemented in this prototype

The initial layout follows the setup sequence on pages 6–8 of the 2025 rulebook:

1. Two separate 32-tile groups are created using the inventory listed on page 6.
2. The Keizár tile is fixed on d5.
3. The specified 16 plain-tile positions are filled first in each player's half.
4. Remaining tiles are shuffled by tile color and placed on matching-color squares, row-by-row from that player's first row toward the centre.
5. Each player receives 16 pieces on their first two rows.

The grouping and shuffle interpretation should be checked against a physical setup before the generator is treated as final. The prototype deliberately keeps the generator isolated so this can be adjusted without changing the UI.
