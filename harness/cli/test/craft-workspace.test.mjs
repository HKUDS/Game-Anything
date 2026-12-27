import assert from 'node:assert/strict';
import {test} from 'node:test';
import {existsSync,mkdtempSync,mkdirSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {installSkills} from '../../../scripts/install-skills.mjs';

const pkg=fileURLToPath(new URL('../../../',import.meta.url));

test('adding design guidance preserves the author workspace and its own instructions',t=>{
  const root=mkdtempSync(path.join(tmpdir(),'ga-craft-workspace-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  mkdirSync(path.join(root,'game'));
  const existing=new Map([
    ['AGENTS.md','Keep the author’s project choices.\n'],
    ['CLAUDE.md','Existing host guidance.\n'],
    ['game/index.html','<button>My current game</button>\n']
  ]);
  for(const [file,text] of existing)writeFileSync(path.join(root,file),text);
  const logs=[];
  installSkills(root,{pkg,log:message=>logs.push(message)});
  for(const [file,text] of existing)assert.equal(readFileSync(path.join(root,file),'utf8'),text,file);
  const craft=path.join(root,'.agents/skills/ga-playtest-research');
  assert.ok(existsSync(path.join(craft,'SKILL.md')));
  assert.ok(existsSync(path.join(craft,'references/play-review.md')));
  assert.ok(logs.some(message=>message.includes('kept existing instructions')));
});

test('a fresh install and refresh deliver the current design methods to Codex and Claude',async t=>{
  const root=mkdtempSync(path.join(tmpdir(),'ga-craft-delivery-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const topics={gameplay:'ga-game-design',levels:'ga-level-design',feel:'ga-interactions',
    visual:'ga-camera-feel','play-review':'ga-playtest-research',tuning:'ga-physics-tuning'};
  const destinations=['.agents/skills','.claude/skills'];
  installSkills(root,{pkg,log:()=>{}});
  assert.equal(readFileSync(path.join(root,'AGENTS.md'),'utf8'),
    readFileSync(path.join(pkg,'integrations/instructions.md'),'utf8'));
  for (const dest of destinations){
    const retired=path.join(root,dest,'ga-craft');
    mkdirSync(retired);
    writeFileSync(path.join(retired,'.ga-copied-skill'),'direct\n');
    writeFileSync(path.join(retired,'mine.md'),'old notes');
    writeFileSync(path.join(root,dest,'ga-interactions/references/feel.md'),'custom feel');
  }
  installSkills(root,{pkg,log:()=>{}});
  const {readdirSync}=await import('node:fs');
  for(const dest of destinations){
    assert.ok(!existsSync(path.join(root,dest,'ga-craft')));
    const parent=path.dirname(path.join(root,dest));
    const archive=path.join(parent,readdirSync(parent).find(n=>n.startsWith('ga-retired-')));
    assert.equal(readFileSync(path.join(archive,'ga-craft/mine.md'),'utf8'),'old notes');
    assert.equal(readFileSync(path.join(archive,'ga-interactions/references/feel.md'),'utf8'),'custom feel');
    for(const [topic,skill] of Object.entries(topics)){
      const target=`references/${topic}.md`;
      assert.ok(readFileSync(path.join(root,dest,skill,'SKILL.md'),'utf8').includes(`](${target})`));
      assert.equal(readFileSync(path.join(root,dest,skill,target),'utf8'),
        readFileSync(path.join(pkg,'integrations/skills',skill,target),'utf8'));
    }
  }
});

test('default discovery omits unconfigured player tools and links to optional CLI guidance',t=>{
  const root=mkdtempSync(path.join(tmpdir(),'ga-player-discovery-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  installSkills(root,{pkg,log:()=>{}});
  for (const host of ['.agents','.claude']) {
    const folder=path.join(root,host,'skills/ga-start');
    const entry=readFileSync(path.join(folder,'SKILL.md'),'utf8');
    assert.doesNotMatch(entry,/fresh_player|player_report|replay_guest/);
    const link=entry.match(/\]\(([^)]+workflow\.md)\)/)[1];
    const guide=readFileSync(path.resolve(folder,link),'utf8');
    for(const term of ['MCP','fresh_player','player_report','replay_guest'])assert.ok(guide.includes(term));
  }
});

test('upgrade removes guided gates from discovery and preserves user content and trust',async t=>{
  const {readdirSync}=await import('node:fs');
  const root=mkdtempSync(path.join(tmpdir(),'ga-upgrade-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const opts={pkg,log:()=>{}};
  const skills=path.join(root,'.agents/skills');
  const prior=path.join(skills,'ga-audio');
  mkdirSync(prior,{recursive:true});
  writeFileSync(path.join(prior,'.ga-copied-skill'),'previous installation');
  writeFileSync(path.join(prior,'SKILL.md'),'ga start old project');
  assert.ok(existsSync(path.join(skills,'ga-audio/SKILL.md')));
  mkdirSync(path.join(skills,'mine'));
  writeFileSync(path.join(skills,'mine/SKILL.md'),'my skill');
  mkdirSync(path.join(root,'.codex'));
  const config=path.join(root,'.codex/config.toml');
  writeFileSync(config,'[mcp_servers.mine]\ncommand="mine"\n');
  installSkills(root,opts);
  installSkills(root,opts);
  assert.deepEqual(readdirSync(skills).sort(),[...readdirSync(path.join(pkg,'integrations/skills')),'mine'].sort());
  assert.equal(readFileSync(path.join(skills,'mine/SKILL.md'),'utf8'),'my skill');
  assert.doesNotMatch(readFileSync(path.join(root,'AGENTS.md'),'utf8'),/ga (start|next|verify)/);
  for(const file of readdirSync(skills,{recursive:true}).filter(f=>f.endsWith('.md'))){
    assert.doesNotMatch(readFileSync(path.join(skills,file),'utf8'),/ga (start|next|verify)|fresh_player|player_report|kit\//);
  }
  const content=readFileSync(config,'utf8');
  assert.ok(content.includes('mcp_servers.mine'));
  assert.equal(content.split('mcp_servers.game_anything').length,2);
  assert.doesNotMatch(content,/trust_level/);
});
