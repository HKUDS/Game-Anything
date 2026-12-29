import fs from 'node:fs';
import { assetsFor, compact } from './game-files.mjs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
const digest = (data) => createHash('sha256').update(data).digest('hex');
const check = (v, msg) => {
  if (!v) throw Error(msg);
};
const stat = (file) => fs.lstatSync(file, { throwIfNoEntry: false });
function directory(root, key) {
  const dir = path.join(root, key);
  if (!stat(dir)) fs.mkdirSync(dir, { mode: 0o700 });
  check(stat(dir).isDirectory(), 'Unsafe directory ' + dir);
  return dir;
}
export function graph({ assets }) {
  check(Array.isArray(assets) && assets.length, 'List project assets');
  const entries = new Map(),
    seen = new Map(),
    order = [],
    visiting = new Set();
  for (const { path: p, deps = [], validate } of assets) {
    check(
      typeof p === 'string' &&
        p
          .split('/')
          .every((part) => /^[\p{L}\p{N}_-][\p{L}\p{N}_. ()-]*$/u.test(part) && !/[. ]$/.test(part)),
      'Unsafe asset path ' + p,
    );
    const key = p.normalize().toLowerCase();
    check(
      !seen.has(key) && Array.isArray(deps) && [undefined, 'module', 'json', 'copy'].includes(validate),
      'Duplicate path or invalid rule ' + p,
    );
    seen.set(key, p);
    entries.set(p, { path: p, deps, validate: validate ?? (p.endsWith('.json') ? 'json' : 'copy') });
  }
  function visit(p) {
    check(entries.has(p), 'Undeclared dependency ' + p);
    if (visiting.has(p)) throw Error('Dependency cycle at ' + p);
    const asset = entries.get(p);
    if (asset.done) return;
    visiting.add(p);
    for (const d of asset.deps) visit(d);
    visiting.delete(p);
    asset.done = true;
    order.push(asset);
  }
  for (const p of entries.keys()) visit(p);
  return order;
}
function safe(root, p) {
  const parts = p.split('/');
  let file = root;
  for (const part of parts.slice(0, -1)) {
    file = path.join(file, part);
    check(stat(file)?.isDirectory(), 'Missing or linked directory ' + p);
  }
  file = path.join(file, parts.at(-1));
  const s = stat(file);
  check(s?.isFile() && s.nlink === 1, 'Missing or linked asset ' + p);
  return file;
}
function read(root, p) {
  return fs.readFileSync(safe(root, p));
}
function validate(asset, bytes) {
  const { path: p, validate } = asset;
  if (validate === 'json') {
    try {
      JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    } catch {
      throw Error('Invalid JSON ' + p);
    }
  }
  if (validate === 'module') {
    const r = spawnSync(process.execPath, ['--input-type=module', '--check'], {
      input: bytes,
      encoding: 'utf8',
      timeout: 30000,
    });
    check(r.status === 0, 'Invalid module ' + p + ' ' + (r.stderr ?? ''));
  }
}
function decode(s) {
  check(typeof s === 'string', 'Missing asset bytes');
  const b = Buffer.from(s, 'base64');
  check(b.toString('base64') === s, 'Invalid asset encoding');
  return b;
}
function snapshot(root, order) {
  return {
    schema: 'ga.snapshot/1',
    graph: digest(JSON.stringify(order)),
    files: Object.fromEntries(order.map(({ path: p }) => [p, read(root, p).toString('base64')])),
  };
}
function send(root, order, base) {
  const now = snapshot(root, order);
  check(base?.schema === now.schema && base.graph === now.graph, 'Snapshot does not match local manifest');
  const changes = [];
  for (const a of order) {
    const p = a.path,
      before = base.files[p],
      after = now.files[p];
    decode(before);
    if (before !== after) {
      validate(a, decode(after));
      changes.push({ path: p, before, after });
    }
  }
  const hashes = Object.fromEntries(order.map(({ path: p }) => [p, digest(decode(base.files[p]))]));
  const data = { schema: 'ga.handoff/1', graph: now.graph, changes, hashes };
  return { ...data, id: digest(JSON.stringify(data)) };
}
function inspect(root, order, packet, undo) {
  check(
    packet?.schema === 'ga.handoff/1' && packet.graph === digest(JSON.stringify(order)),
    'Wrong manifest or packet',
  );
  const { id, ...data } = packet;
  check(id === digest(JSON.stringify(data)), 'Packet changed, regenerate');
  const affected = new Set(),
    changes = new Map(),
    conflicts = [],
    pending = [];
  const byPath = new Map(order.map((a) => [a.path, a]));
  for (const { path: p, before, after } of packet.changes) {
    check(
      byPath.has(p) && !changes.has(p) && digest(decode(before)) === packet.hashes[p],
      'Invalid change ' + p,
    );
    validate(byPath.get(p), decode(after));
    changes.set(p, undo ? { from: after, to: before } : { from: before, to: after });
    affected.add(p);
  }
  // Check both directions from the edited files. Do not cross a shared consumer
  // into an independent sibling (e.g. two translations loaded by one page).
  const inputs = new Set(affected);
  for (const a of order) if (a.deps.some((d) => affected.has(d))) affected.add(a.path);
  for (const a of [...order].reverse()) if (inputs.has(a.path)) for (const d of a.deps) inputs.add(d);
  for (const p of inputs) affected.add(p);
  for (const p of affected) {
    const bytes = read(root, p),
      c = changes.get(p);
    if (c && bytes.equals(decode(c.to))) continue;
    if (c ? bytes.equals(decode(c.from)) : digest(bytes) === packet.hashes[p]) {
      if (c) pending.push(p);
    } else conflicts.push(p);
  }
  return { changes, review: { id, affected: [...affected], pending, conflicts } };
}
// Move the exact old inode aside and install exclusively. Never replace an unexpected intervening file.
function replace(root, p, from, to) {
  const file = safe(root, p),
    backup = file + '.' + randomUUID() + '.bak';
  const mode = stat(file).mode & 0o777;
  fs.renameSync(file, backup);
  try {
    check(
      read(root, path.relative(root, backup).split(path.sep).join('/')).equals(decode(from)),
      'Concurrent edit ' + p,
    );
    fs.writeFileSync(file, decode(to), { flag: 'wx', mode });
  } catch (e) {
    if (!stat(file)) {
      fs.linkSync(backup, file);
      fs.unlinkSync(backup);
    } else throw Error(e.message + '; inspect backup ' + backup);
    throw e;
  }
  return backup;
}
function exchange(action, root, order, packet) {
  const { changes, review } = inspect(root, order, packet, action === 'undo');
  if (action === 'check') return review;
  check(!review.conflicts.length, 'Conflict: ' + review.conflicts.join(', '));
  const workspace = path.join(root, '.ga-workspace');
  const journal = 'handoff-' + review.id + '.json',
    receipt = path.join(workspace, journal);
  const prior = stat(receipt) ? JSON.parse(read(workspace, journal)) : null;
  function saveReceipt(paths) {
    const temp = receipt + '.' + randomUUID();
    const owned = [...new Set([...(prior ?? []), ...paths])];
    fs.writeFileSync(temp, JSON.stringify(owned), { flag: 'wx', mode: 0o600 });
    fs.renameSync(temp, receipt);
  }
  if (action === 'undo') {
    check(prior, 'No local application of this handoff');
    review.pending = review.pending.filter((p) => prior.includes(p));
  } else {
    // Save the intended writes before mutation. Retrying a partial application is safe.
    saveReceipt(review.pending);
  }
  const written = [];
  try {
    for (const p of review.pending) {
      const { from, to } = changes.get(p);
      const backup = replace(root, p, from, to);
      written.push(p);
      fs.unlinkSync(backup);
    }
  } catch (e) {
    try {
      while (written.length) {
        const p = written.at(-1);
        const { from, to } = changes.get(p);
        const backup = replace(root, p, to, from);
        written.pop();
        fs.unlinkSync(backup);
      }
    } finally {
      // Keep earlier writes and any we could not roll back. Including the
      // rest would let undo overwrite manual copies made before a retry.
      if (action === 'apply') {
        if (prior || written.length) saveReceipt(written);
        else fs.unlinkSync(receipt);
      }
    }
    throw e;
  }
  if (action === 'undo') fs.unlinkSync(receipt);
  return { ...review, pending: [], written };
}
function build(root, order, workspace) {
  const pointer = path.join(workspace, 'latest.json');
  let prior;
  if (stat(pointer)) prior = JSON.parse(read(workspace, 'latest.json'));
  if (prior)
    check(
      /^release-[a-f0-9-]+$/.test(prior.release) && stat(path.join(workspace, prior.release))?.isDirectory(),
      'Invalid release pointer',
    );
  const release = 'release-' + randomUUID(),
    dest = path.join(workspace, release);
  fs.mkdirSync(dest, { mode: 0o700 });
  const outputs = Object.create(null),
    rebuilt = [],
    reused = [];
  try {
    for (const a of order) {
      const p = a.path,
        bytes = read(root, p),
        source = digest(bytes);
      const fingerprint = digest(JSON.stringify([2, a, source, a.deps.map((d) => outputs[d].fingerprint)]));
      const target = path.join(dest, p);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      let cache;
      if (prior?.outputs[p]?.fingerprint === fingerprint) {
        const previous = path.join(workspace, prior.release);
        if (stat(path.join(previous, p))) {
          const candidate = read(previous, p);
          if (digest(candidate) === prior.outputs[p].hash) cache = candidate;
        }
      }
      if (cache) reused.push(p);
      else {
        validate(a, bytes);
        cache = a.validate === 'json' ? compact(bytes) : bytes;
        rebuilt.push(p);
      }
      fs.writeFileSync(target, cache, { flag: 'wx' });
      outputs[p] = { fingerprint, source, hash: digest(cache) };
    }
    for (const p of Object.keys(outputs))
      check(digest(read(root, p)) === outputs[p].source, 'Changed during build ' + p);
    const temp = pointer + '.' + randomUUID();
    fs.writeFileSync(temp, JSON.stringify({ release, outputs }), { flag: 'wx' });
    fs.renameSync(temp, pointer);
    return { release, directory: dest, rebuilt, reused, outputs };
  } catch (e) {
    fs.rmSync(dest, { recursive: true, force: true });
    throw e;
  }
}
export function execute(action, input, dir, packet) {
  check(dir, 'Supply project --dir');
  if (action === 'manifest') {
    const input = assetsFor(dir);
    graph(input);
    return input;
  }
  const root = fs.realpathSync(dir),
    order = graph(input);
  if (action === 'snapshot') return snapshot(root, order);
  if (action === 'send') return send(root, order, packet);
  check(['check', 'apply', 'undo', 'build'].includes(action), 'Unknown action');
  if (action === 'check') return exchange(action, root, order, packet);
  const workspace = directory(root, '.ga-workspace'),
    lock = path.join(workspace, 'writer.lock');
  fs.writeFileSync(lock, String(process.pid), { flag: 'wx' });
  try {
    return action === 'build' ? build(root, order, workspace) : exchange(action, root, order, packet);
  } finally {
    fs.unlinkSync(lock);
  }
}
