// A player's change of direction drives the feet, gaze and outcome together.
const field=art.compose({title:'林间信使',controls:'← 左行　　右行 →',lettering:'print',seed:23,space:{setting:'wild'},style:{light:'dawn'},focus:['scout','light']});
const scout=field.creature('scout',{build:'runner',coat:0xe37032,proportions:{head:1.22,leg:.9},trim:0xffe1a4,accent:0x276458});
// The cap and its pin share the head transform. The guide light repeats the pin material.
const teal=finish(0x12545c,.32),gold=finish(0xffb816,.21,.35);
oval(scout.head,teal,[0,.43,.08],[.69,.23,.64]);
oval(scout.head,teal,[0,.38,.3],[.62,.055,.46]);
oval(scout.head,gold,[0,.54,.08],[.11,.085,.11]);
oval(scout.head,gold,[0,.455,.385],[.118,.118,.04]);
const beacon=field.track('light',joint(scene,[1.95,.72,1.42]));
const glow=new T.MeshStandardMaterial({color:0xffd82c,emissive:0xff9b20,emissiveIntensity:1.3});
oval(beacon,glow,[0,0,0],[.43,.53,.43]);
for(const side of [-1,1]){
  oval(beacon,gold,[0,side*.25,0],[.29,.10,.29]);
  oval(beacon,finish(0xfff4c9),[side*.23,.16,0],[.27,.14,.07],[0,0,side*.65]);
}
field.fit();
Object.assign(state,{level:1,seed:23,rules:'seek',moves:0});
function begin(){
  field.reset();
  state.outcome='playing';
  state.rules=state.level===1?'seek':'shelter';
  say(state.level===1?'朝光亮的一侧迈步':'光会惊动猎手，往暗处走');
}
function press(x){
  if(state.outcome!=='playing'){
    if(state.outcome==='won')state.level=3-state.level;
    return begin();
  }
  if(!x)return;
  const sign=Math.sign(x);
  const lit=sign*beacon.position.x>0;
  scout.act(sign);
  state.moves++;
  state.outcome=(state.level===1?lit:!lit)?'won':'lost';
  field.react(state.outcome,{part:beacon});
  say(state.outcome==='won'?'过关！点一下继续':'脚印暴露了，点一下再试');
}
function frame(t){
  beacon.position.y=.72+.12*Math.sin(3*t);
  beacon.rotation.z=.12*Math.sin(t*4);
  glow.emissiveIntensity=1.1+.5*Math.sin(5*t);
}
begin();
