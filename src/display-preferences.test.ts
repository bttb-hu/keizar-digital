import { describe, expect, it } from 'vitest';

import {
  DISPLAY_PREFERENCES_KEY,
  loadDisplayPreferences,
  saveDisplayPreferences,
} from './display-preferences';

import type { PreferenceStorage } from './display-preferences';

function memoryStorage(): PreferenceStorage {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => { values.set(key, value); },
  };
}

describe('display preferences', () => {
  it('defaults to showing both move assistance and turn time', () => {
    expect(loadDisplayPreferences(memoryStorage())).toEqual({
      moveAssistance: true, showTurnTime: true,
    });
  });

  it('supports disabling move assistance independently', () => {
    const storage = memoryStorage();
    saveDisplayPreferences(storage, { moveAssistance: false, showTurnTime: true });
    expect(loadDisplayPreferences(storage)).toEqual({
      moveAssistance: false, showTurnTime: true,
    });
  });

  it('supports disabling turn time independently', () => {
    const storage = memoryStorage();
    saveDisplayPreferences(storage, { moveAssistance: true, showTurnTime: false });
    expect(loadDisplayPreferences(storage)).toEqual({
      moveAssistance: true, showTurnTime: false,
    });
  });

  it('restores both disabled preferences and supports re-enabling both', () => {
    const storage = memoryStorage();
    saveDisplayPreferences(storage, { moveAssistance: false, showTurnTime: false });
    expect(loadDisplayPreferences(storage)).toEqual({
      moveAssistance: false, showTurnTime: false,
    });
    saveDisplayPreferences(storage, { moveAssistance: true, showTurnTime: true });
    expect(loadDisplayPreferences(storage)).toEqual({
      moveAssistance: true, showTurnTime: true,
    });
  });

  it('uses the default for a missing preference', () => {
    const storage = memoryStorage();
    storage.setItem(DISPLAY_PREFERENCES_KEY, '{"moveAssistance":false}');
    expect(loadDisplayPreferences(storage)).toEqual({
      moveAssistance: false, showTurnTime: true,
    });
  });

  it('ignores non-boolean values without discarding valid settings', () => {
    const storage = memoryStorage();
    storage.setItem(DISPLAY_PREFERENCES_KEY, '{"moveAssistance":"false","showTurnTime":false}');
    expect(loadDisplayPreferences(storage)).toEqual({
      moveAssistance: true, showTurnTime: false,
    });
  });

  it('recovers from invalid JSON and unexpected value types', () => {
    const storage = memoryStorage();
    for (const raw of ['{', 'null', 'true', '[]', '"hello"']) {
      storage.setItem(DISPLAY_PREFERENCES_KEY, raw);
      expect(loadDisplayPreferences(storage)).toEqual({
        moveAssistance: true, showTurnTime: true,
      });
    }
  });

  it('works without any storage', () => {
    expect(loadDisplayPreferences()).toEqual({
      moveAssistance: true, showTurnTime: true,
    });
    expect(() => saveDisplayPreferences(undefined, {
      moveAssistance: false, showTurnTime: false,
    })).not.toThrow();
  });

  it('recovers without error if storage access is denied', () => {
    const storage: PreferenceStorage = {
      getItem() { throw new Error('Storage blocked'); },
      setItem() { throw new Error('Storage blocked'); },
    };
    expect(loadDisplayPreferences(storage)).toEqual({
      moveAssistance: true, showTurnTime: true,
    });
    expect(() => saveDisplayPreferences(storage, {
      moveAssistance: false, showTurnTime: false,
    })).not.toThrow();
  });

  it('does not store unrelated gameplay data', () => {
    const storage = memoryStorage();
    saveDisplayPreferences(storage, { moveAssistance: false, showTurnTime: true });
    expect(JSON.parse(storage.getItem(DISPLAY_PREFERENCES_KEY)!)).toEqual({
      moveAssistance: false, showTurnTime: true,
    });
  });
});
