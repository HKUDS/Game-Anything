import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';

// macOS uses the non-windowed graphical display exclusively.
const launch=process.platform==='darwin'
  ? (await import('../lib/project/production/offscreen.mjs')).metalLauncher()
  : {bin:process.env.GA_GODOT||'godot',flags:[],env:process.env};
const out=path.resolve(process.argv[2]||'timings');
const source=path.resolve(process.argv[3]||'project');
assert.ok(!out.startsWith(source+path.sep),'Choose an output folder outside the source project');
const lookahead=process.argv[4]==='--cut-lookahead';
const compareCuts=lookahead || process.argv[4]==='--cut-manifest';
assert.ok(process.argv.length<=4 || (compareCuts && process.argv.length===5),'Expected output, project and optionally --cut-manifest or --cut-lookahead');
const script='atlas/regions.json';
const chart=JSON.parse(fs.readFileSync(path.join(source,script)));
assert.ok(chart.districtReleaseUs>0,'Set a positive districtReleaseUs in the test chart');
const ids=chart.regions.map(r=>r.id);
fs.mkdirSync(out);
const test=path.join(out,'game');
fs.cpSync(source,test,{recursive:true,filter:file=>{
  if(path.basename(file)==='.godot')return false;
  assert.ok(!fs.lstatSync(file).isSymbolicLink(),'Use a self-contained project without linked assets');
  return true;
}});
const records=[];
const median=values=>{
  const a=[...values].sort((x,y)=>x-y);
  return (a[Math.floor(a.length/2)]+a[Math.floor((a.length-1)/2)])/2;
};
for(let i=0;i<3;i++)for(const name of i%2?['new','base']:['base','new']){
  const districtReleaseUs=compareCuts || name==='new'?chart.districtReleaseUs:0;
  const backgroundCutManifest=compareCuts ? (lookahead || name==='new'?true:undefined) : chart.backgroundCutManifest;
  fs.writeFileSync(path.join(test,script),JSON.stringify({...chart,districtReleaseUs,backgroundCutManifest},null,2));
  const args=['--path',test,'--resolution','960x540','--disable-vsync','--fixed-fps','60','--script','atlas/survey_islands.gd','--quit-after','7000','--','--jump-mode','staged','--orbit-draws','24','--frame-p99-ms','16.667','--pager-ms','8'];
  if(compareCuts)args.push('--trace-frames','4096');
  if(lookahead && name==='new')args.push('--cut-lookahead-draws','4');
  const r=spawnSync(launch.bin,[...launch.flags,...args],{env:launch.env,timeout:140000,encoding:'utf8',stdio:['ignore','pipe','pipe']});
  const text=r.stdout+r.stderr;
  fs.writeFileSync(path.join(out,name+'-'+i+'.log'),text);
  assert.doesNotMatch(text,/ERROR:|leaked/);
  const d=JSON.parse(text.match(/^ISLAND_SURVEY (.+)$/m)?.[1]||'null');
  assert.ok(d && ((r.status===0 && d.passed)||(r.status===5 && d.violations?.length)),text.slice(0,500));
  assert.deepEqual(d.visits.map(v=>v.id),ids);
  assert.ok(d.visits.every(v=>v.orbit_ground_checks===24));
  assert.equal(d.mounts.length,ids.length);
  assert.equal(d.manifest_reuses,ids.length);
  assert.equal(d.manifest_changes,0);
  assert.ok(d.visits.slice(1).every(v=>v.held_draws>0));
  assert.equal(d.display.width,960);
  assert.equal(d.display.height,540);
  assert.equal(d.display.vsync_mode,0);
  if(records.length)assert.deepEqual(d.display,records[0].display);
  assert.equal(d.release.budget_us,districtReleaseUs);
  assert.equal(d.release.frames,ids.length-1);
  if(districtReleaseUs){
    assert.equal(d.release.completed,ids.length-1);
    assert.equal(d.release.pending+d.release.fallback,0);
  }
  const row={name,index:i,display:d.display,release:d.release,admit:median(d.mounts.map(m=>m.admit_us)),
    mount:median(d.mounts.map(m=>m.instantiate_us+m.admit_us+m.attach_us+m.listeners_us))};
  for(const k of ['landing_p95_us','jump_p99_us','orbit_p99_us','tile_mount_p99_us','pager_peak_us','tile_pager_peak_us','ground_checks','peak','violations'])row[k]=d[k];
  if(compareCuts){
    assert.equal(d.trace.omitted,0,'Incomplete trace');
    const index=d.trace.columns.indexOf('request');
    assert.ok(index>=0);
    const byPort=new Map();
    for(const frame of d.trace.rows){
      const id=frame[1];
      byPort.set(id,(byPort.get(id)||0)+frame[index]);
    }
    assert.deepEqual([...byPort.keys()],ids);
    row.requestMedian=median([...byPort.values()]);
    row.requestPeak=Math.max(...byPort.values());
    row.hits=d.cut_manifest_hits;
    row.prefetchAccepted=d.prefetch_accepted;
    assert.equal(d.lookahead_draws,lookahead && name==='new'?4:0);
    row.adopted=d.landing_adopted;
    row.pagerPeak=d.pager_slowest;
  }
  records.push(row);
  fs.writeFileSync(path.join(out,'comparison.json'),JSON.stringify(records,null,2));
  console.log(name,i,d.release.process_median_us,d.release.process_p99_us,d.jump_p99_us,d.orbit_p99_us,d.violations);
}
const summary={};
for(const name of ['base','new']){
  const group=records.filter(row=>row.name===name);
  const entry={};
  for(const metric of ['process_median_us','process_p99_us','frame_p99_us','slice_peak_us'])
    entry[metric]=median(group.map(r=>r.release[metric]));
  for(const metric of [...(compareCuts?['requestMedian','requestPeak']:[]),'jump_p99_us','orbit_p99_us','landing_p95_us','pager_peak_us','tile_pager_peak_us'])
    entry[metric]=median(group.map(r=>r[metric]));
  entry.failedRuns=group.filter(r=>r.violations.length).length;
  summary[name]=entry;
}
fs.writeFileSync(path.join(out,'medians.json'),JSON.stringify(summary,null,2));
if(records.some(row=>row.violations.length))process.exitCode=5;
