import {actions} from '../harness/cli/lib/creation/play-signals.mjs';
import {historyLimit} from '../harness/cli/lib/creation/player-history.mjs';
import {fileURLToPath} from 'node:url';
// Start in the project directory, registered only for an independent player.
// No arbitrary entry, file access, shell, author state or diagnostic channel.
import {realpathSync} from 'node:fs';
import {createInterface} from 'node:readline';
import {createPlayObserver} from '../harness/cli/lib/creation/play-host.mjs';
import {hostWorkspace,pinPlayerBuild} from '../harness/cli/lib/creation/workspace.mjs';
import {replayBook} from '../harness/cli/lib/creation/replay.mjs';
import {validChord} from '../harness/cli/lib/creation/chords.mjs';
const entry='game/index.html';
const duration=value=>Number.isInteger(value)&&value>=0&&value<=5000;
const point=value=>Array.isArray(value)&&value.length===2&&value.every(Number.isFinite)&&
  value[0]>=0&&value[0]<1100&&value[1]>=0&&value[1]<720;
function physicalStep(step){
  if(duration(step))return true;
  if(!step||typeof step!=='object'||Array.isArray(step))return false;
  const kinds=['point','hover','key','keys','drag','wait'].filter(key=>Object.hasOwn(step,key));
  if(kinds.length!==1)return false;
  const kind=kinds[0],allowed=[kind,...(['key','keys'].includes(kind)?['hold']:kind==='drag'?['duration']:[])];
  if(Object.keys(step).some(key=>!allowed.includes(key)))return false;
  if((step.hold!==undefined&&!duration(step.hold))||(step.duration!==undefined&&!duration(step.duration)))return false;
  if(kind==='point'||kind==='hover')return point(step[kind]);
  if(kind==='key')return validChord([step.key]);
  if(kind==='keys')return validChord(step.keys);
  if(kind==='wait')return duration(step.wait);
  return Array.isArray(step.drag)&&step.drag.length>=2&&step.drag.length<=64&&step.drag.every(point);
}
const errorResult=(status,note,extra={})=>({isError:true,content:[{type:'text',text:JSON.stringify({status,note,...extra})}]});
// The trusted host chooses the project and runs one session per guest.
// Standalone hosts can pass an immutable copy without a GA manifest.
export async function servePlayerView(directory=process.cwd(),onAttempt=()=>{},{turns=false}={}){
const root=realpathSync(directory),book=replayBook(),observer=createPlayObserver();
let player;
const active=hostWorkspace(root,entry);
const pinned=active?pinPlayerBuild(active):undefined;
const tool={
  name:'play_game',
  description:'Play at 1100×720. Each call continues the same page, so send only your next inputs. No steps looks at the current screen. Set restart:true to start a fresh attempt on the same build. The page keeps running between calls. Steps can be a wait in ms, {point:[x,y]} to click, {hover:[x,y]} to move without clicking, {key:"ArrowRight",hold:300}, {keys:["Shift","ArrowRight"],hold:400}, or {drag:[[x,y],[x,y]],duration:400}. Use the screen to choose what to try. Each attempt can retain up to '+historyLimit+' inputs in batches of at most 32, including explicit waits.'+(turns?' Thinking time is logged separately and omitted from replay.':' Time between calls also uses slots.')+' If the history is full or an observation is interrupted, restart:true opens a fresh attempt on the same version.',
  annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:false,idempotentHint:false},
  inputSchema:{type:'object',properties:{restart:{type:'boolean'},steps:{type:'array',maxItems:32,items:{anyOf:[{type:'integer'},{type:'object'}]}}},additionalProperties:false}
};
async function respond({method,params}) {
  if(method==='initialize')return {protocolVersion:params.protocolVersion,capabilities:{tools:{}},serverInfo:{name:'player-view',version:'0.1.4'}};
  if(method==='tools/list'){
    // Only this explicitly invited player warms the browser. The game clock
    // still starts with the first real request, not with tool discovery.
    void observer.warm().catch(()=>{});
    return {tools:[tool]};
  }
  if(method==='resources/list')return {resources:[]};
  if(method==='resources/templates/list')return {resourceTemplates:[]};
  if(method==='ping')return {};
  if(method!=='tools/call'||params.name!==tool.name)throw Error();
  const {steps=[],restart=false,...other}=params.arguments??{};
  if(typeof restart!=='boolean'||Object.keys(other).length||!Array.isArray(steps)||steps.length>32||!steps.every(physicalStep))
    return errorResult('INVALID_INPUT','Use only physical inputs and a short sequence of up to 32 steps. Points must be inside 1100×720, and wait, hold or duration must be 0–5000 ms.');
  const work=pinned?.work;
  let sample;
  try {
    if(restart&&player) {await player.close();player=undefined;}
    player??=observer.openSession(pinned?.directory??root,{entry,turns});
    sample=await player.observe({steps,frame:true});
  } catch(error) {
    if(error.code==='BATCH_TOO_LONG'){
      const status=error.code;
      onAttempt({steps,completed:0,errors:[error.message],frame:false,status});
      return errorResult(status,'No input from this batch was applied. The same page is open. Try a shorter sequence.'+(turns?'':' Thinking time also uses slots.'),
        {frame:false,completed:0,requestedCompleted:0,remainingInputs:error.remaining,restartRequired:false});
    }
    const startup=['BROWSER_START_FAILED','BROWSER_START_TIMEOUT'].includes(error.code);
    const full=error.code==='HISTORY_FULL';
    const interrupted=/^The last input did not complete\./.test(error.message);
    const status=startup?error.code:full?'HISTORY_FULL':interrupted?'ATTEMPT_INTERRUPTED':'OBSERVATION_FAILED';
    onAttempt({steps,completed:0,errors:[error.message.slice(0,200)],frame:false,status});
    if(startup)return errorResult(status,'The browser did not start. No input reached the game. This is not a game outcome.',
      {frame:false,completed:0,requestedCompleted:0});
    return errorResult(status,full?'This attempt has no room for more inputs. Use restart:true to open a fresh attempt.':
      interrupted?'The last input was interrupted. Use restart:true for a fresh attempt.':
      'The observation could not be completed. Report this blocker without inferring a game outcome. The author has a separate diagnostic record.',
      {frame:false,completed:0,requestedCompleted:0,...((full||interrupted)&&{restartRequired:true})});
  }
  const {observations,image,captures}=sample;
  const result=book.record(observations,undefined,work,image,captures);
  const completed=Math.max(0,(result.states.at(-1)?.step??-1)+1);
  const requestedCompleted=Math.max(0,Math.min(steps.length,completed-(result.steps.length-steps.length)));
  const progress={...(turns&&{timingMode:"turns"}),sessionId:result.sessionId,steps:result.steps,requestedSteps:steps,completed,requestedCompleted,
    continuing:observations.continuing,restart,frame:!!image,remainingInputs:historyLimit-result.steps.length,
    ...(requestedCompleted<steps.length&&{status:'INPUTS_INCOMPLETE',restartRequired:true,
      note:'Some requested inputs could not be observed completing. Use restart:true for a fresh attempt.'}),
    ...(!image&&{observation:'Frame unavailable. Do not infer game results.'}),
    replayable:observations.replayable,...(observations.replayReason&&{replayReason:observations.replayReason})};
  // Game exceptions can contain implementation details. Keep them in the author record.
  // These narrow, game-published fields stay in the author's record only.
  let published;
  const end=result.states.at(-1);
  if(image&&!result.errors.length&&!end?.stateTruncated&&!end?.stateError&&end?.observed!==false)try{
    const state=JSON.parse(end.state);
    published={};
    for(const k of ['level','undoRemaining','score','turn'])if(Number.isSafeInteger(state[k]))published[k]=state[k];
    if(['playing','lost','won'].includes(state.outcome))published.outcome=state.outcome;
    if(typeof state.chapterClear==='boolean')published.chapterClear=state.chapterClear;
  }catch{}
  const offset=result.steps.length-steps.length;
  const signals=image&&!result.errors.length&&!result.blocked?.length?
    actions(steps.slice(0,requestedCompleted),result.states.slice(offset)):undefined;
  onAttempt({...progress,published,signals,errors:result.errors,endpoint:result.states.at(-1)?.text?.slice(-500),build:result.build,timing:observations.timing,interCallWaits:observations.interCallWaits},image);
  return {content:[{type:'text',text:JSON.stringify(progress)},
    ...(image?[{type:'image',mimeType:'image/jpeg',data:image}]:[])]};
}
try {
for await(const line of createInterface({input:process.stdin})){
  let id=null;
  try {
    if(line.length>65536)throw Error();
    const msg=JSON.parse(line);
    if(msg.id===undefined)continue;
    id=msg.id;
    console.log(JSON.stringify({jsonrpc:'2.0',id,result:await respond(msg)}));
  }catch{
    console.log(JSON.stringify({jsonrpc:'2.0',id,result:{isError:true,content:[{type:'text',text:'Unable to play. Use only physical inputs and a short sequence.'}]}}));
  }
}

}finally {await observer.close();}
}
if(process.argv[1] && realpathSync(process.argv[1])===fileURLToPath(import.meta.url))await servePlayerView();
