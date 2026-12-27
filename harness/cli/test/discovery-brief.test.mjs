import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {separateBrief,understandIntent,discoverCapabilities} from '../lib/discovery/index.mjs';
import {loadReuseCatalog,searchReuse} from '../lib/reuse.mjs';

const catalog = await loadReuseCatalog(fileURLToPath(new URL('../../reuse/index.json',import.meta.url)));
const mixed = [
  '每关 8～10 题，避免纯 ABCD 选择题，音效开关可选。',
  '玩家把词拖进对应区域，点亮两个按钮。',
  '- 词库与句型：drive, water, fish, music, circuit, apple tree。',
  '打包工作台，选容器后贴标签。',
  '【教材内容】\n- time\n- power grid\n- garden',
  '【反馈】再试一次。',
].join('\n');

test('marked lists stay verbatim and cannot suggest game rules through either search path',async()=>{
  const brief=separateBrief(mixed), facts=understandIntent(mixed);
  assert.equal(facts.request,mixed);
  assert.equal(brief.explicitQuiz,false);
  assert.match(brief.content,/drive, water, fish, music, circuit, apple tree/);
  assert.doesNotMatch(brief.play,/drive|time|garden|circuit/);
  assert.match(brief.play,/再试一次/);
  assert.deepEqual(facts.actions,['拖进','打包','贴标签']);
  assert.deepEqual(facts.resources,[]);
  for (const request of [mixed,'Word bank: drive, fish, circuit, garden. Drag cards, pack them and label each box.']) {
    const found=await discoverCapabilities(request,{catalog});
    assert.ok(!found.candidates.some(c=>/^(circuits|garden|traffic)-/.test(c.id)));
    assert.ok(!searchReuse(catalog,request).some(c=>/^(circuits|garden|traffic)-/.test(c.id)));
  }
});

test('English and Chinese headings stop at subsequent instructions, including real domain actions',async()=>{
  const text='Vocabulary:\n- drive\n- tablet\n- jump\nControls: drag, pack and label crates. Drive a truck.';
  const facts=understandIntent(text);
  assert.deepEqual(facts.actions,['drag','pack','label','Drive']);
  assert.deepEqual(facts.devices,[]);
  const repeated='Words to learn. Word bank: drive. Players drive a truck.';
  assert.ok(understandIntent(repeated).basis.includes('actions@'+repeated.lastIndexOf('drive')+' drive'));
  assert.equal(separateBrief('词表：book, drive，玩家驾驶小车').play,'玩家驾驶小车');
  assert.equal(separateBrief('Players drag vocabulary').content,'');
  assert.deepEqual(understandIntent('教材：汽车。玩家种植小麦并接线。').actions,['种植','接线']);
  assert.deepEqual(searchReuse(catalog,'词库：drive, music, water'),[]);
  const req='Word bank: shoot, drive. Transfer water between containers while conserving volume.';
  assert.equal((await discoverCapabilities(req,{catalog})).candidates[0].id,'garden-transfer');
});

test('question quantity, negated formats and examples do not prescribe quiz play',()=>{
  for(const request of ['每关10题，答错重试','不做纯刷题','避免纯 ABCD 选择题','Vocabulary: quiz, trivia.',
    'No quizzes, please','Avoid a multiple-choice quiz','8 quiz questions per level','10 questions in each stage'])
    assert.equal(separateBrief(request).explicitQuiz,false,request);
  for(const request of ['做一款纯答题游戏','只要刷题','设计一个限时问答','Make a quiz','Trivia game','Multiple-choice game'])
    assert.equal(separateBrief(request).explicitQuiz,true,request);
});
