import { lstat, open, realpath } from 'node:fs/promises';
import { constants } from 'node:fs';
import path from 'node:path';

// Shared by package readers. Refuse links and special files below the selected root.
export async function openPackageFile(root, parts, { index = false } = {}) {
  if (!parts.every((part) => part && part !== '.' && part !== '..' && !/[\\/:\0]/.test(part))) {
    throw new Error('Invalid package path');
  }
  let file = root;
  let info = await lstat(root);
  for (const part of parts) {
    if (!info.isDirectory()) throw new Error('Invalid package directory');
    file = path.join(file, part);
    info = await lstat(file);
  }
  if (index && info.isDirectory()) {
    file = path.join(file, 'index.html');
    info = await lstat(file);
  }
  if (!info.isFile() || await realpath(file) !== file) throw new Error('Expected a regular package file');
  const handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const opened = await handle.stat();
    if (!opened.isFile() || opened.dev !== info.dev || opened.ino !== info.ino) {
      throw new Error('Package file changed during lookup');
    }
    return { file, handle, size: opened.size, mtimeMs: opened.mtimeMs };
  } catch (error) {
    await handle.close();
    throw error;
  }
}
