// Host-only task identity audit and the public Card Duel policy adapter.
import { readFile, realpath } from 'node:fs/promises';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';

const [operation, packagePath, rulePath] = process.argv.slice(2);
const root = await realpath(packagePath);

if (operation === 'audit') {
  const { describeTasks } = await import('../../cli/lib/arena.mjs');
  const { loadEnv } = await import('../../cli/lib/env.mjs');
  const { canonicalTaskFingerprint } = await import('../../evaluation/envgate.mjs');
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  const tasks = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  const env = await loadEnv(root);
  try {
    const rows = describeTasks(env, tasks).map(({ familyId = null, familySignature = null, ...task }) => {
      env.reset(task);
      return { task, familyId, familySignature, fingerprint: canonicalTaskFingerprint(env.snapshot()) };
    });
    process.stdout.write(JSON.stringify(rows) + '\n');
  } finally { await env.close(); }
} else if (operation === 'conditioned') {
  const { conditionPolicy } = await import(pathToFileURL(path.join(root, 'game/policy.mjs')));
  const choose = conditionPolicy(JSON.parse(await readFile(rulePath, 'utf8')));
  for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
    const { op, observation, legal } = JSON.parse(line);
    const result = op === 'reset' ? null : choose({ observation, legal });
    process.stdout.write(JSON.stringify(result) + '\n');
  }
} else {
  throw new Error('Expected audit or conditioned');
}
