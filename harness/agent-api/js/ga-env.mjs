import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const defaultCommand = fileURLToPath(new URL('../../cli/lib/commands-env.mjs', import.meta.url));

class GAClient {
  #id = 0;
  #pending = Promise.resolve();
  #closing;
  #shutdown;
  constructor(exchange, shutdown = send => send()) {
    this.exchange = exchange;
    this.#shutdown = shutdown;
  }
  request(op, params = {}) {
    if (op === 'close') return this.#closing ??= this.#shutdown(() => this.#enqueue(op, params));
    if (this.#closing) return Promise.reject(new Error('Environment is closed'));
    return this.#enqueue(op, params);
  }
  #enqueue(op, params) {
    const id = ++this.#id;
    let message, serializationError;
    const result = this.#pending.then(async () => {
      if (message === undefined) throw serializationError;
      const reply = await this.exchange(message);
      // The transport can reject an oversized message before parsing its id.
      if (reply.id === null && reply.error) throw new Error(reply.error.message);
      if (reply.id !== id) throw new Error('Environment response id mismatch');
      if (reply.error) throw new Error(reply.error.message);
      return reply.result;
    });
    this.#pending = result.catch(() => {});
    // Reserve the queue slot before toJSON can enqueue another request. Snapshot
    // now, but deliver serialization errors only when this request gets its turn.
    try { message = JSON.stringify({ id, op, params }); }
    catch (error) { serializationError = error; }
    return result;
  }
  describe() { return this.request('describe'); }
  describeBatch() { return this.request('describe-batch'); }
  reset(options) { return this.request('reset', options); }
  resetBatch(items) { return this.request('reset-batch', { items }); }
  observe(seat, view) { return this.request('observe', { seat, view }); }
  observeBatch(items) { return this.request('observe-batch', { items }); }
  legal(seat) { return this.request('legal', { seat }); }
  step(action, seat, clock) { return this.request('step', { ...clock, action, seat }); }
  stepMoves(moves, clock) { return this.request('step', { ...clock, moves }); }
  stepBatch(items) { return this.request('step-batch', { items }); }
  snapshot() { return this.request('snapshot'); }
  restore(snapshot) { return this.request('restore', { snapshot }); }
  verify(seat) { return this.request('verify', { seat }); }
  close() { return this.request('close'); }
}

export function connectHTTP(url) {
  return new GAClient(async (message) => {
    const response = await fetch(url, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: message,
    });
    return response.json();
  });
}

export function connectStdio(dir, { command = process.execPath, args = [defaultCommand, 'env', dir] } = {}) {
  const child = spawn(command, args, { stdio: ['pipe', 'pipe', 'inherit'] });
  const lines = createInterface({ input: child.stdout, crlfDelay: Infinity });
  const iterator = lines[Symbol.asyncIterator]();
  let fault;
  child.on('error', (error) => { fault = error; });
  child.stdin.on('error', (error) => { fault = error; });
  const ended = new Promise((resolve) => child.once('close', resolve));
  return new GAClient(async (message) => {
    if (fault) throw fault;
    child.stdin.write(message + '\n');
    const { value, done } = await iterator.next();
    if (done) throw fault || new Error('Environment process exited');
    return JSON.parse(value);
  }, async (send) => {
    if (child.exitCode === null && child.signalCode === null) {
      try { await send(); }
      finally { child.stdin.end(); }
    }
    await ended;
  });
}
