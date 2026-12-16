import { describe, expect, it } from 'vitest';
import {
  createStoppedTurnClock,
  createTurnClock,
  getElapsedMs,
  pauseClock,
  resumeClock,
} from './turn-clock';

describe('turn clock', () => {
  it('starts at zero and measures elapsed time', () => {
    const clock = createTurnClock(100);
    expect(getElapsedMs(clock, 100)).toBe(0);
    expect(getElapsedMs(clock, 1750)).toBe(1650);
  });

  it('does not count the paused interval', () => {
    const clock = pauseClock(createTurnClock(100), 1100);
    expect(getElapsedMs(clock, 9000)).toBe(1000);
    expect(getElapsedMs(resumeClock(clock, 9000), 9500)).toBe(1500);
  });

  it('supports repeated pauses and fractional milliseconds', () => {
    let clock = createTurnClock(0);
    clock = pauseClock(clock, 100.5);
    clock = resumeClock(clock, 200);
    clock = pauseClock(clock, 300.25);
    clock = resumeClock(clock, 400);
    expect(getElapsedMs(clock, 500)).toBe(300.75);
  });

  it('does not reset on redundant pauses or resumes', () => {
    const running = createTurnClock(0);
    expect(resumeClock(running, 50)).toBe(running);
    const paused = pauseClock(running, 100);
    expect(pauseClock(paused, 1000)).toBe(paused);
  });

  it('supports a stopped zero clock', () => {
    const stopped = createStoppedTurnClock();
    expect(getElapsedMs(stopped, 100000)).toBe(0);
    expect(getElapsedMs(resumeClock(stopped, 10), 80)).toBe(70);
  });

  it('has no turn time limit', () => {
    expect(getElapsedMs(createTurnClock(0), 86400000)).toBe(86400000);
  });

  it('rejects invalid or backward running timestamps', () => {
    expect(() => createTurnClock(NaN)).toThrow(RangeError);
    expect(() => createTurnClock(-1)).toThrow(RangeError);
    expect(() => pauseClock(createTurnClock(100), 99)).toThrow(RangeError);
    expect(() => resumeClock(createStoppedTurnClock(), Infinity)).toThrow(RangeError);
  });

  it('does not mutate the input clock', () => {
    const original = Object.freeze(createTurnClock(0));
    const paused = pauseClock(original, 1000);
    expect(original.startedAtMs).toBe(0);
    expect(original.accumulatedMs).toBe(0);
    expect(paused.startedAtMs).toBeNull();
  });
});
