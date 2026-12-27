import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { compileFill as compileCardDuelFill } from '../../../../modes/guided/templates/card-duel/build-rules.mjs';
import { discoverTemplates } from '../../../../modes/guided/templates/registry.mjs';
import { fillClaimProblems, reviewedExample } from './fill-claims.mjs';

const here = new URL('.', import.meta.url);
const readJSON = (url) => JSON.parse(readFileSync(url, 'utf8'));
const schema = readJSON(new URL('../../../../harness/core/schemas/structure.schema.json', here));
const stages = schema.$defs.stage.enum;
const pilotFills = {
  'action-rpg': ['knowledge', 'knowledge-area'],
  'card-duel': ['knowledge', 'pooling'],
  'city-builder': ['knowledge', 'knowledge-settling'],
};
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const typeChecks = {
  array: Array.isArray,
  boolean: (value) => typeof value === 'boolean',
  number: Number.isFinite,
  object: isObject,
  string: (value) => typeof value === 'string',
};
const schemaKeywords = new Set([
  '$schema', '$defs', '$ref', 'title', 'description', 'type', 'const', 'enum',
  'minimum', 'maximum', 'exclusiveMinimum', 'pattern', 'minItems', 'maxItems',
  'uniqueItems', 'items', 'minProperties', 'propertyNames', 'properties', 'required',
  'additionalProperties', 'if', 'then', 'else',
]);

// Evaluate the vocabulary used by structure.schema.json without a separate install.
// Unknown keywords throw so future schema constraints cannot be skipped silently.
function checkSchema(value, shape, path, errors) {
  for (const keyword of Object.keys(shape)) {
    if (!schemaKeywords.has(keyword)) throw new Error(`Unsupported schema keyword "${keyword}" at ${path}`);
  }
  const issue = (message) => errors.push(`${path}: ${message}`);
  if (shape.$ref) {
    if (!shape.$ref.startsWith('#/')) throw new Error(`Unsupported schema reference "${shape.$ref}"`);
    const target = shape.$ref.slice(2).split('/').reduce((node, key) => node?.[key], schema);
    if (!target) throw new Error(`Unknown schema reference "${shape.$ref}"`);
    checkSchema(value, target, path, errors);
  }
  const types = Array.isArray(shape.type) ? shape.type : [shape.type];
  if (shape.type && !types.some((type) => typeChecks[type]?.(value))) {
    issue(`expected ${shape.type}`);
    return;
  }
  if (Object.hasOwn(shape, 'const') && value !== shape.const) issue(`expected ${JSON.stringify(shape.const)}`);
  if (shape.enum && !shape.enum.includes(value)) issue(`expected one of ${shape.enum.join(', ')}`);
  if (typeof value === 'number') {
    if (value < shape.minimum) issue(`must be at least ${shape.minimum}`);
    if (value > shape.maximum) issue(`must be at most ${shape.maximum}`);
    if (value <= shape.exclusiveMinimum) issue(`must be greater than ${shape.exclusiveMinimum}`);
  }
  if (typeof value === 'string' && shape.pattern && !new RegExp(shape.pattern, 'u').test(value)) {
    issue(`does not match ${shape.pattern}`);
  }
  if (Array.isArray(value)) {
    if (value.length < shape.minItems) issue(`need at least ${shape.minItems} items`);
    if (value.length > shape.maxItems) issue(`need at most ${shape.maxItems} items`);
    if (shape.uniqueItems && new Set(value).size !== value.length) issue('items must be unique');
    if (shape.items) value.forEach((entry, index) => checkSchema(entry, shape.items, `${path}[${index}]`, errors));
  }
  if (isObject(value)) {
    const entries = Object.entries(value);
    if (entries.length < shape.minProperties) issue(`need at least ${shape.minProperties} properties`);
    for (const key of shape.required ?? []) {
      if (!Object.hasOwn(value, key)) issue(`missing "${key}"`);
    }
    for (const [key, entry] of entries) {
      if (shape.propertyNames) checkSchema(key, shape.propertyNames, `${path}.${key} (name)`, errors);
      if (Object.hasOwn(shape.properties ?? {}, key)) {
        checkSchema(entry, shape.properties[key], `${path}.${key}`, errors);
      } else if (shape.additionalProperties === false) {
        issue(`unexpected "${key}"`);
      } else if (isObject(shape.additionalProperties)) {
        checkSchema(entry, shape.additionalProperties, `${path}.${key}`, errors);
      }
    }
  }
  if (shape.if) {
    const conditionErrors = [];
    checkSchema(value, shape.if, path, conditionErrors);
    const branch = conditionErrors.length ? shape.else : shape.then;
    if (branch) checkSchema(value, branch, path, errors);
  }
}

function indexIds(items, label, errors) {
  const ids = new Map();
  items.forEach(({ id }, index) => {
    if (ids.has(id)) errors.push(`${label}: duplicate ID "${id}"`);
    ids.set(id, index);
  });
  return ids;
}

const normalized = (text) => text.normalize('NFKC').toLowerCase()
  .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
const splitIdentifier = (text) => text.normalize('NFKC')
  .replace(/([\p{Lu}])([\p{Lu}][\p{Ll}])/gu, '$1 $2')
  .replace(/([\p{Ll}\d])([\p{Lu}])/gu, '$1 $2');

function* textAt(value, path = '$') {
  if (typeof value === 'string') yield [value, path];
  if (Array.isArray(value)) {
    for (const [i, item] of value.entries()) yield* textAt(item, `${path}[${i}]`);
  } else if (isObject(value)) {
    for (const [key, item] of Object.entries(value)) {
      const child = `${path}.${key}`;
      yield [key, `${child} (name)`];
      yield* textAt(item, child);
    }
  }
}

function checkExamples({ examples, ...skeleton }, slotIds, errors) {
  const subjects = new Set(examples.map(({ subject }) => normalized(subject)).filter(Boolean));
  if (subjects.size < 2) errors.push('examples: need at least two different school subjects');
  const terms = new Map();
  const recordTerm = (term, path) => {
    const token = normalized(term);
    if (!token) errors.push(`${path}: "${term}" must contain a letter or number`);
    else terms.set(token, term);
  };
  for (const [i, example] of examples.entries()) {
    const path = `examples[${i}]`;
    recordTerm(example.topic, path);
    for (const slot of Object.keys(example.slots)) {
      if (!slotIds.has(slot)) errors.push(`${path}: unknown slot "${slot}"`);
    }
    for (const { id, parameters } of skeleton.slots) {
      const fill = example.slots[id];
      if (!fill) {
        errors.push(`${path}: missing slot "${id}"`);
        continue;
      }
      for (const term of fill.terms) recordTerm(term, `${path}.${id}.terms`);
      for (const key of Object.keys(fill.parameters)) {
        if (!Object.hasOwn(parameters, key)) errors.push(`${path}.${id}: unexpected parameter "${key}"`);
      }
      for (const [key, type] of Object.entries(parameters)) {
        if (!Object.hasOwn(fill.parameters, key) || !typeChecks[type](fill.parameters[key])) {
          errors.push(`${path}.${id}.${key}: expected a bound ${type}`);
        }
      }
    }
  }
  for (const [raw, path] of textAt(skeleton)) {
    const forms = new Set([normalized(raw), normalized(splitIdentifier(raw))]);
    for (const [token, term] of terms) {
      const unsegmented = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(token);
      const found = [...forms].some((value) => unsegmented
        ? value.includes(token) : ` ${value} `.includes(` ${token} `));
      if (found) errors.push(`${path}: example term "${term}" appears outside examples`);
    }
  }
}

export function validateStructure(plan) {
  const errors = [];
  checkSchema(plan, schema, '$', errors);
  if (errors.length) return errors;

  const { acts, levels, slots, midgameTurn, climax, ceremonies, targetMinutes, genre } = plan;
  const actIds = indexIds(acts, 'acts', errors);
  const levelIds = indexIds(levels, 'levels', errors);
  const slotIds = indexIds(slots, 'slots', errors);
  for (const [i, { id }] of slots.entries()) {
    if (id !== `K${i + 1}`) errors.push(`slots: expected K${i + 1}, got "${id}"`);
  }
  indexIds(levels.map((level) => level.newElement), 'new elements', errors);
  checkExamples(plan, slotIds, errors);
  const design = new URL(`../../../../modes/guided/templates/${plan.template}/design/`, here);
  for (const fill of pilotFills[plan.template] ?? []) {
    const authored = readJSON(new URL(`${fill}.json`, design));
    const knowledge = plan.template === 'card-duel' ?
      compileCardDuelFill(authored, readJSON(new URL('levels.json', design))).knowledge : authored;
    const example = reviewedExample(plan, knowledge);
    if (!example) errors.push(`examples: missing reviewed topic "${knowledge.topic}"`);
    else errors.push(...fillClaimProblems(example, knowledge));
  }
  if (genre.doc === 'README.md' || !existsSync(new URL(`../genres/${genre.doc}`, here))) {
    errors.push(`genre.doc: no genre document "${genre.doc}"`);
  }

  const minutes = levels.reduce((sum, level) => sum + level.minutes, 0);
  if (minutes < 15 - 1e-9 || minutes > 20 + 1e-9 || Math.abs(minutes - targetMinutes) > 1e-9) {
    errors.push(`minutes: levels total ${minutes}, expected ${targetMinutes} within 15–20`);
  }

  const levelsByAct = acts.map(() => []);
  const observedStages = new Map(slots.map(({ id }) => [id, new Map(stages.map((stage) => [stage, []]))]));
  let lastAct = 0;
  for (const [i, level] of levels.entries()) {
    const { id, act, rest, newElement } = level;
    const number = String(i + 1).padStart(2, '0');
    if (id !== `l${number}`) errors.push(`levels: expected l${number}, got "${id}"`);
    const actIndex = actIds.get(act);
    if (actIndex === undefined) {
      errors.push(`${id}: unknown act "${act}"`);
    } else {
      if (actIndex < lastAct) errors.push(`${id}: acts must follow campaign order`);
      lastAct = actIndex;
      levelsByAct[actIndex].push(level);
    }
    if (rest.active && !(levels[i - 1]?.tension > level.tension && levels[i + 1]?.tension > level.tension)) {
      errors.push(`${id}: rest must be a tension dip between playable levels`);
    }

    const inPlay = indexIds(level.rules, `${id}.rules`, errors);
    for (const slot of newElement.slots) {
      if (!inPlay.has(slot)) errors.push(`${id}: new element references slot "${slot}" absent from the level`);
    }
    const firstSeen = level.rules.filter(({ stage }) => stage === 'meet');
    if (newElement.kind === 'knowledge-rule') {
      if (firstSeen.length !== 1 || firstSeen[0].id !== newElement.id ||
          newElement.slots.length !== 1 || newElement.slots[0] !== newElement.id) {
        errors.push(`${id}: new rule must match the rule introduced here`);
      }
    } else if (firstSeen.length) {
      errors.push(`${id}: a rule at meet stage must be the new element`);
    }
    if (newElement.kind !== 'knowledge-rule' && newElement.id !== `n${number}`) {
      errors.push(`${id}: expected neutral new element ID n${number}`);
    }
    const combined = level.rules.filter(({ stage }) => stage === 'combine');
    if (combined.length && (newElement.kind !== 'combination' ||
        combined.filter(({ id: slot }) => newElement.slots.includes(slot)).length < 2)) {
      errors.push(`${id}: combine needs at least two new-element slots at the combine stage`);
    } else if (!combined.length && newElement.kind === 'combination') {
      errors.push(`${id}: combination needs slots at the combine stage`);
    }
    for (const { id: rule, stage } of level.rules) {
      if (!slotIds.has(rule)) errors.push(`${id}: unknown slot "${rule}"`);
      else observedStages.get(rule).get(stage).push(id);
    }
  }

  let previousPeak = -Infinity;
  for (const [i, actLevels] of levelsByAct.entries()) {
    if (!actLevels.some((level) => level.rest.active)) errors.push(`${acts[i].id}: missing a rest beat`);
    const peak = Math.max(...actLevels.map((level) => level.tension));
    if (peak <= previousPeak) errors.push(`${acts[i].id}: act peak must rise over the previous act`);
    previousPeak = peak;
  }
  const lastLevel = levels.at(-1);
  if (climax !== lastLevel.id || lastLevel.rest.active ||
      levels.slice(0, -1).some((level) => level.tension >= lastLevel.tension)) {
    errors.push('climax: final level must be the unique tension peak and playable under pressure');
  }

  const turn = levelIds.get(midgameTurn.level);
  const turnTime = levels.slice(0, turn).reduce((sum, level) => sum + level.minutes, 0);
  if (turn === undefined || levels[turn].rest.active || turnTime < minutes / 3 || turnTime > 2 * minutes / 3) {
    errors.push('midgameTurn: must start in the middle third of the target play time on an active beat');
  }
  for (const ceremony of ceremonies) {
    if (!levelIds.has(ceremony.level)) errors.push(`ceremonies: unknown level "${ceremony.level}"`);
  }

  for (const rule of slots) {
    let previous = -1;
    for (const stage of stages) {
      const declared = rule.progression[stage];
      const played = observedStages.get(rule.id).get(stage);
      if (declared.length !== played.length || declared.some((id, i) => id !== played[i])) {
        errors.push(`${rule.id}.${stage}: declared [${declared}] but played [${played}]`);
      }
      for (const id of declared) {
        const index = levelIds.get(id);
        if (index === undefined || index <= previous) {
          errors.push(`${rule.id}.${stage}: "${id}" must exist and follow the preceding stage or level`);
        } else {
          previous = index;
        }
      }
    }
  }
  return errors;
}

function main() {
  const expected = new Set(discoverTemplates().map(({ id }) => id));
  if (!expected.size) throw new Error('No genre templates found');
  const files = readdirSync(here).filter((name) => name.endsWith('.json')).sort();
  const problems = [];
  for (const file of files) {
    const id = file.slice(0, -'.json'.length);
    if (!expected.delete(id)) problems.push(`${file}: no registered template`);
    try {
      const plan = readJSON(new URL(file, here));
      const errors = validateStructure(plan);
      if (plan?.template !== id) errors.push(`template must match filename "${id}"`);
      if (errors.length) problems.push(...errors.map((error) => `${file}: ${error}`));
      else console.log(`PASS ${id}: ${plan.acts.length} acts, ${plan.levels.length} levels, ${plan.targetMinutes} min, ${plan.slots.length} slots, ${plan.examples.length} subject fills`);
    } catch (error) {
      problems.push(`${file}: ${error.message}`);
    }
  }
  for (const id of expected) problems.push(`Missing ${id}.json`);
  if (problems.length) {
    for (const problem of problems) console.error(problem);
    process.exitCode = 1;
    return;
  }
  console.log(`Validated ${files.length} structures against the live template registry.`);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) main();
