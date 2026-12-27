#!/usr/bin/env node
// Install the Game-Anything skills and instructions into a workspace for every supported coding agent.
//   node scripts/install-skills.mjs <workspace>
// scripts/install.sh installs the package first and then runs this from the installed package.
// Skills are copied, never linked: some hosts drop skills whose real path leaves their skill folder.
// Copies this script made are refreshed on reinstall; files and folders the workspace already owns are kept.
import {
  cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, mkdtempSync, rmSync, writeFileSync,
} from 'node:fs';
import {createHash} from 'node:crypto';
import {registerGameHost} from './register-game-host.mjs';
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
 * Rewrites relative links in a copied Markdown file so the ones leaving integrations/skills still reach the package.
 *
 * Args:
 *   text: File contents.
 *   source: Absolute path of the original file.
 *   copy: Absolute path of the copy.
 *   skills: Absolute path of the package's integrations/skills folder.
 */
export function rewriteLinks(text, source, copy, skills, local = () => true) {
  return text.replace(LINK, (whole, open, href, anchor = '') => {
    if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith('/')) return whole;
    const target = path.resolve(path.dirname(source), href);
    const inside = path.relative(skills, target);
    if (!inside.startsWith('..') && !path.isAbsolute(inside) && local(inside)) return whole;
    return `${open}${path.relative(path.dirname(copy), target).split(path.sep).join('/')}${anchor})`;
  });
}

function sameTree(source,target,root=true){
  const files=readdirSync(source);
  if(files.length+(root?1:0)!==readdirSync(target).length)return false;
  return files.every(name=>{
    const a=path.join(source,name),b=path.join(target,name);
    const st=lstatSync(b,{throwIfNoEntry:false});
    if(!st)return false;
    if(lstatSync(a).isDirectory())return st.isDirectory()&&sameTree(a,b,false);
    return st.isFile()&&st.size===lstatSync(a).size&&readFileSync(a).equals(readFileSync(b));
  });
}

/** Copies every package skill folder into dest, refreshing earlier copies and replacing earlier installer links. */
export function copySkills(pkg, dest, log = console.log) {
  if (isLink(dest) || isLink(path.dirname(dest))) { log(`kept existing skill directory: ${dest}`); return; }
  const skills = path.join(pkg, 'integrations/skills');
  mkdirSync(dest, { recursive: true });
  const names = readdirSync(skills);
  let backup;
  function archive(file,name) {
    backup??=mkdtempSync(path.join(path.dirname(dest),'ga-retired-'));
    renameSync(file,path.join(backup,name));
  }
  for (const entry of readdirSync(dest,{withFileTypes:true})) {
    if (names.includes(entry.name) || !entry.isDirectory()) continue;
    const old = path.join(dest,entry.name);
    if (existsSync(path.join(old,COPY_MARK))) archive(old,entry.name);
  }
  // Keep executable kits and CLI manuals at their package location. Relative
  // imports in those files rely on the surrounding harness and templates.
  const portable = (relative) => {
    const [name, folder] = relative.split(path.sep);
    if (!folder || folder === 'SKILL.md') return true;
    if (folder === 'examples') return name === 'ga-game-design';
    if (folder === 'genres') return true;
    if (folder !== 'references') return false;
    return !relative.endsWith('.md') ||
      !readFileSync(path.join(skills, relative), 'utf8').startsWith('<!-- package-only -->');
  };
  const staging = mkdtempSync(path.join(path.dirname(dest), 'ga-install-'));
  try {
    for (const name of names) {
      const from = path.join(skills,name);
      if (!lstatSync(from).isDirectory()) continue;
      const to = path.join(dest,name);
      const link = isLink(to);
      if (link ? !sameFolder(to,from) : existsSync(to) && !existsSync(path.join(to,COPY_MARK))) {
        log(`kept existing skill: ${to}`);
        continue;
      }
      const staged = path.join(staging,name);
      cpSync(from,staged,{recursive:true,filter:file=>portable(path.relative(skills,file))});
      for (const file of markdownFiles(staged)) {
        const rel = path.relative(staged,file);
        const text = readFileSync(file,'utf8');
        const next = rewriteLinks(text,path.join(from,rel),path.join(to,rel),skills,portable);
        if (next !== text) writeFileSync(file,next);
      }
      const marker = 'direct\n';
      if (link) rmSync(to);
      else if (existsSync(to)) {
        const mark = path.join(to,COPY_MARK);
        if (lstatSync(mark).isFile() && readFileSync(mark,'utf8')===marker && sameTree(staged,to)) continue;
        archive(to,name);
      }
      writeFileSync(path.join(staged,COPY_MARK),marker);
      renameSync(staged,to);
    }
  } finally {
    rmSync(staging,{recursive:true,force:true});
  }
  if(backup)log('Archived previous skills in '+backup);
  log(`skill setup complete in ${dest}`);
}

function writeInstructions(workspace, name, text, log) {
  const dest = path.join(workspace, name);
  const stat=lstatSync(dest,{throwIfNoEntry:false});
  if (name==='AGENTS.md' && stat?.isFile() && stat.nlink===1) {
    const prior=readFileSync(dest,'utf8');
    const hash=createHash('sha256').update(prior).digest('hex');
    if (prior === text) return;
    if (['37eea20b26df4a18cb2401634c4b0b2d0161a37411c139d3f16adf413ba87633','21689e77c0c6e5e902a38be24abfe5dbfbcae806097ae92ccff3a9b907642680','0b13d48aa7526d750401bd19437fd3cbcc5b456cd07b1cd13ddf8c0f93bd089e'].includes(hash)) {
      writeFileSync(dest,text); return;
    }
  }
  if (existsSync(dest) || isLink(dest)) { log(`kept existing instructions: ${dest}`); return; }
  writeFileSync(dest, text);
  log(`wrote ${dest}`);
}

/** Writes AGENTS.md, the one-line files that import it, and the skill copies for every host. */
export function installSkills(workspace, { pkg = ROOT, log = console.log } = {}) {
  registerGameHost(path.resolve(workspace),pkg,log);
  const instructions = readFileSync(path.join(pkg, 'integrations/instructions.md'), 'utf8');
  writeInstructions(workspace, 'AGENTS.md', instructions, log);
  for (const entry of HOSTS) {
    if (entry.importLine) writeInstructions(workspace, entry.instructions, `${entry.importLine}\n`, log);
  }
  for (const folder of SKILL_FOLDERS) copySkills(pkg, path.join(workspace, folder), log);
}

if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [workspace, ...extra] = process.argv.slice(2);
  if (!workspace || extra.length) {
    console.error('usage: install-skills.mjs <workspace> (it installs for every supported coding agent)');
    process.exitCode = 2;
  } else installSkills(path.resolve(workspace));
}
