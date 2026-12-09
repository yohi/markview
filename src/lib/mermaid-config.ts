import type { MermaidConfig } from 'mermaid';
import type { ColorTheme } from './markdown';

export type MermaidMode = 'standard' | 'enhanced' | 'modern';
export const DEFAULT_MERMAID_MODE: MermaidMode = 'modern';

// Mermaid permits diagram-local configuration except for secure keys.
// Keep the upstream protected keys and prohibit document-provided CSS.
export function mermaidConfig(theme: ColorTheme, mode: MermaidMode): MermaidConfig {
  const common: MermaidConfig = {
    startOnLoad: false,
    securityLevel: 'strict',
    secure: ['secure', 'securityLevel', 'startOnLoad', 'maxTextSize',
      'suppressErrorRendering', 'maxEdges', 'themeCSS'],
    suppressErrorRendering: true,
  };
  if (mode === 'standard') {
    return { ...common, layout: 'dagre', theme: theme === 'dark' ? 'dark' : 'default' };
  }
  const dark = theme === 'dark';
  if (mode === 'modern') {
    return {
      ...common,
      layout: 'elk',
      theme: 'base',
      look: 'classic',
      fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Noto Sans CJK JP", sans-serif',
      themeVariables: {
        darkMode: dark,
        background: dark ? '#171717' : '#FFFFFF',
        primaryColor: dark ? '#073957' : '#DBEAFE',
        primaryTextColor: dark ? '#C6E1F5' : '#17487D',
        primaryBorderColor: dark ? '#356080' : '#93B9E8',
        secondaryColor: dark ? '#173B4D' : '#E0F2FE',
        secondaryTextColor: dark ? '#E0F2FE' : '#164E63',
        tertiaryColor: dark ? '#303030' : '#F1F5F9',
        tertiaryTextColor: dark ? '#E5E7EB' : '#334155',
        textColor: dark ? '#E5E7EB' : '#334155',
        titleColor: dark ? '#E5E7EB' : '#334155',
        lineColor: dark ? '#A6ADB4' : '#64748B',
        arrowheadColor: dark ? '#A6ADB4' : '#64748B',
        edgeLabelBackground: dark ? '#20262D' : '#FFFFFF',
        clusterBkg: dark ? '#303030' : '#F1F5F9',
        clusterBorder: dark ? '#505050' : '#CBD5E1',
        fontSize: '16px',
        radius: 10,
      },
      // Let the renderer measure the text before layout, not after SVG creation.
      // ELK may choose its own orthogonal edge paths; curve is a default, not a guarantee.
      flowchart: {
        nodeSpacing: 48, rankSpacing: 58, diagramPadding: 16,
        padding: 12, wrappingWidth: 320, minNodeWidth: 72, curve: 'basis',
      },
    };
  }
  return {
    ...common,
    layout: 'elk',
    theme: 'base',
    fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Noto Sans CJK JP", sans-serif',
    themeVariables: {
      darkMode: dark,
      primaryColor: dark ? '#1E293B' : '#F1F5F9',
      primaryTextColor: dark ? '#F1F5F9' : '#0F172A',
      primaryBorderColor: dark ? '#94A3B8' : '#64748B',
      secondaryColor: dark ? '#1E3A5F' : '#DBEAFE',
      tertiaryColor: dark ? '#243247' : '#F8FAFC',
      lineColor: dark ? '#CBD5E1' : '#475569',
      edgeLabelBackground: dark ? '#151C28' : '#FFFFFF',
      clusterBkg: dark ? '#202C3D' : '#F8FAFC',
      clusterBorder: dark ? '#64748B' : '#94A3B8',
      fontSize: '16px',
    },
    flowchart: { nodeSpacing: 45, rankSpacing: 55, diagramPadding: 16, curve: 'linear' },
  };
}

export type MermaidZoom = 'fit' | number;
export const MIN_ZOOM = 25;
export const MAX_ZOOM = 200;
export function stepZoom(zoom: MermaidZoom, direction: -1 | 1, fitPercent = 100): number {
  const current = zoom === 'fit' ? fitPercent : zoom;
  const next = direction === 1
    ? (Math.floor(current / 25) + 1) * 25
    : (Math.ceil(current / 25) - 1) * 25;
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, next));
}

// Mermaid SVGs normally have a viewBox; use a finite width even for unusual diagram types.
export function intrinsicDiagramWidth(viewBox: string | null, width: string | null): number {
  const values = viewBox?.trim().split(/[\s,]+/).map(Number);
  if (values?.length === 4 && values.every(Number.isFinite) && values[2] > 0 && values[3] > 0) {
    return values[2];
  }
  const numeric = width && /^\d+(?:\.\d+)?(?:px)?$/.test(width) ? Number.parseFloat(width) : 0;
  return numeric > 0 && Number.isFinite(numeric) ? numeric : 800;
}
