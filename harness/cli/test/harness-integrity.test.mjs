import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { registry } from '../lib/project/core/contracts.mjs';
import { digest, int, list, plugin, writeBundle } from '../lib/project/production/common.mjs';

test('SDK rejects missing array items before invoking a plugin and before returning its output', () => {
  let calls = 0;
  const tool = plugin('world','sample',{ steps:list(int(),1,3) },() => {
    calls++;
    return { assets:{'steps.txt':'ok'}, warnings:new Array(1) };
  });
  const host = registry([tool]);
  assert.throws(() => host.invoke('world','sample',{ steps:[1,,3] }), /steps\[1\]/);
  assert.equal(calls,0);
  assert.throws(() => host.invoke('world','sample',{ steps:[1,2,3] }), /warnings\[0\]/);
  assert.equal(calls,1);
});

test('bundle preflight validates every byte and the receipt before creating the destination', t => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(),'ga-bundle-'));
  t.after(() => fs.rmSync(base,{recursive:true,force:true}));
  const dir = path.join(base,'out');
  const files = [{name:'one.txt',content:'first'},{name:'two.txt',content:'水'}];
  const buildDigest = digest(files);
  for (const content of [null, 0, {}, 'changed']) {
    assert.throws(() => writeBundle(dir,{ files:[files[0],{ ...files[1],content }],buildDigest }),{exit:2});
    assert.equal(fs.existsSync(dir),false);
  }
  assert.throws(() => writeBundle(dir,{files:[files[0],{name:'ONE.txt',content:'x'}]}),/Duplicate/);
  assert.deepEqual(writeBundle(dir,{files,buildDigest}).changed,['one.txt','two.txt']);
  assert.throws(() => writeBundle(dir,{files,buildDigest}),{exit:4});
  assert.equal(fs.readFileSync(path.join(dir,'two.txt'),'utf8'),'水');
});
