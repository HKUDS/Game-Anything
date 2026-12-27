export function audioReport(samples=[],silentByDesign=false) {
  return samples.map(({step,calls=[],branches=[]})=>({step,silentByDesign,
    triggers:calls.length,muted:calls.filter(c=>c.muted).length,failed:calls.filter(c=>c.failed).length,
    branches:Array.from(branches,peak=>({peak,status:peak==null?'unknown':peak>0?'signal':'sampled-silence'}))}));
}
