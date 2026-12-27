import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileDigest} from '../core/files.mjs';
import {digest,requireThat as check} from '../core/contracts.mjs';

// Unknown editors may ignore --embedded and open a desktop window. Check the
// official 4.7.2 universal executable before starting even a version probe.
const editorHash='c7cccbf8fb143e34e02fd6521e09be2c2b974f0d5db080b19071c9c570718ccf';
export function metalLauncher() {
  check(process.platform==='darwin' && process.arch==='arm64','Requires Apple Silicon macOS',3);
  const bin=process.env.GA_GODOT || [os.homedir()+'/Applications','/Applications']
    .map(dir=>dir+'/Godot.app/Contents/MacOS/Godot').find(p=>fs.existsSync(p));
  check(bin && path.isAbsolute(bin) && fs.existsSync(bin) && fs.statSync(bin).isFile() && fileDigest(bin)===editorHash,
    'Set GA_GODOT to the official Godot 4.7.2 universal editor. No windowed fallback.',3);
  // The embedded display sends its layer ID to EngineDebugger at startup.
  // --debug installs a local stdout sink. There is no external editor.
  return {bin,flags:['--embedded','--debug','--ignore-error-breaks','--accessibility','disabled',
    '--audio-driver','Dummy','--rendering-method','forward_plus','--rendering-driver','metal'],
    env:{...process.env,GODOT_MTL_OFF_SCREEN:'1'}};
}

const budgets={'--frame-p99-ms':16.667,'--pager-ms':8};
const p99=values=>values.sort((a,b)=>a-b)[Math.ceil(values.length*.99)-1];
export function verifySurvey(d,ids) {
  const gpu=d?.offscreen, frame=gpu?.frame;
  check(gpu?.display==='embedded' && gpu.method==='forward_plus' && gpu.device===true &&
    gpu.adapter?.startsWith('Apple') && d.display?.driver==='metal' && d.display.vsync_mode===0 &&
    d.display.width===960 && d.display.height===540 && gpu.scale===1 && gpu.shadow_size===4096 &&
    d.shadow_cascades===4 && frame?.width===960 && frame.height===540 && frame.colors>1 &&
    /^[a-f0-9]{64}$/.test(frame.sha256),'Missing full-resolution Metal frame or original quality settings',5);
  const trace=d.trace;
  check(trace?.omitted===0 && trace.rows.length===d.draws && d.frame_samples===d.draws-1,
    'Incomplete frame trace',5);
  check(ids.length===32 && new Set(ids).size===32 && d.visits.length===32 && d.mounts.length===32 &&
    d.visits.every((v,i)=>v.id===ids[i] && d.mounts[i].id===v.id && v.orbit_ground_checks===24 && v.orbit_frames===24 && (!i || v.held_draws>0)) &&
    d.jump_mode==='staged' && d.lookahead_draws===4 && d.prefetch_accepted===31 && d.cut_manifest_hits===31 &&
    d.index_reuses===31 && d.manifest_reuses===32 && d.manifest_changes===0 && d.landing_adopted===64,
    'Incomplete traversal or missing landing support',5);
  const r=d.release;
  check(r.budget_us===600 && r.frames===31 && r.detached===31 && r.completed===31 && r.fallback===0 && r.pending===0 &&
    r.pending_loads===0 && r.transferred===r.collected && r.capacity_fallback===0,'Incomplete district release',5);
  const col=key=>trace.columns.indexOf(key);
  const jump=[],orbit=[];
  let districtPeak=0,tilePeak=0,port=0;
  const validTime=n=>Number.isSafeInteger(n) && n>=0;
  for(const [i,row] of trace.rows.entries()) {
    check(row[col('draw')]===i+1 && Number.isSafeInteger(row[col('wall_us')]) && row[col('wall_us')]>0,
      'Invalid frame order or time',5);
    const district=row[col('district_step_us')], tile=row[col('tile_step_us')];
    check(validTime(district) && validTime(tile) && district+tile<=row[col('paging_us')],
      'Missing or inconsistent paging time',5);
    districtPeak=Math.max(districtPeak,district);
    tilePeak=Math.max(tilePeak,tile);
    const stage=row[col('stage')];
    check(row[col('id')]===ids[port] && ['orbit','contact','waiting','district'].includes(stage),
      'Invalid route order',5);
    if(!i)continue;
    const moving=stage==='orbit';
    if(moving){
      check(row[col('draw_calls')]>0 && row[col('primitives')]>0,'Empty orbit draw',5);
      if((orbit.length+1)%24===0)port++;
    }
    (moving?orbit:jump).push(row[col('wall_us')]);
  }
  check(orbit.length===768 && jump.length>0 && p99(orbit)===d.orbit_p99_us && p99(jump)===d.jump_p99_us &&
    districtPeak===d.pager_peak_us && tilePeak===d.tile_pager_peak_us && districtPeak>0 && tilePeak>0 && d.pager_slowest.step_us===d.pager_peak_us &&
    d.tile_slowest.step_us===d.tile_pager_peak_us,'Inconsistent frame or pager statistics',5);
  const frameUs=Math.max(d.jump_p99_us,d.orbit_p99_us), pagerUs=Math.max(d.pager_peak_us,d.tile_pager_peak_us);
  check(Object.entries(budgets).every(([flag,n])=>d.limits_ms[flag]===n) &&
    d.passed && d.violations.length===0 && frameUs<=16667 && pagerUs<=8000,
    'Budget exceeded or changed. Frame P99 '+frameUs+' us, pager peak '+pagerUs+' us',5);
  return {frameUs,pagerUs,orbitDraws:orbit.length,frame,adapter:gpu.adapter,gpuSamples:trace.stats.gpu_us.samples};
}

export function benchmark(project,out,{trusted=false}={}) {
  check(trusted===true,'Requires --trusted-package to run project code',3);
  check(project && out && !fs.existsSync(out),'Choose a trusted baked atlas and new --out directory');
  const root=fs.realpathSync(project);
  const dest=path.join(fs.realpathSync(path.dirname(out)),path.basename(out));
  const relative=path.relative(root,dest);
  check(relative.startsWith('..'+path.sep) || path.isAbsolute(relative),'Place --out outside project');
  const read=file=>fs.readFileSync(path.join(root,file));
  const chart=read('atlas/regions.json'), ids=JSON.parse(chart).regions.map(r=>r.id);
  check(ids.length===32 && new Set(ids).size===32,'Requires a 32-district atlas');
  check(read('project.godot').length && read('atlas/survey_islands.gd').equals(fs.readFileSync(new URL('./survey_islands.gd',import.meta.url))),
    'Use the survey script from this SDK');
  const {bin,flags,env}=metalLauncher();
  const args=[...flags,'--path',root,'--resolution','960x540','--disable-vsync','--fixed-fps','60',
    '--script','atlas/survey_islands.gd','--quit-after','7000','--','--jump-mode','staged','--orbit-draws','24',
    '--trace-frames','4096','--cut-lookahead-draws','4',...Object.entries(budgets).flatMap(([k,v])=>[k,String(v)])];
  fs.mkdirSync(out);
  const write=(name,data)=>fs.writeFileSync(path.join(out,name),data,{flag:'wx'});
  const result=spawnSync(bin,args,{env,encoding:'utf8',timeout:140000,maxBuffer:8*1024*1024,stdio:['ignore','pipe','pipe']});
  const text=(result.stdout||'')+'\n'+(result.stderr||'');
  write('survey.log',text);
  write('run.json',JSON.stringify({editorHash,args,chart:digest(chart),status:result.status,signal:result.signal,offscreen:true}));
  const lines=[...text.matchAll(/^ISLAND_SURVEY (.+)$/gm)];
  check(!result.error && [0,5].includes(result.status) && !/ERROR:|leaked/.test(text) && lines.length===1,
    'Incomplete or failed Metal survey. See '+path.join(out,'survey.log'),5);
  const stats=verifySurvey(JSON.parse(lines[0][1]),ids);
  check(result.status===0 && read('atlas/regions.json').equals(chart),'Survey failed or atlas changed',5);
  return {status:'passed',...stats,output:path.resolve(out)};
}
