// State is rebuilt from action IDs, so changing locale does not invalidate a save.
export function createGame(t) {
const choice = (icon, change, mark = '') => ({icon, change, mark});
// Mood, energy, growth. Recovery and deliberate practice pay off in different ways.
const days = [
  [1,0,'bay', [choice('rice',[2,25,1]),choice('note',[-4,-15,6]),choice('phone',[7,-5,0])]],
  [4,0,'sunset', [choice('heart',[7,-10,5],'friend'),choice('phone',[-4,15,0]),choice('mail',[2,0,3],'friend')]],
  [7,1,'park', [choice('bot',[2,-5,3]),choice('note',[-2,-12,9],'baseline'),choice('book',[0,-8,5])]],
  [14,1,'bay',null,[1,2]],
  [18,2,'night',[choice('mail',[-10,-8,0],'overshare'),choice('bot',[1,-4,1]),choice('note',[0,-8,7],'audit')]],
  [25,2,'park',[choice('bot',[-6,-4,0]),choice('map',[1,-10,9],'verified'),choice('book',[-3,-6,2])]],
  [32,3,'sunset',null,[0,3]],
  [39,3,'night',[choice('moon',[-6,-20,8]),choice('rice',[2,20,4],'rhythm'),choice('note',[1,5,7],'rhythm')]],
  [47,4,'park',[choice('map',[-1,-15,10],'test'),choice('star',[5,-4,1]),choice('bot',[0,-6,4])]],
  [56,4,'bay',[choice('note',[-4,-6,1]),choice('note',[-8,-6,0]),choice('note',[2,-6,8],'ticket')]],
  [70,4,'sunset',[choice('map',[3,-12,8],'sent'),choice('note',[5,-20,4]),choice('phone',[2,-4,6],'sent')]],
  [76,5,'night',[choice('book',[6,5,2]),choice('note',[0,-10,9],'review'),choice('heart',[4,20,1])]],
  [90,5,'sunset',null,[1,3]]
].map(([day,chapter,scene,choices,route])=>({day,chapter,scene,route,board:[25,56].includes(day)?t.board:null,...localize(day,choices)}));
function localize(id,choices) {
  const copy=t['day'+id];
  return {...copy,choices:choices?.map((c,i)=>({...c,label:copy['abc'[i]],effect:copy['after'+'ABC'[i]]}))};
}
const rest={scene:'park',...localize('rest',[choice('rice',[12,32,0]),choice('heart',[22,20,0])])};
const tiles=['Turn left','Turn right','at the café.','at the post office.'];
const routeId=pair=>(pair[1]-2)*2+pair[0];
function directions(step,pair) {
  const id=routeId(pair),good=id===routeId(step.route);
  const words=ids=>ids.map(i=>tiles[i]).join(' ');
  const reason=good ? (step.day===90?t.detour:t.success) :
    step.day===90 && id===1 ? t.blocked : pair[0]===step.route[0] ? t.wrongPlace : t.wrongTurn;
  const correct = step.day===14 ? [3,-6,8] : step.day===32 ? [3,-8,10] : [5,-10,12];
  const partial = pair[0]===step.route[0] || pair[1]===step.route[1];
  const change = good ? correct : [partial ? -3 : -6, correct[1], partial ? 3 : 0];
  return {...choice('map',change,good?'route'+step.day:''),label:words(pair),
    effect:reason.replace('{place}',t.paths[id])+(good?'':' '+t.tryAgain+words(step.route))};
}
// Recompute the journal from validated decisions, never from saved HTML or scores.
function start() { return {index:0, values:[60,50,0], journal:[], draft:[], result:false}; }
function has(state, mark) { return state.journal.some(entry => entry.mark === mark); }
function current(state) {
  const step = days[state.index];
  if (!step) return null;
  const low = state.values[0] < 40 || state.values[1] < 30;
  const pause = state.result ? state.journal.at(-1).rest : low;
  return pause ? {...rest, day:step.day, chapter:step.chapter, rest:true} : step;
}
function play(state, pick) {
  const step = current(state);
  if (!step || state.result) return false;
  let action;
  if (step.route) {
    if (!Array.isArray(pick) || pick.length !== 2 || ![0,1].includes(pick[0]) || ![2,3].includes(pick[1])) return false;
    action = directions(step,pick);
  } else {
    if (!Number.isInteger(pick) || !step.choices[pick]) return false;
    action = step.choices[pick];
  }
  // Copy the choice: undo and replay must never stack a previous discount.
  const helped = action.mark==='test' && has(state,'friend');
  const checked = action.mark==='ticket' && has(state,'verified');
  if (helped || checked) {
    const [mood,energy,growth]=action.change;
    action={...action,change:[mood,energy+(helped?5:4),growth],
      effect:action.effect+(helped?t.friendHelp:t.noticeHelp)};
  }
  const before = state.values;
  state.values = before.map((v,i) => Math.min(100,Math.max(0,v+action.change[i])));
  const cost = state.values.map((v,i) => v-before[i]);
  state.journal.push({...action, day:step.day, title:step.title, rest:!!step.rest, pick, cost});
  state.draft=[];
  state.result=true;
  return true;
}
function advance(state) {
  if (!state.result) return;
  if (!state.journal.at(-1).rest) state.index++;
  state.result=false;
}
function snapshot(state) {
  return {moves:state.journal.map(x => x.pick), result:state.result, draft:state.draft};
}
function replay(data) {
  if (!Array.isArray(data?.moves) || data.moves.length > 60) throw Error('Invalid history');
  const s = start();
  data.moves.forEach((move,i) => {
    if (!play(s,move)) throw Error('Invalid action');
    if (!data.result || i < data.moves.length-1) advance(s);
  });
  if (current(s)?.route && !s.result && Array.isArray(data.draft) && data.draft.length<=1 && data.draft.every((n,i)=>[2*i,2*i+1].includes(n))) s.draft = data.draft;
  return s;
}
function ending(state) {
  const ready = mark => has(state,mark);
  const arrived = ready('route90');
  const delivered = ready('sent') && ready('ticket') && ready('verified');
  const tested = ready('test') && ready('baseline') && ready('review') && !ready('overshare');
  const best=arrived && delivered && tested && state.values[2]>=75;
  const tier=!arrived?3:!delivered?2:best?0:1;
  const missing=!ready('sent')?t.noGuide:!ready('ticket')?t.noTicket:t.noSource;
  return [t.endTitles[tier],[t.best,t.good,missing,t.lost][tier]];
}
return {days,tiles,routeId,start,has,current,play,advance,snapshot,replay,ending};
}
