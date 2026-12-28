import {garden} from './garden-hook.mjs';
import {patch,runBrowser} from './browser.mjs';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
const [dest,pkg='.',...games]=process.argv.slice(2);
const root=path.resolve(dest),cli=path.resolve(pkg,'harness/cli');
fs.mkdirSync(root);
for(const id of games.length?games:['sky','garden','traffic']){
  const create=process.env.GA_CREATION_TRIALS==='1';
  const project=path.join(root,'copy-'+id);
  const src=create?path.join(project,'game'):path.join(root,id);
  let dist=root;
  if(create){
    const brief={sky:'3D flight physics with rendering and weather',garden:'手机触控倒水谜题，角色配色、过场、音效和中英字幕',traffic:'Package the existing traffic game with an asset pipeline'}[id];
    const ga=(...args)=>execFileSync(process.execPath,[path.join(cli,'ga.mjs'),...args],{encoding:'utf8'});
    const opening=JSON.parse(ga('start',project,brief,'--again','--mode','native','--offline','--json'));
    dist=path.join(project,opening.creationKit.directory);
    const {freezeBrief}=await import(path.join(cli,'lib/creation/composer.mjs'));
    await freezeBrief(project);
    ga('init',project,'--adopt','--from','games/'+id,'--id','copy-'+id,'--title','copy-'+id);
    const next=JSON.parse(ga('next',project,'--offline','--json'));
    assert.equal(next.creationKit.state,id==='traffic'?'built':'installed');
    fs.writeFileSync(path.join(root,id+'-creation.json'),JSON.stringify(next.creationKit,null,2));
    // This older comparison measures the isolated SDK against its previous
    // version. Detach the automatic layer before instrumenting the baseline.
    // private.mjs and callbacks.mjs exercise the real, unmodified entries.
    if(next.creationKit.callbacks?.state==='linked')
      assert.equal(JSON.parse(ga('project','bind',project,'--undo','--json')).callbacks.state,'disabled');
  }else fs.cpSync('games/'+id+'/game',src,{recursive:true});
  const edit=(...args)=>patch(src,...args);
  const add=(file,s)=>fs.appendFileSync(path.join(src,file),'\n'+s+'\n');
  const tools=id==='sky'?['dynamics','weather']:id==='garden'?['atelier','director','languages','soundscape','handheld']:['pipeline'];
  if(create)assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dist,'build.json'))).builds.map(b=>b.tool).sort(),tools.sort());
  else for(const tool of tools){
    const out=path.join(root,tool),name=tool==='dynamics'?'space':tool;
    const result=JSON.parse(execFileSync(process.execPath,[cli+'/ga.mjs','project','invoke','--tool',tool,
      '--operation',name==='space'?'space':'build','--input',cli+'/lib/project/production/examples/'+name+'.json','--out',out,'--json']));
    for(const f of result.changed.filter(f=>f.endsWith('.mjs')))fs.copyFileSync(path.join(out,f),path.join(src,f));
  }
  if(id!=='traffic'){
    edit('core.js','requestAnimationFrame(frame)\n}',"document.body.dataset.sleep='test';window.engine={T,scene,camera,renderer,canvas,advance(dt){time+=dt;game.frame(dt)}}\n}");
    edit('index.html','</body>','<script type="module" src="./trial.mjs"></script></body>');
  }
  if(id==='garden')garden(edit,add);
  if(id==='sky'){
    add('sky.js','window.route={trips,at,origin}');
    edit('sky.js','function launch()', "import {crossing} from './space.mjs'\nfunction launch()");
    edit('sky.js','ok=Math.abs(dx)<1.78&&Math.abs(dy)<1.47',`ok=!!crossing({origin:v(0,origin.y,-leg*7),velocity:v(aim.x,aim.y,-10),acceleration:v(F,-2.06,0)},
      {center:balloon.position,right:v(1,0,0),up:v(0,1,0),width:3.56,height:2.94},0,duration)
    if(ok!==(Math.abs(dx)<1.78&&Math.abs(dy)<1.47))throw Error('basket disagreement')`);
  }
  if(id==='traffic'){
    fs.copyFileSync('games/traffic/agents/informed.mjs',path.join(src,'agent.mjs'));
    add('main.js',"window.town={city,frame};import('./trial.mjs')");
  }
  fs.copyFileSync(new URL('./'+id+'-trial.mjs',import.meta.url),path.join(src,'trial.mjs'));
  if(create&&id!=='traffic'){
    // Redirect the same game hooks to the installed entry, without copying any adapters.
    for(const file of fs.readdirSync(src).filter(f=>/\.m?js$/.test(f))){
      const name=path.join(src,file),old=fs.readFileSync(name,'utf8');
      const changed=old.replace(/import (\{[^}]+\}) from '\.\/(space|reflection|cast3d|shots3d|locale-ui|pointer|mixer)\.mjs'/g,
        (_,symbols,module)=>"import {"+({space:'dynamics',reflection:'weather',cast3d:'atelier',shots3d:'director','locale-ui':'languages',pointer:'handheld',mixer:'soundscape'})[module]+" as "+module.replace('-','')+"API} from './ga-tools/index.mjs';const "+symbols+"="+module.replace('-','')+"API;");
      if(old!==changed)fs.writeFileSync(name,changed);
    }
  }
  let site=src;
  if(id==='traffic'){
    const {packageWeb}=await import(path.join(dist,'pipeline/web-build.mjs'));
    const publicFiles=['i18n/en.json','i18n/zh-CN.json'];
    site=path.join(root,'town');
    const base=path.join(root,'base');
    await packageWeb(src,'index.html',base,{publicFiles});
    fs.appendFileSync(path.join(src,'i18n/en.json'),'\n');
    const report=await packageWeb(src,'index.html',site,{publicFiles,previous:base});
    assert.deepEqual(report.affected,['i18n/en.json','index.html']);
    const clean=await packageWeb(src,'index.html',path.join(root,'clean'),{publicFiles});
    assert.deepEqual(clean.outputs,report.outputs);
    await assert.rejects(packageWeb(src,'index.html',path.join(root,'bad'),{publicFiles:['../secret']}),/Invalid public/);
    assert.ok(!fs.existsSync(path.join(root,'bad')));
  }
  const r=await runBrowser(site,'index.html',640,360,path.join(root,id+'-check'));
  assert.equal(r.status,'won');
  const {forest,...data}=r;
  if(forest){
    fs.writeFileSync(path.join(root,'forest.json'),JSON.stringify(forest));
    const grid=execFileSync(process.execPath,[new URL('./aim-grid.mjs',import.meta.url).pathname,path.join(dist,'dynamics')]);
    fs.writeFileSync(path.join(root,'aim-grid.json'),grid);
  }
  if(id==='garden'){
    const portrait=await runBrowser(site,'index.html',390,844,path.join(root,'garden-portrait'));
    assert.equal(portrait.status,'won');
    assert.deepEqual(portrait.levels,r.levels);
  }
  console.log(id,JSON.stringify(data));
}
