/**
 * Deterministic clock. The UI supplies monotonic timestamps, normally
 * performance.now(). No intervals, browser APIs or implicit time here.
 */
export interface TurnClock {
  readonly accumulatedMs: number;
  readonly startedAtMs: number | null;
}

function checkTimestamp(nowMs: number): void {
  if (!Number.isFinite(nowMs) || nowMs < 0) {
    throw new RangeError('Timestamp must be finite and non-negative.');
  }
}

export function createTurnClock(nowMs: number): TurnClock {
  checkTimestamp(nowMs);
  return { accumulatedMs: 0, startedAtMs: nowMs };
}

export function createStoppedTurnClock(): TurnClock {
  return { accumulatedMs: 0, startedAtMs: null };
}

export function getElapsedMs(clock: TurnClock, nowMs: number): number {
  checkTimestamp(nowMs);

  if (clock.startedAtMs === null) return clock.accumulatedMs;

  if (nowMs < clock.startedAtMs) {
    throw new RangeError('Timestamp must not precede the start time.');
  }

  return clock.accumulatedMs + nowMs - clock.startedAtMs;
}

export function pauseClock(clock: TurnClock, nowMs: number): TurnClock {
  checkTimestamp(nowMs);
  if (clock.startedAtMs === null) return clock;

  return {
    accumulatedMs: getElapsedMs(clock, nowMs),
    startedAtMs: null,
  };
}

export function resumeClock(clock: TurnClock, nowMs: number): TurnClock {
  checkTimestamp(nowMs);
  if (clock.startedAtMs !== null) return clock;

  return { ...clock, startedAtMs: nowMs };
}
