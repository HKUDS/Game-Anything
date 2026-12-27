#!/usr/bin/env node
import { parseArgs } from 'node:util';
import fs from 'node:fs';
import { command } from './cli.mjs';
import { modules } from './catalog.mjs';
const tool = JSON.parse(fs.readFileSync(new URL('../../../../package.json', import.meta.url)))
  .name.split('/')
  .at(-1);
try {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      input: { type: 'string' },
      ...(tool === 'backend' ? {} : { out: { type: 'string' } }),
      dir: { type: 'string' },
      ...(tool === 'npc' ? { 'trusted-package': { type: 'boolean' }, informed: { type: 'boolean' } } : {}),
      ...(['collab', 'npc'].includes(tool) ? { packet: { type: 'string' } } : {}),
      json: { type: 'boolean' },
      help: { type: 'boolean' },
    },
  });
  if (values.help)
    console.log(
      'ga-' +
        tool +
        ' ' +
        modules[tool][0].split(' ').join('|') +
        ' [--input FILE] [--dir DIR]' +
        (tool === 'backend' ? '' : ' [--out FILE]') +
        (tool === 'collab'
          ? ' [--packet FILE]'
          : tool === 'npc'
            ? ' [--trusted-package] [--informed] [--packet FILE]'
            : ''),
    );
  else {
    if (positionals.length !== 1) throw Error('Supply a single action. See --help.');
    process.exitCode = await command({ ...values, _: [tool, positionals[0]] });
  }
} catch (e) {
  console.error(e.message);
  process.exitCode = 2;
}
