import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {config} from './console-port.mjs';

// Studio preflight for a partner build export. Never invokes partner tools.
export function preflight(dir,target){
  const profile=config.profiles.find(p=>p.target===target);
  if(!profile)throw Error('Unknown platform');
  const blockers=[];
  const evidence={};
  function artifact(name){
    if(typeof name!=='string'||!name.match(/^[a-zA-Z0-9_-]+[.][a-zA-Z0-9]+$/))throw Error('Expected flat artifact name');
    const file=path.join(dir,name),stat=fs.lstatSync(file);
    if(!stat.isFile()||stat.nlink!==1||!stat.size)throw Error('Expected regular build artifact');
    return file;
  }
  const meta=JSON.parse(fs.readFileSync(artifact('build.json'),'utf8'));
  if(meta.target!==target)blockers.push('Wrong target');
  if(meta.saveVersion!==config.version)blockers.push('Save version mismatch');
  if(!Number.isInteger(meta.storageBytes)||meta.storageBytes<config.quotaBytes)blockers.push('Insufficient save quota');
  if(!Array.isArray(meta.buttons)||['accept','cancel','menu'].some(k=>!meta.buttons.includes(profile[k])))
    blockers.push('Incomplete input map');
  if(!meta.userChange||meta.userChange!=='reopen')blockers.push('Review user change handling');
  if(meta.suspendTest!=='passed')blockers.push('Missing suspension test');
  const file=artifact(meta.package);
  const hash=createHash('sha256'),buffer=Buffer.alloc(65536);
  const fd=fs.openSync(file,'r');
  try{
    for(let n;(n=fs.readSync(fd,buffer,0,buffer.length,null))>0;)hash.update(buffer.subarray(0,n));
  }finally{fs.closeSync(fd);}
  evidence.sha256=hash.digest('hex');
  if(evidence.sha256!==meta.sha256)blockers.push('Build hash mismatch');
  return {target,blockers,evidence,localOnly:true,devkitVerified:false,certified:false};
}

if(process.argv[1]&&fs.existsSync(process.argv[1])&&pathToFileURL(fs.realpathSync(process.argv[1])).href===import.meta.url){
  const report=preflight(process.argv[2],process.argv[3]);
  console.log(JSON.stringify(report,null,2));
  if(report.blockers.length)process.exitCode=2;
}
