import fs from 'node:fs';
import path from 'node:path';
import {digest} from '../project/core/index.mjs';

// Stable failure sites across ASLR and timestamp changes. Retain raw logs beside the report.
export function diagnose({folder,kind,signal}) {
  const lines=[];
  for (const log of ['unity.log','unreal.log','player.log']) {
    const name=path.join(folder,log);
    if (!fs.existsSync(name)) continue;
    const fd=fs.openSync(name,'r');
    try {
      const size=fs.fstatSync(fd).size, buf=Buffer.alloc(Math.min(size,262144));
      fs.readSync(fd,buf,0,buf.length,size-buf.length);
      lines.push(...buf.toString().split(/\r?\n/));
    } finally { fs.closeSync(fd); }
  }
  const clean=line=>line.trim().replace(/^\[[\d.: -]+\]\s*/g,'').replace(/0x[\da-f]+/ig,'<address>')
    .replace(/ga-play-[\w-]+/g,'ga-play').slice(0,600);
  const cause=lines.findLast(l=>/fatal error|exception|segmentation fault|assertion failed|script error|out of memory|panic:|crash handler/i.test(l));
  const stack=[...new Set(lines.filter(l=>/^\s*(at |#\d+ |\[\d+\] |.*\[Callstack\]|.*\b\w+\.gd:\d+)/.test(l)).map(clean))].slice(-12);
  const category=kind==='timeout'?'timeout':signal?'signal':cause?'engine-error':'exit';
  const summary=clean(cause ?? kind);
  return {category,summary,stack,signature:digest([kind,summary,stack.slice(0,4)])};
}

export function summarize(runs) {
  const n=runs.length,groups=new Map();
  for (const [index,r] of runs.entries()) {
    if (!r.difference) continue;
    const key=r.analysis?.signature ?? digest([r.difference.index,r.difference.expected ?? null,r.difference.actual?.key ?? null]);
    if (!groups.has(key)) groups.set(key,{signature:key,attempts:[],seeds:[]});
    groups.get(key).attempts.push(index);
    groups.get(key).seeds.push(r.seed);
  }
  const failed=runs.filter(r=>r.difference).length;
  const rate=failed/n, z=1.96, denom=1+z*z/n;
  const center=(rate+z*z/(2*n))/denom, radius=z*Math.sqrt(rate*(1-rate)/n+z*z/(4*n*n))/denom;
  return {rate,interval95:[Math.max(0,center-radius),Math.min(1,center+radius)],
    intermittent:failed>0 && failed<n,groups:[...groups.values()]};
}
