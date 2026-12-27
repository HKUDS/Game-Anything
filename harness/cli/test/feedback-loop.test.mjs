import assert from 'node:assert/strict';
import {test} from 'node:test';
import {rankWithFeedback,compareRecommendations,extractExperience,mergeExperience,retrieveExperience} from '../lib/feedback/index.mjs';
import {buildFeedback} from '../../../gamehub/feedback/index.mjs';

const revision = 'a'.repeat(64), derivativeBuild = 'sha256:' + revision;
const candidates = ['a','b','c'].map(id => ({id,kind:'system',revision,matched:['simulation'],compatibility:'compatible'}));
const evidence = [{path:'run.json',sha256:revision}];
const vote = {schemaVersion:1,resourceId:'b',kind:'system',revision,executed:true,derivativeBuild,
  controlBuild:'sha256:'+'b'.repeat(64),intervention:'disabled',evidence,dimensions:{interaction:'improved'}};
test('feedback votes require benefit, matching identity and distinct builds', () => {
  const original = structuredClone(candidates);
  for (const changes of [{inherited:true},{vendorOnly:true},{revision:'c'.repeat(64)},{executed:false},{dimensions:{visual:'observed'}},{evidence:[]}]) {
    assert.equal(rankWithFeedback(candidates,{contributions:[{...vote,...changes}]})[0].id,'a');
  }
  const comparison = compareRecommendations('simulation',candidates,{contributions:[vote,vote]});
  assert.equal(comparison.restored[0].id,'b');
  assert.equal(comparison.restored[0].feedback.score,1);
  assert.deepEqual(candidates,original);
  const conflict = rankWithFeedback(candidates,{contributions:[vote,{...vote,dimensions:{interaction:'regressed'}}]});
  assert.equal(conflict[1].feedback.score,0);
  assert.deepEqual(rankWithFeedback(candidates),original);
  assert.throws(()=>rankWithFeedback(candidates,{version:2}));
});

test('local lessons retain opposing evidence and expire by context or version', async () => {
  const before = {schemaVersion:1,platform:'phone',scenario:'start',engine:'dom',initial:{route:{steps:[{click:'#x'}]}},
    events:[],resourceCalls:[candidates[1]],result:'FAIL',buildDigest:derivativeBuild,evidence};
  const after = {...before,buildDigest:vote.controlBuild,result:'PASS'};
  const data = await buildFeedback({comparisons:[{before,after}]});
  const [lesson] = data.experiences;
  assert.equal(lesson.scope,'local');
  assert.equal(mergeExperience([lesson,lesson]).length,1);
  assert.equal(mergeExperience([lesson,...extractExperience(after,before)])[0].confidence,'conflicting');
  const feedback = {...data,context:['phone','start','dom']};
  assert.equal(retrieveExperience(candidates[1],feedback).length,1);
  assert.equal(retrieveExperience(candidates[1],data).length,0);
  assert.equal(retrieveExperience({...candidates[1],revision:'b'.repeat(64)},feedback).length,0);
  assert.equal(retrieveExperience(candidates[1],{...feedback,experiences:[{...lesson,expiresAt:'2020-01-01'}],asOf:'2021-01-01'}).length,0);
});

import {sha256} from '../lib/reuse-files.mjs';
import {prepareExample,eligible,exportExample} from '../lib/feedback/index.mjs';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';

test('local example strips private fields and requires a per-content grant, never overwrites', async t => {
  const before = {platform:'phone',scenario:'start',initial:{route:{steps:[{click:'#x'}]}},
    events:[{kind:'submit',text:'private'}],resourceCalls:[candidates[1]],result:'FAIL',buildDigest:derivativeBuild,evidence};
  const after = {...before,buildDigest:vote.controlBuild,result:'PASS'};
  before.fingerprints = {private:sha256('private')};
  after.fingerprints = {private:sha256('different')};
  assert.throws(()=>prepareExample(before,after,{resource:candidates[1],task:'restore-reachability',
    files:[{path:'private',before:'incorrect',after:'different'}]}),/mismatch/);
  const example = prepareExample(before,after,{resource:candidates[1],task:'restore-reachability',
    files:[{path:'private',before:'private',after:'different'}]});
  assert.ok(!example.content.includes('private'));
  assert.equal((await exportExample(example)).exported,false);
  const grant = {sha256:example.sha256,sourceAuthorized:true,licenseAllows:true,disclosure:'local-only',purpose:'local-review'};
  for (const key of Object.keys(grant)) assert.equal(eligible(example,{...grant,[key]:null}),false);
  const dir = await mkdtemp(path.join(tmpdir(),'example-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const file = path.join(dir,'example.json');
  await exportExample(example,{enabled:true,grant,file});
  assert.equal(await readFile(file,'utf8'),example.content);
  await assert.rejects(exportExample(example,{enabled:true,grant,file}),/EEXIST/);
});
