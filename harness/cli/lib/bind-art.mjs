import { lstatSync } from 'node:fs';
import { parse } from 'parse5';
import { ART_LINES, OPEN_ASSET_LICENSE, assetAttribution, loadManifest } from '../../tools/assets.mjs';

const formats = {
  img: [/\.(png|jpe?g|webp|avif|gif|svg)$/i, ['sprite', 'background', 'ui', 'icon', 'tile', 'texture', 'animation', 'reference']],
  video: [/\.(mp4|webm)$/i, ['video', 'animation']],
  audio: [/\.(mp3|ogg|wav|m4a|aac|opus)$/i, ['audio']],
};

function localFile(pkg, file) {
  if (typeof file !== 'string' || /[\\:%?#\0-\x1f]/.test(file) ||
      file.split('/').some((part) => !part || part === '.' || part === '..')) {
    throw new Error('Use a local path relative to game/assets/');
  }
  const parts = ['game', 'assets', ...file.split('/')];
  for (let i = 1; i <= parts.length; i++) {
    const info = lstatSync(pkg.path(...parts.slice(0, i)), { throwIfNoEntry: false });
    if (i < parts.length ? !info?.isDirectory() : !info?.isFile() || !info.size) {
      throw new Error(`${file} must be a nonempty regular file under game/assets/ without symlinks`);
    }
  }
}

function validateSource(asset, credit, line) {
  const s = asset.source;
  const text = (v) => typeof v === 'string' && v.trim();
  if (!text(s?.license) || !(ART_LINES[line] ?? ART_LINES.gen).includes(s.kind)) {
    throw new Error(`${asset.path} needs a valid source and license`);
  }
  if (['pack', 'reuse'].includes(s.kind) && (!OPEN_ASSET_LICENSE.test(s.license) || !text(s.author) || !text(s.url))) {
    throw new Error(`${asset.path} needs an open license, author and source URL`);
  }
  if (s.kind === 'generated' && (!text(s.provider) || !text(s.prompt) || !(asset.anchor || asset.derivedFrom))) {
    throw new Error(`${asset.path} needs provider, prompt and anchor or derivedFrom`);
  }
  if (s.kind === 'owner-authorized' && (!text(s.holder) || !text(s.evidence) ||
      !(s.scope === 'public' ? OPEN_ASSET_LICENSE.test(s.license) : s.scope === 'private' && s.license === 'LicenseRef-Owner-Authorized'))) {
    throw new Error(`${asset.path} needs owner authorization evidence and a matching license`);
  }
  const issue = credit(s);
  if (issue) throw new Error(issue);
}

/** Bind only explicit HTML slots. Keep all other bytes, including inline scripts, intact. */
export function bindArt(pkg, plan, html) {
  const slots = [];
  let hasBase = false;
  function visit(node) {
    const attr = (name) => node.attrs?.find((item) => item.name === name);
    if (node.tagName === 'base' && attr('href')) hasBase = true;
    const slot = attr('data-ga-asset');
    if (slot) {
      if (node.namespaceURI !== 'http://www.w3.org/1999/xhtml' || !Object.hasOwn(formats, node.tagName) ||
          attr('srcset') || node.parentNode?.tagName === 'picture') {
        throw new Error(`Unsupported data-ga-asset slot on ${node.tagName}: use standalone img, video or audio`);
      }
      slots.push({ id: slot.value, node });
    }
    for (const child of node.childNodes ?? []) visit(child);
    if (node.content) visit(node.content);
  }
  visit(parse(html, { sourceCodeLocationInfo: true }));
  if (!slots.length) return { html, bound: [] };
  if (hasBase || pkg.manifest?.entry !== 'game/index.html') throw new Error('Binding requires game/index.html without a base href');
  localFile(pkg, 'manifest.json');
  const ledger = loadManifest(pkg);
  const credit = assetAttribution(pkg);
  const edits = [];
  const bound = new Set();
  for (const { id, node } of slots) {
    const rows = plan?.assets?.filter((row) => row?.id === id);
    if (!id.trim() || rows?.length !== 1 || !rows[0].path) throw new Error(`Expected exactly one planned path for slot "${id}"`);
    const file = rows[0].path;
    localFile(pkg, file);
    const entries = ledger?.assets?.filter((entry) => entry?.path === file);
    if (entries?.length !== 1) throw new Error(`${file} needs exactly one entry in manifest.json`);
    const [ext, kinds] = formats[node.tagName];
    if (!ext.test(file) || !kinds.includes(entries[0].kind)) throw new Error(`${file} cannot fill ${node.tagName} slot "${id}"`);
    validateSource(entries[0], credit, pkg.manifest[node.tagName === 'audio' ? 'audio' : 'art']?.line);
    const attrs = node.sourceCodeLocation.startTag.attrs;
    const src = 'src="assets/' + file.split('/').map(encodeURIComponent).join('/') + '"';
    const start = attrs.src?.startOffset ?? attrs['data-ga-asset'].startOffset;
    edits.push({ start, end: attrs.src?.endOffset ?? start, text: attrs.src ? src : src + ' ' });
    bound.add(id);
  }
  for (const { start, end, text } of edits.sort((a, b) => b.start - a.start)) {
    html = html.slice(0, start) + text + html.slice(end);
  }
  return { html, bound: [...bound] };
}
