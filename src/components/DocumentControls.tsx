import { useEffect, useRef, useState } from 'react';
import type { useDocuments, DocumentDialog } from '../hooks/useDocuments';
type Controller = ReturnType<typeof useDocuments>;

export function DocumentToolbar({ controller: d, show, onToggle }: { controller: Controller; show: boolean; onToggle: () => void }) {
  const status = d.saving ? 'Saving…' : d.busy ? 'Working…' : d.conflict ? 'Conflict' : d.error ? 'Operation failed' : d.session.documentId ? d.dirty ? 'Unsaved changes' : 'Saved locally' : 'Temporary';
  return <div className="document-toolbar">
    <div className="document-actions">
      <button className="button subtle-button" aria-expanded={show} onClick={onToggle}>Documents</button>
      <button className="button subtle-button" disabled={d.busy} onClick={() => void d.newDocument()}>New</button>
      <button className="button subtle-button" disabled={d.busy} onClick={() => void d.save()}>Save</button>
      <button className="button subtle-button" disabled={d.busy} onClick={() => void d.save(true)}>Save As</button>
      <button className="button subtle-button" onClick={d.downloadCurrent}>Download .md</button>
      <button className="button subtle-button" aria-pressed={d.autoSave && !d.paused} onClick={d.toggleAutoSave}>Auto Save {d.paused && d.autoSave ? 'Paused' : d.autoSave ? 'On' : 'Off'}</button>
    </div>
    <div className="document-status" role="status">
      <strong>{d.session.title || 'Untitled'}</strong><span>{status}</span>
      {d.error && <span className="document-error">{d.error}</span>}
      {d.storageError && <span className="document-error">{d.storageError} Temporary editing remains available.</span>}
      {d.conflict && <><button className="button subtle-button" disabled={d.busy} onClick={() => void d.reloadSaved()}>Reload Saved</button><span>Use Save As or Download .md to keep your changes.</span></>}
    </div>
  </div>;
}

export function DocumentPanel({ controller: d, onClose }: { controller: Controller; onClose: () => void }) {
  const [query, setQuery] = useState('');
  const filtered = d.documents.filter(x => x.title.toLocaleLowerCase().includes(query.toLocaleLowerCase().normalize('NFC')));
  return <aside className="outline-panel document-panel" aria-label="Saved documents">
    <div className="outline-header"><strong>Documents</strong><button className="outline-close" aria-label="Close documents" onClick={onClose}>×</button></div>
    <div className="document-panel-search"><input aria-label="Search documents" placeholder="Search titles…" value={query} onChange={e => setQuery(e.target.value)} />
      <button className="button subtle-button" onClick={() => void d.refresh()}>Refresh</button></div>
    {d.invalidCount > 0 && <p className="document-error">{d.invalidCount} invalid stored record(s) omitted, not deleted.</p>}
    <div className="outline-list">
      {filtered.map(doc => <div className="document-list-item" key={doc.id} data-active={doc.id === d.session.documentId}>
        <button className="outline-item" disabled={d.busy} onClick={() => void d.openDocument(doc.id)}>{doc.title}</button>
        <small>{new Date(doc.updatedAt).toLocaleString()} · {doc.byteLength.toLocaleString()} B</small>
        <div className="document-row-actions">
          <button className="button subtle-button" disabled={d.busy} onClick={() => void d.renameDocument(doc)}>Rename</button>
          <button className="button subtle-button" disabled={d.busy} onClick={() => void d.downloadSaved(doc.id)}>Download</button>
          <button className="button subtle-button" disabled={d.busy} onClick={() => void d.deleteDocument(doc)}>Delete</button>
        </div>
      </div>)}
      {!filtered.length && <p className="outline-empty">{d.status === 'loading' ? 'Loading…' : 'No matching documents'}</p>}
    </div>
    <p className="outline-empty">Saved only in this browser. Site data deletion may remove documents. Download important files.</p>
  </aside>;
}

export function DocumentOperationDialog({ request, onAnswer }: { request: DocumentDialog; onAnswer: (answer: string | null) => void }) {
  const [name, setName] = useState(request.initial || '');
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const dialog = ref.current; if (dialog && !dialog.open) dialog.showModal(); return () => { if (dialog?.open) dialog.close(); }; }, []);
  return <dialog ref={ref} className="document-dialog" aria-label={request.title} onCancel={event => { event.preventDefault(); onAnswer(null); }}>
    <h2>{request.title}</h2><p>{request.message}</p>
    {request.kind === 'name' ? <form onSubmit={event => { event.preventDefault(); onAnswer(name); }}>
      <label>Document title<input autoFocus required value={name} onChange={event => setName(event.target.value)} /></label>
      <div className="document-actions"><button className="button primary-button" type="submit">Save</button><button className="button subtle-button" type="button" onClick={() => onAnswer(null)}>Cancel</button></div>
    </form> : <div className="document-actions">{request.choices.map(choice => <button key={choice.value} className="button subtle-button" onClick={() => onAnswer(choice.value)}>{choice.label}</button>)}</div>}
  </dialog>;
}
