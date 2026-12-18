import { installRenovationTasks, renovationRulesHash } from '../../agent-api/js/renovation.mjs';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { realpath } from 'node:fs/promises';
import path from 'node:path';
import { createInterface } from 'node:readline';
import vm from 'node:vm';
import { MessageChannel, receiveMessageOnPort, Worker, workerData } from 'node:worker_threads';

import { runtimeSource } from '../../agent-api/js/env-runtime.mjs';
import { createPixelRenderer } from '../../agent-api/js/env-pixels.mjs';
export { seededRandom, stateHash } from '../../agent-api/js/env-runtime.mjs';

const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const check = (condition, message) => { if (!condition) throw new Error(message); };

const VM_CPU_LIMIT_US = 1_000_000;
// Node's VM watchdog counts wall time. Leave room for scheduler stalls while
// bounding hangs (including on Node releases without threadCpuUsage).
const VM_WALL_LIMIT_MS = 5000;
const WORKER_TIMEOUT = 10_000;
const MAX_SOURCE_BYTES = 4 * 1024 * 1024;
const MAX_MESSAGE_BYTES = 8 * 1024 * 1024;
const API_METHODS = ['reset', 'state', 'status', 'legalActions', 'step', 'progress', 'snapshot', 'restore', 'actionTags', 'phase'];
const ENV_METHODS = ['reset', 'observe', 'legal', 'tools', 'step', 'snapshot', 'restore', 'verify', 'leakCheck', 'active', 'seats', 'hash'];
const idleWorkers = new FinalizationRegistry((worker) => { void worker.terminate(); });

export function waitForWorkerReply(port, latch, timeout) {
  const deadline = performance.now() + timeout;
  // The latch only wakes this thread; the queued reply decides. The worker posts before it sets the latch,
  // so the set from an earlier message (such as the ready signal) can land after this request cleared it.
  // A set latch with no reply is therefore cleared and waited on again until the deadline.
  for (;;) {
    const reply = receiveMessageOnPort(port);
    if (reply) return reply.message;
    Atomics.store(latch, 0, 0);
    const queued = receiveMessageOnPort(port);
    if (queued) return queued.message;
    const remaining = deadline - performance.now();
    if (remaining <= 0 || Atomics.wait(latch, 0, 0, remaining) === 'timed-out') return;
  }
}

// This function and the runtime below it execute in the guest realm. The only values passed
// between the worker and the guest on each operation are primitive JSON strings.
function createBridge() {
  const parse = JSON.parse;
  const stringify = JSON.stringify;
  let runtime;
  return (wire, namespace) => {
    try {
      const [op, args] = parse(wire);
      if (op === 'init') {
        const [manifest, identity] = args;
        const name = manifest.env?.rulesGlobal;
        const rules = namespace ? namespace.rules ?? namespace.default
          : name ? window[name] : window.GAME_RULES ?? window.Switchyard;
        runtime = createRuntime(manifest, identity, window.GAKernel, rules);
        return stringify({ ok: true, value: { mode: runtime.mode, version: runtime.api.version } });
      }
      if (op.startsWith('pixels.')) {
        return stringify({ ok: true, value: runtime.pixelView(op.slice(7), ...args) });
      }
      const receiver = op.startsWith('api.') ? runtime.api : runtime;
      const method = op.startsWith('api.') ? op.slice(4) : op;
      return stringify({ ok: true, value: receiver[method](...args) });
    } catch (error) {
      return stringify({ ok: false, message: typeof error?.message === 'string' ? error.message : 'Rules operation failed' });
    }
  };
}

async function startEnvWorker() {
  const { sources, pixelSource, initial, port, latch } = workerData;
  const context = vm.createContext(Object.create(null), {
    codeGeneration: { strings: false, wasm: false }, microtaskMode: 'afterEvaluate',
  });
  const checkCpu = (start) => {
    if (!start) return;
    const { user, system } = process.threadCpuUsage(start);
    check(user + system <= VM_CPU_LIMIT_US, 'Environment exceeded its 1 s CPU execution budget');
  };
  const runScript = (script) => {
    const start = process.threadCpuUsage?.();
    const result = script.runInContext(context, { timeout: VM_WALL_LIMIT_MS });
    checkCpu(start);
    return result;
  };
  const run = (code, filename) => runScript(new vm.Script(code, { filename }));
  const dispatch = new vm.Script('__gaDispatch(__gaInput, globalThis.__gaModule)', { filename: 'ga-env-operation' });
  const fail = (message) => JSON.stringify({ ok: false, fatal: true, message });
  let renderer;
  function frameReply(input) {
    // Compile before a mutating operation. Rendering failures after a successful
    // step are reported beside the committed response, so callers never retry it blindly.
    try {
      check(pixelSource !== undefined, 'Package has no authorized pixel-v1 renderer');
      renderer ??= createPixelRenderer(pixelSource, VM_WALL_LIMIT_MS);
    } catch {
      return JSON.stringify({ ok: false, message: pixelSource === undefined
        ? 'Package has no authorized pixel-v1 renderer' : 'Invalid pixel-v1 renderer source' });
    }
    const packet = JSON.parse(invoke(input));
    if (!packet.ok) return JSON.stringify(packet);
    try {
      const start = process.threadCpuUsage?.();
      packet.value.frame = packet.value.frameError ? null : renderer(packet.value);
      checkCpu(start);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Pixel renderer failed';
      if (input.startsWith('["pixels.observe"')) return JSON.stringify({ ok: false, message });
      packet.value.frame = null;
      packet.value.frameError = { message };
    }
    const output = JSON.stringify(packet);
    return Buffer.byteLength(output) > MAX_MESSAGE_BYTES ? fail('Environment response exceeds 8 MiB') : output;
  }
  const invoke = (input) => {
    let output;
    try {
      Object.defineProperty(context, '__gaInput', { value: input, configurable: true });
      output = runScript(dispatch);
    } catch {
      // A value thrown by a game may have getters. Keep its inspection inside the VM.
      return fail('Environment operation timed out or could not complete inside the sandbox');
    }
    if (typeof output !== 'string' || Buffer.byteLength(output) > MAX_MESSAGE_BYTES) {
      return fail('Invalid environment response or response exceeds 8 MiB');
    }
    return output;
  };
  let stage = 'could not initialize its sandbox';
  try {
    run(`var window = Object.create(null);
      delete globalThis.SharedArrayBuffer;
      delete globalThis.Atomics;
      delete globalThis.WebAssembly;
      const __gaDispatch = (() => {
        ${runtimeSource}
        return (${createBridge.toString()})();
      })();`, 'ga-env-bootstrap');
    stage = 'could not load game/ga-kernel.js within its execution budget';
    run(sources[0], 'game/ga-kernel.js');
    stage = 'could not load game/rules.js within its execution budget';
    let classic;
    try { classic = new vm.Script(sources[1], { filename: 'game/rules.js' }); }
    catch (error) {
      if (!/^export\s/m.test(sources[1])) throw error;
    }
    if (classic) runScript(classic);
    else {
      stage = 'ES module rules require node --experimental-vm-modules';
      check(vm.SourceTextModule, stage);
      stage = 'could not load self-contained ES module rules within their execution budget';
      const module = new vm.SourceTextModule(sources[1], { context, identifier: 'game/rules.js' });
      await module.link(() => { throw new Error('Bundle rule imports into game/rules.js'); });
      const start = process.threadCpuUsage?.();
      await module.evaluate({ timeout: VM_WALL_LIMIT_MS });
      checkCpu(start);
      Object.defineProperty(context, '__gaModule', { value: module.namespace });
    }
    stage = 'could not build its rules runtime within the execution or message budget';
    port.postMessage(invoke(initial));
  } catch {
    port.postMessage(fail('Environment ' + stage));
    port.close();
    return;
  }
  port.on('message', (input) => {
    // Publish the reply before marking this request complete.
    port.postMessage(input.startsWith('["pixels.') ? frameReply(input) : invoke(input));
    Atomics.store(latch, 0, 1);
    Atomics.notify(latch, 0);
  });
}

if (workerData?.gaHeadlessEnv === true) await startEnvWorker();

async function openEnvWorker(sources, manifest, identity, pixelSource) {
  const { port1, port2 } = new MessageChannel();
  const latch = new Int32Array(new SharedArrayBuffer(4));
  const worker = new Worker(new URL(import.meta.url), {
    workerData: { gaHeadlessEnv: true, sources, pixelSource, port: port2, latch,
      initial: JSON.stringify(['init', [manifest, identity]]) },
    transferList: [port2], env: {}, execArgv: vm.SourceTextModule ? ['--experimental-vm-modules'] : [],
    resourceLimits: { maxOldGenerationSizeMb: 128, maxYoungGenerationSizeMb: 16, stackSizeMb: 4 },
  });
  let fault;
  function close() {
    fault ??= new Error('Environment worker is closed');
    port1.close();
    void worker.terminate();
  }
  function decode(wire) {
    const result = JSON.parse(wire);
    if (!result.ok) {
      const error = new Error(result.message);
      if (result.fatal) { fault = error; close(); }
      throw error;
    }
    return result.value;
  }
  let meta;
  try {
    const wire = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Environment worker startup timed out')), WORKER_TIMEOUT);
      const finish = (callback) => (value) => { clearTimeout(timer); callback(value); };
      const rejectStartup = finish(reject);
      worker.on('error', (error) => { fault = error; rejectStartup(error); });
      worker.once('exit', (code) => {
        fault ??= new Error('Environment worker exited (' + code + ')');
        rejectStartup(fault);
      });
      port1.once('message', finish(resolve));
    });
    meta = decode(wire);
  } catch (error) {
    close();
    throw error;
  }
  worker.unref();
  port1.unref();

  function enqueue(op, args) {
    if (fault) throw fault;
    const wire = JSON.stringify([op, args]);
    check(Buffer.byteLength(wire) <= MAX_MESSAGE_BYTES, 'Environment request exceeds 8 MiB');
    Atomics.store(latch, 0, 0);
    port1.postMessage(wire);
    const deadline = performance.now() + WORKER_TIMEOUT;
    return () => {
      const reply = waitForWorkerReply(port1, latch, deadline - performance.now());
      if (reply === undefined) {
        fault = new Error('Environment worker exceeded its time or memory budget');
        close();
        throw fault;
      }
      return decode(reply);
    };
  }
  const call = (op, args) => enqueue(op, args)();
  idleWorkers.register(call, worker, call);
  const methods = (names, prefix = '') => Object.fromEntries(names.map((name) => [name, (...args) => call(prefix + name, args)]));
  return {
    manifest, identity, mode: meta.mode, api: { version: meta.version, ...methods(API_METHODS, 'api.') },
    ...methods(ENV_METHODS), enqueue, failed: () => Boolean(fault),
    close: () => { idleWorkers.unregister(call); close(); },
  };
}

export async function loadEnv(dir) {
  const root = await realpath(dir);
  const { openPackageFile } = await import('../../core/runtime.mjs');
  async function read(parts, optional = false) {
    let opened;
    try { opened = await openPackageFile(root, parts); }
    catch (error) {
      if (error.code !== 'ENOENT') throw error;
      if (optional) return undefined;
      throw new Error(`Headless environments require ${parts.join('/')} in ${dir}`);
    }
    const { handle, size, file } = opened;
    try {
      check(size <= MAX_SOURCE_BYTES, 'Environment source exceeds 4 MiB: ' + file);
      const data = Buffer.alloc(size + 1);
      let offset = 0;
      while (offset < data.length) {
        const { bytesRead } = await handle.read(data, offset, data.length - offset, offset);
        if (!bytesRead) break;
        offset += bytesRead;
      }
      check(offset === size, 'Environment source changed while reading: ' + file);
      return data.toString('utf8', 0, size);
    } finally { await handle.close(); }
  }
  const [manifestText, ...sources] = await Promise.all([
    read(['ga.json']), read(['game', 'ga-kernel.js']), read(['game', 'rules.js']),
  ]);
  const manifest = JSON.parse(manifestText);
  const renovation = manifest.id === 'wreck-it' && createHash('sha256').update(sources[1]).digest('hex') === renovationRulesHash;
  if (renovation) sources[1] += '\n;(' + installRenovationTasks.toString() + ')();';
  const pixelSource = manifest.env?.pixels?.version === 1 ? await read(['game', 'ga-pixels.js'], true) : undefined;
  const digest = createHash('sha256')
    .update(JSON.stringify([sources, manifest.env ?? null, ...(pixelSource === undefined ? [] : [pixelSource])])).digest('hex');
  const identity = Object.freeze({ id: manifest.id, version: manifest.version, digest });
  const openPeer = () => openEnvWorker(sources, manifest, identity, pixelSource);
  const env = await openPeer();
  return { ...env, openPeer, renovation };
}

const MAX_REQUEST = 4 * 1024 * 1024;
const MAX_BATCH_ENVS = 16;
const batchOps = new Map([['reset-batch', 'reset'], ['step-batch', 'step'], ['observe-batch', 'observe']]);
const errorResult = (error) => ({ message: error.message });
const validEnv = (env) => Number.isInteger(env) && env >= 0 && env < MAX_BATCH_ENVS;

function transportCall(op, params) {
  if (op === 'observe' && params.view === 'pixels-v1') return ['pixels.observe', [params.seat]];
  if (op !== 'observe' && Object.hasOwn(params, 'pixels')) {
    const { pixels, ...options } = params;
    check(isRecord(pixels) && pixels.version === 1 && typeof pixels.seat === 'string',
      'Pixels need version 1 and an explicit seat');
    return ['pixels.' + op, [pixels.seat, options]];
  }
  return [op, op === 'observe' ? [params.seat, params.view] : [params]];
}

async function runBatch(slots, openPeer, op, items) {
  check(Array.isArray(items) && items.length >= 1 && items.length <= MAX_BATCH_ENVS,
    'Batch needs 1 to 16 items');
  const counts = new Map();
  for (const { env } of items.filter(isRecord)) counts.set(env, (counts.get(env) ?? 0) + 1);
  const pending = await Promise.all(items.map(async (item) => {
    const env = validEnv(item?.env) ? item.env : null;
    try {
      check(isRecord(item) && env !== null, 'Batch item needs an env index from 0 to 15');
      check(counts.get(env) === 1, 'Duplicate env index in batch');
      const params = item.params ?? {};
      check(isRecord(params), 'Expected object params');
      let peer = slots.get(env);
      if (!peer || peer.failed()) {
        check(op === 'reset', 'Reset this batch environment first');
        peer?.close();
        slots.delete(env);
        peer = await openPeer();
        slots.set(env, peer);
      }
      return { env, receive: peer.enqueue(...transportCall(op, params)) };
    } catch (error) { return { env, error: errorResult(error) }; }
  }));
  return pending.map(({ env, receive, error }) => {
    if (error) return { env, error };
    try { return { env, result: receive() }; }
    catch (failure) { return { env, error: errorResult(failure) }; }
  });
}

function protocol(env) {
  let closed = false;
  const slots = new Map();
  // HTTP requests can overlap while a batch starts its workers. Queue requests so
  // every worker has at most one outstanding operation and close follows prior work.
  let pending = Promise.resolve();
  async function handle(message) {
    const id = message?.id ?? null;
    try {
      check(isRecord(message) && !closed, 'Expected a request on an open environment');
      const p = message.params ?? {};
      check(isRecord(p), 'Expected object params');
      let result;
      switch (message.op) {
        case 'describe': result = { ...env.identity, ...(env.manifest.env ?? {}) }; break;
        case 'describe-batch':
          check(env.openPeer, 'Batch operations require a native environment');
          result = { version: 1, maxEnvs: MAX_BATCH_ENVS };
          break;
        case 'reset':
        case 'observe':
        case 'step': {
          const [op, args] = transportCall(message.op, p);
          if (op.startsWith('pixels.')) {
            check(env.enqueue, 'Pixel-v1 requires a native environment');
            result = env.enqueue(op, args)();
          } else result = env[op](...args);
          break;
        }
        case 'legal': result = env.legal(p.seat); break;
        case 'seats': result = env.seats(); break;
        case 'tools': result = env.tools(p.seat, p.legal !== false); break;
        case 'snapshot': result = env.snapshot(); break;
        case 'restore': result = env.restore(p.snapshot); break;
        case 'verify': result = env.verify(p.seat); break;
        case 'leak-check': result = env.leakCheck(); break;
        case 'close': result = null; closed = true; break;
        default: {
          const op = batchOps.get(message.op);
          check(op, 'Unknown operation');
          check(env.openPeer, 'Batch operations require a native environment');
          result = await runBatch(slots, env.openPeer, op, p.items);
        }
      }
      return { id, result };
    } catch (error) {
      return { id, error: errorResult(error) };
    }
  }
  return {
    request(message) {
      const response = pending.then(() => handle(message));
      pending = response.then(() => {}, () => {});
      return response;
    },
    close() {
      closed = true;
      for (const peer of slots.values()) peer.close();
      slots.clear();
    },
  };
}

async function exchange(body, transport) {
  try {
    check(Buffer.byteLength(body) <= MAX_REQUEST, 'Request exceeds 4 MiB');
    const message = JSON.parse(body);
    const response = await transport.request(message);
    return { response, closed: message?.op === 'close' && !response.error };
  } catch (error) {
    return { response: { id: null, error: errorResult(error) }, closed: false };
  }
}

export async function serveStdio(env, input = process.stdin, output = process.stdout) {
  const lines = createInterface({ input, crlfDelay: Infinity });
  const transport = protocol(env);
  try {
    for await (const line of lines) {
      const { response, closed } = await exchange(line, transport);
      await new Promise((resolve, reject) => output.write(JSON.stringify(response) + '\n',
        (error) => error ? reject(error) : resolve()));
      if (closed) { lines.close(); break; }
    }
  } finally {
    transport.close();
  }
}

export async function serveHTTP(env, port = 0) {
  const transport = protocol(env);
  const server = createServer(async (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    if (req.headers.host !== '127.0.0.1:' + req.socket.localPort || req.method !== 'POST' || req.url !== '/' || !/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) {
      res.writeHead(400).end(JSON.stringify({ id: null, error: { message: 'POST JSON to /' } }));
      return;
    }
    let body = '', size = 0;
    req.setEncoding('utf8');
    try {
      for await (const chunk of req) {
        size += Buffer.byteLength(chunk);
        if (size <= MAX_REQUEST) body += chunk;
      }
      if (size > MAX_REQUEST) {
        res.writeHead(413).end(JSON.stringify({ id: null, error: { message: 'Request exceeds 4 MiB' } }));
        return;
      }
      const { response, closed } = await exchange(body, transport);
      res.end(JSON.stringify(response), () => { if (closed) server.close(); });
    } catch { res.destroy(); }
  });
  server.once('close', () => transport.close());
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });
  return {
    url: 'http://127.0.0.1:' + server.address().port + '/',
    closed: new Promise((resolve) => server.once('close', resolve)),
    close: () => new Promise((resolve, reject) => server.close((error) =>
      error && error.code !== 'ERR_SERVER_NOT_RUNNING' ? reject(error) : resolve())),
  };
}
