import {extractMechanics} from './mechanics.mjs';

// Keep the source verbatim. Only explicitly marked teaching material is
// separated, so an instruction to drive, plant or wire remains a real action.
const material = /(?:词库|词表|单词表|词汇表?|生词表|题库|语料库?|教材(?:内容|原文|文本)?|课文(?:原文)?|例句|示例词|示例句|句型|教学素材)(?:与(?:对比|句型|例句|短语))?|\b(?:vocabulary(?: list| bank)?|vocab|word[ -]?(?:list|bank)|target words|sample sentences?|example sentences?|reading passage|examples? of usage|question bank|teaching materials?|lesson (?:text|content)|textbook (?:text|excerpt)|corpus)\b/iu;
const heading = new RegExp(String.raw`(?:【|\*\*)?(?:`+material.source+String.raw`)(?:\s*[（(][^()（）\n]*[）)])?[ \t*]*(?:[:：]|】)`,'iu');
const standalone = new RegExp(String.raw`^[-#*\s]*(?:`+material.source+String.raw`)[*\s]*$`,'iu');
const instruction = /^[-*#\d.、)\s]*(?:【|第.{1,6}关|玩家|玩法|操作|交互|规则|目标|反馈|要求|关卡|请|让玩家|拖[拽动入进]|打包|贴标|驾驶|种植|连接|建造|调度|(?:players?|gameplay|controls?|rules?|mechanics?|actions?|level|stage|feedback|drag|pack|label|tap|click|choose|build|make|use|let|you|drive (?:the|a)|wire the|plant the)\b)/iu;

function wantsQuiz(play) {
  const format = /刷题|答题|测验|问答|选择题|\b(?:quiz(?:zes)?|trivia|multiple[ -]choice)\b/giu;
  for (const hit of play.matchAll(format)) {
    const prefix = play.slice(Math.max(0,hit.index-64),hit.index).split(/[，。；,.!?;\n]/).at(-1);
    const suffix = play.slice(hit.index+hit[0].length,hit.index+hit[0].length+32);
    if (/(?:避免|不要|不做|不只|不搞|不出|拒绝|禁止|不想|并非|不是|别|无需|不可|不能|不希望|\b(?:no|not|avoid|without|never|instead of|rather than|don['’]t)\b)/iu.test(prefix)) continue;
    if (/^[a-z]/iu.test(hit[0])) {
      if (/\d\s*$/u.test(prefix) || /^\s*(?:questions?|items?|per (?:level|round))\b/iu.test(suffix)) continue;
      if (!/^multiple/iu.test(hit[0]) || /^\s*(?:game|test|only)\b/iu.test(suffix)) return true;
    } else if (/(?:纯|只(?:做|要|用)|全程|做(?:成|个|一款)?|设计|生成|玩法[：:])(?:一个|一款)?(?:纯|连续|限时|英语|单词|知识|ABCD|\s)*$/iu.test(prefix) ||
      /^(?:小?游戏|模式|闯关)/u.test(suffix) || play.trim()===hit[0]) return true;
  }
  return false;
}

function splitBrief(request) {
  if (typeof request!=='string') throw TypeError('Expected a brief string');
  const content = [], kept = [];
  let offset = 0;
  let block = false;
  const parts = request.split(/(?<=\n|[。；;])|(?<=[.!?])(?=\s)|(?<=[，,])(?=\s*(?:玩家|玩法|操作|请|让玩家|players?\b|gameplay\b|controls?\b))/iu);
  const play = parts.map(part=>{
    const position = offset;
    offset += part.length;
    const match = heading.exec(part) ?? standalone.exec(part);
    if (match) {
      const start = match.index;
      const end = start+match[0].length;
      block = !part.slice(end).trim() || /[,，、;；]\s*$/u.test(part);
      const prefix = part.slice(0,start);
      const marker = /^[-*#\s]*$/u.test(prefix) ? 0 : start;
      if (marker) kept.push([position,position+marker]);
      content.push(part.slice(marker));
      return part.slice(0,marker);
    }
    if (block && (instruction.test(part) || !part.trim())) block = false;
    if (!block) {
      kept.push([position,offset]);
      return part;
    }
    content.push(part);
    return '';
  }).join('');
  const brief = {play:content.length?play.trim():request,content:content.join(''),explicitQuiz:wantsQuiz(play)};
  // The same word can occur in a vocabulary list before the real instruction.
  const locate = value=>{
    for (const [start,end] of kept) {
      const index = request.indexOf(value,start);
      if (index>=start && index+value.length<=end) return index;
    }
    return request.indexOf(value);
  };
  return {brief,locate};
}

export function separateBrief(request) {
  return splitBrief(request).brief;
}

export function understandIntent(request, context = {}) {
  if (typeof request !== 'string' || !request.trim()) throw Error('Expected a non-empty request');
  const {brief:{play,content,explicitQuiz},locate} = splitBrief(request);
  let gameplay = play;
  function separate(re) {
    const spans = gameplay.match(re) ?? [];
    gameplay = gameplay.replace(re,' ');
    return [...new Set(spans)];
  }
  const devices = separate(/手机|移动端|平板|桌面端|电脑|触屏|\b(?:mobile|phone|desktop|tablet|touchscreen)\b/gi);
  const playtest = separate(/试玩(?:改进)?|复测|\bplaytest(?:ing)?\b/gi);
  const delivery = separate(/直接玩|即玩|链接|交付|下载|离线|\b(?:playable|download|offline|link)\b/gi);
  const facts = {...extractMechanics(gameplay),devices,delivery,playtest};
  const basis = Object.entries(facts).flatMap(([field,values])=>values.map(v=>field+'@'+locate(v)+' '+v));
  return {schemaVersion:2,request,gameplay,content,explicitQuiz,...facts,basis,
    diagnostics:Object.keys(facts).filter(k=>!facts[k].length).map(k=>k+' unknown')};
}

// A request for a game alone does not exclude quizzes. An explicit constraint
// can be checked against a complete route, never just the first exercise.
export function forbidsQuiz(request='') {
  const {play,explicitQuiz}=separateBrief(request);
  return !explicitQuiz && /(?:避免|不要|禁止|拒绝|不做|别做|不能|不希望|不想|不能只|不可|不只|而非|而不是|别让)[^，。；\n]{0,18}(?:选择题|答题|刷题|测验|问答|ABCD)|\b(?:no|not|avoid|without|never|instead of|rather than|don['’]t)\b[^.,;\n]{0,38}\b(?:quiz(?:zes)?|trivia|multiple[ -]choice)\b/iu.test(play);
}

export function quizConflict(request,agency) {
  return agency?.status==='quiz-only' && agency.scope==='complete' && forbidsQuiz(request);
}
