import { describe, expect, it } from 'vitest';
import { generateInitialPosition } from './board-generator';

describe('generateInitialPosition', () => {
  it('creates an 8 × 8 board with 64 tiles and 32 pieces', () => {
    const { board } = generateInitialPosition(12345);
    expect(board).toHaveLength(8);
    expect(board.every((row) => row.length === 8)).toBe(true);
    expect(board.flat().filter((cell) => cell.piece)).toHaveLength(32);
  });

  it('places the Keizár tile on d5', () => {
    const { board } = generateInitialPosition(12345);
    expect(board[3][3].tile.type).toBe('KEIZAR');
  });

  it('reproduces the same layout for the same seed', () => {
    const first = generateInitialPosition(9876);
    const second = generateInitialPosition(9876);
    expect(first.board.map((row) => row.map((cell) => cell.tile.id))).toEqual(
      second.board.map((row) => row.map((cell) => cell.tile.id)),
    );
  });

  it('produces different layouts for different seeds', () => {
    const first = generateInitialPosition(100);
    const second = generateInitialPosition(200);
    expect(first.board.map((row) => row.map((cell) => cell.tile.id))).not.toEqual(
      second.board.map((row) => row.map((cell) => cell.tile.id)),
    );
  });
});
