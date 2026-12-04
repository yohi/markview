import { afterEach, describe, expect, it, vi } from 'vitest';
import { readVimPreference, writeVimPreference } from './vim-preference';

afterEach(() => vi.unstubAllGlobals());

describe('Vim preference', () => {
  it('defaults to off, persists only a boolean flag and restores it', () => {
    const values = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    });
    expect(readVimPreference()).toBe(false);
    writeVimPreference(true);
    expect([...values.entries()]).toEqual([['markview.vim-mode', 'true']]);
    expect(readVimPreference()).toBe(true);
    writeVimPreference(false);
    expect(readVimPreference()).toBe(false);
    values.set('markview.vim-mode', 'invalid');
    expect(readVimPreference()).toBe(false);
  });

  it('fails safely when storage is absent or denied', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(readVimPreference()).toBe(false);
    expect(() => writeVimPreference(true)).not.toThrow();
    const deny = () => { throw new Error('Storage denied'); };
    vi.stubGlobal('localStorage', { getItem: deny, setItem: deny });
    expect(readVimPreference()).toBe(false);
    expect(() => writeVimPreference(true)).not.toThrow();
  });
});
