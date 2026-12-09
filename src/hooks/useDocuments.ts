import { useCallback, useEffect, useRef, useState } from 'react';
import { createDocumentStore } from '../lib/document-store';
import { DocumentError, type DocumentChangeEvent, type DocumentSession, type DocumentSummary } from '../lib/document-types';
import { acknowledgeSave, isDirty, loadedSession, temporarySession } from '../lib/document-session';
import { normalizeTitle, suggestedTitle } from '../lib/document-validation';
import { readAutoSave, writeAutoSave } from '../lib/document-preference';
import { downloadMarkdown } from '../lib/markdown-download';

type Choice = { label: string; value: string };
export type DocumentDialog = { kind: 'name' | 'choice'; title: string; message: string; initial?: string; choices: Choice[] };
type DialogAnswer = string | null;
type Status = 'ready' | 'loading' | 'unavailable';

export function useDocuments(notify: (message: string) => void) {
  const [session, setSession] = useState(() => temporarySession());
  const ref = useRef(session);
  const [store] = useState(() => createDocumentStore());
  const [documents, setDocuments] = useState<DocumentSummary[]>([]);
  const [invalidCount, setInvalidCount] = useState(0);
  const [status, setStatus] = useState<Status>('loading');
  const [storageError, setStorageError] = useState('');
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState(false);
  const conflictRef = useRef(false);
  const [autoSave, setAutoSave] = useState(readAutoSave);
  const [paused, setPaused] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const busyRef = useRef(false);
  const [dialog, setDialog] = useState<DocumentDialog | null>(null);
  const dialogResolve = useRef<((answer: DialogAnswer) => void) | null>(null);
  const channel = useRef<BroadcastChannel | null>(null);
  const refreshSequence = useRef(0);
  const notifyRef = useRef(notify);
  notifyRef.current = notify;

  const assign = useCallback((next: DocumentSession) => {
    ref.current = next;
    setSession(next);
  }, []);
  const setMarkdown = useCallback((value: string | ((old: string) => string)) => {
    const old = ref.current;
    const markdown = typeof value === 'function' ? value(old.markdown) : value;
    if (old.markdown !== markdown) assign({ ...old, markdown });
  }, [assign]);
  const markConflict = useCallback((value: boolean) => {
    conflictRef.current = value;
    setConflict(value);
    if (value) setPaused(true);
  }, []);
  const reset = (next: DocumentSession) => {
    assign(next); markConflict(false); setPaused(false); setError('');
  };
  const refresh = useCallback(async () => {
    const sequence = ++refreshSequence.current;
    try {
      const result = await store.list();
      if (sequence !== refreshSequence.current) return;
      setDocuments(result.documents); setInvalidCount(result.invalidCount);
      setStatus('ready'); setStorageError('');
      const current = ref.current;
      // A local transaction is authoritative while it is in progress.
      if (!busyRef.current && current.documentId) {
        const record = result.documents.find(d => d.id === current.documentId);
        if (!record || record.revision !== current.baseRevision) markConflict(true);
      }
    } catch (e) {
      if (sequence !== refreshSequence.current) return;
      setStatus('unavailable'); setStorageError(e instanceof Error ? e.message : 'Storage unavailable.');
    }
  }, [store, markConflict]);
  useEffect(() => {
    void refresh();
    try {
      const ch = new BroadcastChannel('markview.documents');
      channel.current = ch;
      ch.onmessage = () => { void refresh(); };
    } catch { /* CAS is authoritative without notifications */ }
    const onFocus = () => { void refresh(); };
    window.addEventListener('focus', onFocus);
    return () => {
      refreshSequence.current++;
      window.removeEventListener('focus', onFocus);
      channel.current?.close(); channel.current = null;
      dialogResolve.current?.(null); dialogResolve.current = null;
      store.close();
    };
  }, [refresh, store]);
  const announce = (event: DocumentChangeEvent) => {
    try { channel.current?.postMessage(event); } catch { /* notification is advisory */ }
  };
  const ask = (request: DocumentDialog): Promise<DialogAnswer> => {
    return new Promise(resolve => { dialogResolve.current = resolve; setDialog(request); });
  };
  const answer = (value: DialogAnswer) => {
    const resolve = dialogResolve.current;
    dialogResolve.current = null;
    setDialog(null); resolve?.(value);
  };
  const report = (e: unknown) => {
    setError(e instanceof Error ? e.message : 'Document operation failed.');
    // Refresh compares the active document, so conflicts on other list items do not mark it stale.
    setPaused(true);
  };
  const run = async (operation: () => Promise<void>) => {
    if (busyRef.current) { notifyRef.current('A document operation is already in progress.'); return; }
    busyRef.current = true; setBusy(true);
    try { await operation(); } catch (e) { report(e); }
    finally { busyRef.current = false; setBusy(false); void refresh(); }
  };
  const saveInside = async (asNew = false, explicitName?: string): Promise<boolean> => {
    const start = ref.current;
    const create = asNew || start.documentId === null;
    if (!create && conflictRef.current) throw new DocumentError('DOCUMENT_CONFLICT', 'Resolve the conflict or use Save As.');
    let title = explicitName;
    if (create && title === undefined) {
      const response = await ask({ kind: 'name', title: 'Save document', message: 'Saved only in this browser.', initial: suggestedTitle(start.markdown, start.title), choices: [] });
      if (response === null) return false;
      title = response;
    }
    const captured = ref.current;
    if (captured.sessionId !== start.sessionId) return false;
    if (!create && !isDirty(captured)) {
      const latest = await store.get(captured.documentId!);
      if (!latest || latest.revision !== captured.baseRevision) {
        markConflict(true);
        throw new DocumentError('DOCUMENT_CONFLICT', 'The saved document changed in another tab.');
      }
      setError(''); return true;
    }
    setSaving(true);
    let saved;
    try {
      saved = create
        ? await store.create({ title: title!, markdown: captured.markdown })
        : await store.update({ id: captured.documentId!, markdown: captured.markdown, expectedRevision: captured.baseRevision! });
    } catch (e) {
      if (!create && e instanceof DocumentError && (e.code === 'DOCUMENT_CONFLICT' || e.code === 'DOCUMENT_NOT_FOUND')) markConflict(true);
      throw e;
    } finally { setSaving(false); }
    if (ref.current.sessionId !== captured.sessionId) return false;
    assign(acknowledgeSave(ref.current, captured, saved));
    markConflict(false); setError('');
    announce({ type: create ? 'created' : 'updated', documentId: saved.id, revision: saved.revision });
    notifyRef.current('Saved locally');
    return true;
  };
  const guard = async (): Promise<boolean> => {
    const start = ref.current;
    if (!isDirty(start)) return true;
    const choice = await ask({ kind: 'choice', title: 'Unsaved changes', message: 'Save your current changes before switching documents?', choices: [
      { label: 'Save', value: 'save' }, { label: 'Discard', value: 'discard' }, { label: 'Cancel', value: 'cancel' },
    ] });
    if (ref.current.sessionId !== start.sessionId) return false;
    if (choice === 'discard') return ref.current === start;
    if (choice !== 'save') return false;
    return await saveInside() && !isDirty(ref.current);
  };
  const save = (asNew = false, name?: string) => run(async () => { await saveInside(asNew, name); });
  const newDocument = (force = false) => run(async () => {
    if (force || await guard()) reset(temporarySession());
  });
  const openDocument = (id: string) => run(async () => {
    if (id === ref.current.documentId && !conflictRef.current) return;
    if (!await guard()) return;
    const before = ref.current;
    const doc = await store.get(id);
    if (!doc) throw new DocumentError('DOCUMENT_NOT_FOUND', 'The saved document no longer exists.');
    if (ref.current !== before) { notifyRef.current('Editor changed while opening. Open cancelled.'); return; }
    reset(loadedSession(doc));
  });
  const importDocument = (markdown: string, title: string, expected: DocumentSession) => run(async () => {
    if (ref.current !== expected) { notifyRef.current('Editor changed while reading. Import cancelled.'); return; }
    if (await guard()) { reset(temporarySession(markdown, title)); notifyRef.current('Imported ' + title); }
  });
  const renameDocument = (summary: DocumentSummary) => run(async () => {
    const title = await ask({ kind: 'name', title: 'Rename document', message: 'Only the saved title will change.', initial: summary.title, choices: [] });
    if (title === null) return;
    const current = ref.current;
    const saved = await store.rename({ id: summary.id, title, expectedRevision: summary.revision });
    if (current.documentId === summary.id && ref.current.sessionId === current.sessionId) {
      if (current.baseRevision === summary.revision) {
        assign({ ...ref.current, title: saved.title, baseRevision: saved.revision });
      } else markConflict(true);
    }
    announce({ type: 'renamed', documentId: saved.id, revision: saved.revision });
    notifyRef.current('Document renamed');
  });
  const deleteDocument = (summary: DocumentSummary) => run(async () => {
    const choice = await ask({ kind: 'choice', title: 'Delete document?', message: 'Permanently delete "' + summary.title + '" from this browser? If it is open, its editor text will remain temporary.', choices: [{ label: 'Delete', value: 'delete' }, { label: 'Cancel', value: 'cancel' }] });
    if (choice !== 'delete') return;
    await store.delete({ id: summary.id, expectedRevision: summary.revision });
    if (ref.current.documentId === summary.id) reset(temporarySession(ref.current.markdown, ref.current.title));
    announce({ type: 'deleted', documentId: summary.id, revision: summary.revision });
    notifyRef.current('Document deleted');
  });
  const reloadSaved = () => run(async () => {
    const current = ref.current;
    if (!current.documentId) return;
    if (isDirty(current)) {
      const choice = await ask({ kind: 'choice', title: 'Reload saved version?', message: 'Discard your unsaved changes and load the saved version?', choices: [{ label: 'Reload', value: 'reload' }, { label: 'Cancel', value: 'cancel' }] });
      if (choice !== 'reload') return;
    }
    const before = ref.current;
    const saved = await store.get(current.documentId);
    if (ref.current !== before) return;
    if (!saved) throw new DocumentError('DOCUMENT_NOT_FOUND', 'Document deleted. Use Save As to keep your text.');
    reset(loadedSession(saved));
  });
  const downloadCurrent = () => {
    const current = ref.current;
    try { downloadMarkdown(current.markdown, suggestedTitle(current.markdown, current.title)); notifyRef.current('Markdown download started'); }
    catch (e) { notifyRef.current(e instanceof Error ? e.message : 'Download failed'); }
  };
  const downloadSaved = (id: string) => run(async () => {
    const saved = await store.get(id);
    if (!saved) throw new DocumentError('DOCUMENT_NOT_FOUND', 'Document no longer exists.');
    downloadMarkdown(saved.markdown, saved.title); notifyRef.current('Markdown download started');
  });
  const toggleAutoSave = () => {
    const next = paused && autoSave ? true : !autoSave;
    setAutoSave(next); writeAutoSave(next); setPaused(false);
  };
  const saveAndClose = (onlyIfDirty = false) => run(async () => {
    if (onlyIfDirty && !isDirty(ref.current)) { reset(temporarySession()); return; }
    if (await saveInside() && !isDirty(ref.current)) reset(temporarySession());
  });
  const openByTitle = (name: string) => run(async () => {
    const title = normalizeTitle(name);
    const { documents: items } = await store.list();
    const exact = items.find(d => d.title === title);
    const candidates = exact ? [exact] : items.filter(d => d.title.replace(/\.(md|markdown)$/i, '') === title);
    if (candidates.length !== 1) { notifyRef.current('No unique matching document. Choose it from Documents.'); return; }
    if (!await guard()) return;
    const before = ref.current;
    const doc = await store.get(candidates[0].id);
    if (!doc) throw new DocumentError('DOCUMENT_NOT_FOUND', 'The saved document no longer exists.');
    if (ref.current === before) reset(loadedSession(doc));
  });
  // Keep the timer callback fresh without resetting the timer on unrelated renders.
  const autoRef = useRef(() => {});
  autoRef.current = () => { void save(); };
  const dirty = isDirty(session);
  useEffect(() => {
    if (!autoSave || paused || conflict || busy || !dirty || !session.documentId) return;
    const captured = session;
    const timer = window.setTimeout(() => { if (ref.current === captured && !busyRef.current && !conflictRef.current) autoRef.current(); }, 1000);
    return () => window.clearTimeout(timer);
  }, [autoSave, paused, conflict, busy, dirty, session.documentId, session.markdown]);
  useEffect(() => {
    if (!dirty && !busy) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty, busy]);

  return { session, current: () => ref.current, setMarkdown, documents, invalidCount, status, storageError, error, conflict, dirty, busy, saving, autoSave, paused, dialog, answer, refresh, save, newDocument, openDocument, importDocument, renameDocument, deleteDocument, reloadSaved, downloadCurrent, downloadSaved, toggleAutoSave, saveAndClose, openByTitle };
}
