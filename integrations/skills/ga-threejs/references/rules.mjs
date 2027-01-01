// Slots are indexed in path order. The camera determines screen direction. All clocks use elapsed seconds.
const slot=(kind,label,value=0,active=true)=>({kind,label,value,active});
const empty=()=>slot('empty','·',0,false);
const trap=()=>slot('danger','险',0,false);
const key=()=>slot('switch','钥匙');
const gate=()=>slot('locked','锁',0,false);
const prize=(n=1)=>slot(n>1?'bonus':'goal','+'+n,n);

function route(s,count=5) {
  const level=s.level;
  const end=count-1;
  const board=Array.from({length:count},empty);
  board[1]=level===1?trap():level===2?key():gate();
  board[2]=level===1?prize():level===2?trap():key();
  if(level>1)board[3]=prize();
  board[end]=gate();
  const extra=Math.ceil((count-1)/2)-2;
  Object.assign(s,{slots:board,cursor:0,remaining:(level===1?3:level+1)+extra,
    rules:['jump','key then exit','backtrack for two'][level-1],
    goal:['跳过危险，取 1 分到终点','拿钥匙，取 1 分到终点','先拿钥匙，再集 2 分到终点'][level-1],
    hint:'沿路径前进或返回，每步跳一处或两处'});
  return index=>routeStep(s,count,index);
}

// Actual play and route inspection use this same transition. Inspection never
// duplicates the conditions for jumping, collecting, unlocking or winning.
function routeStep(s,count,index){
  const board=s.slots,end=count-1,level=s.level,need=level===3?2:1;
  if(index===-1)index=Math.min(end,s.cursor+1);
  const target=board[index];
  if(index===s.cursor||Math.abs(index-s.cursor)>2||target.kind==='locked')
    return {index,error:target.kind==='locked'?'还没解锁':'只能跳一格或两格'};
  if(target.kind==='danger')return {index,error:'落入危险格'};
  s.cursor=index;
  if(index===end)return {index,win:true};
  if(target.kind==='switch'){
    if(level===3)board[1]=prize();
    s.hint=level===3?'起点侧已解锁，记得回头取分':'拿到钥匙，还要取分';
  }else{
    s.score+=target.value;
    s.hint='已取 '+s.score+' / '+need+' 分';
  }
  board[index]=empty();
  if(s.score>=need && (level!==2||board[1].kind==='empty'))board[end]=slot('goal','出口');
  return {index,kind:target.value?'hit':'move'};
}

const copyRoute=s=>({level:s.level,cursor:s.cursor,score:s.score,
  slots:s.slots.map(v=>({...v}))});
const routeKey=s=>JSON.stringify([s.cursor,s.score,s.slots.map(v=>[v.kind,v.value])]);

function routeInspection(s,count){
  if(s.outcome==='won')return {legal:[],minSteps:0,canFinish:true};
  if(s.outcome!=='playing')return {legal:[],minSteps:null,canFinish:false};
  const legal=[];
  for(let i=0;i<count;i++)if(!routeStep(copyRoute(s),count,i).error)legal.push(i);
  // Search beyond the current attempt's budget. Report the distance and
  // separately whether the remaining actions cover it. Do not return a path
  // or rank the legal destinations by their ability to finish the chapter.
  const queue=[{state:copyRoute(s),steps:0}],seen=new Set([routeKey(s)]);
  for(let head=0;head<queue.length;head++){
    const node=queue[head];
    for(let i=0;i<count;i++){
      const next=copyRoute(node.state),result=routeStep(next,count,i);
      if(result.error)continue;
      const steps=node.steps+1;
      if(result.win)return {legal,minSteps:steps,canFinish:steps<=s.remaining};
      const key=routeKey(next);
      if(!seen.has(key)){seen.add(key);queue.push({state:next,steps})}
    }
  }
  return {legal,minSteps:null,canFinish:false};
}

// Inspect the published state, including a mirrored board, without mutating it.
// This helper reports legality and a distance only, never an answer sequence.
export function inspectRoute(state){
  const count=state?.count??state?.slots?.length;
  if(state?.mode!=='route'||!Number.isInteger(count)||count<5||count>7||state.slots?.length!==count)
    throw Error('inspectRoute expects a published route state with 5 to 7 slots');
  const snapshot={...copyRoute(state),outcome:state.outcome,remaining:state.remaining};
  if(state.mirror){snapshot.slots.reverse();snapshot.cursor=count-1-snapshot.cursor}
  const result=routeInspection(snapshot,count);
  if(state.mirror)result.legal=result.legal.map(i=>count-1-i).sort((a,b)=>a-b);
  return result;
}

function timing(s,pace) {
  const level=s.level, need=level===1?1:level===2?2:3;
  const board=[empty(),level===3?gate():prize(),trap(),level===3?key():level===2?prize(2):empty(),level===1?empty():prize()];
  const speed=pace*1.25;
  let elapsed=0;
  Object.assign(s,{slots:board,cursor:0,remaining:level===1?2:3,
    rules:['align','single or double','unlock on return'][level-1],
    goal:['对准 +1，取 1 分','取 2 分，双分或两次单分','拿钥匙解锁双分，再凑 3 分'][level-1],
    hint:'指针靠近目标时点它，或按空格'});
  const play=index=>{
    if(index===-1)index=Math.round(s.cursor);
    const target=board[index];
    if(target.kind==='empty'||target.kind==='locked')return {index,error:target.kind==='locked'?'先取钥匙':'这里没有目标'};
    if(target.kind==='danger')return {index,error:'避开危险标记'};
    if(Math.abs(index-s.cursor)>.48)return {index,error:'指针还没对准目标'};
    if(target.kind==='switch'){
      board[1]=prize(2);s.hint='双分已开，等指针折返';
    }else{
      s.score+=target.value;s.hint='已取 '+s.score+' / '+need+' 分';
    }
    board[index]=empty();
    return {index,kind:'hit',win:s.score>=need};
  };
  play.tick=dt=>{
    elapsed+=dt;
    s.cursor=4-Math.abs((elapsed*speed)%8-4);
  };
  return play;
}

// A three-point shot puts a hazard between two useful contacts. The left
// endpoint can be reused in chapter two, so safe repeats compete with a double.
function duetTiming(s,pace) {
  const level=s.level,need=level===1?1:level===2?2:3;
  const board=[level===3?gate():prize(),trap(),level===3?key():prize(level===2?2:1)];
  const speed=pace*(1+.18*(level-1));
  let elapsed=0;
  Object.assign(s,{slots:board,cursor:1,remaining:level===1?2:level===2?3:4,
    rules:['choose a side','repeat or double','unlock and return'][level-1],
    goal:['对准任一端取 1 分','左端可重复取分，或右端取双分','右端拿钥匙，左端取双分，再取 1 分'][level-1],
    hint:'避开中央危险，等指针靠近再点目标'});
  const play=index=>{
    if(index===-1)index=Math.round(s.cursor);
    const target=board[index];
    if(target.kind==='empty'||target.kind==='locked')return {index,error:target.kind==='locked'?'先拿另一端的钥匙':'这里已取完'};
    if(target.kind==='danger')return {index,error:'中央是危险，等指针到两端'};
    const window=level===1?.48:level===2?.38:.32;
    if(Math.abs(index-s.cursor)>window)return {index,error:'指针还没对准目标'};
    if(target.kind==='switch'){
      board[0]=prize(2);board[2]=prize();
      s.hint='左端双分已开，等指针折返';
    }else{
      s.score+=target.value;
      if(!(level===2&&index===0))board[index]=empty();
      s.hint='已取 '+s.score+' / '+need+' 分';
    }
    return {index,kind:'hit',win:s.score>=need};
  };
  play.tick=dt=>{
    elapsed+=dt;
    s.cursor=2-Math.abs((elapsed*speed+1)%4-2);
  };
  return play;
}

function variableSwitches(s,count) {
  const level=s.level,wrap=i=>(i+count)%count;
  const links=i=>[...new Set(level===1?[i,i-1,i+1].filter(j=>j>=0&&j<count):
    count===3?[i,wrap(i+(level===2?1:-1))]:
    level===3&&count%2===0?[i,wrap(i+2)]:[i,wrap(i-(level===3?2:1)),wrap(i+(level===3?2:1))])];
  // Initial illumination, chosen to be reachable under each chapter topology.
  // No winning route is retained in the runtime.
  const mask={3:[2,2,4],4:[6,10,0],6:[35,27,12],7:[99,73,27]}[count][level-1];
  const lights=Array.from({length:count},(_,i)=>(mask>>i)&1);
  const describe=level===1?'翻转自身和紧邻处，再按同处可还原':
    count===3?(level===2?'沿环翻转自身和后一处':'沿环翻转自身和前一处'):
    level===2?'首尾相接，翻转自身和两侧紧邻处':count%2===0?'首尾相接，翻转自身和隔一处的后一处':'首尾相接，翻转自身和两侧隔一处';
  function refresh(){
    s.score=lights.reduce((n,v)=>n+v,0);
    s.slots=lights.map(v=>slot(v?'goal':'switch',v?'亮':'暗',v,!!v));
  }
  Object.assign(s,{cursor:null,remaining:level===1?4:count===3&&level===2?2:level+1,
    links:Array.from({length:count},(_,i)=>links(i).filter(j=>j!==i).map(j=>[i,j])).flat(),
    rules:['line neighbors','ring neighbors','changed links'][level-1],
    goal:'点亮全部 '+count+' 处',hint:describe});
  refresh();
  return index=>{
    if(index===-1)index=Math.floor(count/2);
    const changed=links(index);
    for(const j of changed)lights[j]^=1;
    s.hint='翻转 '+changed.map(j=>s.mirror?count-j:j+1).sort((a,b)=>a-b).join('、')+' 处 · '+describe;
    refresh();
    return {index,kind:'hit',win:s.score===count};
  };
}

function switches(s) {
  const level=s.level;
  const links=i=>[i,i-(level===3?2:1),i+(level===3?2:1)]
    .filter(j=>level!==1||j>=0&&j<5).map(j=>(j+5)%5);
  const lights=[[0,0,1,0,0],[1,0,1,0,0],[0,1,1,0,1]][level-1];

  function refresh(){
    s.score=lights.reduce((n,v)=>n+v,0);
    s.slots=lights.map(v=>slot(v?'goal':'switch',v?'亮':'暗',v,!!v));
  }
  Object.assign(s,{cursor:null,remaining:level===1?4:level+1,rules:['neighbors','ring neighbors','ring skip one'][level-1],
    links:Array.from({length:5},(_,i)=>links(i).filter(j=>j!==i).map(j=>[i,j])).flat(),
    goal:'点亮全部五格',hint:['翻转自身和邻格，再按同格可还原','首尾相连，翻转自身和左右邻格','首尾相连，翻转自身和左右隔一格'][level-1]});
  refresh();
  return index=>{
    if(index===-1)index=2;
    const changed=links(index);
    for(const j of changed)lights[j]^=1;
    if(level===1)s.hint='翻转了 '+changed.map(j=>s.mirror?5-j:j+1).sort().join('、')+' 格，再按同格可还原';
    refresh();
    return {index,kind:'hit',win:s.score===5};
  };
}

// Single non-preemptive workstation. A dispatch advances the clock by its
// full duration. Each tuple is [duration, inclusive deadline, release time].
// A feasible ordering can always be played by waiting only until the next
// selected job opens. At most five jobs means at most 120 orders to check.
export function checkOrders(levels){
  if(!Array.isArray(levels)||levels.length!==3)throw Error('orders requires three levels');
  function feasible(jobs,time){
    return jobs.length===0||jobs.some(([duration,deadline,release=0],i)=>{
      const finish=Math.max(time,release)+duration;
      return finish<=deadline&&feasible(jobs.filter((_,j)=>i!==j),finish);
    });
  }
  for(const [i,jobs] of levels.entries()){
    const where='orders level '+(i+1);
    if(!Array.isArray(jobs)||jobs.length<2||jobs.length>5)throw Error(where+' expects 2 to 5 tasks');
    for(const job of jobs){
      if(!Array.isArray(job)||job.length<2||job.length>3||
        job.some((n,k)=>!Number.isInteger(n)||n<(k===2?0:1)||n>30))
        throw Error(where+' requires [duration, deadline, optional release], whole units up to 30');
    }
    if(!feasible(jobs,0))throw Error(where+' is impossible. Increase a deadline or reduce work.');
  }
}

function queue(s,custom) {
  const orders=custom??[
    [[1,3],[2,5],[2,6]],
    [[3,8],[1,2],[2,5],[2,7,3]],
    [[3,10],[1,5],[3,9],[2,4],[1,3,2]]
  ][s.level-1];
  const jobs=orders.map(([duration,deadline,release=0])=>({duration,deadline,release,done:false}));
  const horizon=Math.max(...jobs.map(job=>job.deadline));
  const number=i=>s.mirror?5-i:i+1;
  Object.assign(s,{time:0,total:jobs.length,remaining:horizon,cursor:null,
    rules:['dispatch by deadline','staggered release','reserve the station'][s.level-1],
    goal:'准时交付 '+jobs.length+' 单 · 工时/耐心',
    hint:s.level===1?'点工单派工，耐心要够做完整单':'前缀 +N 表示 N 时后开放，空格等 1 时'});
  function refresh(){
    s.slots=Array.from({length:5},(_,i)=>{
      const job=jobs[i];
      if(!job)return empty();
      const {duration,deadline,release,done}=job;
      const patience=Math.max(0,deadline-s.time),wait=Math.max(0,release-s.time);
      const kind=done?'bonus':wait?'locked':patience<=duration?'danger':'goal';
      const label=done?'已交':(wait?'+'+wait+'·':'')+duration+'/'+patience;
      const order={...slot(kind,label,duration,!done&&!wait&&patience>=duration),...job,patience};
      // The observer budgets JSON per step. Keep the live convenience fields
      // but serialize duration once (value) and completion once (bonus).
      Object.defineProperty(order,'toJSON',{value(){
        const {duration,done,...published}=this;
        return published;
      }});
      return order;
    });
  }
  refresh();
  return index=>{
    const job=jobs[index];
    const ready=job&&!job.done&&job.release<=s.time;
    const cost=ready?job.duration:1;
    s.time+=cost;
    s.remaining=Math.max(0,horizon-s.time);
    s.cursor=index===-1?null:index;
    if(ready&&s.time<=job.deadline){
      job.done=true;
      s.score++;
    }
    refresh();
    // A request that cannot finish even if started immediately is already lost.
    const late=jobs.findIndex(j=>!j.done&&Math.max(j.release,s.time)+j.duration>j.deadline);
    const target=index===-1?0:index;
    if(late>=0){
      const missed=s.slots[late];
      return {index:late,lost:true,error:number(late)+' 号单需 '+missed.duration+' 时，耐心仅剩 '+missed.patience};
    }
    if(!ready&&index!==-1)return {index,error:(job?.done?'已经交付':job?'工单尚未开放':'没有工单')+'，耗时 1'};
    s.hint=(ready?number(index)+' 号已交':'等待 1 时')+' · 已交 '+s.score+'/'+s.total+'，工时等于耐心须先做';
    return {index:target,kind:ready?'hit':'move',win:s.score===s.total};
  };
}

export function createRules(plan={}) {
  const {mode='route',seed=1,pace=1}=plan;
  if(!['route','timing','switch','queue'].includes(mode))throw Error('Unknown game mode: '+mode);
  const count=plan.count===undefined?5:plan.count;
  if(!Number.isInteger(count)||count<3||count>7||mode==='route'&&count<5||
    mode==='timing'&&![3,5].includes(count)||mode==='queue'&&count!==5)
    throw Error('Unsupported count '+count+' for '+mode+'. Use route 5–7, switch 3–7, timing 3 or 5, queue 5.');
  const mirror=plan.mirror===true;
  if(plan.orders!==undefined){
    if(mode!=='queue')throw Error('Use orders with queue');
    checkOrders(plan.orders);
  }
  const state={mode,seed,mirror,count,level:1,moves:0,event:null};
  let play,serial=0;
  const emit=(kind,index)=>{state.event={id:++serial,kind,index};};
  function reset(){
    Object.assign(state,{outcome:'playing',score:0,reason:''});
    play=mode==='queue'?queue(state,plan.orders?.[state.level-1]):
      mode==='route'?route(state,count):mode==='timing'?(count===3?duetTiming(state,pace):timing(state,pace)):
      count===5?switches(state):variableSwitches(state,count);
    if(mode==='route')state.route=routeInspection(state,count);
  }
  reset();
  function press(index){
    if(!Number.isInteger(index)||index< -1||index>=count)return;
    if(state.outcome!=='playing'){
      if(state.outcome==='won')state.level=state.level%3+1;
      reset();emit('reset',Math.max(0,index));return;
    }
    const result=play(index);
    state.moves++;
    if(mode!=='queue')state.remaining--;
    if(result.error)state.hint=result.error;
    if(result.win||result.lost||!state.remaining){
      state.outcome=result.win?'won':'lost';
      state.reason=result.win?state.goal+'，完成':result.error||
        (mode==='switch'?'还有 '+(count-state.score)+' 处未点亮':mode==='route'?'步数用完，未到出口':'机会用完，分数不足');
      state.hint=result.win?(state.level===3?'三关完成，轻点再玩':'轻点进入下一关'):'轻点重试本关';
      emit(state.outcome,result.index);
    }else emit(result.error?'miss':result.kind,result.index);
    if(mode==='route')state.route=routeInspection(state,count);
  }
  function tick(dt){
    if(state.outcome==='playing'&&Number.isFinite(dt)&&dt>0)play.tick?.(dt);
  }
  if(!mirror)return {state,press,tick};
  // Keep simulation coordinates canonical. Reflect only the public board,
  // physical inputs, event destinations and directional copy.
  const reflect=text=>text.replace(/[左右](?=端|侧)/g,side=>side==='左'?'右':'左');
  const view={};
  function publish(){
    Object.assign(view,state,{
      ...(state.links?{links:state.links.map(([i,j])=>[count-1-i,count-1-j])}:{}),
      ...(state.route?{route:{...state.route,legal:state.route.legal.map(i=>count-1-i).sort((a,b)=>a-b)}}:{}),
      slots:state.slots.slice().reverse(),
      cursor:state.cursor===null?null:count-1-state.cursor,
      event:state.event && {...state.event,index:count-1-state.event.index},
      goal:reflect(state.goal),
      reason:reflect(state.reason),
      hint:reflect(state.hint).replace(/后一处|前一处/g,text=>text==='后一处'?'前一处':'后一处')
    });
  }
  publish();
  return {state:view,press(index){
    if(!Number.isInteger(index)||index< -1||index>=count)return;
    press(index===-1?-1:count-1-index);
    publish();
  },tick(dt){
    tick(dt);
    if(state.cursor!==null)view.cursor=count-1-state.cursor;
  }};
}
