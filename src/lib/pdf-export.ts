import { extractHeadings } from './outline';

const PAPERS = { A4: [210, 297], A3: [297, 420], Letter: [215.9, 279.4] } as const;
export type PdfOptions = {
  paper: keyof typeof PAPERS;
  orientation: 'portrait' | 'landscape';
  theme: 'light' | 'dark' | 'mono';
  margin: 10 | 15 | 25;
};
export const DEFAULT_PDF_OPTIONS: PdfOptions = { paper: 'A4', orientation: 'portrait', theme: 'light', margin: 15 };

export function pdfPageLayout(options: PdfOptions) {
  const [w, h] = PAPERS[options.paper];
  const [width, height] = options.orientation === 'landscape' ? [h, w] : [w, h];
  return {
    width: width - 2 * options.margin,
    height: height - 2 * options.margin,
    pageCss: '@page { size: ' + width + 'mm ' + height + 'mm; margin: ' + options.margin + 'mm; }',
  };
}

export function pdfDocumentTitle(title: string, markdown: string): string {
  const raw = title.trim() || extractHeadings(markdown)[0]?.text || 'MarkView';
  return raw.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').slice(0, 150).trim() || 'MarkView';
}

const MM_TO_PX = 96 / 25.4;
export function fittedDiagramWidth(width: number, height: number, layout: { width: number; height: number }): number {
  if (!(width > 0 && height > 0 && Number.isFinite(width) && Number.isFinite(height))) {
    throw new Error('Mermaid diagram has invalid dimensions.');
  }
  // Reserve space for the block's vertical margins; never enlarge the SVG.
  return Math.min(width, layout.width * MM_TO_PX, Math.max(1, layout.height - 12) * MM_TO_PX * width / height);
}

export async function preparePdf(root: HTMLElement, options: PdfOptions, signal: AbortSignal): Promise<void> {
  const deadline = Date.now() + 30000;
  const ensureActive = () => {
    if (signal.aborted || !root.isConnected) throw new Error('PDF preparation cancelled.');
    if (Date.now() >= deadline) throw new Error('Timed out preparing PDF preview.');
  };
  const pause = () => new Promise<void>(resolve => setTimeout(resolve, 50));
  ensureActive();
  while (root.querySelector('.mermaid-status')) {
    if (root.querySelector('.mermaid-error')) throw new Error('Fix Mermaid rendering errors before printing.');
    await pause();
    ensureActive();
  }
  if (root.querySelector('.mermaid-error')) throw new Error('Fix Mermaid rendering errors before printing.');
  const images = Array.from(root.querySelectorAll('img'));
  let ready = false;
  let failure: unknown;
  void Promise.all([
    ...images.map(async image => {
      if (typeof image.decode === 'function') await image.decode();
      else while (!image.complete) { ensureActive(); await pause(); }
      if (!image.naturalWidth) throw new Error('A preview image could not be loaded.');
    }),
    root.ownerDocument.fonts?.ready,
  ]).then(() => { ready = true; }, error => { failure = error || new Error('Preview resources failed.'); ready = true; });
  while (!ready) { await pause(); ensureActive(); }
  ensureActive();
  if (failure) throw new Error('A preview image or font could not be loaded.');
  const layout = pdfPageLayout(options);
  for (const wrapper of root.querySelectorAll<HTMLElement>('.mermaid-svg')) {
    const svg = wrapper.querySelector('svg');
    if (!svg) throw new Error('Mermaid diagram is missing.');
    const box = svg.viewBox.baseVal;
    const bounds = svg.getBoundingClientRect();
    const width = box.width > 0 ? box.width : bounds.width;
    const height = box.height > 0 ? box.height : bounds.height;
    const intrinsic = parseFloat(wrapper.style.width);
    const fit = fittedDiagramWidth(width, height, layout);
    wrapper.style.width = Math.min(fit, intrinsic > 0 ? intrinsic : fit) + 'px';
  }
}
