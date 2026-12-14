#!/usr/bin/env node
// Install the Game-Anything skills and instructions into a workspace for every supported coding agent.
//   node scripts/install-skills.mjs <workspace>
// scripts/install.sh installs the package first and then runs this from the installed package.
// Skills are copied, never linked: some hosts drop skills whose real path leaves their skill folder.
// Copies this script made are refreshed on reinstall; files and folders the workspace already owns are kept.
import {
  cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HOSTS } from '../harness/cli/lib/hosts.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
export const COPY_MARK = '.ga-copied-skill';
/** The skill folders the supported hosts read, e.g. .agents/skills, .claude/skills, .codebuddy/skills. */
export const SKILL_FOLDERS = [...new Set(HOSTS.map((entry) => entry.skills))];
const LINK = /(\]\()([^)\s#]+)(#[^)\s]*)?\)/g;

const isLink = (file) => { try { return lstatSync(file).isSymbolicLink(); } catch { return false; } };
const sameFolder = (a, b) => { try { return realpathSync(a) === realpathSync(b); } catch { return false; } };

// Node 20.10 lacks Dirent.parentPath, so walk by hand.
const markdownFiles = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const file = path.join(dir, entry.name);
  if (entry.isDirectory()) return markdownFiles(file);
  return entry.isFile() && entry.name.endsWith('.md') ? [file] : [];
});

/**
 * Rewrites relative links in a copied Markdown file so the ones leaving modes/guided/skills still reach the package.
 *
 * Args:
 *   text: File contents.
 *   source: Absolute path of the original file.
 *   copy: Absolute path of the copy.
 *   skills: Absolute path of the package's modes/guided/skills folder.
 */
export function rewriteLinks(text, source, copy, skills) {
  return text.replace(LINK, (whole, open, href, anchor = '') => {
    if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith('/')) return whole;
    const target = path.resolve(path.dirname(source), href);
    const inside = path.relative(skills, target);
    if (!inside.startsWith('..') && !path.isAbsolute(inside)) return whole;
    return `${open}${path.relative(path.dirname(copy), target).split(path.sep).join('/')}${anchor})`;
  });
}

/** Copies every package skill folder into dest, refreshing earlier copies and replacing earlier installer links. */
export function copySkills(pkg, dest, log = console.log, mode = 'auto') {
  if (isLink(dest) || isLink(path.dirname(dest))) { log(`kept existing skill directory: ${dest}`); return; }
  const skills = path.join(pkg, 'modes', 'guided', 'skills');
  mkdirSync(dest, { recursive: true });
  for (const entry of readdirSync(skills, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const native = mode === 'native';
    if (native && entry.name !== 'ga-start') continue;
    const from = native ? path.join(pkg, 'modes/native') : path.join(skills, entry.name);
    const to = path.join(dest, entry.name);
    const link = isLink(to);
    if (link || existsSync(to)) {
      if (!(link ? sameFolder(to, from) : existsSync(path.join(to, COPY_MARK)))) { log(`kept existing skill: ${to}`); continue; }
      rmSync(to, { recursive: true, force: true });
    }
    if (native) {
      mkdirSync(to);
      const skill = readFileSync(path.join(from, 'SKILL.md'), 'utf8').replace('name: ga-native', 'name: ga-start');
      writeFileSync(path.join(to, 'SKILL.md'), skill);
      cpSync(path.join(from, 'workflow.md'), path.join(to, 'workflow.md'));
    } else cpSync(from, to, { recursive: true });
    for (const file of markdownFiles(to)) {
      const text = readFileSync(file, 'utf8');
      const next = rewriteLinks(text, path.join(from, path.relative(to, file)), file, native ? from : skills);
      if (next !== text) writeFileSync(file, next);
    }
    writeFileSync(path.join(to, COPY_MARK), native ? 'native\n' : 'Copied by the Game-Anything installer; refreshed on reinstall.\n');
  }
  log(`skill setup complete in ${dest}`);
}

function writeInstructions(workspace, name, text, log) {
  const dest = path.join(workspace, name);
  if (existsSync(dest) || isLink(dest)) { log(`kept existing instructions: ${dest} (Game-Anything entry: ga-start)`); return; }
  writeFileSync(dest, text);
  log(`wrote ${dest}`);
}

/** Writes AGENTS.md, the one-line files that import it, and the skill copies for every host. */
export function installSkills(workspace, { pkg = ROOT, log = console.log, mode = 'auto' } = {}) {
  if (!['auto', 'native', 'guided'].includes(mode)) throw new Error('Unknown creation mode');
  const instructions = mode === 'auto' ? readFileSync(path.join(pkg, 'integrations/instructions.md'), 'utf8')
    : `Use Game-Anything in ${mode} mode. Run npx --no-install ga start <dir> "<request>" --mode ${mode}. Read node_modules/game-anything/modes/${mode}/SKILL.md. Resume with npx --no-install ga next <dir>.\n`;
  writeInstructions(workspace, 'AGENTS.md', instructions, log);
  for (const entry of HOSTS) {
    if (entry.importLine) writeInstructions(workspace, entry.instructions, `${entry.importLine}\n`, log);
  }
  for (const folder of SKILL_FOLDERS) copySkills(pkg, path.join(workspace, folder), log, mode);
}

if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [workspace, mode, ...extra] = process.argv.slice(2);
  if (!workspace || extra.length || (mode && !['native', 'guided', 'auto'].includes(mode))) {
    console.error('usage: install-skills.mjs <workspace> [auto|native|guided] (it installs for every supported coding agent)');
    process.exitCode = 2;
  } else installSkills(path.resolve(workspace), { mode });
}
