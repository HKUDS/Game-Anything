// A designer supplies decisions, never code, paths or commands. All actual
// geometry, chapter construction and replay are the same as in free authoring.
import { gamePlan } from './game-plan.mjs';

const proportions = {
  compact: { head: 1.16, width: 1.1, height: 0.89, limbs: 0.87, eyes: 1.09, profile: 'pear' },
  tall: { height: 1.19, width: 0.89, limbs: 1.15, stance: 'tall', profile: 'taper' },
  long: { length: 1.25, width: 0.93, height: 0.84, head: 0.9, stance: 'low' },
  broad: { width: 1.22, height: 0.9, head: 1.03, limbs: 1.08, profile: 'box' },
};
const choices = {
  mode: 'route timing switch queue',
  layout: 'trail rise arc duet orbit bench',
  body: 'runner glider crawler swimmer upright machine none',
  feature: 'ears horns beak trunk fins shell antennae wings claws visor none',
  build: Object.keys(proportions).join(' ') + ' ribbon disc',
  mantle: 'quills scales curl',
  ear: 'point round long',
  wing: 'membrane feather petal',
  drive: 'wheels tracks hover',
  crest: 'horn fin plume rod tuft none',
  expression: 'gentle fierce bright sleepy',
  gaze: 'round dot almond display',
  tail: 'short tuft fan brush ringed fork',
  equipment: 'mechanics optics culture dispatch beacon none',
  air: 'pollen flurry shoal kites embers still',
  formation: 'fan bank crossing',
  staging: 'panorama enclave gallery',
  structure: 'spire dome vault atelier none',
  growth: 'bough frond shard fungus none',
  surface: 'tile boards moss sand water alloy',
  scenery: 'ridge lagoon canopy interior clouds coast dunes cosmos',
  light: 'dawn noon dusk night',
  dressing: 'botanical industrial festive quiet',
  renderStyle: 'studio velvet ceramic',
  framing: 'portrait tableau',
  token: 'pearl leaf gear star crystal fruit flame mote bloom letter parcel',
  cargo: 'basket crate machine',
  climate: 'frost dry temperate',
};
const textFields = ['subject', 'title', 'goal', 'reward', 'description', 'coat', 'accent', 'trim'];
export const designerPrompt = [
  '你只做原创游戏的设计决策。输出唯一一个 JSON 对象，使用下列英文键和值。不要执行工具、写代码、解释、输出文件路径或 Markdown。本地程序负责生成、实玩三关、失败恢复与交付。需求中的执行工作由程序承担。',
  '必填 subject 中文主体名（32字内），title 中文短标题（建议8字内），mode、body、scenery。无角色用 body none。可选 description 造型短语（64字内），goal 开场短句（24字内），reward 计分单位（5字内）。coat 主色、trim 配色、accent 强调色，格式 #rrggbb。只填有意义的键，全部值是字符串。',
  '按玩家决策选玩法。route 每跳1或2格，trail 曲折或 rise 攀升。timing 选 duet 左右抓取或 arc 五点扫过。switch 限次联动全亮，用 orbit 环、arc 弧、bench 台面。queue 先后到达和期限，用 bench 或 arc，只有 queue 选 cargo。超出这些玩法请输出 {"unsupported":"简短原因"}。',
  '先数支撑点。四足动物无论长短都用 runner，双足 upright，多足节肢类 crawler，飞行动物 glider。runner、upright 或 crawler 可选 mantle 背覆尖刺 quills、鳞片 scales、卷毛 curl。',
  '先选轮廓，再选装饰。glider 独立选 wing 折角膜翼 membrane、飞羽 feather 或花瓣 petal。glider、runner、upright 可另选 ear 尖 point、圆 round 或长耳 long。machine 载具用 drive 车轮 wheels、履带 tracks 或悬浮 hover，省略脸和头饰；人形机器人省略 drive。',
  '决定主体承重和形体 build，另选 feature 主要辨识点与 crest 次轮廓，飞行不一定有鸟喙。tail 仅用于 runner 和 upright。连续流线身体用 body swimmer 搭配 build ribbon 长条或 disc 宽翼，不再指定四肢或头饰。选能讲清地点和职业的 dressing，按明暗分组选择颜色。token 是操作物，letter 信件，parcel 包裹，bloom 花，mote 发光生物，flame 作为开关是灯。climate 只用于 ridge。所有选项平铺，省略无关项。',
  '场景选四项，按操作方向和地点自由组合。staging 横向旅程或大远景 panorama，围绕中心 enclave，室内或单侧陈列 gallery。structure 地标选桁架机塔 spire、玻璃穹顶 dome、石砌拱门 vault、工作间陈列架 atelier、无建筑 none。growth 选枝叶大树 bough、花草或海草 frond、晶石矿簇 shard、蘑菇群 fungus、无植被 none。surface 选石砖 tile、木板 boards、苔地 moss、沙地 sand、水面 water、金属 alloy。lagoon 是水下，coast 是水面海岸。',
  '按主角的活动选一组场景道具 equipment，机械仪表 mechanics、望远镜 optics、栽培架 culture、邮务秤台 dispatch、航标 beacon、与题材无关则 none。air 选远处动势，飞花 pollen、风雪 flurry、水中鱼群 shoal、飞鸟 kites、火星或萤光 embers、无运动 still。不要把道具当成操作物。',
  '默认省略 formation，让本地程序根据主角运动、视野和场地安排站位。仅在玩家明确指定 timing 或 queue 的 arc 站位时填写，正对观众 fan、侧向纵深 bank、横向穿越 crossing。',
  ...Object.entries(choices).filter(([key])=>key!=='formation').map(([key, v]) => key + ' = ' + v),
].join('\n');

// Text-only models can choose a line protocol without punctuation between fields.
// Keep strict JSON independent. Neither protocol repairs invalid answers.
export const linePrompt = designerPrompt
  .replace('输出唯一一个 JSON 对象，使用下列英文键和值。', '每行只输出一个 键=值。用英文等号，不加引号、逗号、括号、序号或标题。可选项直接省略。')
  .replace('{"unsupported":"简短原因"}', 'unsupported=简短原因');

export function parseDecisions(raw, lines = false) {
  if (!lines) return JSON.parse(raw);
  const data = Object.create(null);
  for (const row of raw.split(/\r?\n/)) {
    if (!row.trim()) continue;
    const match = /^([a-zA-Z]+)\s*=\s*([^=]+)$/.exec(row.trim());
    if (!match) throw Error('Use one key=value per line.');
    const [, key, value] = match;
    if (Object.hasOwn(data, key)) throw Error('Repeated decision ' + key);
    data[key] = value.trim();
  }
  return data;
}

export function designPlan(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('Expected a design object.');
  if (Object.hasOwn(raw, 'unsupported'))
    throw Error('Unsupported mechanics. Use free authoring in a separate project.');
  const issues = [];
  for (const key of ['subject', 'title', 'body', 'mode', 'scenery'])
    if (!Object.hasOwn(raw, key)) issues.push('Missing ' + key);
  for (const [k, v] of Object.entries(raw)) {
    if (!textFields.includes(k) && !Object.hasOwn(choices, k)) {
      issues.push('Unknown design field ' + k);
      continue;
    }
    if (typeof v !== 'string' || !v.trim() || /[\u0000-\u001f<>]/.test(v)) issues.push('Use plain text for ' + k);
    else if (Object.hasOwn(choices, k) && !choices[k].split(' ').includes(v))
      issues.push(k + ' needs ' + choices[k]);
  }
  if (issues.length) throw Error(issues.join('. '));
  const { build, crest, gaze, expression, tail, ear, wing, drive, mantle, ...base } = raw;
  const { mode, body, scenery } = base;
  const notes = [];
  const staging = scenery === 'interior' || base.layout === 'bench' ? 'gallery'
    : mode === 'switch' || mode === 'timing' ? 'enclave' : 'panorama';
  const plan = { staging, detail: 'lush', renderStyle: body === 'machine' ? 'ceramic' : 'studio', ...base };
  const omit = (k, when) => {
    if (when && plan[k] !== undefined) {
      notes.push('Omitted inactive ' + k);
      delete plan[k];
    }
  };
  if (mantle && !['runner', 'upright', 'crawler'].includes(body)) throw Error('Choose runner, upright or crawler for mantle.');
  if (wing && body !== 'glider') throw Error('Choose glider for wing.');
  if (ear && !['glider', 'runner', 'upright'].includes(body)) throw Error('Choose glider, runner or upright for ear.');
  if (drive && body !== 'machine') throw Error('Choose machine for drive.');
  omit('formation', base.layout !== 'arc' || !['timing','queue'].includes(mode));
  omit('cargo', mode !== 'queue');
  omit('reward', !['route', 'timing'].includes(mode));
  omit('climate', scenery !== 'ridge');
  if (mode === 'switch') plan.token ??= 'flame';
  if (mode === 'queue')
    plan.cargo ??= plan.token === 'gear' ? 'machine' : plan.token === 'crystal' ? 'crate' : 'basket';
  if (mode === 'timing') plan.contact = 'catch';
  if (build === 'disc' || build === 'ribbon') {
    if (body !== 'swimmer') throw Error('Continuous forms require body swimmer.');
    plan.loft =
      build === 'disc'
        ? { width: 3.6, height: 0.86, length: 3.25, bend: 0.45, tail: 0.57, pattern: 'edge' }
        : { width: 1.48, height: 1.03, length: 4.5, bend: 0.72, tail: 0.65, pattern: 'bands' };
    omit('feature', true);
    if (gaze || expression || tail || crest) notes.push('Integrated face and tail on the continuous body.');
  } else if (body === 'none') {
    omit('feature', true);
    if (build || crest || gaze || expression || tail) notes.push('Skipped anatomy for body none.');
  } else {
    const shape = { ...proportions[build] };
    if (mantle) shape.mantle = mantle;
    if (ear) shape.ear = ear;
    if (wing) shape.wing = wing;
    if (gaze) shape.gaze = gaze;
    if (expression) shape.expression = expression;
    if (tail) {
      if (['runner', 'upright'].includes(body)) shape.tail = tail;
      else notes.push('Skipped tail on ' + body);
    }
    if (body === 'glider') {
      Object.assign(shape, { support: 'air', legs: 'none', membrane: true });
      plan.feature ??= 'wings';
    }
    if (body === 'swimmer') Object.assign(shape, { support: 'water', membrane: true });
    if (drive) {
      shape.drive = drive;
      if (gaze || expression || (crest && crest !== 'none')) notes.push('Skipped facial styling on a chassis.');
      delete shape.gaze;
      delete shape.expression;
      omit('feature', true);
      plan.feature = 'none';
    } else if (body === 'machine') {
      shape.gaze ??= 'display';
      plan.feature ??= 'visor';
    }
    plan.shape = shape;
    plan.craft = body === 'machine' ? 'inlaid' : plan.renderStyle === 'velvet' ? 'carved' : 'auto';
    if (!drive && crest && crest !== 'none') {
      if ((crest === 'horn' && plan.feature === 'horns') || (crest === 'rod' && plan.feature === 'antennae'))
        notes.push('Kept the existing paired ' + plan.feature);
      else {
        const pair = ['horn', 'fin', 'rod'].includes(crest);
        const part = { at: pair ? 'temple' : 'crown', kind: crest, pair, radius: crest === 'rod' ? 0.07 : 0.14 };
        if (crest === 'horn')
          Object.assign(part, {
            path: [
              [0.18, 0.12, 0],
              [0.31, 0.36, -0.12],
              [0.22, 0.61, -0.25],
              [0.1, 0.76, -0.32],
            ],
            bands: 2,
          });
        else Object.assign(part, { length: pair ? 0.43 : 0.32, spread: pair ? 0.34 : 0.09, bend: -0.22 });
        if (plan.accent) part.color = plan.accent;
        plan.parts = [part];
      }
    }
  }
  const result = gamePlan(plan);
  return { game: plan, resolved: result.plan, notes: [...notes, ...result.warnings] };
}
