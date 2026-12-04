const VIM_PREFERENCE_KEY = 'markview.vim-mode';

/** Never read or store document contents; storage denial is non-fatal. */
export function readVimPreference(): boolean {
  try {
    return globalThis.localStorage.getItem(VIM_PREFERENCE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function writeVimPreference(enabled: boolean): void {
  try {
    globalThis.localStorage.setItem(VIM_PREFERENCE_KEY, enabled ? 'true' : 'false');
  } catch {
    // Private or restricted browsing: retain the in-memory preference only.
  }
}
