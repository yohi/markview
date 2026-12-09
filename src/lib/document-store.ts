import { DocumentError, type DocumentStore, type SavedDocument, type DocumentSummary } from './document-types';
import { documentBytes, normalizeTitle, validateRecord } from './document-validation';

export const DATABASE_NAME = 'markview';
const STORE = 'documents';
function classify(error: unknown): DocumentError {
  if (error instanceof DocumentError) return error;
  const name = error instanceof Error ? error.name : '';
  if (name === 'QuotaExceededError') return new DocumentError('QUOTA_EXCEEDED', 'Browser storage quota exceeded.');
  if (name === 'ConstraintError') return new DocumentError('DUPLICATE_TITLE', 'A document with that title already exists.');
  if (name === 'SecurityError' || name === 'InvalidStateError' || name === 'VersionError') return new DocumentError('STORAGE_UNAVAILABLE', 'Browser storage is unavailable.');
  return new DocumentError('TRANSACTION_FAILED', error instanceof Error ? error.message : 'Storage transaction failed.');
}
export function createDocumentStore(factory?: IDBFactory, name = DATABASE_NAME): DocumentStore & { close(): void } {
  if (!factory) { try { factory = globalThis.indexedDB; } catch { /* unavailable */ } }
  let connection: IDBDatabase | undefined;
  let opening: Promise<IDBDatabase> | undefined;
  let generation = 0;
  function open(): Promise<IDBDatabase> {
    if (connection) return Promise.resolve(connection);
    if (opening) return opening;
    const token = generation;
    const promise = new Promise<IDBDatabase>((resolve, reject) => {
      if (!factory) { reject(new DocumentError('STORAGE_UNAVAILABLE', 'IndexedDB is unavailable.')); return; }
      let request: IDBOpenDBRequest;
      try { request = factory.open(name, 1); } catch (e) { reject(classify(e)); return; }
      let blocked = false;
      request.onupgradeneeded = () => {
        const store = request.result.createObjectStore(STORE, { keyPath: 'id' });
        store.createIndex('updatedAt', 'updatedAt');
        store.createIndex('title', 'title', { unique: true });
      };
      request.onblocked = () => { blocked = true; reject(new DocumentError('STORAGE_BLOCKED', 'Close other MarkView tabs and retry.')); };
      request.onerror = () => reject(classify(request.error));
      request.onsuccess = () => {
        const db = request.result;
        if (blocked || token !== generation) { db.close(); reject(new DocumentError('STORAGE_UNAVAILABLE', 'Storage connection closed.')); return; }
        connection = db;
        db.onversionchange = () => { db.close(); if (connection === db) connection = undefined; };
        db.onclose = () => { if (connection === db) connection = undefined; };
        resolve(db);
      };
    });
    opening = promise;
    void promise.then(() => { if (opening === promise) opening = undefined; }, () => { if (opening === promise) opening = undefined; });
    return promise;
  }
  async function transaction<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore, set: (value: T) => void, fail: (error: unknown) => void) => void): Promise<T> {
    const db = await open();
    return new Promise<T>((resolve, reject) => {
      let tx: IDBTransaction;
      try { tx = db.transaction(STORE, mode); } catch (e) { reject(classify(e)); return; }
      let result: T;
      let failure: DocumentError | undefined;
      const fail = (error: unknown) => {
        failure = classify(error);
        try { tx.abort(); } catch { reject(failure); }
      };
      tx.oncomplete = () => { if (failure) reject(failure); else resolve(result); };
      tx.onabort = () => reject(failure || classify(tx.error));
      tx.onerror = event => { if (!failure) failure = classify((event.target as IDBRequest).error || tx.error); };
      try { work(tx.objectStore(STORE), value => { result = value; }, fail); } catch (e) { fail(e); }
    });
  }
  function existing(id: string, expectedRevision: number, change: (store: IDBObjectStore, old: SavedDocument) => SavedDocument | undefined): Promise<SavedDocument | undefined> {
    return transaction('readwrite', (store, set, fail) => {
      const req = store.get(id);
      req.onsuccess = () => {
        try {
          if (req.result === undefined) throw new DocumentError('DOCUMENT_NOT_FOUND', 'The saved document was deleted.');
          const old = validateRecord(req.result);
          if (old.revision !== expectedRevision) throw new DocumentError('DOCUMENT_CONFLICT', 'Another tab changed this document.');
          set(change(store, old));
        } catch (e) { fail(e); }
      };
    });
  }
  return {
    close() { generation++; connection?.close(); connection = undefined; opening = undefined; },
    list() {
      return transaction('readonly', (store, set, fail) => {
        const documents: DocumentSummary[] = [];
        let invalidCount = 0;
        const req = store.openCursor();
        req.onsuccess = () => {
          try {
            const cursor = req.result;
            if (!cursor) {
              documents.sort((a,b) => b.updatedAt - a.updatedAt || a.id.localeCompare(b.id));
              set({ documents, invalidCount }); return;
            }
            try {
              const { markdown: _markdown, ...summary } = validateRecord(cursor.value);
              documents.push(summary);
            } catch { invalidCount++; }
            cursor.continue();
          } catch(e) { fail(e); }
        };
      });
    },
    get(id) {
      return transaction('readonly', (store, set, fail) => {
        const req = store.get(id);
        req.onsuccess = () => {
          try { set(req.result === undefined ? null : validateRecord(req.result)); } catch (e) { fail(e); }
        };
      });
    },
    async create(input) {
      const title = normalizeTitle(input.title);
      const byteLength = documentBytes(input.markdown);
      const now = Date.now();
      const value: SavedDocument = { id: crypto.randomUUID(), title, markdown: input.markdown, byteLength, createdAt: now, updatedAt: now, revision: 1 };
      return transaction('readwrite', (store, set) => { store.add(value); set(value); });
    },
    async update(input) {
      const byteLength = documentBytes(input.markdown);
      return (await existing(input.id, input.expectedRevision, (store, old) => {
        const value = validateRecord({ ...old, markdown: input.markdown, byteLength, revision: old.revision + 1, updatedAt: Math.max(old.updatedAt, Date.now()) });
        store.put(value); return value;
      }))!;
    },
    async rename(input) {
      const title = normalizeTitle(input.title);
      return (await existing(input.id, input.expectedRevision, (store, old) => {
        const value = validateRecord({ ...old, title, revision: old.revision + 1, updatedAt: Math.max(old.updatedAt, Date.now()) });
        store.put(value); return value;
      }))!;
    },
    async delete(input) {
      await existing(input.id, input.expectedRevision, (store, old) => { store.delete(old.id); return undefined; });
    },
  };
}
