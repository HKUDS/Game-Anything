import {studio,id,int,num,list,obj,check,unique,json,template} from '../../cli/lib/project/production/common.mjs';
import {duel} from '../../cli/lib/project/production/duel.mjs';

const fighter=obj({id,hp:int(1,1e8),attack:int(1,1e8),armor:int(0,1e8)});
const fields={fighters:list(fighter,2,64),seed:int(),rounds:int(1,100000),targetTurns:num(1,100),
  candidates:list(obj({id,patch:list(fighter,1,64)}),1,100)};
function build({fighters,seed,rounds,targetTurns,candidates}){
  unique(fighters.map(r=>r.id),'fighter');
  unique(['baseline',...candidates.map(c=>c.id)],'candidate');
  const pairs=fighters.length*(fighters.length-1)/2;
  check(pairs*rounds*(1+candidates.length)<=1e6,'Simulation budget exceeded');
  const variants=[{id:'baseline',patch:[]},...candidates].map(({id,patch})=>{
    unique(patch.map(r=>r.id),'patch');
    check(patch.every(p=>fighters.some(r=>r.id===p.id)),'Unknown combatant');
    const roster=fighters.map(f=>patch.find(r=>r.id===f.id)??f);
    const matches=[];
    let turns=0,draws=0,change=0;
    for(const [i,a] of roster.entries()){
      for(const k of ['hp','attack','armor'])change+=Math.abs(a[k]-fighters[i][k])/Math.max(1,fighters[i][k]);
      for(const b of roster.slice(i+1)){
        let wins=0,ties=0,firstWin,firstLoss;
        for(let n=0;n<rounds;n++){
          const trial=(seed+Math.imul(n,2654435761))>>>0;
          const {turn,score}=duel(a,b,trial,false);
          if(score===1){wins++;firstWin??=trial;}
          else if(score===0)firstLoss??=trial;
          else ties++;
          turns+=turn;
        }
        draws+=ties;
        const rate=(wins+.5*ties)/rounds;
        matches.push({left:a.id,right:b.id,wins,ties,rate,gap:Math.abs(.5-rate),
          seed:(rate>=.5?firstWin:firstLoss)??seed});
      }
    }
    const worst=matches.reduce((a,b)=>a.gap>=b.gap?a:b);
    const meanTurns=turns/(pairs*rounds);
    const metrics={worstGap:worst.gap,durationError:Math.abs(meanTurns-targetTurns),drawRate:draws/(pairs*rounds),change};
    return {id,roster,matches,metrics,meanTurns,worst};
  });
  const keys=Object.keys(variants[0].metrics);
  for(const v of variants){
    v.delta=Object.fromEntries(keys.map(k=>[k,v.metrics[k]-variants[0].metrics[k]]));
    v.dominatedBy=variants.filter(w=>keys.every(k=>w.metrics[k]<=v.metrics[k])&&keys.some(k=>w.metrics[k]<v.metrics[k])).map(w=>w.id);
  }
  const replays=variants.map(({id,roster,worst})=>{
    const left=roster.find(r=>r.id===worst.left),right=roster.find(r=>r.id===worst.right);
    return {id,left,right,seed:worst.seed,result:duel(left,right,worst.seed)};
  });
  return {assets:{'comparison.json':json({rounds,targetTurns,battles:pairs*rounds*variants.length,variants,
    frontier:variants.filter(v=>!v.dominatedBy.length).map(v=>v.id)}),'replays.json':json(replays),'duel.mjs':template('duel.mjs')}};
}
export const balance=studio('balance','economy','build',fields,build);
