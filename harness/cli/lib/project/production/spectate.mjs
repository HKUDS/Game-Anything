// Same reducer for a live observer and a point-by-point replay.
export function observe(pair,goal){
  const score=[0,0];
  let tick=-1,winner=null;
  return {
    point(event){
      const side=pair.indexOf(event.player);
      if(winner||side<0||!Number.isSafeInteger(event.tick)||event.tick<=tick)throw Error('Invalid score event');
      tick=event.tick;
      if(++score[side]===goal)winner=event.player;
      return {tick,score:[...score],winner};
    },
    get winner(){return winner;}
  };
}
export function replay({pair,goal,events}){
  const observer=observe(pair,goal);
  return events.map(event=>observer.point(event));
}
