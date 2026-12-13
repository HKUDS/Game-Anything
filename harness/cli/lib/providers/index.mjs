// Generation provider registry for `ga assets gen`. Every *.mjs file in this folder, other than
// index.mjs and media.mjs, is one provider: add a file to add a vendor, delete it to remove one.
// GA_PROVIDER_PATH adds more folders (path-delimited) without touching the harness.
// The contract each file default-exports is described in README.md here.
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { MEDIA } from './media.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const RESERVED = new Set(['index.mjs', 'media.mjs']);
const ID = /^[a-z][a-z0-9-]*$/;
const INPUTS = new Set(['prompt', 'image']);
const PARAM_TYPES = new Set(['string', 'integer', 'number', 'enum']);

function checked(provider, file) {
  const fail = (why) => { throw new Error(`provider ${file}: ${why}`); };
  if (!provider || typeof provider !== 'object') fail('default-export one provider object');
  if (!ID.test(provider.id ?? '')) fail('id is lowercase letters, digits and dashes');
  if (path.basename(file, '.mjs') !== provider.id) fail(`the file is named after the id: ${provider.id}.mjs`);
  if (!Object.hasOwn(MEDIA, provider.media)) fail(`media is one of ${Object.keys(MEDIA).join(', ')}`);
  if (!/^[A-Z][A-Z0-9_]*$/.test(provider.env ?? '')) fail('env names the key variable, such as VENDOR_API_KEY');
  if (!/^https:\/\//.test(provider.termsUrl ?? '')) fail('termsUrl is the https address of the vendor terms');
  if (typeof provider.generate !== 'function') fail('generate(request) is a function');
  const inputs = provider.inputs ?? ['prompt'];
  if (!inputs.length || inputs.some((input) => !INPUTS.has(input))) fail(`inputs are some of ${[...INPUTS].join(', ')}`);
  const params = provider.params ?? {};
  for (const [name, spec] of Object.entries(params)) {
    if (!ID.test(name)) fail(`parameter ${name} is lowercase letters, digits and dashes`);
    if (!PARAM_TYPES.has(spec?.type)) fail(`parameter ${name} has a type of ${[...PARAM_TYPES].join(', ')}`);
    if (spec.type === 'enum' && !spec.values?.length) fail(`parameter ${name} lists its values`);
  }
  return Object.freeze({ name: provider.id, ...provider, inputs, params, file });
}

async function folder(dir) {
  if (!existsSync(dir)) return [];
  const files = readdirSync(dir).filter((f) => f.endsWith('.mjs') && !RESERVED.has(f) && !f.startsWith('_')).sort();
  return Promise.all(files.map(async (f) => {
    const file = path.join(dir, f);
    return checked((await import(pathToFileURL(file).href)).default, file);
  }));
}

/** Every provider: the built-in ones, then those in GA_PROVIDER_PATH folders. Ids are unique. */
export async function loadProviders(env = process.env) {
  const dirs = [HERE, ...(env.GA_PROVIDER_PATH ?? '').split(path.delimiter).filter(Boolean).map((dir) => path.resolve(dir))];
  const byId = new Map();
  for (const dir of new Set(dirs)) {
    for (const provider of await folder(dir)) {
      if (byId.has(provider.id)) throw new Error(`provider ${provider.id} is defined twice: ${byId.get(provider.id).file} and ${provider.file}`);
      byId.set(provider.id, provider);
    }
  }
  return [...byId.values()];
}

/** The key variables that unlock each media kind, for capability reports. */
export async function mediaKeys(env = process.env) {
  const providers = await loadProviders(env);
  return Object.fromEntries(Object.keys(MEDIA).map((media) =>
    [media, providers.filter((provider) => provider.media === media).map((provider) => provider.env)]));
}

function value(provider, name, spec, raw) {
  const bad = (why) => new Error(`${provider.id} parameter ${name} ${why}`);
  if (spec.type === 'enum') {
    if (!spec.values.includes(raw)) throw bad(`is one of ${spec.values.join(', ')}`);
    return raw;
  }
  if (spec.type === 'string') {
    if (!raw.trim()) throw bad('needs a value');
    return raw;
  }
  const n = Number(raw);
  if (!raw.trim() || !Number.isFinite(n) || (spec.type === 'integer' && !/^-?\d+$/.test(raw.trim()))) {
    throw bad(`is a${spec.type === 'integer' ? ' whole' : ''} number`);
  }
  if ((spec.min !== undefined && n < spec.min) || (spec.max !== undefined && n > spec.max)) {
    throw bad(`is from ${spec.min ?? '-∞'} to ${spec.max ?? '∞'}`);
  }
  return n;
}

/** Turn repeated `--param name=value` strings into the provider's typed parameters, defaults filled. */
export function resolveParams(provider, pairs = []) {
  const out = {};
  for (const pair of pairs) {
    const match = /^([^=]+)=(.*)$/s.exec(pair);
    if (!match) throw new Error(`--param takes name=value, not "${pair}"`);
    const [, name, raw] = match;
    const spec = Object.hasOwn(provider.params, name) ? provider.params[name] : null;
    if (!spec) {
      const known = Object.keys(provider.params);
      throw new Error(`${provider.id} has no parameter ${name}; it takes ${known.length ? known.join(', ') : 'none'}`);
    }
    if (Object.hasOwn(out, name)) throw new Error(`--param ${name} is given twice`);
    out[name] = value(provider, name, spec, raw);
  }
  for (const [name, spec] of Object.entries(provider.params)) {
    if (!Object.hasOwn(out, name) && spec.default !== undefined) out[name] = spec.default;
  }
  return out;
}

/** One row per provider for `ga assets providers`; the key's value is never read out. */
export function describeProvider(provider, env = process.env) {
  return {
    provider: provider.id, name: provider.name, media: provider.media, key: provider.env,
    configured: provider.configured?.(env) ?? Boolean(env[provider.env]?.trim()), inputs: provider.inputs,
    params: Object.fromEntries(Object.entries(provider.params).map(([name, { type, values, min, max, default: d, help }]) =>
      [name, { type, ...(values ? { values } : {}), ...(min !== undefined ? { min } : {}), ...(max !== undefined ? { max } : {}),
        ...(d !== undefined ? { default: d } : {}), ...(help ? { help } : {}) }])),
    termsUrl: provider.termsUrl, ...(provider.keyUrl ? { keyUrl: provider.keyUrl } : {}),
    builtIn: path.dirname(provider.file) === HERE,
  };
}
