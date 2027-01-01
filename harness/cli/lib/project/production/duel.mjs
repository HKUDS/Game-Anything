// Simultaneous turns. A fixed noise stream makes alternative rules comparable.
export function duel(left,right,seed,record=true){
  const hp=[left.hp,right.hp],log=[];
  const roll=()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return .75+seed/8589934592;
  };
  for(let turn=1;turn<=100;turn++){
    const a=Math.max(1,Math.round(left.attack*roll())-right.armor);
    const b=Math.max(1,Math.round(right.attack*roll())-left.armor);
    hp[0]-=b;hp[1]-=a;
    if(record)log.push({turn,a,b,hp:[...hp]});
    if(hp[0]<=0||hp[1]<=0||turn===100){
      const score=hp.every(v=>v<=0)||hp.every(v=>v>0)?0.5:hp[0]>0?1:0;
      return {turn,score,log};
    }
  }
}
