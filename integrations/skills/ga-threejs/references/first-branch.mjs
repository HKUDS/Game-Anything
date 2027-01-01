// Grow a branching silhouette on a moving head. Every path is local to its parent.
const grove=art.compose({seed:23,style:{light:'dusk',surface:'soft'},space:{setting:'wild',depth:'deep'},focus:['host','seed']});
const host=grove.actor('host',{coat:0xce6130,trim:0xffdfaf,accent:0x106663,ears:[.48,.88,1.24],head:[2,1.66,1.5]});
for(const side of [-1,1]){
  const horn=grove.sweep('horn'+side,{parent:host.head,color:0x662b27,accent:0xd09c58,
    path:[[side*.46,.51,-.16],[side*.83,1,-.27],[side*1.28,1.23,-.26],[side*1.51,1.61,-.14]],
    radii:[.18,.14,.106,.054]});
  grove.sweep('fork'+side,{parent:horn,color:0x79332a,path:[[side*.37,.49,-.11],[side*.28,.95,-.1]],radii:[.105,.044]});
  art.bud(horn.tip,finish(0x83c745),[side*.09,.07,0],[.21,.46,.15],[0,0,-.9*side]);
}
const seed=grove.form('seed',{profile:'faceted',at:[2,1,0],size:[.48,.55,.48],color:0xffac0c,support:null});
grove.fit();
Object.assign(state,{seed:23,level:1,moves:0,rules:'follow'});
function ready(){grove.reset();state.outcome='playing';say(state.level===1?'点亮有果子的那侧树枝':'果子烫手！点另一侧躲开')}
function press(x){
  if(state.outcome!=='playing'){
    if(state.outcome==='won')state.level=3-state.level;
    state.rules=state.level===1?'follow':'avoid';
    return ready();
  }
  if(!x)return;
  const side=Math.sign(x),ok=side*seed.position.x*(state.level===1?1:-1)>0;
  state.moves++;host.act(side);
  state.outcome=ok?'won':'lost';
  grove.react(ok?'hit':'miss',{part:seed});
  say(ok?'答对了！点一下继续':'再看果子的位置，点一下重试');
}
function frame(t){host.look=Math.sign(seed.position.x)*.6;seed.position.y=1+.14*Math.sin(t*3)}
ready();
