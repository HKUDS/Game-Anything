import { lstatSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { init, parse } from 'es-module-lexer';
import { build } from 'esbuild';
import { parse as parseHtml, serializeOuter } from 'parse5';

function scriptNodes(html) {
  const scripts = [];
  function visit(node) {
    if (node.tagName === 'script' && node.sourceCodeLocation?.endTag) scripts.push(node);
    for (const child of node.childNodes ?? []) visit(child);
  }
  visit(parseHtml(html, { sourceCodeLocationInfo: true }));
  return scripts;
}

export function insertBeforeScripts(html, tag) {
  const start = scriptNodes(html)[0]?.sourceCodeLocation.startOffset;
  return start === undefined ? html : html.slice(0, start) + tag + html.slice(start);
}

function localFile(root, url) {
  if (url.protocol === 'file:' && !url.host && !url.search && !url.hash) {
    const file = fileURLToPath(url);
    if (file.startsWith(root + path.sep) && lstatSync(file, { throwIfNoEntry: false })?.isFile() &&
        realpathSync(file).startsWith(root + path.sep)) return file;
  }
  throw new Error(`offline script dependency must be a local file inside game/: ${url.href}`);
}

function documentRelative(entry, file) {
  return path.relative(path.dirname(entry), file).split(path.sep).map(encodeURIComponent).join('/');
}

function importMapTarget(imports, specifier) {
  if (Object.hasOwn(imports, specifier)) return imports[specifier];
  const prefix = Object.keys(imports).filter((key) => key.endsWith('/') && specifier.startsWith(key))
    .sort((a, b) => b.length - a.length)[0];
  if (!prefix) return undefined;
  const target = imports[prefix];
  if (typeof target !== 'string' || !target.endsWith('/')) throw new Error('invalid offline import map prefix');
  return target + specifier.slice(prefix.length);
}

async function bundle(root, entry, script, imports) {
  const entryUrl = pathToFileURL(entry);
  const result = await build({
    absWorkingDir: root,
    stdin: { contents: 'import "ga:entry";' },
    bundle: true,
    write: false,
    format: 'esm',
    target: 'es2022',
    legalComments: 'eof',
    logLevel: 'silent',
    plugins: [{
      name: 'offline-game-files',
      setup(bundler) {
        bundler.onResolve({ filter: /.*/ }, ({ path: specifier, importer, namespace }) => {
          if (namespace !== 'ga-offline' && specifier === 'ga:entry') {
            return { path: script.file ?? 'entry', namespace: 'ga-offline' };
          }
          const importerUrl = importer === 'entry' ? script.url : pathToFileURL(importer);
          const target = importMapTarget(imports, specifier);
          if (target === null || (target === undefined && !/^(?:\.{1,2}\/|\/|[a-z][a-z0-9+.-]*:)/i.test(specifier))) {
            throw new Error(`unmapped offline module: ${specifier}`);
          }
          const reference = target ?? specifier;
          const url = reference.startsWith('/game/')
            ? new URL(reference.slice(6), pathToFileURL(root + path.sep))
            : new URL(reference, target === undefined ? importerUrl : entryUrl);
          return { path: localFile(root, url), namespace: 'ga-offline' };
        });
        bundler.onLoad({ filter: /.*/, namespace: 'ga-offline' }, ({ path: file }) => {
          const source = file === 'entry' || file === script.file ? script.source : readFileSync(file, 'utf8');
          if (file.endsWith('.json')) return { contents: source, loader: 'json' };
          const url = file === 'entry' ? script.url : pathToFileURL(file);
          const relative = documentRelative(entry, fileURLToPath(url));
          const meta = `({url: new URL(${JSON.stringify(relative)}, document.baseURI).href})`;
          let contents = source;
          for (const { type, start, end } of parse(source)[0].reverse()) {
            if (type === 'import-meta') contents = contents.slice(0, start) + meta + contents.slice(end);
          }
          return { contents, loader: 'js' };
        });
      },
    }],
  });
  const [output] = result.outputFiles;
  const [remainingImports, exports] = parse(output.text);
  if (remainingImports.length || exports.length) throw new Error('offline bundle still contains module syntax');
  // esbuild can bundle top-level await in ESM. The side-effect entry has no exports,
  // so the final body can run in an async function inside a classic script.
  // esbuild's custom namespace comments otherwise leak the staging directory into each ZIP.
  const body = output.text.replaceAll('ga-offline:' + root + path.sep, 'ga-offline:');
  return `(async () => {\n"use strict";\n${body}\n})();\n`;
}

export async function bundleOfflineScripts(gameDir, entryFile) {
  const root = realpathSync(gameDir);
  const entry = realpathSync(entryFile);
  const html = readFileSync(entry, 'utf8');
  const nodes = scriptNodes(html);
  const changes = [];
  let imports = {};
  let scoped = false;
  let bundles = 0;
  await init;
  for (const node of nodes) {
    const attrs = Object.fromEntries(node.attrs.map(({ name, value }) => [name, value]));
    const type = attrs.type?.trim().toLowerCase();
    const inline = node.childNodes[0]?.value ?? '';
    if (type === 'importmap') {
      const map = JSON.parse(inline);
      imports = { ...map.imports, ...imports }; // the first mapping for a specifier wins
      scoped ||= Boolean(Object.keys(map.scopes ?? {}).length);
      continue;
    }
    if (attrs.nomodule !== undefined || (type && !['module', 'text/javascript', 'application/javascript'].includes(type))) continue;
    let url = pathToFileURL(entry);
    let source = inline;
    let file;
    if (attrs.src) {
      url = attrs.src.startsWith('/game/')
        ? new URL(attrs.src.slice(6), pathToFileURL(root + path.sep)) : new URL(attrs.src, url);
      if (type !== 'module' && url.protocol !== 'file:') continue;
      file = localFile(root, url);
      source = readFileSync(file, 'utf8');
    }
    if (type !== 'module' && !parse(source)[0].some(({ type: kind }) => kind === 'dynamic')) continue;
    if (scoped) throw new Error('offline bundling does not support scoped import maps');

    const output = path.join(path.dirname(entry), `ga-offline-script-${++bundles}.js`);
    writeFileSync(output, await bundle(root, entry, { url, source, file }, imports), { flag: 'wx' });
    node.attrs = node.attrs.filter(({ name }) => !['type', 'src', 'integrity', 'crossorigin'].includes(name));
    if (type === 'module' && attrs.async === undefined && attrs.defer === undefined) {
      node.attrs.push({ name: 'defer', value: '' });
    }
    node.attrs.push({ name: 'src', value: documentRelative(entry, output) });
    node.childNodes = [];
    changes.push({ location: node.sourceCodeLocation, contents: serializeOuter(node) });
  }
  if (!bundles) return false;
  let rewritten = html;
  for (const { location: { startOffset, endOffset }, contents } of changes.reverse()) {
    rewritten = rewritten.slice(0, startOffset) + contents + rewritten.slice(endOffset);
  }
  writeFileSync(entry, rewritten);
  return true;
}
