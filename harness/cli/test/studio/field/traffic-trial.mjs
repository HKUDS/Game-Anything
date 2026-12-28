import {act} from './agent.mjs';
const g=window.__GA__,rules=window.GAME_RULES;
while(!window.__GA_READY__)await new Promise(r=>requestAnimationFrame(r));
const play=()=>{
  const actions=[];
  while(g.status()==='playing'&&actions.length<200){
    const id=act({observation:rules.env.observe(g.state()),legal:g.legalActions()});
    if(!g.step(id))throw Error('Illegal action '+id);
    actions.push(id);
  }
  return actions;
};
const canvas=document.querySelector('#city');
function capture(name){
  window.town.city.draw(g.state(),performance.now(),{animate:false});
  return window.capture(name,canvas);
}
await capture('start');
const start=g.snapshot(),actions=play(),end=g.snapshot();
await capture('finish');
g.restore(start);
if(JSON.stringify(play())!==JSON.stringify(actions)||JSON.stringify(end)!==JSON.stringify(g.state()))throw Error('Replay drift');
await window.report({status:g.status(),turn:end.turn,delay:end.avgDelay,period:end.period,actions});
