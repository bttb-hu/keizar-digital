/**
 * Display-only preferences. They do not form part of the match,
 * its history, its rule validation or the turn clock.
 */
export interface DisplayPreferences {
  moveAssistance: boolean;
  showTurnTime: boolean;
}

export interface PreferenceStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const DISPLAY_PREFERENCES_KEY = 'keizar-digital.display-preferences.v1';

function defaults(): DisplayPreferences {
  return { moveAssistance: true, showTurnTime: true };
}

/** Access to localStorage itself can throw (e.g. restricted file:// contexts). */
export function getPreferenceStorage(): PreferenceStorage | undefined {
  try {
    return typeof window === 'undefined' ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}

export function loadDisplayPreferences(
  storage?: PreferenceStorage,
): DisplayPreferences {
  try {
    const raw = storage?.getItem(DISPLAY_PREFERENCES_KEY);
    if (!raw) return defaults();

    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== 'object') return defaults();

    const record = value as Record<string, unknown>;
    return {
      moveAssistance:
        typeof record.moveAssistance === 'boolean' ? record.moveAssistance : true,
      showTurnTime:
        typeof record.showTurnTime === 'boolean' ? record.showTurnTime : true,
    };
  } catch {
    return defaults();
  }
}

/** Storage failures must not affect gameplay or the in-memory preference. */
export function saveDisplayPreferences(
  storage: PreferenceStorage | undefined,
  preferences: DisplayPreferences,
): void {
  try {
    storage?.setItem(DISPLAY_PREFERENCES_KEY, JSON.stringify({
      moveAssistance: preferences.moveAssistance,
      showTurnTime: preferences.showTurnTime,
    }));
  } catch {
    // The preference remains usable in memory.
  }
}
