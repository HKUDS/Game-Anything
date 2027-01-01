// Use as a sketch. Change the mechanism, timing and consequence for your game.
const shop=art.compose({seed:7,style:{light:'dawn',surface:'wood'},space:{setting:'workshop'},focus:['bell']});
const base=shop.form('base',{profile:'wide',size:[1.6,1.35,1.3],color:0x146870});
base.position.x=-1.32;
const arm=shop.chain('arm',{root:base.top,end:'hammer',length:3.25,color:0xe47737});
const bell=shop.form('bell',{profile:'round',size:[.84,.84,.84],color:0xffbc25,surface:'painted-metal'});
bell.position.x=1.2;
art.lathe(scene,finish(0xe97532),[1.2,-1.63,0],[[.49,0],[.54,.03],[.54,.08],[.46,.085],[.46,0]]);
shop.mark('strike',[1.2,-.8,0]);
shop.fit();
Object.assign(state,{level:1,seed:7,moves:0,rules:'strike'});
let rollStart;
function ready(){
  shop.reset();state.outcome='playing';
  // Each attempt has its own clock. A long menu or failed turn cannot change the next opening.
  rollStart=performance.now();bell.rotation.x=0;
  bell.position.z=state.level===2?1.25:0;
  say(state.level===1?'轻点敲响金铃':'金铃滚进橙圈时敲响它');
}
function frame(){
  if(state.level!==2||state.outcome!=='playing')return;
  // Roll across the ring, slowing down near the centre, then reverse.
  const phase=(performance.now()-rollStart)/1000;
  const offset=Math.cos(phase*Math.PI/4);
  bell.position.z=1.25*offset**3;
  bell.rotation.x=bell.position.z/.42;
}
function press(){
  if(state.outcome!=='playing'){
    if(state.outcome==='won')state.level=3-state.level;
    state.rules=state.level===1?'strike':'time a moving target';
    ready();return;
  }
  if(arm.busy)return;
  const actionId=++state.moves;
  state.actionId=actionId;
  arm.act({target:shop.point('strike'),weight:'light',contact(tip){
    const ok=tip.distanceTo(shop.point('bell'))<.62;
    state.settledActionId=actionId;
    state.outcome=ok?'won':'lost';
    shop.react(ok?'hit':'miss',{tip});
    say(ok?(state.level===1?'叮！轻点挑战滚动的铃':'两次都敲响了，轻点再玩'):'铃在圈外，轻点重试');
  }});
}
ready();
