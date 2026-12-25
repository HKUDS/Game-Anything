import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { requireThat } from '../project/core/index.mjs';
import { fileDigest } from '../project/core/files.mjs';

export function launch(command,cwd,env,folder,timeout) {
  fs.writeFileSync(path.join(folder,'command.json'),JSON.stringify(command),{flag:'wx',mode:0o600});
  const run = spawnSync(process.execPath,[fileURLToPath(new URL('process.mjs',import.meta.url)),folder],
    {cwd,env:{...env,GA_JOB_TIMEOUT:String(timeout)},encoding:'utf8'});
  requireThat(run.status===0, 'Supervisor failed: '+run.stderr,5);
  const result = JSON.parse(fs.readFileSync(path.join(folder,'exit.json')));
  const stdout = fs.readFileSync(path.join(folder,'player.log'),'utf8');
  return {...result,stdout,stderr:stdout};
}

export function mediaResult(folder, request) {
  const frames = path.join(folder,'frames');
  const count = request.media==='record' ? request.inputs.reduce((n,b)=>n+b.frames,0) : 1;
  const files = fs.readdirSync(frames).filter(n=>n.endsWith('.png')).sort();
  requireThat(count === files.length && files.every((n,i)=>n===String(i).padStart(6,'0')+'.png' &&
    fs.readFileSync(path.join(frames,n)).subarray(0,8).toString('hex')==='89504e470d0a1a0a'),
  'Missing or invalid rendered frames',5);
  let output = path.join(frames,files[0]);
  if (request.media==='record') {
    output = path.join(folder,'recording.mp4');
    const result=spawnSync(process.env.GA_FFMPEG || 'ffmpeg',['-v','error','-framerate',String(1000/request.stepMs),
      '-i',path.join(frames,'%06d.png'),'-vf','pad=ceil(iw/2)*2:ceil(ih/2)*2','-c:v','libx264','-pix_fmt','yuv420p',output],
      {encoding:'utf8',timeout:120000});
    requireThat(!result.error, 'Set GA_FFMPEG to an ffmpeg executable. Raw PNGs retained',3);
    requireThat(result.status===0 && fs.statSync(output).size>0,'Encoding failed: '+result.stderr,5);
  }
  return {output,count,digest:fileDigest(output)};
}
