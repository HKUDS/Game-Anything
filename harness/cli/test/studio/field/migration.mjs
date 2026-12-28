// Compare trials.mjs against an earlier distribution and a creation-enabled one.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';

const [before,after]=process.argv.slice(2);
if(!before||!after||before===after)throw Error('Pass two independent trial directories, old then new');
const read=(root,file)=>JSON.parse(readFileSync(join(root,file),'utf8'));
for(const game of ['garden','traffic','sky']){
  const kit=read(after,game+'-creation.json');
  assert.equal(kit.state,game==='traffic'?'built':'installed');
  const report=game+'-check/report.json';
  const old=read(before,report),current=read(after,report);
  assert.equal(old.status,'won');
  assert.equal(current.status,'won');
  if(game==='sky'){
    assert.deepEqual(current.state,old.state);
    // Preserve scene geometry, camera poses and culling. Pixel errors are
    // checked separately by each renderer, not assumed to be deterministic.
    const hash=data=>createHash('sha256').update(JSON.stringify(data)).digest('hex');
    assert.equal(hash(current.forest),hash(old.forest),'flight scene changed');
    const counts=data=>data.perf.map(({base,count,cells})=>({base,count,cells}));
    assert.deepEqual(counts(current),counts(old));
    const grid=root=>read(root,'aim-grid.json').map(({i,accepted,rejected})=>({i,accepted,rejected}));
    assert.deepEqual(grid(after),grid(before));
    console.log('aim grid',grid(after).reduce((n,r)=>n+r.accepted+r.rejected,0));
  }else{
    assert.deepEqual(current,old);
    if(game==='garden'){
      const portrait='garden-portrait/report.json';
      assert.deepEqual(read(after,portrait),read(before,portrait));
    }
  }
  console.log(game,'matched',kit.tools.join(', '));
}
