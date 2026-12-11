import { createHash } from 'node:crypto';
import { link, mkdir, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import { serve, UsageError } from './runtime.mjs';

const firstPort = 22000;
const portCount = 10000;

// Local previews keep a stable origin. Verification can still open ephemeral servers.
export async function bindPreviewOrigin(source, listen, { scope, env = process.env } = {}) {
  const stateHome = env.XDG_STATE_HOME;
  const state = path.isAbsolute(stateHome || '') ? stateHome : path.join(homedir(), '.local', 'state');
  const directory = path.join(state, 'game-anything', 'preview-origins');
  const identity = createHash('sha256').update(scope ? scope + '\0' : '').update(await realpath(source)).digest('hex');
  const address = path.join(directory, identity);

  const assignedPort = async () => {
    const stored = await readFile(address, 'utf8').catch((error) => {
      if (error.code !== 'ENOENT') throw error;
      return null;
    });
    if (stored === null) return null;
    const port = Number(stored);
    if (!Number.isInteger(port) || port < firstPort || port >= firstPort + portCount) {
      throw new UsageError(`Invalid saved preview port in ${address}`);
    }
    return port;
  };
  const bind = (port) => listen(port).catch((error) => {
    if (error.code !== 'EADDRINUSE') throw error;
    throw new UsageError(`Saved preview port ${port} is in use. Close the process using it before restarting this preview.`);
  });

  await mkdir(directory, { recursive: true, mode: 0o700 });
  const existing = await assignedPort();
  if (existing !== null) return bind(existing);

  const offset = Number.parseInt(identity.slice(0, 8), 16) % portCount;
  for (let i = 0; i < portCount; i++) {
    const port = firstPort + (offset + i) % portCount;
    const claim = path.join(directory, String(port));
    try {
      await mkdir(claim, { mode: 0o700 });
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      continue;
    }

    let server;
    let assigned = false;
    try {
      server = await listen(port);
      const reservation = path.join(claim, 'port');
      await writeFile(reservation, String(port), { mode: 0o600 });
      // Publish only a complete reservation. A simultaneous start can publish the same
      // game's address first, in which case this process releases its unused port.
      await link(reservation, address);
      assigned = true;
      return server;
    } catch (error) {
      if (server && error.code === 'EEXIST') break;
      if (server || error.code !== 'EADDRINUSE') throw error;
    } finally {
      if (!assigned) {
        await server?.close();
        await rm(claim, { recursive: true, force: true });
      }
    }
  }

  const concurrent = await assignedPort();
  if (concurrent !== null) return bind(concurrent);
  throw new UsageError('No free loopback port for a persistent game preview');
}

export function servePreview(root, source = root, options) {
  return bindPreviewOrigin(source, (port) => serve(root, { ...options, port }));
}
