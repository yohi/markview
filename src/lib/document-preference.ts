const KEY = 'markview.auto-save';
export function readAutoSave(): boolean {
  try { return localStorage.getItem(KEY) === 'true'; } catch { return false; }
}
export function writeAutoSave(value: boolean): void {
  try { localStorage.setItem(KEY, String(value)); } catch { /* in-memory only */ }
}
