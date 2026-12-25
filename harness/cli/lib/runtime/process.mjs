// A child supervisor owns the child process group. Clients request cancellation by file,
// never by sending a signal to a PID taken from a mutable journal.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const folder = process.argv[2];
const [bin,...args] = JSON.parse(fs.readFileSync(path.join(folder,'command.json')));
const log = fs.openSync(path.join(folder,'player.log'),'wx',0o600);
const grouped = process.platform !== 'win32';
const child = spawn(bin,args,{stdio:['ignore',log,log],detached:grouped});
fs.closeSync(log);
let reason;
const start = Date.now();
function stop(why) {
  if (reason) return;
  reason = why;
  try {
    if (grouped) process.kill(-child.pid,'SIGKILL');
    else child.kill('SIGKILL');
  } catch (e) { if (e.code !== 'ESRCH') throw e; }
}
const timer = setInterval(()=>{
  if (Date.now()-start > Number(process.env.GA_JOB_TIMEOUT)) stop('timeout');
  if (fs.existsSync(path.join(folder,'stop'))) stop('cancelled');
},100);
child.on('error',e=>{reason=e.message;});
child.on('close',(status,signal)=>{
  clearInterval(timer);
  fs.writeFileSync(path.join(folder,'exit.json'),JSON.stringify({status,signal,reason,elapsedMs:Date.now()-start}));
});
