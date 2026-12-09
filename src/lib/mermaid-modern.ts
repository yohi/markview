/**
 * Apply a small cosmetic change to ordinary flowchart rectangles after the
 * existing SVG sanitization boundary. No source rewriting, HTML parsing,
 * style injection, layout changes, or new URL-bearing attributes.
 *
 * Keep non-rectangular nodes, explicitly rounded nodes, rough/neo looks and
 * authored CSS styles intact. CSS rx/ry rules still override presentation attrs.
 */
export function roundModernFlowchartNodes(svg: SVGSVGElement, diagramType: string): void {
  if (diagramType !== 'flowchart' && diagramType !== 'flowchart-v2' && diagramType !== 'flowchart-elk') return;
  for (const rect of svg.querySelectorAll<SVGRectElement>('g.node > rect.basic.label-container')) {
    const look = rect.parentElement?.getAttribute('data-look');
    if (look && look !== 'classic') continue;
    const rx = rect.getAttribute('rx');
    const ry = rect.getAttribute('ry');
    if ((rx !== null && rx !== '0') || (ry !== null && ry !== '0')) continue;
    if (rect.style.getPropertyValue('rx') || rect.style.getPropertyValue('ry')) continue;
    const width = Number(rect.getAttribute('width'));
    const height = Number(rect.getAttribute('height'));
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) continue;
    const radius = String(Math.min(10, width / 2, height / 2));
    rect.setAttribute('rx', radius);
    rect.setAttribute('ry', radius);
  }
}
