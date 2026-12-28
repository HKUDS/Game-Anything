import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {spawn} from 'node:child_process';
import {randomUUID} from 'node:crypto';

export function patch(dir,file,anchor,replacement){
  const f=path.join(dir,file), s=fs.readFileSync(f,'utf8');
  if(s.split(anchor).length!==2)throw Error('Review changed integration point: '+file+' '+anchor);
  fs.writeFileSync(f,s.replace(anchor,()=>replacement));
}

// Run only our isolated local project copy, with a private browser profile.
export async function runBrowser(root,entry,width,height,out){
  const bin=process.env.GA_HEADLESS_SHELL;
  if(!bin || !path.isAbsolute(bin) || path.basename(bin)!=='chrome-headless-shell')
    throw Error('Set GA_HEADLESS_SHELL to an installed chrome-headless-shell');
  fs.mkdirSync(out);
  const profile=fs.mkdtempSync(path.join(out,'profile-'));
  const token=randomUUID();
  let resolve,reject;
  const done=new Promise((yes,no)=>{resolve=yes;reject=no;});
  const server=http.createServer(async(req,res)=>{
    try{
      const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname.slice(1));
      if(req.method==='POST' && name===token){
        const buffers=[];
        for await(const b of req)buffers.push(b);
        const data=JSON.parse(Buffer.concat(buffers));
        res.end('OK');
        if(data.image && /^[a-z0-9_-]+$/.test(data.image)){
          fs.writeFileSync(path.join(out,data.image+'.png'),Buffer.from(data.bytes,'base64'));
        }else if(data.error)reject(Error(data.error));
        else resolve(data);
        return;
      }
      if(req.method!=='GET'||name.split('/').some(p=>!p||p.startsWith('.')||p.includes('\\')))throw Error('Invalid path');
      const file=fs.realpathSync(path.join(root,name));
      if(!file.startsWith(fs.realpathSync(root)+path.sep))throw Error('Outside root');
      const mime={js:'text/javascript',mjs:'text/javascript',html:'text/html',json:'application/json',css:'text/css',wasm:'application/wasm',wav:'audio/wav'};
      res.setHeader('Content-Type',(mime[path.extname(name).slice(1)]||'application/octet-stream')+'; charset=utf-8');
      let bytes=fs.readFileSync(file);
      if(name===entry)bytes=bytes.toString().replace(/<script\b/,`<script>
        window.report=value=>fetch('/${token}',{method:'POST',body:JSON.stringify(value)});
        onerror=(message,url,line)=>report({error:message+' '+url+':'+line});
        onunhandledrejection=e=>report({error:String(e.reason?.stack||e.reason)});
        window.capture=(image,canvas)=>report({image,bytes:canvas.toDataURL().split(',')[1]});
      </script><script`);
      res.end(bytes);
    }catch{res.writeHead(404).end();}
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const log=fs.openSync(path.join(out,'browser.log'),'w');
  const child=spawn(bin,['--user-data-dir='+profile,'--use-mock-keychain','--headless','--no-first-run',
    '--disable-background-networking','--mute-audio','--autoplay-policy=no-user-gesture-required',
    '--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader',
    '--window-size='+width+','+height,'http://127.0.0.1:'+server.address().port+'/'+entry],{stdio:['ignore',log,log]});
  fs.closeSync(log);
  const closed=new Promise(r=>child.once('close',code=>{reject(Error('Browser exited '+code));r();}));
  child.once('error',reject);
  const timer=setTimeout(()=>reject(Error('Page timeout '+entry)),120000);
  try{
    const result=await done;
    fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(result,null,2));
    return result;
  }finally{
    clearTimeout(timer);child.kill();server.close();server.closeAllConnections();
    await closed;fs.rmSync(profile,{recursive:true,force:true});
  }
}
