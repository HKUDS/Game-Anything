import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { checkShards, testBatches, testFiles, testShards } from './test-plan.mjs';

const root = pathToFileURL(resolve('.') + sep);
const args = process.argv.slice(2);
try {
  const shardOption = args.find((arg) => arg.startsWith('--shard='));
  const checkOption = args.find((arg) => arg.startsWith('--check-shards='));
  const changed = args.includes('--changed');
  if ([Boolean(shardOption), Boolean(checkOption), changed].filter(Boolean).length > 1) {
    throw new Error('Choose one of --changed, --shard=INDEX/COUNT or --check-shards=COUNT');
  }

  const files = testFiles(root, { ci: Boolean(shardOption || checkOption) });
  let selected = files;
  let mode = 'all';
  if (checkOption) {
    const shards = testShards(files, Number(checkOption.split('=')[1]));
    checkShards(files, shards);
    console.log(`Verified all ${files.length} test files occur exactly once in ${shards.length} shards (${shards.map((shard) => shard.length).join(', ')})`);
  } else {
    if (shardOption) {
      const match = /^--shard=([1-9]\d*)\/([1-9]\d*)$/.exec(shardOption);
      if (!match) throw new Error('Use --shard=INDEX/COUNT with a 1-based index');
      const [, index, count] = match.map(Number);
      const shards = testShards(files, count);
      checkShards(files, shards);
      selected = shards[index - 1];
      if (!selected) throw new Error('Shard index is outside the shard count');
      mode = `shard ${index}/${count}`;
    }
    if (changed) {
      const { selectChanged } = await import('./test-changed.mjs');
      selected = await selectChanged(root, files);
      mode = 'changed files';
    }
    if (!selected.length) throw new Error('No test files selected');
    const localSlots = 2;
    const defaultConcurrency = Math.max(1, Math.min(localSlots, Math.floor(availableParallelism() / 2)));
    const concurrency = Number(process.env.GA_TEST_CONCURRENCY ?? (process.env.CI ? 2 : defaultConcurrency));
    if (!Number.isSafeInteger(concurrency) || concurrency < 1) {
      throw new Error('GA_TEST_CONCURRENCY must be a positive integer');
    }
    const nodeFlags = args.filter((arg) => arg !== '--changed' && arg !== '--list' && arg !== shardOption);
    console.log(`Selected ${selected.length}/${files.length} test files (${mode}, concurrency ${concurrency})`);
    if (args.includes('--list')) {
      for (const file of selected) console.log(file);
    } else {
      for (const batch of testBatches(selected, concurrency)) {
        console.log(`Running ${batch.files.length} test files (concurrency ${batch.concurrency})`);
        const child = spawn(process.execPath, ['--test', `--test-concurrency=${batch.concurrency}`, ...nodeFlags, ...batch.files],
          { cwd: root, stdio: 'inherit' });
        const interrupt = () => child.kill('SIGINT');
        const terminate = () => child.kill('SIGTERM');
        process.once('SIGINT', interrupt);
        process.once('SIGTERM', terminate);
        try {
          const status = await new Promise((resolve, reject) => {
            child.once('error', reject);
            child.once('exit', (code, signal) => resolve(code ?? (signal === 'SIGINT' ? 130 : 143)));
          });
          if (status) process.exitCode = status;
          if (child.signalCode || child.killed) break;
        } finally {
          process.removeListener('SIGINT', interrupt);
          process.removeListener('SIGTERM', terminate);
        }
      }
    }
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
