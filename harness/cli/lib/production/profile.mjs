import { build, machine, playOnce, scenario } from '../runtime/runner.mjs';
import { requireThat } from '../project/core/index.mjs';

function distribution(values) {
  const sorted = values.filter(v => v != null).sort((a,b)=>a-b);
  requireThat(sorted.every(v => Number.isFinite(v) && v >= 0), 'Invalid measurement',5);
  if (!sorted.length) return null;
  const p = q => sorted[Math.ceil(sorted.length * q) - 1];
  return { count:sorted.length, p50:p(.5), p95:p(.95), p99:p(.99), peak:sorted.at(-1) };
}

function measure(pkg, route, warmup, metric) {
  const run = playOnce(pkg, route);
  requireThat(!run.difference, 'Performance route diverged',5);
  const { samples, loadMs = null, thermal = null, interference = null } = run.observed;
  requireThat(Array.isArray(samples) && samples.length > warmup && samples.every(s =>
    typeof s.zone === 'string' && s.zone && Number.isFinite(s.ms) && s.ms >= 0), 'Missing timeline',5);
  requireThat(loadMs === null || (Number.isFinite(loadMs) && loadMs >= 0), 'Invalid load time',5);
  const frames = samples.slice(warmup);
  const stats = Object.fromEntries(['ms','cpuMs','gpuMs','memoryBytes','drawCalls','objects'].map(key =>
    [key,distribution(frames.map(s=>s[key]))]));
  requireThat(stats[metric]?.count === frames.length, 'Incomplete metric ' + metric,5);
  const memory = frames.map(f=>f.memoryBytes).filter(Number.isFinite);
  const memoryDelta = memory.length>1 ? memory.at(-1)-memory[0] : null;
  return { ...run, stats, loadMs, thermal, interference, memoryDelta };
}

export function profile({ baseline, candidate, route, warmup=1, metric='ms', relative=.10, absoluteMs=2, budgetMs, zoneBudgets=[] }) {
  requireThat(Number.isSafeInteger(warmup) && warmup >= 0 && ['ms','cpuMs','gpuMs'].includes(metric) &&
    [relative,absoluteMs,budgetMs ?? 0].every(v=>Number.isFinite(v) && v >= 0), 'Invalid performance policy');
  requireThat(Array.isArray(zoneBudgets) && zoneBudgets.every(b=>typeof b?.zone==='string' && b.zone &&
    ['p95','p99','peak'].includes(b.stat) && Number.isFinite(b.limitMs) && b.limitMs>=0 &&
    Object.keys(b).every(k=>['zone','stat','limitMs'].includes(k))) &&
    new Set(zoneBudgets.map(b=>JSON.stringify([b.zone,b.stat]))).size===zoneBudgets.length,
    'Expected distinct zone budgets with zone, stat (p95, p99 or peak) and limitMs');
  const a = build(baseline,route.scene), b = build(candidate,route.scene);
  const frozen = scenario(route);
  const pairs = [];
  for (let i=0; i<5; ++i) {
    const sample=pkg=>measure(pkg,frozen,warmup,metric);
    const [before,after]=i%2 ? [sample(b),sample(a)].reverse() : [sample(a),sample(b)];
    const zones = run => run.observed.samples.slice(warmup).map(s=>s.zone);
    requireThat(JSON.stringify(zones(before)) === JSON.stringify(zones(after)), 'Timeline zones differ',5);
    pairs.push({ order:i%2?'BA':'AB',before, after, delta:after.stats[metric].p95-before.stats[metric].p95 });
  }
  const p95 = side => distribution(pairs.map(p=>p[side].stats[metric].p95)).p50;
  const oldMs = p95('before'), newMs = p95('after');
  const slower = pairs.filter(p=>p.delta>0).length;
  const faster = pairs.filter(p=>p.delta<0).length;
  const regression = slower >= 4 && newMs-oldMs >= Math.max(absoluteMs,oldMs*relative);
  const improved = faster >= 4 && oldMs-newMs >= Math.max(absoluteMs,oldMs*relative);
  const overBudget = budgetMs !== undefined && newMs > budgetMs;
  // Score each route separately so one long run cannot dominate the comparison.
  const zoneChecks=zoneBudgets.map(({zone,stat,limitMs})=>{
    const values=side=>pairs.map(pair=>{
      const samples=pair[side].observed.samples.slice(warmup).filter(s=>s.zone===zone);
      requireThat(samples.length>0,'Missing post-warmup zone: '+zone,5);
      return distribution(samples.map(s=>s[metric]))[stat];
    });
    const before=values('before'), after=values('after');
    const baselineMs=distribution(before).p50, candidateMs=distribution(after).p50;
    return {zone,stat,limitMs,before,after,baselineMs,candidateMs,
      exceeded:after.filter(ms=>ms>limitMs).length,overBudget:candidateMs>limitMs};
  });
  const zones = new Map();
  for (const pair of pairs) {
    for (const [i,s] of pair.after.observed.samples.entries()) {
      if (i < warmup) continue;
      if (!zones.has(s.zone)) zones.set(s.zone,[]);
      zones.get(s.zone).push(s[metric]-pair.before.observed.samples[i][metric]);
    }
  }
  const hotspots = Array.from(zones, ([zone,values])=>({zone,meanDeltaMs:values.reduce((a,b)=>a+b)/values.length}))
    .sort((x,y)=>y.meanDeltaMs-x.meanDeltaMs);
  const diagnostics = {};
  for (const key of ['cpuMs','gpuMs','drawCalls','memoryBytes','loadMs','memoryDelta']) {
    const values=side=>pairs.map(p=>['loadMs','memoryDelta'].includes(key) ? p[side][key] :
      p[side].stats[key]?.[key==='memoryBytes'?'peak':'p95']);
    const aValues=values('before'), bValues=values('after');
    const median=arr=>arr.sort((x,y)=>x-y)[2];
    diagnostics[key]=[...aValues,...bValues].every(Number.isFinite) ?
      {before:median(aValues),after:median(bValues),delta:median(bValues)-median(aValues)} : null;
  }
  const timing={};
  for (const key of ['cpuMs','gpuMs']) {
    const counts=pairs.map(p=>p.after.stats[key]?.count ?? 0);
    const available=counts.reduce((a,b)=>a+b,0);
    const total=pairs.reduce((sum,p)=>sum+p.after.stats.ms.count,0);
    timing[key]={available,total,coverage:available/total};
  }
  const regions=hotspots.map(({zone})=>{
    const frames=pairs.flatMap(p=>p.after.observed.samples.slice(warmup).filter(s=>s.zone===zone));
    const cpu=distribution(frames.map(f=>f.cpuMs)),gpu=distribution(frames.map(f=>f.gpuMs));
    const complete=cpu?.count===frames.length && gpu?.count===frames.length;
    const pressure=!complete?'unknown':gpu.p95>cpu.p95*1.2?'gpu':cpu.p95>gpu.p95*1.2?'cpu':'mixed';
    return {zone,pressure,cpu,gpu,frame:distribution(frames.map(f=>f.ms))};
  }).sort((a,b)=>b.frame.p95-a.frame.p95);
  const zoneOverBudget=zoneChecks.some(check=>check.overBudget);
  return { timing,regions,diagnostics,zoneChecks,zoneOverBudget, schema:'ga.profile/1',
    status:regression || overBudget || zoneOverBudget ? 'failed':'passed', machine:machine(),
    route:frozen, warmup, metric, relative, absoluteMs, budgetMs, oldMs, newMs, slower, faster, improved,
    regression, overBudget, hotspots, pairs };
}

// Keep the baseline when a faster build exceeds budget or changes gameplay.
export function optimize({ candidates, ...request }) {
  requireThat(Array.isArray(candidates) && candidates.length &&
    candidates.every(c => typeof c.label === 'string' && c.label && c.build) &&
    new Set(candidates.map(c=>c.label)).size === candidates.length, 'Expected distinct labelled candidates');
  const trials = candidates.map(({label,build:pkg}) => {
    try {
      const report = profile({ ...request, candidate:pkg });
      return { label, build:report.pairs[0].after.build, report };
    } catch (error) {
      if (error.exit !== 5) throw error;
      return { label, rejected:error.message };
    }
  });
  const valid = trials.filter(t=>t.report?.improved && t.report.status==='passed' &&
    t.report.pairs.every(p=>[p.before,p.after].every(r=>!r.interference && !r.thermal)));
  const best = valid.sort((a,b)=>a.report.newMs-b.report.newMs)[0];
  return { schema:'ga.optimize/1', status:best ? 'passed' :
    trials.some(t=>t.report?.status === 'passed') ? 'partial' : 'failed',
    selected:best ? { label:best.label, build:best.build, p95:best.report.newMs } : null, trials };
}
