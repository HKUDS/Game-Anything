import fs from 'node:fs';
import path from 'node:path';
import {patch,runBrowser} from './browser.mjs';
import assert from 'node:assert/strict';
const root=path.resolve(process.argv[2]),dist=path.resolve(process.argv[3]);
fs.mkdirSync(root);
const game=path.join(root,'game');
fs.cpSync('games/wreck-it/game',game,{recursive:true});
fs.cpSync(dist,path.join(game,'physics3d'),{recursive:true});
patch(game,'launch.html','\n</script>\n</body>',`
const {bindSpace}=await import('./physics3d/space.mjs')
const rapier=(await import('./vendor/rapier.js')).default
const cfg=await (await fetch('./physics3d/space.json')).json()
gaReset(0)
if(atHome()){showIntro();startGame()}
await new Promise(requestAnimationFrame)
await window.capture("before",canvas)
const app=window.__GA__,trace=[],parts=new Map(m.parts.map(item=>[item.handle,item]))
const space=bindSpace(rapier,m.world,cfg,{advance:()=>m.advance(),impact({body,speed}){
 const part=parts.get(body?.handle)
 if(!part)return false
 m.begin(part)
 const broken=m.strike()
 m.pause()
 trace.push({id:part.id,speed,broken})
 return broken
}})
for(const id of [25,27,29,18,23]){
 const a=m.items[id],sign=a.side?Math.sign(a.x):Math.sign(a.z)
 for(let tries=0;tries<6&&!m.out.includes(id);tries++){
   const x=a.side?sign:0,z=a.side?0:sign
   space.fire({x:a.x+x*.74,y:a.y,z:a.z+z*.74},{x:-18*x,y:0,z:-18*z})
   space.tick(dt*10)
 }
 update()
}
space.dispose()
for(let i=0;i<540;i++){m.advance();if(m.failed())throw Error('Unstable after impact')}
update()
await new Promise(requestAnimationFrame)
await window.capture("after",canvas)
const before=app.state()
if(!app.legalActions().some(a=>a.id==='finish')||!app.step('finish'))throw Error('Submission failed '+JSON.stringify(before))
await new Promise(requestAnimationFrame)
await window.capture('commission',canvas)
await report({before,trace,status:app.status(),after:app.state(),stats:space.stats})
</script>
</body>`);
const result=await runBrowser(game,'launch.html',960,640,path.join(root,'check'));
console.log(result);
assert.equal(result.stats.fractures,5);
assert.equal(result.after.submitted,true);
assert.equal(result.status,'won');
