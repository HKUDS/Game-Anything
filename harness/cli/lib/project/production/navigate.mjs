export function navigate({tiles,start,exit},steps){
  const key=p=>p.join(',');
  const open=([x,y])=>Number.isInteger(x)&&Number.isInteger(y)&&tiles[y]?.[x]==='.';
  if(!open(start)||!open(exit))throw Error('Blocked start or exit');
  const queue=[start],parent=new Map([[key(start),null]]);
  for(let i=0;i<queue.length;i++){
    const [x,y]=queue[i];
    for(const p of [[x+1,y],[x,y+1],[x-1,y],[x,y-1]]){
      if(!open(p)||parent.has(key(p)))continue;
      queue.push(p);
      parent.set(key(p),queue[i]);
    }
  }
  if(!parent.has(key(exit)))throw Error('No route to exit');
  const shortest=[];
  for(let p=exit;p;p=parent.get(key(p)))shortest.push(p);
  shortest.reverse();
  const path=steps?[start,...steps]:shortest;
  const visits={};
  path.forEach(([x,y],i)=>{
    const [u,v]=path[Math.max(0,i-1)];
    if(!open([x,y])||i&&Math.abs(u-x)+Math.abs(v-y)!==1)throw Error('Invalid player step '+i);
    visits[key([x,y])]=(visits[key([x,y])]??0)+1;
  });
  return {path,visits,shortest,reachable:queue.length,finished:key(path.at(-1))===key(exit)};
}
