import { MAX_IMPORT_BYTES } from './file-import';
import { DocumentError, type SavedDocument } from './document-types';

export function normalizeTitle(value: string): string {
  const title = value.trim().normalize('NFC');
  if (!title || Array.from(title).length > 255 || /[\u0000-\u001f\u007f-\u009f]/u.test(value)) {
    throw new DocumentError('INVALID_TITLE', 'Use a nonempty title of at most 255 characters without control characters.');
  }
  return title;
}
export function documentBytes(markdown: string): number {
  const size = new TextEncoder().encode(markdown).byteLength;
  if (size > MAX_IMPORT_BYTES) throw new DocumentError('DOCUMENT_TOO_LARGE', 'Markdown must be 5 MiB or smaller to save.');
  return size;
}
export function validateRecord(value: unknown): SavedDocument {
  const v = value as SavedDocument | null;
  try {
    if (v && typeof v.id === 'string' && v.id && typeof v.title === 'string' &&
        v.title === normalizeTitle(v.title) && typeof v.markdown === 'string' &&
        Number.isSafeInteger(v.createdAt) && v.createdAt >= 0 &&
        Number.isSafeInteger(v.updatedAt) && v.updatedAt >= v.createdAt &&
        Number.isSafeInteger(v.revision) && v.revision >= 1 &&
        v.byteLength === documentBytes(v.markdown)) return v;
  } catch { /* invalid stored data is never silently repaired */ }
  throw new DocumentError('INVALID_DOCUMENT', 'Invalid stored document; it was not modified.');
}
export function suggestedTitle(markdown: string, preferred = ''): string {
  if (preferred) return preferred;
  return markdown.match(/^#{1,6}[ \t]+(.+)$/m)?.[1].trim().slice(0, 255) || 'Untitled';
}
