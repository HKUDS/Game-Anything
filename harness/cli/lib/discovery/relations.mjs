import {suppliedRules} from './rule-facts.mjs';

// A role must be bound to its operand in the same instruction. The signatures
// below describe requested state changes, independent of the supply catalogue.
const operations = [
  ['service', /调度|处理|放行|分派|分配.{0,12}(?:人手|窗口|灶台)|\b(?:serv(?:e|ing|ice)|schedul\w*|dispatch\w*|process\w*|assign\w*|staff\w*)\b/iu,
    'arrivals', /排队|队列|来客|等待|积压|订单|接单|车流|交通|\b(?:queues?|arriv\w*|waiting|backlog|orders|traffic|requests)\b/iu,'backlog',
    /不(?:会|产生|允许)?积压|不计等待|不计算(?:任何)?(?:队列|等待)|无须排队|无限(?:并发|容量)|unlimited (?:capacity|throughput)|no (?:queue|backlog)/iu],
  ['pour', /转移|倾倒|倒水|倒满|倒空|互倒|倒来倒去|倒入|倒出|\b(?:pour\w*|transfer\w*|redistribut\w*)\b/iu,
    'vessels', /容器|水位|水壶|量杯|杯子|瓶子|水桶|\b(?:tanks?|containers?|vessels?|jars?|buckets?|bottles?|cups?)\b/iu,'redistribute',
    /蒸发|泄漏|损耗|不守恒|复制液体|凭空增加|任意(?:数量|体积)|\b(?:evaporat\w*|leak\w*|spillage|lose volume|arbitrary amounts?)\b/iu],
  ['evacuate',/救援|救助|救(?=[谁哪])|疏散|撤离|\b(?:rescue|evacuat\w*)\b/iu,
    'people',/先救谁|居民|人员|灾民|乘客|\b(?:people|passengers|survivors|residents|who(?:m)? (?:to )?rescue)\b/iu,'reduce-waiting'],
  ['choose-material',/选.{0,6}(?:材料|钢材|木材)|承载|抗压|\b(?:compression|load[- ]bearing|(?:choose|select|compare|switch|test)\s+(?:between |the |a )?(?:materials?|steel|timber))\b/iu,
    'members',/桁架|桥梁|支架|梁柱|\b(?:truss\w*|bridges?|beams?)\b/iu,'load-test'],
  ['wire',/接线|串联|并联|连线|接通|连接|\b(?:wire|connect\w*|rewire|series|parallel)\b/iu,
    'branches',/灯泡|电路|电阻|电网|\b(?:circuits?|bulbs?|resistors?|lamps?)\b/iu,'distribute-voltage'],
  ['compare',/比较|交换|冒泡|逆序|\b(?:compar\w*|swap\w*|bubble)\b/iu,
    'keys',/排序|数组|数列|\b(?:arrays?|numbers?|sort\w*)\b/iu,'reorder'],
  ['set-rate',/调息|加息|降息|利率|\b(?:interest rates?|rate (?:cut|hike)s?)\b/iu,
    'economy',/利率|经济|通胀|供需|\b(?:interest rates?|econom\w*|inflation|supply shock)\b/iu,'update-expectations'],
  ['change-orbit',/变轨|转移轨道|\b(?:hohmann|change orbits?|orbit\w* transfer)\b/iu,
    'radii',/轨道|半径|卫星|\b(?:radii|satellite\w*|orbits?)\b/iu,'transfer-orbit'],
  ['balance',/平衡|调节|维持|\b(?:balance|sustain|adjust)\b/iu,
    'populations',/鹿群|狼群|捕食者|\b(?:deer|wolves|predators?)\b/iu,'measure-health'],
  ['choose-chord',/和弦|\bchords?\b/iu,'pitches',/低音|\bbass\b/iu,'voice-bass'],
  ['sample-weather',/气压|\b(?:air|atmospheric) pressure\b/iu,'front',/锋面|气象|风暴|\b(?:fronts?|storm|weather)\b/iu,'interpolate'],
  ['signal',/导航|回信|调谐|\b(?:navigate|tune|reply)\b/iu,'beacons',/信标|\bbeacons?\b/iu,'navigate'],
  ['compose',/作曲|编曲|生成.{0,8}旋律|\b(?:compose|generate music|arrange)\b/iu,
    'melody',/旋律|乐曲|歌曲|\b(?:music|melody|song|score)\b/iu,'harmonize'],
  ['sample-lift',/消退|减弱|衰减|爬升|测量升力|\b(?:fade\w*|decay\w*|weaken\w*|climb(?:s|ing|ed)?|gain altitude)\b/iu,'thermal',/上升气流|\b(?:thermals?|updrafts?)\b/iu,'decay'],
];

const requirements = {
  goal:{'manage-flow':/排队|积压|\b(?:queues?|backlog)\b/iu,'target-volume':/目标水位|目标量|target volume/iu,
    rescue:/救援|救助|rescue/iu,light:/点亮|light (?:the|a) (?:bulb|lamp)/iu,support:/承载|支撑|support a load/iu,
    survival:/生存|存活|surviv\w*/iu,'multiple-endings':/不同结局|多种结局|different endings/iu},
  constraint:{capacity:/有限|容量|上限|\b(?:limited|capacity|quota)\b/iu,conserved:/守恒|总量不变|conserv\w*/iu,
    overload:/过载|烧毁|overload/iu,lag:/时滞|延迟|\blag\b/iu,span:/跨度|\bspan\b/iu,
    deadline:/倒计时|暴风雨|限时|deadline|before a storm/iu},
  consequence:{'spare-time':/节省.{0,6}时间|剩余.{0,4}时间|spare time|sav(?:e|ing) dock time/iu,
    waiting:/积压|等待|拥堵|backlog|waiting|congestion/iu,solved:/解谜|解开|solve/iu,
    burn:/烧毁|烧坏|burn/iu,inflation:/通胀|inflation/iu,'comparison-count':/比较次数|comparison count/iu,
    'visible-cost':/代价|成本|costs?/iu,compression:/抗压|compression/iu},
};
const excluded = /(?:只画|只需画|作为背景|背景装饰|只做动画|仅作装饰|作为装饰|禁止|不需要|不要|不涉及|仅展示|只展示|仅作背景|只作背景|\b(?:without|do not|don't|only display|background only|just illustrate|only draw|as (?:a )?(?:decoration|background))\b)/iu;
const presentation = /只画|只需画|作为背景|背景装饰|只做动画|仅作装饰|作为装饰|仅展示|只展示|仅作背景|只作背景|\b(?:only display|background only|just illustrate|only draw|as (?:a )?(?:decoration|background))\b/iu;
const denied = /(?:禁止|不(?:需要|涉及|允许|实际|真正|直接|手动|亲自|可|用|做|要|必|能)?|无需|\b(?:without|do(?:es)? not|don['’]t|doesn['’]t|never|must not|cannot|can['’]t|no need to|need not|no))(?:(?:实际|真正|直接|手动|亲自)|\s+(?:ever|really|actually|directly|manually|physically|necessarily|even|be|want|need|to))*\s*$/iu;

function occurrences(re,text) {
  return [...text.matchAll(new RegExp(re.source,re.flags.includes('g')?re.flags:re.flags+'g'))];
}

function isDenied(text,index) {
  const prefix=text.slice(0,index);
  if (/不得不|不能不|not (?:only|just)\s*$/iu.test(prefix)) return false;
  return denied.test(prefix) || /(?:不(?:要|能|必|用|得|允许)|无需)(?:给|让|把|将)[^,，.!?。；]{0,24}$|\b(?:do not|don['’]t|never|must not)\s+(?:let|have|make|allow)\s+(?:me|us|them|players?|the player|anyone|anybody)\s*(?:to\s*)?$/iu.test(prefix);
}

function positiveConflict(re,clauses) {
  if (!re) return false;
  return clauses.some(clause=>occurrences(re,clause).some(hit=>{
    if (isDenied(clause,hit.index)) return false;
    const prefix=clause.slice(0,hit.index);
    // Prevention applies to a coordinated list, as in "without loss or
    // spillage". A contrasting clause starts a fresh polarity below.
    return !/(?:不要让|不能让|避免|防止|以免|不允许|无需).{0,32}$|\b(?:without|avoid\w*|prevent\w*|no)\b[^,.!?;]{0,72}$/iu.test(prefix);
  }));
}

function ruleClauses(clauses,current,verb,operand) {
  return clauses.filter(clause=>clause===current || verb.test(clause) || operand.test(clause) ||
    /^(?:规则|约束|要求|必须|允许|每次|每个|所有|总量)|\b(?:must|shall|is required|are required|is allowed|are allowed)\b|^(?:with(?:out)?|each|every|all|no|unlimited|allow|permit|require)\b/iu.test(clause));
}

function instructionClauses(text) {
  // Reported wording has a different grammatical role from player controls.
  // Ordinary quoted controls are retained unless a text/display marker binds
  // the quotation, so a request to implement "wire the lamps" remains useful.
  const instructions=text.replace(/《[^》]+》|(?:标题|名为|命名为|named|titled|called)\s*[:：]?\s*["“][^"”]+["”]/giu,' ')
    .replace(/(?:(?:台词|文案|标签(?:内容)?|对白)(?:是|为|写着|[:：])|屏幕上写着|图中写着|图中写)\s*[:：]?\s*(?:“[^”]*”|"[^"]*"|‘[^’]*’|[^，。；!?\n]*)|\b(?:dialogue|caption|label|displayed text)\s+(?:says?|reads?|is)\s*[:：]?\s*(?:"[^"]*"|“[^”]*”|[^,.!?;\n]*)/giu,' ');
  return instructions.split(/[。！？!?;；\n]|\.\s+/u).map(sentence=>
    sentence.split(/(?<!\d)[，,]|[，,](?!\s*\d)|\b(?:while|whereas|but|although|however)\b|与此同时|同时|但是|不过|\band\s+(?=(?:draw|paint|display|show|write|label|print|place|allow|permit|require|cause|let|must|may|will|should)\b)/iu)
      .map(s=>s.trim()).filter(s=>s && !presentation.test(s))).filter(parts=>parts.length);
}

// Match the relation between a service decision and pending work. Domain names
// cannot establish this frame. An ordering question alone is also insufficient.
function serviceOrder(clause) {
  const action = /招待|接待|受理|服务|救治|照看|\b(?:serv(?:e|es|ing|ice)|treat(?:ment|ing)?|attend(?:ed|ing)?|care|boards?|admit(?:ted|ting)?)\b/iu.exec(clause);
  const order = /先[^，。；!?\n]{0,18}[谁哪]|\b(?:who(?:m)?|which|what)\b[^.!?\n]{0,96}\b(?:first|next)\b/iu.exec(clause);
  const pending = /一波波|陆续|接踵|先后到|排队|等待|积压|\b(?:line(?:d|s)? up|wait\w*|backlog|arriv\w*)\b/iu.exec(clause);
  const delay = /(?:太慢|太晚|延误|耽搁).{0,24}(?:离开|恶化|失效|耗尽)|\b(?:before|after|until)\b[^.!?\n]{0,70}\b(?:worsen\w*|deteriorat\w*|expir\w*|leav\w*)\b/iu.exec(clause);
  if (!action || !order || !(pending || delay) || isDenied(clause,action.index)) return;
  return {action:'service',input:'arrivals',transition:'backlog',evidence:[action[0],order[0],(pending ?? delay)[0]]};
}

// An order, a visitor or a queue may be a question's framing. Explicitly making
// each interaction an answer does not establish a service-time simulation.
function assessmentOnly(text) {
  const framing=/只(?:需(?:要)?|要|能|通过|是).{0,16}(?:选|答).{0,70}(?:正确|答案)|每(?:个|位)?[^，。；.!?\n]{0,16}(?:就是|等于|对应).{0,8}(?:一道|一题|选择题|题目)|\b(?:by|only|just)\s+(?:choos\w*|select\w*|answer\w*|click\w*)\b[^.!?\n]{0,80}\b(?:correct\w*|answers?|sentences?)\b|\b(?:one|a|each|every)\s+(?:quiz (?:item|question)|question|multiple-choice question)\s+per\b/iu;
  return occurrences(framing,text).some(hit=>!isDenied(text,hit.index));
}

function unverifiedEffects(clauses) {
  // Preserve commitments outside the vocabulary above. Matching a known rule
  // cannot certify an irreversible or conditional consequence from its topic.
  return clauses.flatMap(clause=>clause.split(/[，,]/u)).map(s=>s.trim()).filter(s=>
    /永久|不可逆|\b(?:permanen\w*|irreversib\w*)\b/iu.test(s) ||
    /(?:每次|一旦|如果|当.{1,20}时).{0,50}(?:就|都会|将会|消耗|扣除|减少)|\b(?:whenever|each time|every time|if)\b.{0,90}\b(?:then|consum\w*|deduct\w*|reduc\w*|becomes?|loses?)\b/iu.test(s));
}

export function requestedMechanism(text) {
  const query = text.trim();
  const sentences=instructionClauses(query);
  const clauses=sentences.flat();
  const active = clauses.join(' ');
  const frames = [];
  let conflictFound = false;
  const assessed = assessmentOnly(active);
  for (const clause of clauses) {
    for (const [action,verb,input,operand,transition,conflict] of operations) {
      if (action==='service' && assessed) continue;
      const verbs=occurrences(verb,clause).filter(a=>!isDenied(clause,a.index));
      const operands=occurrences(operand,clause).filter(b=>!isDenied(clause,b.index));
      const bound=verbs.flatMap(a=>operands.filter(b=>{
        if (Math.abs(a.index-b.index)>96) return false;
        // A location adjunct cannot become the operation's object, such as
        // "connect a console beside the lamps".
        return b.index<=a.index || !/\b(?:beside|next to|behind|near|past|in front of|pictured on|depicted on)\b/iu.test(clause.slice(a.index+a[0].length,b.index));
      }).map(b=>[a,b]))[0];
      if (!bound) continue;
      if (positiveConflict(conflict,ruleClauses(clauses,clause,verb,operand))) { conflictFound=true; continue; }
      frames.push({action,input,transition,evidence:bound.map(hit=>hit[0])});
    }
  }
  for (const parts of sentences) {
    const sentence=parts.join(' ');
    if (!assessed && !positiveConflict(operations[0][5],clauses)) {
      let frame = serviceOrder(sentence);
      // Assigning service capacity can bind to arrivals described immediately
      // before it. Unrelated actions cannot borrow another clause's objects.
      const assign=/分配.{0,12}(?:人手|窗口|灶台)|\bassign\w*\b.{0,24}\b(?:staff|capacity)\b/iu.exec(sentence);
      const arrival=operations[0][3].exec(sentence);
      if (!frame && assign && arrival && !isDenied(sentence,assign.index)) frame={
        action:'service',input:'arrivals',transition:'backlog',evidence:[assign[0],arrival[0]],
      };
      if (frame && !frames.some(f=>f.action===frame.action && f.input===frame.input)) frames.push(frame);
    }
  }
  const requested = {};
  for (const [slot,values] of Object.entries(requirements))
    requested[slot]=Object.keys(values).filter(key=>values[key].test(active));
  const phrase = query.replace(/^(?:make|create|build) (?:a |an )?game (?:with|about) |^做(?:一款|一个)关于|的游戏$/giu,'').trim();
  const words = phrase.split(/\s+/);
  const short = phrase.length<=8 || (words.length<=4 &&
    words.every(w=>/^[a-z0-9-]+$/i.test(w) || w.length<=4));
  const count = /(\d+|[二两三四五六七八九十])\s*个?\s*(?:容器|瓶子|水桶|量杯|杯子)|\b(\d+|two|three|four|five|six)\s+(?:containers|vessels|jars|buckets|bottles|tanks|cups)\b/iu.exec(active);
  const quantity = count && (count[1] ?? count[2]).toLowerCase();
  const vesselCount = quantity && Number(({二:2,两:2,三:3,四:4,五:5,六:6,七:7,八:8,九:9,十:10,
    two:2,three:3,four:4,five:5,six:6})[quantity] ?? quantity);
  const amounts = /(?:容量(?:分别)?(?:为|是)?|capacities(?: of| are)?)\s*[:：]?\s*\[?(\d+(?:(?:\s*[,，、/]\s*|\s+and\s+|和)\d+)+)/iu.exec(active);
  const capacities = amounts?.[1].match(/\d+/gu).map(Number);
  const tempo = /\b(\d+)\s*bpm\b|每分钟\s*(\d+)\s*拍/iu.exec(active);
  return {frames,requested,vesselCount,capacities,unverifiedEffects:unverifiedEffects(clauses),tempo:tempo && Number(tempo[1] ?? tempo[2]),
    lookup:short && !count && !capacities && !tempo && !conflictFound && !excluded.test(query)};
}

export function matchMechanism(demand,resource) {
  let best;
  for (const rule of suppliedRules(resource)) {
    for (const frame of demand.frames) {
      const keys = ['action','input','transition'];
      if (!keys.every(k=>frame[k]===rule[k])) continue;
      if (rule.vesselCount && demand.vesselCount!=null && rule.vesselCount!==demand.vesselCount) continue;
      if (rule.capacityRange && demand.capacities) {
        const [min,max] = rule.capacityRange;
        if (demand.capacities.length!==rule.vesselCount || demand.capacities.some(x=>x<min || x>max)) continue;
      }
      if (rule.tempoRange && demand.tempo!=null &&
          (demand.tempo<rule.tempoRange[0] || demand.tempo>rule.tempoRange[1])) continue;
      const matched = keys.map(k=>k+':'+rule[k]);
      const gaps = (demand.unverifiedEffects ?? []).map(text=>'unverified consequence: '+text);
      if (rule.tempoRange && demand.tempo!=null) matched.push('constraint:tempo='+demand.tempo);
      if (rule.capacityRange && demand.capacities) matched.push('constraint:capacities='+demand.capacities.join('/'));
      if (rule.vesselCount && demand.vesselCount!=null) matched.push('constraint:vessels='+rule.vesselCount);
      for (const [slot,values] of Object.entries(demand.requested)) {
        for (const value of values) (rule[slot]===value?matched:gaps).push(slot+':'+value);
      }
      for (const other of demand.frames) if (other.transition!==rule.transition) gaps.push('transition:'+other.transition);
      const score = 30+4*(matched.length-keys.length)-Math.min(10,new Set(gaps).size);
      if (!best || best.score<score)
        best={mode:'contract',rule,frame,matched,gaps:[...new Set(gaps)],score};
    }
  }
  return best;
}

export function relevance({request,demand,matched,resource,devices,compatibility}) {
  const platform=devices?.some(x=>/手机|移动端|触屏|mobile|touch|phone/i.test(x))?'phone':
    devices?.some(x=>/电脑|桌面|desktop/i.test(x))?'desktop':undefined;
  const supported=resource.platforms ?? resource.runtime?.platforms;
  if (compatibility==='incompatible' || platform && Array.isArray(supported) && !supported.includes(platform)) return;
  const exact=request.toLowerCase().trim()===resource.id;
  const mechanism = exact ? undefined : matchMechanism(demand,resource);
  if (!mechanism && !exact && !(demand.lookup && matched.length)) return;
  return {mechanism:mechanism ?? {mode:exact?'id':'phrase',matched,gaps:['mechanism unverified']},
    deviceSupport:platform && supported?.includes(platform)?'declared':'unknown'};
}
