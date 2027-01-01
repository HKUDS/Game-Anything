import {studio,id,int,obj,list,check,json,unique,digest,template} from '../../cli/lib/project/production/common.mjs';
import {observe,replay} from '../../cli/lib/project/production/spectate.mjs';

const fields={
  players:list(obj({id,rating:int(0,5000)}),2,256),goal:int(1,100),k:int(1,100),cut:int(2,256),
  seasons:list(obj({id,rounds:int(1,100),games:list(obj({pair:list(id,2,2),events:list(obj({tick:int(),player:id}),1,199)}),0,10000)}),1,100)
};
export const league=studio('league','game','build',fields,({players,goal,k,cut,seasons})=>{
  unique(players.map(p=>p.id),'player');
  unique(seasons.map(s=>s.id),'season');
  check(players.length%2===0&&cut<=players.length&&!(cut&(cut-1)),'Even ladder and power-of-two playoff required');
  const ratings=new Map(players.map(p=>[p.id,p.rating]));
  const standings=()=>[...ratings].map(([id,rating])=>({id,rating})).sort((a,b)=>b.rating-a.rating||(a.id<b.id?-1:1));
  const archive=[],replays=[],broadcast=[];
  let pending=null;
  for(const [index,{id,rounds,games}] of seasons.entries()){
    if(index)for(const [key,rating] of ratings)ratings.set(key,Math.round((rating+1500)/2));
    const season={id,opening:standings(),rounds:[]};
    archive.push(season);
    let cursor=0;
    function round(pairs,stage){
      const results=[];
      season.rounds.push({stage,pairs,results});
      for(const pair of pairs){
        if(!games[cursor]){
          pending={season:id,stage,pair,goal};
          break;
        }
        const game=games[cursor++];
        check(String(game.pair)===String(pair),'Unexpected matchup, expected '+pair);
        const observer=observe(pair,goal);
        const frames=game.events.map(e=>observer.point(e));
        check(observer.winner,'Unfinished game');
        const record={season:id,stage,number:cursor,pair,goal,events:game.events};
        const checkpoint=digest(frames);
        check(digest(replay(record))===checkpoint,'Replay mismatch');
        replays.push({...record,checkpoint});
        broadcast.push({season:id,number:cursor,frames});
        const winner=observer.winner;
        let delta=0;
        if(stage==='ranked'){
          const [a,b]=pair.map(p=>ratings.get(p));
          delta=Math.round(k*((winner===pair[0]?1:0)-1/(1+10**((b-a)/400))));
          ratings.set(pair[0],a+delta);
          ratings.set(pair[1],b-delta);
        }
        results.push({winner,delta,checkpoint});
      }
      return results.map(r=>r.winner);
    }
    for(let n=0;n<rounds&&!pending;n++){
      const queue=standings().map(p=>p.id);
      round(queue.filter((_,i)=>i%2===0).map((p,i)=>[p,queue[2*i+1]]),'ranked');
    }
    season.standings=standings();
    let seeds=season.standings.slice(0,cut).map(p=>p.id);
    while(!pending&&seeds.length>1){
      const pairs=seeds.slice(0,seeds.length/2).map((p,i)=>[p,seeds.at(-1-i)]);
      seeds=round(pairs,'top'+seeds.length);
    }
    check(cursor===games.length,'Extra match after final');
    if(!pending)season.champion=seeds[0];
    else check(index===seasons.length-1,'Finish prior season first');
  }
  return {assets:{'seasons.json':json({archive,pending}),'spectators.json':json(broadcast),
    'matches.json':json(replays),'spectate.mjs':template('spectate.mjs')}};
});
