import type { DocumentSession, SavedDocument } from './document-types';
let sequence = 0;
export function temporarySession(markdown = '', title = ''): DocumentSession {
  return { sessionId: String(++sequence), documentId: null, title, markdown, savedMarkdown: null, baseRevision: null };
}
export function loadedSession(document: SavedDocument): DocumentSession {
  return { ...temporarySession(document.markdown, document.title), documentId: document.id, savedMarkdown: document.markdown, baseRevision: document.revision };
}
export function isDirty(s: DocumentSession): boolean {
  return s.markdown !== (s.savedMarkdown ?? '');
}
export function acknowledgeSave(current: DocumentSession, captured: DocumentSession, saved: SavedDocument): DocumentSession {
  if (current.sessionId !== captured.sessionId) return current;
  return { ...current, documentId: saved.id, title: saved.title, savedMarkdown: saved.markdown, baseRevision: saved.revision };
}
