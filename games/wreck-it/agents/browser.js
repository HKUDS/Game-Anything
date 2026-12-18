// The ordinary player uses only the original controls. This bridge operates
// on the live contract model when a client explicitly requests a step.
await ready
const gaParams = new URLSearchParams(location.search)
const requestedLanguage = gaParams.get('lang')
if (['zh-CN','en'].includes(requestedLanguage) && requestedLanguage!==document.documentElement.lang) {
  setLanguage(requestedLanguage)
  levelHeading()
  soundUI()
  update()
}
const rules=window.GAME_RULES
canvas.dataset.gaWorld=''
canvas.dataset.gaArtStage=''
$('mission').dataset.gaHud=''
$('stability').dataset.gaFeedback=''
$('reason').dataset.gaCause=''
// A replayable snapshot remains portable. Retain recent exact Rapier poses for
// repeated previews in the same page so every branch starts at the same pose.
const poseCache=new Map()
let episodeSeed=Number(gaParams.get('seed'))>>>0, waits=0, lastReward=0
function gaState() {
  const level=levelNumber()
  if(!level)return {level:0,mode:timed()?'survival':'sandbox',score:points(),out:m.out.slice(),phase}
  const out=m.out.filter(id=>!m.items[id].prop)
  const seed=episodeSeed||1
  return {
    _rng:Math.imul(seed,2654435761)>>>0,seed,turn:out.length+waits+Number(phase==='won'),log:[],
    level,out,submitted:phase==='won',failed:['fall','lost','replay'].includes(phase)||!!m.failed(),
    reward:lastReward,xray,hits:[...m.damage.values()].reduce((n,a)=>n+a.length,0),
    score:m.score,eligible:m.eligible,goals:m.goals.map(({n,need})=>({n,need}))
  }
}
function gaActions(){
  const s=gaState()
  if(!s.level)return []
  return rules.actions(s).filter(a=>!a.id.startsWith('remove-')||m.body(m.items[Number(a.id.slice(7))]).isEnabled())
}
function gaReset(seed=0) {
  const task=typeof seed==='object'?seed:null
  episodeSeed=(task?.seed??seed)>>>0
  waits=0
  lastReward=0
  if (pauseMenu.open) leavePause()
  modal.close()
  intro.close()
  const {level}=task?.split?rules.env.task(task):rules.init(episodeSeed)
  go(campaign[level-1])
}
function gaStep(action){
  const before=gaState()
  if(!before.level)return false
  const accepted=driveContract(action)
  if(accepted){
    const after=gaState()
    lastReward=after.failed?-1:rules.progress(after)-rules.progress(before)
  }
  return accepted
}
function driveContract(action){
  const id=typeof action==='string'?action:action?.id
  if (!gaActions().some(a=>a.id===id)||phase!=='idle'||pauseMenu.open||modal.open) return false
  if(atHome()){showIntro();startGame()}
  if(id==='wait'){waits++;return true}
  if(id==='finish'){verifyCommission();return phase==='won'}
  holdKey=true
  try {
    begin(m.items[Number(id.slice(7))])
    for(let n=0;n<1200 && (phase==='smash'||liveTicks);n++) simulate()
  } finally {holdKey=false}
  return m.out.includes(Number(id.slice(7)))
}
if(gaParams.has('seed')&&!location.hash) gaReset(episodeSeed)
window.__GA__={
  version:1,reset:gaReset,state:gaState,legalActions:gaActions,step:gaStep,
  phase:()=>levelNumber()?rules.phase(gaState()):gaState().mode,
  status:()=>levelNumber()?rules.status(gaState()):phase==='won'?'won':phase==='lost'?'lost':'playing',
  progress:()=>levelNumber()?rules.progress(gaState()):0,
  actionTags(action){
    const a=gaActions().find(a=>a.id===(action?.id??action))
    return a?rules.tags(gaState(),a):[]
  },
  snapshot(){
    if(!levelNumber())throw Error('Snapshots are available for Contracts only')
    const snap={seed:episodeSeed,level:levelNumber(),out:gaState().out,waits,submitted:phase==='won',home:atHome(),xray,lastReward}
    if(phase==='idle'&&!m.demolition&&!liveTicks) {
      const key=JSON.stringify(snap)
      if(poseCache.size>=12)poseCache.delete(poseCache.keys().next().value)
      poseCache.set(key,m.snapshot())
    }
    return snap
  },
  restore(s){
    const pose=poseCache.get(JSON.stringify(s))
    if(pose&&levelNumber()===s.level&&episodeSeed===s.seed&&phase==='idle'&&atHome()===s.home){
      m.restore(pose)
      m.history.length=0
      lastReward=s.lastReward
      waits=s.waits
      liveTicks=0
      xray=s.xray
      update()
      updateStability(true)
      return
    }
    gaReset(s.seed)
    if(levelNumber()!==s.level)go(campaign[s.level-1])
    if(s.home)document.body.dataset.screen='home'
    if(!s.home && atHome()){showIntro();startGame()}
    for(const id of s.out)if(!gaStep('remove-'+id))throw Error('Contract replay diverged')
    waits=s.waits
    xray=s.xray
    update()
    if(s.submitted)gaStep('finish')
    lastReward=s.lastReward
  },
}
