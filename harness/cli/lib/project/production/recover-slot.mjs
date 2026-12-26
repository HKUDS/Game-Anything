// Inspect a local campaign slot. Releasing a dead writer requires its exact marker.
// Never use a PID from a different host or PID namespace.
import fs from 'node:fs';
import path from 'node:path';

function inspect(args) {
  const [directory, flag, expected] = args;
  if (!directory || !(args.length === 1 || (args.length === 3 && flag === '--release')))
    throw Error('Usage: node recover-slot.mjs SLOT_DIRECTORY [--release OWNER]');
  const slot = fs.realpathSync(directory);
  if (path.basename(path.dirname(path.dirname(slot))) !== 'ga_campaign')
    throw Error('Expected a ga_campaign/<campaign>/<slot> directory');
  const lock = path.join(slot, 'writer.lock');
  const stat = fs.lstatSync(lock, { throwIfNoEntry: false });
  if (!stat) {
    if (expected) throw Error('No matching writer');
    return { slot, status: 'unlocked' };
  }
  if (!stat.isDirectory()) throw Error('Expected an unlinked writer directory');
  const files = fs.readdirSync(lock);
  const owner = files[0];
  const match = /^owner-([1-9][0-9]{0,9})-[0-9a-f]{32}$/.exec(owner);
  if (files.length !== 1 || !match || !fs.lstatSync(path.join(lock, owner)).isFile())
    throw Error('Unrecognized writer marker. Preserve the slot for manual review');
  if (expected && expected !== owner) throw Error('Writer changed. Inspect the slot again');
  const pid = Number(match[1]);
  let status = 'active';
  try {
    process.kill(pid, 0);
  } catch (e) {
    if (e.code !== 'ESRCH') throw e;
    status = 'abandoned';
  }
  if (!expected) return { slot, status, owner, pid };
  if (status !== 'abandoned') throw Error('Writer is still active');
  const archive = fs.mkdtempSync(path.join(slot, owner + '.abandoned-'));
  for (const name of ['0.save', '1.save', '0.save.tmp', '1.save.tmp']) {
    const file = path.join(slot, name);
    const info = fs.lstatSync(file, { throwIfNoEntry: false });
    if (!info) continue;
    if (!info.isFile()) throw Error('Unexpected bank entry ' + name);
    fs.copyFileSync(file, path.join(archive, name), fs.constants.COPYFILE_EXCL);
  }
  // Move only the exact abandoned token. A later nonempty lock cannot
  // be removed by rmdir, even if another process starts immediately.
  fs.renameSync(path.join(lock, owner), path.join(archive, owner));
  try {
    fs.rmdirSync(lock);
  } catch (e) {
    if (!['ENOENT', 'ENOTEMPTY', 'EEXIST'].includes(e.code)) throw e;
  }
  return { slot, status: 'released', owner, archive };
}
try {
  console.log(JSON.stringify(inspect(process.argv.slice(2))));
} catch (e) {
  console.error(e.message);
  process.exitCode = 4;
}
