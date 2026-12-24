const KEY = 'mechatronics.notes';
type Store = Pick<Storage, 'getItem' | 'setItem'>;

export function loadNotes(store: Store = localStorage): string {
  try { return store.getItem(KEY) ?? ''; } catch { return ''; }
}
/** False when the browser will not keep it (private browsing, or storage full). */
export function saveNotes(text: string, store: Store = localStorage): boolean {
  try { store.setItem(KEY, text); return true; } catch { return false; }
}
