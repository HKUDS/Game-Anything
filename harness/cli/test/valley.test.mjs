import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {level,comparePlans,simulate} from '../../reuse/examples/valley/levels.mjs'

test('every Valley chapter has a winning and a losing initial setup in each round',()=>{
  const rows=[]
  for(let id=0;id<7;id++)for(let n=0;n<3;n++){
    const all=comparePlans(id,n)
    assert.equal(new Set(all.map(r=>r.plan.join(','))).size,all.length)
    assert.ok(all.some(r=>r.full)&&all.some(r=>!r.full),level(id,n).title)
    assert.ok(all.some(r=>r.basic),level(id,n).title)
    rows.push(...all)
  }
  assert.deepEqual([rows.length,rows.filter(r=>r.basic).length,rows.filter(r=>r.full).length,
    rows.filter(r=>r.full!==r.basic).length],[208,124,32,92])
})

test('bridge can resume from a field repair and still fail on the next axle',()=>{
  assert.equal(simulate(0,0,[0],false).pass,true)
  assert.equal(simulate(0,0,[0]).x,9)
  assert.equal(simulate(0,0,[1],true,6).pass,true)
  assert.equal(simulate(0,1,[0],true,2).pass,false)
  assert.equal(simulate(0,1,[0,1],true,2).pass,true)
  const late=simulate(0,1,[],true,13)
  assert.ok(late.x>=13)
})

test('a real wrong character and an unknown pair prompt different repair advice',()=>{
  assert.equal(simulate(6,0,[1,2]).glyph,'晴')
  assert.equal(simulate(6,0,[1,2],false).glyph,'×')
  assert.equal(simulate(6,0,[0,2]).glyph,'清')
  assert.ok(comparePlans(6,1).some(row=>simulate(6,1,row.plan).glyph==='？'))
})

test('the six adapted Valley entries ship with their own license and matching bytes',()=>{
  const read=name=>readFileSync(new URL('../../reuse/examples/valley/parts/'+name,import.meta.url))
  const entries=JSON.parse(read('sources.json'))
  assert.equal(Object.keys(entries).length,6)
  for(const [name,row] of Object.entries(entries)){
    assert.equal(createHash('sha256').update(read(name+'.mjs')).digest('hex'),row.outputSHA256)
    assert.match(String(read(name+'.LICENSE')),/Permission is hereby granted/)
  }
})
