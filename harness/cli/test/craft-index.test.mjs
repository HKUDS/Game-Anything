import assert from 'node:assert/strict';
import { test } from 'node:test';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { copySkills } from '../../../scripts/install-skills.mjs';

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const links = (file) => [...readFileSync(file, 'utf8').matchAll(/\]\(([^)\s]+)\)/g)]
  .map((match) => match[1].split('#')[0])
  .filter((href) => href && !/^[a-z][a-z0-9+.-]*:/i.test(href))
  .map((href) => path.resolve(path.dirname(file), href));

test('installed specialist links resolve after removal of the combined entry', (t) => {
  const workspace = mkdtempSync(path.join(tmpdir(), 'ga-craft-'));
  t.after(() => rmSync(workspace, { recursive: true, force: true }));
  const skills = path.join(workspace, '.agents/skills');
  copySkills(repo, skills, () => {});
  assert.ok(!existsSync(path.join(skills,'ga-craft')));
  for(const file of readdirSync(skills,{recursive:true}).filter(f=>f.endsWith('.md'))){
    const src=path.join(skills,file);
    for(const target of links(src))assert.ok(existsSync(target),file+' to '+target);
  }
  const design=links(path.join(skills,'ga-game-design/SKILL.md'));
  assert.ok(design.includes(path.join(skills,'ga-game-design/examples/print.html')));
  assert.ok(design.includes(path.join(skills,'ga-game-design/references/genres.md')));
});
