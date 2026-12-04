import { useEffect, useMemo } from 'react';
import type { EditorView } from '@codemirror/view';
import CodeMirror from '@uiw/react-codemirror';
import { markdown } from '@codemirror/lang-markdown';
import { Prec } from '@codemirror/state';
import { vim } from '@replit/codemirror-vim';
import type { ColorTheme } from '../lib/markdown';

interface Props {
  value: string;
  onChange: (value: string) => void;
  theme: ColorTheme;
  vimMode: boolean;
  onReady: (view: EditorView | null) => void;
}

const basicSetup = { lineNumbers: true, foldGutter: true };

export default function MarkdownEditor({ value, onChange, theme, vimMode, onReady }: Props) {
  const markdownExtension = useMemo(() => markdown(), []);
  // Reconfigure the existing view instead of remounting it, preserving document and history.
  // The wrapper adds its default keymap before user extensions; explicitly prioritize Vim.
  const extensions = useMemo(() => [
    ...(vimMode ? [Prec.highest(vim({ status: true }))] : []),
    markdownExtension,
  ], [vimMode, markdownExtension]);
  useEffect(() => () => onReady(null), [onReady]);

  return (
    <div className="editor-shell" aria-label="Markdown editor">
      <CodeMirror
        value={value}
        onChange={onChange}
        onCreateEditor={onReady}
        extensions={extensions}
        theme={theme}
        height="100%"
        basicSetup={basicSetup}
        placeholder="Paste Markdown here…"
      />
    </div>
  );
}
