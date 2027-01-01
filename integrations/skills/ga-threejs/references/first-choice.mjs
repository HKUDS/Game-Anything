// Supply a sketch string like this. Replace the rule, props and silhouette.
const stage=art.compose({space:{setting:'wild'},style:{light:'noon'},focus:['guide','gem']});
const guide=stage.actor('guide',{coat:0x1c67b5,face:'beak',ears:false,crest:3,wings:true,accent:0xff8742});
const warm=finish(0xff9c19),cold=finish(0x175894);
const gems=[-1,1].map(x=>art.bud(scene,cold,[2*x,0,0],[.72,1,.72]));
stage.track('gem',gems[1]);stage.track('other',gems[0]);stage.fit();
Object.assign(state,{level:1,moves:0,seed:17});
let phase=0;
function reset(){
  stage.reset();
  if(state.outcome==='won')state.level=3-state.level;
  state.rules=state.level===1?'select':'wait and select';
  state.outcome='playing';
  phase=0;
  say(state.level===1?'Tap the amber gem':'Wait for the gems to trade places, then tap amber');
}
function frame(t,dt){
  if(state.outcome!=='playing')return;
  phase+=dt;
  const dx=state.level===1?2:2*Math.cos(phase*1.6);
  guide.look=dx/2;
  gems.forEach((m,i)=>{
    m.position.set(i?dx:-dx,.17*Math.sin(t*4+i),1.5);
    m.material=i?warm:cold;
  });
}
function press(x){
  if(state.outcome!=='playing')return reset();
  if(!x)return;
  state.moves++;guide.act(x);
  const ok=gems[1].position.x*x>0 && (state.level===1||gems[1].position.x<-.8);
  state.outcome=ok?'won':'lost';
  stage.react(ok?'hit':'miss',{part:gems[1]});
  say(ok?'Spark! Tap to continue':'Missed. Tap to retry');
}
reset();
