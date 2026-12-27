import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {runtime} from '../../../lib/runtime/index.mjs';
import {openSession, resumeSession} from '../../../lib/runtime/session.mjs';

// Only called by the opt-in licensed test, after it reverts the source fixture.
export async function verifyPlayer(root, base) {
  const qa = path.join(base, 'QA');
  fs.mkdirSync(qa);
  for (const name of ['Assets','Packages','ProjectSettings'])
    fs.cpSync(path.join(root,name), path.join(qa,name), {recursive:true});
  const manifest = path.join(qa,'Packages/manifest.json');
  const data = JSON.parse(fs.readFileSync(manifest));
  data.dependencies['com.unity.inputsystem'] = '1.19.0';
  fs.writeFileSync(manifest, JSON.stringify(data));
  const settings = path.join(qa,'ProjectSettings/ProjectSettings.asset');
  let text = fs.readFileSync(settings,'utf8');
  for (const [key,value] of Object.entries({activeInputHandler:1, enableFrameTimingStats:1,
    fullscreenMode:3, defaultScreenWidth:640, defaultScreenHeight:360})) {
    text = text.replace(new RegExp('^  '+key+': [0-9]+','m'), '  '+key+': '+value);
  }
  fs.writeFileSync(settings,text);
  fs.copyFileSync(new URL('InputProbe.cs',import.meta.url),path.join(qa,'Assets/InputProbe.cs'));
  const scene = 'Assets/Example.unity';
  const snapshot = [{key:'x',node:'Left',property:'Transform.position.x'}];
  const inputs = [{actions:['W'],frames:4,zone:'hold'}, {actions:[],frames:2,zone:'release',observe:snapshot}];
  const route = value => ({scene,quality:'headless',stepMs:1000/60,seed:1,inputs,snapshot,expected:[{key:'x',value}]});
  const report = runtime('verify',qa,{trusted:true,media:true,dataDir:path.join(base,'builds'),
    input:{first:route(4),continuation:route(8)}});
  fs.writeFileSync(path.join(base,'runtime.json'), JSON.stringify(report,null,2));
  assert.equal(report.status,'passed', JSON.stringify(report.steps));
  const session = openSession({root:report.root},{trusted:true,scene});
  try {
    const first = await session.step({inputs,snapshot});
    const next = await session.step({inputs});
    const restored = await session.step({inputs,save:first.observed.save});
    assert.equal(first.pid,next.pid);
    assert.deepEqual([first,next,restored].map(s=>s.observed.events[0].value),[4,8,8]);
  } finally { await session.close(); }
  assert.equal(session.exit.code,0);
  const resumed = await resumeSession(session.folder,{trusted:true});
  try {
    assert.equal((await resumed.step({inputs})).observed.events[0].value,12);
  } finally { await resumed.close(); }
  assert.equal(resumed.exit.code,0);
}
