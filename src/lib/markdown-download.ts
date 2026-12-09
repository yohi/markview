export function markdownFilename(title: string): string {
  const safe = title.replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/g, '_').replace(/[. ]+$/g, '').trim() || 'Untitled';
  const stem = safe.replace(/\.markdown$/i, '').replace(/\.md$/i, '') || 'Untitled';
  const portable = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(stem) ? '_' + stem : stem;
  return Array.from(portable).slice(0, 120).join('') + '.md';
}
export function markdownBlob(markdown: string): Blob {
  return new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
}
export function downloadMarkdown(markdown: string, title: string): void {
  const url = URL.createObjectURL(markdownBlob(markdown));
  const link = document.createElement('a');
  try {
    link.href = url;
    link.download = markdownFilename(title);
    document.body.append(link);
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
}
