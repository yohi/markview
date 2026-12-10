import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import MarkdownPreview from './MarkdownPreview';
import type { MermaidMode } from '../lib/mermaid-config';
import { DEFAULT_PDF_OPTIONS, pdfPageLayout, preparePdf } from '../lib/pdf-export';
import type { PdfOptions } from '../lib/pdf-export';

type Snapshot = { markdown: string; title: string; mermaidMode: MermaidMode };
type Props = { snapshot: Snapshot; onClose: () => void };
const noop = () => undefined;

export default function PdfExportDialog({ snapshot, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const [options, setOptions] = useState<PdfOptions>(DEFAULT_PDF_OPTIONS);
  const [phase, setPhase] = useState<'settings' | 'preparing' | 'ready' | 'error'>('settings');
  const [error, setError] = useState('');
  const layout = pdfPageLayout(options);
  const theme = options.theme === 'dark' ? 'dark' : 'light';

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
    return () => { if (element?.open) element.close(); };
  }, []);

  useEffect(() => {
    if (phase !== 'preparing' || !root.current) return;
    const controller = new AbortController();
    void preparePdf(root.current, options, controller.signal).then(() => {
      if (!controller.signal.aborted) setPhase('ready');
    }, reason => {
      if (!controller.signal.aborted) {
        setError(reason instanceof Error ? reason.message : 'Could not prepare PDF.');
        setPhase('error');
      }
    });
    return () => controller.abort();
  }, [phase, options]);

  useEffect(() => {
    if (phase !== 'ready') return;
    const original = document.title;
    document.title = snapshot.title;
    return () => { document.title = original; };
  }, [phase, snapshot.title]);

  const print = () => {
    try { window.print(); }
    catch { setError('Could not open the browser print dialog.'); }
    // Some browsers return before their print UI closes. Keep the prepared
    // snapshot mounted until the user explicitly closes or changes settings.
  };
  const update = <K extends keyof PdfOptions>(key: K, value: PdfOptions[K]) =>
    setOptions(current => ({ ...current, [key]: value }));

  return <>
    <dialog ref={dialog} className="document-dialog pdf-export-dialog" aria-label="Export PDF"
      onCancel={event => { event.preventDefault(); onClose(); }}>
      <h2>Export PDF</h2>
      <p>Print the complete Markdown preview. Choose Save as PDF in your browser.</p>
      {phase === 'settings' ? <>
        <label>Paper size <select value={options.paper} onChange={e => update('paper', e.target.value as PdfOptions['paper'])}>
          <option>A4</option><option>A3</option><option>Letter</option>
        </select></label>
        <label>Orientation <select value={options.orientation} onChange={e => update('orientation', e.target.value as PdfOptions['orientation'])}>
          <option value="portrait">Portrait</option><option value="landscape">Landscape</option>
        </select></label>
        <label>Theme <select value={options.theme} onChange={e => update('theme', e.target.value as PdfOptions['theme'])}>
          <option value="light">Light</option><option value="dark">Dark</option><option value="mono">Monochrome</option>
        </select></label>
        <label>Margin <select value={options.margin} onChange={e => update('margin', Number(e.target.value) as PdfOptions['margin'])}>
          <option value={10}>10 mm</option><option value={15}>15 mm</option><option value={25}>25 mm</option>
        </select></label>
        <p>Suggested filename: {snapshot.title}.pdf</p>
        <div className="pdf-dialog-actions"><button type="button" className="button subtle-button" onClick={onClose}>Cancel</button>
          <button type="button" className="button primary-button" onClick={() => { setError(''); setPhase('preparing'); }}>Prepare PDF</button></div>
      </> : <>
        {phase === 'preparing' && <p role="status">Preparing full document…</p>}
        {phase === 'ready' && <p role="status">PDF preview ready. Enable background graphics if needed; disable browser headers and footers for a clean document. The browser controls final settings and saving.</p>}
        {error && <p role="alert">{error}</p>}
        <div className="pdf-dialog-actions">
          <button type="button" className="button subtle-button" onClick={onClose}>{phase === 'ready' ? 'Close' : 'Cancel'}</button>
          {phase !== 'preparing' && <button type="button" className="button subtle-button" onClick={() => { setError(''); setPhase('settings'); }}>Settings</button>}
          {phase === 'ready' && <button type="button" className="button primary-button" onClick={print}>Print / Save as PDF</button>}
        </div>
      </>}
    </dialog>
    {(phase === 'preparing' || phase === 'ready') && createPortal(
      <div className="app pdf-print-host" data-theme={theme} data-pdf-theme={options.theme}
        data-ready={phase === 'ready' ? 'true' : 'false'} aria-hidden="true"
        style={{ '--pdf-width': layout.width + 'mm', '--pdf-height': layout.height + 'mm' } as CSSProperties}>
        {phase === 'ready' && <style>{layout.pageCss}</style>}
        <div className="pdf-print-surface" ref={root}>
          <MarkdownPreview markdown={snapshot.markdown} theme={theme} mermaidMode={snapshot.mermaidMode} capture onToggleTask={noop} />
        </div>
      </div>, document.body)}
  </>;
}
