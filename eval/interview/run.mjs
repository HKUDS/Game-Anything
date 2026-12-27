import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, stripVTControlCharacters } from 'node:util';
import { readClarifyReply, scoreClarify, scoreRequirements } from '../../harness/cli/lib/interview.mjs';
import { WORKBUDDY_BIN, WORKBUDDY_ENV } from '../../harness/cli/lib/session.mjs';
import { cases } from './cases.mjs';

const repo = fileURLToPath(new URL('../../', import.meta.url));
const readRepo = (relative) => readFileSync(path.join(repo, relative), 'utf8');
const writeJson = (file, value) => writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);

function promptFor(testCase) {
  const skill = readRepo('integrations/skills/game-anything/workflow.md')
    .split(/^## /m).find((section) => /^Ask once, at the start\r?\n/.test(section));
  if (!skill) throw new Error('Cannot find the "Ask once, at the start" section of the game-anything skill');
  const interview = readRepo('integrations/skills/game-anything/references/interview.md');
  const activity = readRepo('integrations/skills/ga-game-design/references/activity-first.md');
  return `Run only Game-Anything's kickoff Clarify step using the provided instructions. Use the owner's language. This is a text-only turn. Do not call tools, read files, implement anything, or send progress updates. Stop at the single user-facing message and wait for the owner's answers. Put each question on a numbered Markdown line ending in one question mark, followed by its choices on bullet lines or after the question mark. Prefix a separate assumption with "Default:" or "默认：". Existing prompt facts can be acknowledged in plain prose.\n\n## ${skill}\n${interview}\n${activity}\n\n## Owner's request\n${testCase.prompt}`;
}

export function decodeTurn(host, stdout) {
  const events = stripVTControlCharacters(stdout).split('\n').flatMap((line) => {
    if (!line.trimStart().startsWith('{')) return [];
    try { return [JSON.parse(line)]; } catch { return []; }
  });
  if (host === 'codex') {
    const items = events.filter((event) => event.type === 'item.completed').map(({ item }) => item);
    return {
      messages: items.filter(({ type }) => type === 'agent_message').map(({ text }) => text),
      usedTools: items.some(({ type }) => !['agent_message', 'reasoning', 'todo_list', 'error'].includes(type)),
      completed: events.some(({ type }) => type === 'turn.completed'),
    };
  }
  const turns = new Map();
  let usedTools = false;
  let fallback;
  for (const [index, event] of events.entries()) {
    if (event.type === 'assistant') {
      const { id, content = [] } = event.message ?? {};
      const text = content.filter(({ type }) => type === 'text').map((block) => block.text);
      if (text.length) {
        const key = id ?? index;
        const blocks = turns.get(key) ?? [];
        for (const block of text) if (!blocks.includes(block)) blocks.push(block);
        turns.set(key, blocks);
      }
      usedTools ||= content.some(({ type }) => type === 'tool_use');
    } else if (event.type === 'result' && event.subtype === 'success' && !event.is_error) {
      fallback = event.result ?? '';
    }
  }
  return {
    messages: turns.size ? [...turns.values()].map((blocks) => blocks.join('\n')) : fallback ? [fallback] : [],
    usedTools,
    completed: fallback !== undefined,
  };
}

const loginNeeded = /authentication required|use \/login|not logged in|not signed in|please (?:log|sign) in|login (?:required|first)|no (?:valid )?(?:login session|credentials)|请先登录|尚未登录|未登录|登录已过期/iu;

export function workBuddySkipReason(run, turn) {
  if (run.error?.code === 'ENOENT') return 'The desktop host CLI is unavailable';
  if (!turn.completed && loginNeeded.test(`${run.stdout ?? ''}\n${run.stderr ?? ''}`)) return 'The desktop host requires login';
  return undefined;
}

function runHost(host, model, prompt, cwd, timeout) {
  const codex = host === 'codex';
  const bin = codex ? 'codex' : WORKBUDDY_BIN;
  const args = codex
    ? ['exec', '--ephemeral', '--json', '--color', 'never', '--skip-git-repo-check', '--sandbox', 'read-only']
    : ['-p', '--verbose', '--output-format', 'stream-json', '--tools', '', '--no-session-persistence',
      '--strict-mcp-config', '--mcp-config', '{"mcpServers":{}}'];
  if (model) args.push('--model', model);
  args.push('--', prompt);
  const started = Date.now();
  const result = spawnSync(bin, args, {
    cwd, timeout, maxBuffer: 8 * 1024 * 1024, encoding: 'utf8',
    env: { ...process.env, ...(codex ? {} : WORKBUDDY_ENV) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return { ...result, elapsedMs: Date.now() - started };
}

function main() {
  const { values, positionals } = parseArgs({ options: {
    host: { type: 'string', default: 'codex' }, case: { type: 'string' }, model: { type: 'string' },
    out: { type: 'string' }, timeout: { type: 'string', default: '120000' },
    requirements: { type: 'string' }, list: { type: 'boolean' },
  } });
  if (positionals.length) throw new Error('unexpected positional arguments');
  if (values.list) {
    for (const { id, prompt } of cases) console.log(`${id}\t${prompt}`);
    return;
  }
  const selected = values.case ? cases.filter(({ id }) => id === values.case) : cases;
  if (!selected.length) throw new Error(`unknown case ${values.case}`);
  if (values.requirements) {
    if (!values.case) throw new Error('--requirements needs --case');
    const [testCase] = selected;
    const contract = JSON.parse(readFileSync(values.requirements, 'utf8'));
    const score = scoreRequirements(contract, testCase.answers);
    if (typeof contract?.userWords !== 'string' || !contract.userWords.startsWith(`${testCase.prompt}\n`)) {
      score.pass = false;
      score.issues.push('the original prompt is missing from userWords');
    }
    if (readClarifyReply(contract?.userWords).reply.trim() !== testCase.reply) {
      score.pass = false;
      score.issues.push('the full simulated reply is missing from userWords');
    }
    console.log(JSON.stringify(score, null, 2));
    process.exitCode = score.pass ? 0 : 1;
    return;
  }
  const { host, model } = values;
  if (!['codex', 'workbuddy'].includes(host)) throw new Error('--host must be `codex` or `workbuddy`');
  const timeout = Number(values.timeout);
  if (!Number.isSafeInteger(timeout) || timeout < 1) throw new Error('--timeout must be positive milliseconds');
  const base = path.join(repo, '.ga-tmp', 'interview');
  mkdirSync(base, { recursive: true });
  const out = values.out ? path.resolve(values.out) : mkdtempSync(path.join(base, `${host}-`));
  mkdirSync(out, { recursive: true });
  const rows = [];
  let skipReason;
  for (const testCase of selected) {
    const { id, rubric } = testCase;
    const directory = path.join(out, id);
    mkdirSync(directory, { recursive: true });
    const prompt = promptFor(testCase);
    writeFileSync(path.join(directory, 'prompt.md'), prompt);
    const record = { id, host, model: model ?? null, timeoutMs: timeout };
    if (!skipReason) {
      const cwd = mkdtempSync(path.join(base, 'workspace-'));
      const run = runHost(host, model, prompt, cwd, timeout);
      const stdout = run.stdout ?? '';
      const stderr = run.stderr ?? '';
      writeFileSync(path.join(directory, 'stdout.log'), stdout);
      writeFileSync(path.join(directory, 'stderr.log'), stderr);
      Object.assign(record, { elapsedMs: run.elapsedMs, exitCode: run.status, signal: run.signal });
      const turn = decodeTurn(host, stdout);
      if (host === 'workbuddy') skipReason = workBuddySkipReason(run, turn);
      if (!skipReason && (run.error || run.status !== 0 || !turn.completed)) {
        Object.assign(record, { status: 'ERROR', reason: run.error?.code ?? 'host turn did not complete' });
      } else if (!skipReason) {
        const score = scoreClarify(turn.messages, rubric);
        if (turn.usedTools) {
          score.pass = false;
          score.issues.push('assistant called tools during the clarify-only turn');
        }
        writeJson(path.join(directory, 'messages.json'), turn.messages);
        Object.assign(record, { status: score.pass ? 'PASS' : 'FAIL', score });
      }
    }
    if (skipReason) Object.assign(record, { status: 'SKIP', reason: skipReason });
    writeFileSync(path.join(directory, 'owner-reply.txt'), `${testCase.reply}\n`);
    rows.push(record);
    console.log(`${record.status}\t${host}\t${id}${record.reason ? `\t${record.reason}` : ''}`);
    writeJson(path.join(directory, 'result.json'), record);
  }
  writeJson(path.join(out, 'results.json'), rows);
  console.log(`Evidence saved in ${out}`);
  process.exitCode = rows.some(({ status }) => status === 'FAIL' || status === 'ERROR') ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(); } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
