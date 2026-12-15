import { realpath, writeFile } from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';
import { MessageChannel, Worker, workerData } from 'node:worker_threads';
import { evaluatePolicy, validateModelTimeout } from './arena.mjs';
import { serveHTTP, serveStdio, stateHash, waitForWorkerReply } from './env.mjs';
import { packageBytes, packageJSON, playableIdentity } from './blind.mjs';
import { sha256 } from './encoding.mjs';
import { loadPackage, openBrowser, openPackageFile, serve, UsageError } from '../../core/runtime.mjs';
import { browserAdapterCard, openWrappedPage } from './wrap.mjs';

const OPERATIONS = ['reset', 'step', 'restore', 'read'];
const TIMEOUT = 15000;
const MAX_REPLY = 8 * 1024 * 1024;
const SEAT = 'player';
const assert = (condition, message) => { if (!condition) throw new UsageError(message); };

export async function isWrappedPackage(dir) {
  try {
    const file = await openPackageFile(await realpath(dir), ['ga.json']);
    try {
      if (file.size > 4 * 1024 * 1024) return false;
      const manifest = JSON.parse(await file.handle.readFile('utf8'));
      return manifest?.wrap?.version === 1 && manifest.entry === 'game/index.html';
    } finally { await file.handle.close(); }
  } catch {
    // Let the existing native loader report an invalid or missing manifest.
    return false;
  }
}

export async function replayWrappedCard(dir) {
  const card = await packageJSON(dir, 'env-card.json').catch((error) => {
    if (error.code === 'ENOENT') throw new UsageError('Rebuild the wrap to generate a replayable browser-adapter card');
    throw error;
  });
  const adapterBytes = await packageBytes(dir, 'adapter.json');
  const adapter = JSON.parse(adapterBytes);
  const { replay } = card;
  assert(card.format === 'ga.browser-adapter-card.v1' && card.adapter?.sha256 === sha256(adapterBytes),
    'Browser-adapter evidence digest mismatch');
  assert(Number.isSafeInteger(replay?.seed) && Array.isArray(replay.actions) && replay.actions.length > 0
    && replay.actions.length <= adapter.maxSteps && replay.observationSha256?.length === replay.actions.length + 1,
  'Invalid browser-adapter witness');
  const env = await loadWrappedEnv(dir);
  try {
    assert(isDeepStrictEqual(card.game, env.identity), 'Browser-adapter evidence is from a different build');
    let view = env.reset(replay.seed);
    function checkObservation({ turn, ...observation }, index) {
      assert(replay.observationSha256[index] === sha256(JSON.stringify(observation)),
        'Browser-adapter replay observation mismatch at step ' + index);
    }
    checkObservation(view.observation, 0);
    for (const [index, action] of replay.actions.entries()) {
      view = env.step({ action });
      checkObservation(view.observation, index + 1);
    }
    const { score, outcome } = view.observation;
    const done = ['won', 'lost'].includes(outcome);
    const ending = { done, outcome, score: adapter.score ? score : null };
    assert(isDeepStrictEqual(replay.ending, ending),
      'Browser-adapter replay done, win or score mismatch');
    const { seed, actions, observationSha256 } = replay;
    const witness = adapter.witness;
    assert(!witness || (seed === witness.seed && isDeepStrictEqual(actions, witness.actions)
      && score === witness.score && outcome === (witness.win ? 'won' : 'lost')),
    'Browser-adapter replay differs from the authored witness');
    return browserAdapterCard(env.identity, adapter, card.adapter.sha256, { seed, actions, observationSha256, ending });
  } finally { env.close(); }
}

async function workerMain({ root, manifest, port, signal }) {
  let browser, server, context;
  const send = (reply) => {
    const wire = JSON.stringify(reply);
    port.postMessage(Buffer.byteLength(wire) <= MAX_REPLY ? wire
      : JSON.stringify({ error: 'Wrapped environment reply exceeds 8 MiB' }));
    Atomics.store(signal, 0, 1);
    Atomics.notify(signal, 0);
  };
  const close = async () => {
    await context?.close().catch(() => {});
    await browser?.close().catch(() => {});
    await server?.close().catch(() => {});
  };
  try {
    browser = await openBrowser(undefined, { manifest });
    server = await serve(root, { scope: 'game' });
    const game = await openWrappedPage(browser, server, manifest);
    context = game.context;
    send({ ready: true });
    port.on('message', async ([operation, argument]) => {
      try {
        if (operation === 'close') {
          await close();
          send({ value: null });
          port.close();
          return;
        }
        assert(OPERATIONS.includes(operation), 'Unknown browser operation');
        const value = await game.page.evaluate(([operation, argument]) => {
          const api = window.__GA__;
          if (operation === 'step' && !api.step(argument)) throw new Error('Illegal action or ended episode');
          const state = operation === 'reset' || operation === 'restore' ? api[operation](argument) : api.state();
          return { state, legal: api.legalActions(), snapshot: api.snapshot() };
        }, [operation, argument]);
        game.check();
        send({ value });
      } catch (error) {
        send({ error: error.message });
      }
    });
  } catch (error) {
    await close();
    send({ error: error.message });
    port.close();
  }
}

if (workerData?.gaWrap === true) await workerMain(workerData);

async function browserBridge(root, manifest) {
  const { port1, port2 } = new MessageChannel();
  const signal = new Int32Array(new SharedArrayBuffer(4));
  const worker = new Worker(new URL(import.meta.url), {
    workerData: { gaWrap: true, root, manifest, port: port2, signal },
    transferList: [port2],
    // A parent launched via node --input-type must still start this file as a module.
    execArgv: [],
  });
  const decode = (wire) => {
    const reply = JSON.parse(wire);
    if (reply.error) throw new UsageError(reply.error);
    return reply.value;
  };
  let closed = false, workerFailure;
  function dispose() {
    closed = true;
    port1.close();
    void worker.terminate();
  }
  try {
    const ready = await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Wrapped browser startup timed out')), TIMEOUT);
      const settle = (callback) => (value) => { clearTimeout(timeout); callback(value); };
      worker.on('error', (error) => { workerFailure = error; settle(reject)(error); });
      worker.on('exit', (code) => {
        workerFailure ??= new Error('Wrapped browser worker exited (' + code + ')');
        settle(reject)(workerFailure);
      });
      port1.once('message', settle(resolve));
    });
    decode(ready);
  } catch (error) {
    dispose();
    throw error;
  }
  function call(operation, argument) {
    assert(!closed, 'Wrapped environment is closed');
    if (workerFailure) throw workerFailure;
    Atomics.store(signal, 0, 0);
    port1.postMessage([operation, argument]);
    const reply = waitForWorkerReply(port1, signal, TIMEOUT);
    if (reply === undefined) {
      dispose();
      throw new UsageError('Wrapped browser operation timed out');
    }
    return decode(reply);
  }
  return { call, close() {
    if (closed) return;
    try { if (!workerFailure) call('close'); }
    finally { dispose(); }
  } };
}

export async function loadWrappedEnv(dir) {
  const { root, manifest } = loadPackage(dir);
  assert(manifest.wrap?.version === 1 && manifest.entry === 'game/index.html', 'Expected a ga wrap package');
  const { game: id, version, digest } = playableIdentity(root, manifest);
  const identity = { id, version, digest };
  const bridge = await browserBridge(root, manifest);
  let current;
  function requireReady() { assert(current, 'Reset the environment first'); }
  function oneSeat(seat) { assert(seat === undefined || seat === SEAT, 'Unknown seat ' + seat); }
  function read() {
    requireReady();
    return bridge.call('read');
  }
  function invoke(operation, argument) {
    current = null;
    current = bridge.call(operation, argument);
    return current;
  }
  function view({ state, legal }) {
    return { seat: SEAT, observation: state, legal, active: state.status === 'playing' ? [SEAT] : [],
      status: state.status };
  }
  function verify({ state }) {
    const { outcome, score } = state;
    if (outcome === 'playing') return null;
    return { success: outcome === 'won', outcome: outcome === 'horizon' ? 'draw' : outcome, score };
  }
  function reset(options = {}) {
    const { seed = 1, split, difficulty, scenario } = typeof options === 'number' ? { seed: options } : options;
    assert(Number.isSafeInteger(seed), 'Seed must be an integer');
    assert(split === undefined && difficulty === undefined && scenario === undefined,
      'Wrapped games accept a seed without a task split, scenario or difficulty');
    return view(invoke('reset', seed));
  }
  function step({ action, seat, moves } = {}) {
    requireReady();
    oneSeat(seat);
    assert(moves === undefined && (typeof action === 'string' || (typeof action?.id === 'string' && action.params === undefined)),
      'Submit one discrete wrapped action');
    const id = typeof action === 'string' ? action : action.id;
    assert(current.legal.some((move) => move.id === id), 'Illegal action or ended episode');
    const sample = invoke('step', id);
    const transition = view(sample);
    return { ...transition, rewards: { [SEAT]: sample.state.reward }, outcomes: { [SEAT]: verify(sample) },
      tags: { [SEAT]: [] }, terminated: !transition.active.length };
  }
  function snapshot() {
    return { format: 'ga.env.snapshot.v1', game: identity, task: null, state: read().snapshot };
  }
  function restore(saved) {
    assert(saved?.format === 'ga.env.snapshot.v1' && saved.task === null &&
      Object.entries(identity).every(([key, value]) => saved.game?.[key] === value), 'Incompatible snapshot');
    return view(invoke('restore', saved.state));
  }
  return { identity, manifest, mode: 'turn', reset, step, snapshot, restore, close: bridge.close,
    observe(seat) { oneSeat(seat); return read().state; },
    legal(seat) { oneSeat(seat); return read().legal; },
    verify(seat) { oneSeat(seat); return verify(read()); },
    active: () => view(read()).active,
    seats: () => { requireReady(); return [SEAT]; },
    hash: () => stateHash(read().state),
    api: { snapshot: () => read().snapshot },
    leakCheck() { throw new UsageError('An imported game needs an adapter review for hidden-state leaks'); },
  };
}

function seedsFor(args) {
  assert(!['split', 'difficulty', 'scenario', 'ladder', 'checkpoints'].some((arg) => Object.hasOwn(args, arg)),
    'Wrapped games have no task split, difficulty scale, scenario, ladder or checkpoint policy');
  const count = Number(args.n ?? 40);
  const offset = Number(args.offset ?? 0);
  const seeds = args.seeds === undefined ? null : String(args.seeds).split(',').map((value) =>
    /^-?\d+$/.test(value) ? Number(value) : NaN);
  assert(!seeds || (args.n === undefined && args.offset === undefined && seeds.length > 0 &&
    seeds.every(Number.isSafeInteger) && new Set(seeds).size === seeds.length), 'Provide distinct integer seeds or use --n and --offset');
  assert(seeds || (Number.isSafeInteger(count) && count > 0 && count <= 100000 &&
    Number.isSafeInteger(offset) && offset >= 0 && Number.isSafeInteger(offset + count)), 'Invalid seed sample');
  return (seeds ?? Array.from({ length: count }, (_, index) => 1 + offset + index)).map((seed) => ({ seed }));
}

export async function wrappedEnvCommand(cmd, dir, args) {
  if (cmd === 'window' || cmd === 'evolve') throw new UsageError('Wrapped games have no authored difficulty scale or task splits');
  const tasks = cmd === 'arena' ? seedsFor(args) : null;
  const env = await loadWrappedEnv(dir);
  try {
    if (cmd === 'env') {
      if (args.http === undefined) await serveStdio(env);
      else {
        const server = await serveHTTP(env, args.http === true ? 0 : Number(args.http));
        console.log(server.url);
        await server.closed;
      }
      return 0;
    }
    const names = [...new Set(String(args.policies ?? 'random').split(',').filter(Boolean))];
    assert(names.length && !names.includes('informed'), 'Choose random, idle, or an explicit policy file');
    const options = { keepTrace: Boolean(args.trace) };
    if (Object.hasOwn(args, 'model-timeout')) {
      options.modelTimeout = Number(args['model-timeout']);
      validateModelTimeout(options.modelTimeout);
    }
    const table = [];
    for (const name of names) table.push(await evaluatePolicy(dir, env, name, tasks, options));
    const report = { game: env.identity, seats: 1, tasks, n: tasks.length, table };
    if (args.trace) await writeFile(args.trace, JSON.stringify(report) + '\n', { flag: 'wx' });
    console.log(JSON.stringify({ ...report, table: table.map(({ episodes, ...row }) => row) }, null, 2));
    return 0;
  } finally { env.close(); }
}
