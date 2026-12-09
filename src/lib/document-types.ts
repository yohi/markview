export interface SavedDocument {
  id: string;
  title: string;
  markdown: string;
  createdAt: number;
  updatedAt: number;
  byteLength: number;
  revision: number;
}
export type DocumentSummary = Omit<SavedDocument, 'markdown'>;
export type DocumentErrorCode = 'STORAGE_UNAVAILABLE' | 'STORAGE_BLOCKED' | 'QUOTA_EXCEEDED' | 'DOCUMENT_NOT_FOUND' | 'DOCUMENT_CONFLICT' | 'DUPLICATE_TITLE' | 'INVALID_TITLE' | 'DOCUMENT_TOO_LARGE' | 'INVALID_DOCUMENT' | 'TRANSACTION_FAILED';
export class DocumentError extends Error {
  constructor(public readonly code: DocumentErrorCode, message: string) {
    super(message);
    this.name = 'DocumentError';
  }
}
export interface DocumentSession {
  sessionId: string;
  documentId: string | null;
  title: string;
  markdown: string;
  savedMarkdown: string | null;
  baseRevision: number | null;
}
export interface DocumentChangeEvent {
  type: 'created' | 'updated' | 'renamed' | 'deleted';
  documentId: string;
  revision: number;
}
export interface DocumentStore {
  list(): Promise<{ documents: DocumentSummary[]; invalidCount: number }>;
  get(id: string): Promise<SavedDocument | null>;
  create(input: { title: string; markdown: string }): Promise<SavedDocument>;
  update(input: { id: string; markdown: string; expectedRevision: number }): Promise<SavedDocument>;
  rename(input: { id: string; title: string; expectedRevision: number }): Promise<SavedDocument>;
  delete(input: { id: string; expectedRevision: number }): Promise<void>;
}
