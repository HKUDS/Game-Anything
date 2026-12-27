import fs from 'node:fs';
import { modules } from './catalog.mjs';

export async function command({
  _: [tool, action],
  input,
  dir,
  out,
  json,
  packet,
  'trusted-package': trusted,
  informed,
}) {
  let fd;
  try {
    if (!Object.hasOwn(modules, tool) || !modules[tool][0].split(' ').includes(action))
      throw Error('Unknown action for ' + tool);
    if (tool === 'backend' && out) throw Error('Read the foreground service URL from stdout');
    if (out && fs.existsSync(out)) throw Error('Choose an unused --out file');
    const data = input ? JSON.parse(fs.readFileSync(input, 'utf8')) : {};
    const { execute } = await import('./' + tool + '.mjs');
    // Reserve output before any durable operation, including across concurrent callers.
    const extra = packet ? JSON.parse(fs.readFileSync(packet, 'utf8')) : undefined;
    if (out) fd = fs.openSync(out, 'wx', 0o600);
    const result = await execute(action, data, dir, extra, trusted, informed);
    const body = JSON.stringify(result, null, json ? 0 : 2) + '\n';
    if (out) fs.writeFileSync(fd, body);
    else process.stdout.write(body);
    return 0;
  } catch (error) {
    if (fd !== undefined) {
      const file = fs.fstatSync(fd),
        onDisk = fs.lstatSync(out, { throwIfNoEntry: false });
      if (onDisk?.dev === file.dev && onDisk.ino === file.ino && file.size === 0) fs.unlinkSync(out);
    }
    console.error(JSON.stringify({ status: 'failed', message: error.message }));
    return 2;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}
