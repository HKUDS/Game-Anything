import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';

const requireValue=(ok,msg)=>{if(!ok)throw Error(msg);};
const revision=data=>createHash('sha256').update(JSON.stringify(data)).digest('hex');
export function placeholders(text){
  const pattern=/\{[a-zA-Z][a-zA-Z0-9_]*\}/g;
  requireValue(typeof text==='string' && text.trim() && !/[{}]/.test(text.replace(pattern,'')),'Invalid placeholder or empty line');
  return (text.match(pattern)||[]).sort().join();
}
export function checkout(input,code){
  const locale=input.locales.find(l=>l.code===code);
  requireValue(locale,'Unknown locale '+code);
  const original=new Map(input.locales[0].lines.map(l=>[l.key,l]));
  const target=new Map(locale.lines.map(l=>[l.key,l]));
  return {code,cultureNote:locale.cultureNote,lines:input.cues.map(cue=>{
    const source=original.get(cue.key), line=target.get(cue.key);
    requireValue(source && line,'Missing cue '+cue.key);
    return {key:cue.key,source:source.text,seconds:cue.end-cue.start,
      revision:revision([cue,source,line,locale.cultureNote]),text:line.text,voice:line.voice};
  })};
}

export function integrate(input,delivery){
  const next=structuredClone(input);
  const current=checkout(input,delivery.code);
  const index=new Map(current.lines.map(l=>[l.key,l]));
  const updates=new Map();
  for(const line of delivery.lines){
    const old=index.get(line.key);
    requireValue(old && old.revision===line.revision && old.source===line.source,'Stale cue '+line.key);
    requireValue(!updates.has(line.key),'Duplicate cue '+line.key);
    requireValue(placeholders(old.source)===placeholders(line.text),'Placeholder mismatch '+line.key);
    requireValue(typeof line.voice==='string' && /^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(line.voice),'Invalid voice');
    updates.set(line.key,{key:line.key,text:line.text,voice:line.voice});
  }
  requireValue(updates.size===index.size,'Incomplete delivery');
  const locale=next.locales.find(l=>l.code===delivery.code);
  locale.lines=locale.lines.map(l=>updates.get(l.key));
  return next;
}

function stamp(seconds){
  const ms=Math.round(seconds*1000);
  const pad=n=>String(Math.floor(n)).padStart(2,'0');
  return pad(ms/3600000)+':'+pad(ms/60000%60)+':'+pad(ms/1000%60)+'.'+String(ms%1000).padStart(3,'0');
}
export function vtt(input,code,values){
  const rows=checkout(input,code).lines;
  return 'WEBVTT\n\n'+rows.map((line,i)=>{
    const c=input.cues[i];
    const text=line.text.replace(/\{([\w]+)\}/g,(_,k)=>{
      requireValue(Object.hasOwn(values,k),'Missing variable '+k);
      return String(values[k]);
    }).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
    requireValue(!/[\r\n]\s*[\r\n]/.test(text.replaceAll('\r\n','\n')) && stamp(c.start)!==stamp(c.end),'Invalid WebVTT cue '+c.key);
    return c.key+'\n'+stamp(c.start)+' --> '+stamp(c.end)+'\n'+text.trim()+'\n';
  }).join('\n');
}
if(process.argv[1] && fs.existsSync(process.argv[1]) && fs.realpathSync(process.argv[1])===fileURLToPath(import.meta.url)){
  const [op,request,arg,out,values]=process.argv.slice(2);
  const read=f=>JSON.parse(fs.readFileSync(f));
  const input=read(request);
  requireValue(['checkout','integrate','vtt'].includes(op),'Expected checkout, integrate or vtt');
  const result=op==='checkout'?checkout(input,arg):op==='integrate'?integrate(input,read(arg)):vtt(input,arg,read(values));
  fs.writeFileSync(out,typeof result==='string'?result:JSON.stringify(result,null,2),{flag:'wx'});
}
