import { lstatSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse, parseFragment, serialize } from 'parse5';
import { insertBeforeScripts } from './scripts.mjs';

const types = {
  '.json': 'application/json', '.txt': 'text/plain', '.csv': 'text/csv', '.bin': 'application/octet-stream',
  '.wasm': 'application/wasm', '.gltf': 'model/gltf+json', '.glb': 'model/gltf-binary',
  '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.gif': 'image/gif', '.avif': 'image/avif', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf',
  '.ogg': 'audio/ogg', '.opus': 'audio/ogg', '.mp3': 'audio/mpeg', '.wav': 'audio/wav',
  '.m4a': 'audio/mp4', '.flac': 'audio/flac', '.webm': 'video/webm', '.mp4': 'video/mp4',
};
const contentType = (file) => types[path.extname(file).toLowerCase()] ?? 'application/octet-stream';
const dataUri = (type, bytes) => `data:${type};base64,${bytes.toString('base64')}`;
const scriptText = (value) => JSON.stringify(value).replaceAll('<', '\\u003c');
const webPath = (file) => file.split(path.sep).map(encodeURIComponent).join('/');
const localBase = (root) => pathToFileURL(root + path.sep);
const attributes = (node) => Object.fromEntries(node.attrs.map(({ name, value }) => [name, value]));
const noticeFile = (file) => /(?:^|[/_.-])(?:licen[sc]e|copying|copyright|ofl|notice|credits|attribution)(?:s|$|[/_.-])/i.test(file);

function walk(node, action) {
  action(node);
  for (const child of node.childNodes ?? []) walk(child, action);
  if (node.content) walk(node.content, action);
}

function localResource(root, base, reference) {
  const relative = reference.startsWith('/game/') ? reference.slice('/game/'.length) : null;
  const url = new URL(relative ?? reference, relative === null ? base : localBase(root));
  if (url.protocol !== 'file:') throw new Error(`needs network or an unsupported URL: ${reference}`);
  const file = fileURLToPath(url);
  if (!file.startsWith(root + path.sep) || !lstatSync(file, { throwIfNoEntry: false })?.isFile() ||
      realpathSync(file) !== file) throw new Error(`missing or out-of-package dependency ${reference} (from ${path.relative(root, fileURLToPath(base))})`);
  return { file, hash: url.hash };
}

function gameFiles(root) {
  return readdirSync(root, { recursive: true }).filter((name) => lstatSync(path.join(root, name)).isFile()).sort();
}

function resourceTable(root, files, { single, canvasImages, declarations }) {
  const data = Object.create(null);
  for (const relative of files) {
    const type = contentType(relative);
    if (!declarations.has(relative) &&
        (['text/css', 'text/javascript'].includes(type) || /\.html?$/i.test(relative))) continue;
    if (!single && !declarations.has(relative) && (type.startsWith('font/') || type.startsWith('video/') ||
        (type.startsWith('image/') && !canvasImages))) continue;
    data[webPath(relative)] = [type, readFileSync(path.join(root, relative)).toString('base64')];
  }
  return data;
}

function bootstrap(data, prefix, { single, canvasImages, declarations }) {
  return `(() => {
  const data = ${scriptText(data)};
  const base = new URL(${JSON.stringify(prefix)}, document.baseURI);
  function match(value, from = document.baseURI) {
    const raw = String(value);
    const url = raw.startsWith('/game/') ? new URL(raw.slice(6), base) : new URL(raw, from);
    url.search = url.hash = '';
    if (!url.href.startsWith(base.href)) return;
    const key = url.href.slice(base.href.length);
    if (Object.hasOwn(data, key)) return data[key];
  }
  function inline(value, only) {
    const found = match(value);
    if (found && (!only || found[0].startsWith(only))) return 'data:' + found[0] + ';base64,' + found[1];
    return value;
  }
  const fetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const method = init?.method ?? (input instanceof Request ? input.method : 'GET');
    const found = method.toUpperCase() === 'GET' && match(input instanceof Request ? input.url : input);
    if (!found) return fetch(input, init);
    const [type, bytes] = found;
    return new Response(Uint8Array.from(atob(bytes), (char) => char.charCodeAt(0)),
      { headers: { 'Content-Type': type } });
  };
  const reflect = (prototype, property, transform) => {
    const descriptor = Object.getOwnPropertyDescriptor(prototype, property);
    Object.defineProperty(prototype, property, {
      ...descriptor, set(value) { descriptor.set.call(this, transform(value)); },
    });
  };
  ${single || canvasImages || declarations.size ? `
  reflect(HTMLImageElement.prototype, 'src', (value) => inline(value, 'image/'));
  ` : ''}
  ${single ? `
  for (const [prototype, property] of [[HTMLMediaElement.prototype, 'src'], [HTMLSourceElement.prototype, 'src'],
    [HTMLVideoElement.prototype, 'poster']]) reflect(prototype, property, (value) => inline(value));
  const set = Element.prototype.setAttribute;
  Element.prototype.setAttribute = function (name, value) {
    const attribute = name.toLowerCase();
    const media = ['IMG', 'SOURCE', 'AUDIO', 'VIDEO', 'TRACK'].includes(this.tagName);
    return set.call(this, name, media && ['src', 'poster'].includes(attribute) ? inline(value) : value);
  };
  const open = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url, ...options) {
    return open.call(this, method, method.toUpperCase() === 'GET' ? inline(url) : url, ...options);
  };
  ` : ''}
})();\n`;
}

function inlineCss(source, base, resolve, parents) {
  return source.replace(/\/\*[\s\S]*?\*\/|(@import\s+)(?:"([^"]+)"|'([^']+)')|url\(\s*(?:"([^"]*)"|'([^']*)'|([^)'"]*))\s*\)/gi,
    (token, imported, doubleImport, singleImport, doubleUrl, singleUrl, unquoted) => {
      if (token.startsWith('/*')) return token;
      const reference = doubleImport ?? singleImport ?? doubleUrl ?? singleUrl ?? unquoted.trim();
      const uri = resolve(reference, base, parents);
      return imported ? `${imported}url(${JSON.stringify(uri)})` : `url(${JSON.stringify(uri)})`;
    });
}

export function prepareResources(gameDir, entry, { single, canvasImages, inlineFonts = false, declarations: declared = {}, notices }) {
  const root = realpathSync(gameDir);
  const entryUrl = pathToFileURL(entry);
  const declarations = new Set();
  const declaredImages = new Set();
  if (!declared || typeof declared !== 'object' || Array.isArray(declared)) {
    throw new Error('ga.json offlineResources needs a map of game-relative paths to resource types');
  }
  for (const [relative, type] of Object.entries(declared)) {
    if (!['fetch', 'canvas-image'].includes(type)) throw new Error(`unknown offline resource type for ${relative}: ${type}`);
    const { file } = localResource(root, localBase(root), relative);
    if (type === 'canvas-image' && !contentType(file).startsWith('image/')) {
      throw new Error(`offline canvas-image must identify an image: ${relative}`);
    }
    declarations.add(path.relative(root, file));
    if (type === 'canvas-image') declaredImages.add(path.relative(root, file));
  }
  const files = gameFiles(root);
  const data = resourceTable(root, files, { single, canvasImages, declarations });
  // file: fonts are cross-origin in Chromium, even when next to the stylesheet.
  if (inlineFonts) {
    for (const relative of files.filter(name => /\.(?:html?|css)$/i.test(name))) {
      const file = path.join(root, relative);
      const before = readFileSync(file, 'utf8');
      const after = before.replace(/(url\(\s*|href\s*=\s*)(["']?)([^"'()\s]+\.(?:woff2?|otf|ttf))\2/gi,
        (matched, prefix, quote, url) => {
          const target = localResource(root, pathToFileURL(file), url).file;
          return prefix + quote + dataUri(contentType(target), readFileSync(target)) + quote;
        });
      if (before !== after) writeFileSync(file, after);
    }
  }
  const html = readFileSync(entry, 'utf8');
  const relativeRoot = path.relative(path.dirname(entry), root);
  const boot = bootstrap(data, relativeRoot ? webPath(relativeRoot) + '/' : './', {
    single, canvasImages, declarations,
  });
  if (!single) {
    if (Object.keys(data).length) {
      const output = path.join(path.dirname(entry), 'ga-offline-data.js');
      const tag = '<script src="ga-offline-data.js"></script>';
      let updated = insertBeforeScripts(html, tag);
      if (canvasImages || declaredImages.size) {
        const document = parse(updated);
        walk(document, (node) => {
          if (node.tagName !== 'img') return;
          const source = node.attrs.find(({ name }) => name === 'src');
          if (!source || /^(?:data:|blob:|https?:)/i.test(source.value)) return;
          const file = path.relative(root, localResource(root, entryUrl, source.value).file);
          const value = data[webPath(file)];
          if (value?.[0].startsWith('image/') && (canvasImages || declaredImages.has(file))) {
            source.value = 'data:' + value[0] + ';base64,' + value[1];
          }
        });
        updated = serialize(document);
      }
      writeFileSync(output, boot, { flag: 'wx' });
      writeFileSync(entry, updated);
    }
    return;
  }

  const document = parse(html);
  const resolve = (raw, base = entryUrl, parents = []) => {
    const relative = raw.trim();
    if (!relative || /^(?:#|data:|blob:)/i.test(relative)) return relative;
    const { file, hash } = localResource(root, base, relative);
    const type = contentType(file);
    let bytes = readFileSync(file);
    if (type === 'text/css') {
      if (parents.includes(file)) throw new Error(`cyclic stylesheet import ${relative}`);
      bytes = Buffer.from(inlineCss(bytes.toString('utf8'), pathToFileURL(file), resolve, [...parents, file]));
    }
    return dataUri(type, bytes) + hash;
  };
  walk(document, (node) => {
    if (!node.attrs) return;
    const attrs = attributes(node);
    if (node.tagName === 'base' && attrs.href !== undefined) throw new Error(`unsupported <base href="${attrs.href}">`);
    if (node.tagName === 'meta' && /^(?:refresh|content-security-policy)$/i.test(attrs['http-equiv'])) {
      throw new Error(`unsupported meta ${attrs['http-equiv']} (${attrs.content ?? ''})`);
    }
    // Navigation links may be printed references. Frame/document embeds require their own runtime and base.
    if (['iframe', 'frame', 'embed', 'object'].includes(node.tagName) && (attrs.src || attrs.data || attrs.srcdoc)) {
      throw new Error(`embedded document ${attrs.src ?? attrs.data ?? 'iframe srcdoc'}`);
    }
    if (node.tagName === 'link' && /(?:preconnect|dns-prefetch|prefetch|modulepreload)/i.test(attrs.rel)) {
      node.attrs = node.attrs.filter(({ name }) => name !== 'href');
      return;
    }
    for (const attr of node.attrs) {
      if (['src', 'poster', 'background'].includes(attr.name) ||
          (attr.name === 'href' && ['link', 'image', 'use', 'feImage'].includes(node.tagName))) {
        attr.value = resolve(attr.value);
      } else if (attr.name === 'srcset' || attr.name === 'imagesrcset') {
        // Data URLs already in the markup can include commas. Tokenize URL and descriptors separately.
        attr.value = [...attr.value.matchAll(/(?:^|,\s*)((?:data:\S+?(?=\s|$)|[^\s,]+))([^,]*)/gi)]
          .map(([, url, descriptor]) => resolve(url) + descriptor).join(', ');
      } else if (attr.name === 'style') {
        attr.value = inlineCss(attr.value, entryUrl, resolve, []);
      }
    }
    if (node.tagName === 'script' || node.tagName === 'link') {
      node.attrs = node.attrs.filter(({ name }) => !['integrity', 'crossorigin'].includes(name));
    }
    if (node.tagName === 'style') {
      for (const child of node.childNodes) child.value = inlineCss(child.value, entryUrl, resolve, []);
    }
  });

  for (const file of files.filter(noticeFile)) {
    notices['game/' + file] = readFileSync(path.join(root, file), 'utf8');
  }
  const ledger = path.join(root, 'assets', 'manifest.json');
  if (lstatSync(ledger, { throwIfNoEntry: false })?.isFile()) notices['game/assets/manifest.json'] = readFileSync(ledger, 'utf8');
  const head = document.childNodes.find(({ tagName }) => tagName === 'html').childNodes.find(({ tagName }) => tagName === 'head');
  const prefix = parseFragment(head, `<meta charset="utf-8"><script>${boot}</script><script type="application/json" id="ga-offline-licenses">${scriptText(notices)}</script>`);
  head.childNodes = [...prefix.childNodes, ...head.childNodes.filter((node) => !node.attrs?.some(({ name }) => name === 'charset'))];
  return serialize(document);
}
