import {isDeepStrictEqual as equal} from 'node:util';
import {digest,object} from './state.mjs';
import {rules} from './decision.mjs';

// Classify only the played route. A score, a button group or a different
// caption alone cannot establish either a quiz or a consequential choice.
const question=/第\s*\d+\s*题|题目|请选择正确|选择正确|答题|\b(?:question|quiz|choose the correct|q\s*\d+)\b/i;
const verdict=/答对|答错|回答正确|回答错误|正确答案|答案错误|(?:^|[✅❌\s])(?:正确|错误|correct|incorrect|wrong answer)(?:[!！.。:：,，]|$)/i;
const quizField=/^(?:q|qi|idx|index|question(?:s|Index|Id|Number)?|answers?|options?|choices?|selected(?:Answer)?|choice|correct(?:Count|Index|Answer)?|isCorrect|incorrect|wrong(?:Count)?|mistakes?|attempts?|answered|score|points|stars|feedback|hint|streak|combo|lives|hearts|round|total|level|phase|status|done|finished|result|progress|step|timeLeft)$/i;
const worldField=/^(?:resources?|coins?|battery|o2|signal|alloc|inventory|stock|board|grid|tiles|hand|deck|discard|cards|mana|energy|oxygen|water|food|fuel|power|allocation|supply|capacity|queue|orders|customers|units|positions?|buildings|cargo|containers|amounts?|routes?|branch|ending|storyFlags|relationships|reputation|trust|location|paths?|allies|flags)$/i;
const changed=(a,b)=>Object.keys({...a,...b}).filter(k=>!equal(a[k],b[k]));
const action=e=>e.click ?? e.key ?? e.id;
const available=s=>(s.available ?? s.controls ?? []).map(id=>id.replace(/^#/,'')).sort();

function route(o) {
  if(o?.schemaVersion!==1 || o.result!=='PASS' || o.errors?.length || !o.opening ||
    !digest(o.buildDigest) || !digest(o.runtimeDigest) || !o.platform || o.platform==='unknown' ||
    !Array.isArray(o.events) || !o.events.length || !Array.isArray(o.stateChanges)) return;
  const evidence=[...(o.evidence ?? []),...(o.frames ?? [])].map(e=>e.sha256).filter(digest);
  if(!evidence.length) return;
  const samples=[o.opening,...o.stateChanges.filter(s=>s.phase?.startsWith('step-'))];
  if(samples.length!==o.events.length+1 || o.events.some((e,i)=>!action(e) || samples[i+1].phase!=='step-'+i)) return;
  if(!equal(o.initial?.state,o.opening.state)) return;
  return {o,samples,evidence:[...new Set(evidence)]};
}

// DOM-only routes need independent signs: a changed meter and changed
// actionable inventory after choosing where to put the same selected item.
// Never count a score, timer, option order or a changed caption alone.
function inventoryFork(before,left,right,p,q) {
  const stock=s=>s.controls.filter(c=>c.drag && c.label).map(c=>c.label).sort();
  if(!Array.isArray(before.controls) || !stock(before).length ||
    ![p,q].some(id=>before.controls.some(c=>c.id===id && c.drag))) return false;
  const a=left.state?.meters,b=right.state?.meters;
  return Array.isArray(a) && a.length && a.length===b?.length && !equal(a,b) &&
    !equal(stock(left),stock(right)) && !equal(stock(before),stock(left)) &&
    !equal(stock(before),stock(right));
}

function alternative(a,b) {
  const x=a.o,y=b.o;
  if(!['buildDigest','runtimeDigest','platform','game','engine'].every(k=>x[k]===y[k]) ||
    !object(x.initial?.state) || !Object.keys(x.initial.state).length ||
    !equal(x.initial.state,y.initial?.state) || !equal(x.initial.viewport,y.initial.viewport) ||
    !equal(x.initial.route?.seed,y.initial.route?.seed) || !equal(x.initial.seed,y.initial.seed)) return;
  for(let i=0;i<Math.min(x.events.length,y.events.length);i++) {
    const left=a.samples[i],right=b.samples[i];
    if(!object(left.state) || !equal(left.state,right.state) || !equal(available(left),available(right)) ||
      !equal(left.actions?.controls,right.actions?.controls)) return;
    const p=action(x.events[i]),q=action(y.events[i]);
    if(p===q) continue;
    if(![p,q].every(id=>available(left).includes(id.replace(/^#/,'')))) return;
    const u=rules(a.samples[i+1].state),v=rules(b.samples[i+1].state);
    if(!object(u)||!object(v)) return;
    // A correct answer can itself award resources. Don't credit this as
    // agency unless the alternative input is independent of grading.
    if([a,b].some(r=>graded(r.samples[i],r.samples[i+1],r.o.events[i])!=null)) return;
    if(x.scenario==='explore-ui' && y.scenario==='explore-ui' && equal(left.controls,right.controls) &&
      equal(left.visible,right.visible) && inventoryFork(left,a.samples[i+1],b.samples[i+1],p,q)) return true;
    return changed(u,v).some(k=>worldField.test(k) && Object.hasOwn(u,k) && Object.hasOwn(v,k));
  }
}

function graded(before,after,event) {
  const a=rules(before.state ?? {}),b=rules(after.state ?? {});
  const lines=(before.visible ?? '').split('\n');
  const prompt=lines.find(line=>question.test(line) && !/^quiz$/i.test(line.trim()));
  const id=a.questionId ?? a.questionIndex ?? a.questionNumber ?? a.question ?? a.q;
  const marked=changed(a,b).some(k=>/^(?:isCorrect|correct|correctCount|wrong|incorrect|wrongCount)$/i.test(k)) ||
    (after.visible ?? '').split('\n').some(line=>verdict.test(line) && !lines.includes(line));
  const choice=event.choice?.options?.includes(event.click?.replace(/^#/,'')) ||
    /^#?(?:answer|option|choice|ans|opt)[-_]?[a-z0-9]+$/i.test(action(event));
  if((prompt || id!=null) && marked && choice) return JSON.stringify(id ?? prompt);
}

function gradedOnly({samples,o}) {
  const prompts=new Set();
  for(const [i,event] of o.events.entries()) {
    const before=samples[i],after=samples[i+1];
    const fields=changed(rules(before.state ?? {}),rules(after.state ?? {}));
    if(fields.some(k=>!quizField.test(k))) return false;
    const prompt=graded(before,after,event);
    if(prompt!=null) prompts.add(prompt);
    else if(!/^#?(?:quiz|next|start|continue|submit|confirm|retry|nextQuestion)$/i.test(action(event))) return false;
  }
  return prompts.size>=2;
}

export function assessAgency(observation,{explicitQuiz=false}={}) {
  const unknown={status:'unknown',reason:'Insufficient comparable decision or grading evidence.',
    fix:'Replay different available actions from the same state and record the consequences.',evidence:[]};
  if(explicitQuiz===true) return {status:'requested-quiz',reason:'The player explicitly requested a quiz.',fix:'',evidence:[]};
  try {
    const primary=route(observation);
    if(!primary) return unknown;
    const others=(observation.alternatives ?? []).map(route).filter(Boolean);
    for(const other of others) if(alternative(primary,other)) return {
      status:'decision-observed',reason:'Different available actions from the same state changed a game resource or branch.',
      fix:'',evidence:[...new Set([...primary.evidence,...other.evidence])]};
    if(gradedOnly(primary) && others.every(gradedOnly)) return {
      status:'quiz-only',reason:'The sampled route repeatedly graded answers without an observed world change.',
      fix:'Let the player manipulate the game world and show how each action changes the next decision.',
      evidence:primary.evidence};
    return unknown;
  } catch { return unknown; }
}
