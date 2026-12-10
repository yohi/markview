import { describe, expect, it } from 'vitest';
import { DEFAULT_PDF_OPTIONS, fittedDiagramWidth, pdfDocumentTitle, pdfPageLayout } from './pdf-export';

describe('PDF export settings', () => {
  it('defaults to A4 portrait with 15 mm margins', () => {
    expect(pdfPageLayout(DEFAULT_PDF_OPTIONS)).toEqual({
      width: 180, height: 267, pageCss: '@page { size: 210mm 297mm; margin: 15mm; }',
    });
  });
  it('handles landscape and Letter without rounding', () => {
    const layout = pdfPageLayout({ ...DEFAULT_PDF_OPTIONS, paper: 'Letter', orientation: 'landscape', margin: 10 });
    expect(layout.width).toBeCloseTo(259.4);
    expect(layout.height).toBeCloseTo(195.9);
  });
  it('fits oversized diagrams in both dimensions without enlargement', () => {
    const layout = pdfPageLayout(DEFAULT_PDF_OPTIONS);
    expect(fittedDiagramWidth(80, 80, layout)).toBe(80);
    expect(fittedDiagramWidth(2000, 100, layout)).toBeCloseTo(180 * 96 / 25.4);
    expect(fittedDiagramWidth(100, 2000, layout)).toBeCloseTo(255 * 96 / 25.4 / 20);
    expect(() => fittedDiagramWidth(0, 100, layout)).toThrow();
  });
  it('suggests a safe title from the saved title or Markdown', () => {
    expect(pdfDocumentTitle('設計/資料', '# Other')).toBe('設計_資料');
    expect(pdfDocumentTitle('', '# 認証基盤')).toBe('認証基盤');
    expect(pdfDocumentTitle('', 'plain body')).toBe('MarkView');
  });
});
