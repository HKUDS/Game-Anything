import { readFileSync } from 'node:fs';
import { parse } from 'parse5';

export const exportControlDir = '_ga-export';
export const exportControlScript = `/${exportControlDir}/control.js`;
export const exportControlSource = readFileSync(new URL('./export-control.js', import.meta.url));

export function addExportControl(html, { download, filename, local = false }) {
  const nodes = parse(html, { sourceCodeLocationInfo: true }).childNodes;
  const head = nodes.find((node) => node.tagName === 'html').childNodes.find((node) => node.tagName === 'head');
  const firstScript = head.childNodes.find((node) => node.tagName === 'script');
  const offset = firstScript?.sourceCodeLocation?.startOffset ??
    head.sourceCodeLocation?.endTag?.startOffset ??
    head.childNodes.at(-1)?.sourceCodeLocation?.endOffset ??
    head.sourceCodeLocation?.startTag?.endOffset ??
    nodes.find((node) => node.nodeName === '#documentType')?.sourceCodeLocation?.endOffset ?? 0;
  const tag = `<script src="${exportControlScript}" data-download="${download}" data-filename="${filename}"${local ? ' data-local' : ''}></script>`;
  return html.slice(0, offset) + tag + html.slice(offset);
}
