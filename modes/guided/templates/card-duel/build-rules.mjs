import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const read = (name) => readFileSync(new URL(name, import.meta.url), 'utf8');
const positive = (value) => Number.isFinite(value) && value > 0;
const text = (value) => typeof value === 'string' && Boolean(value.trim());
const json = (value) => JSON.stringify(value, null, 2) + '\n';
const pair = ({ inputs }) => Array.isArray(inputs) && inputs.length === 2 && inputs.every(positive);
const parameterKeys = { K1: ['inputs', 'reducer'], K2: ['inputs', 'reducer', 'domain'],
  K3: ['repeatedValue', 'count', 'reducer'], K4: ['specialInput', 'scope', 'output'] };
const families = {
  K1: (p) => p.reducer === 'sum' && pair(p),
  K2: (p) => p.reducer === 'reciprocal sum' && pair(p) && text(p.domain),
  K3: (p) => p.reducer === 'divide by count' && positive(p.repeatedValue) &&
    Number.isSafeInteger(p.count) && p.count >= 2 && p.count <= 32,
  K4: (p) => p.specialInput === 0 && p.output === 0 && text(p.scope),
};

export function compileFill(authored, levels, models = JSON.parse(read('./design/operators.json'))) {
  const { model: modelId, boundaryVersion, subject, topic } = authored;
  const model = Object.hasOwn(models, modelId) && models[modelId];
  if (!model || authored.version !== 1 || boundaryVersion !== model.version || !text(subject) || !text(topic)) {
    throw new Error('Invalid Card Duel K1–K4 model or boundary version: ' + modelId);
  }
  const { id, title, version, unit, boundary, references, operators, scopeLabel } = model;
  const copy = { en: { unit, scopeLabel: scopeLabel.en }, 'zh-CN': { unit, scopeLabel: scopeLabel['zh-CN'] } };
  const slots = {}, rules = [], sections = [];
  for (const [slot, accepts] of Object.entries(families)) {
    const declaration = authored.slots?.[slot];
    const operator = declaration && Object.hasOwn(operators, declaration.operator) && operators[declaration.operator];
    if (operator?.slot !== slot || Object.keys(declaration).some((key) => !['operator', 'unit', 'parameters'].includes(key))) {
      throw new Error('Invalid Card Duel ' + slot + ' operator declaration for ' + modelId);
    }
    if (declaration.unit !== unit) throw new Error('Invalid Card Duel ' + slot + ' unit: expected ' + unit);
    if (!declaration.parameters || !accepts(declaration.parameters) ||
        Object.keys(declaration.parameters).some((key) => !parameterKeys[slot].includes(key)) ||
        Object.entries(operator.condition ?? {}).some(([key, expected]) => declaration.parameters[key] !== expected)) {
      throw new Error('Invalid Card Duel ' + slot + ' parameters for ' + declaration.operator);
    }
    const { claim, terms, labels, misconception, section, evidence } = operator;
    if (![claim, labels?.en, labels?.['zh-CN'], misconception, section, evidence].every(text) ||
        !Array.isArray(terms) || !terms.length || !terms.every(text)) {
      throw new Error('Invalid Card Duel ' + slot + ' operator copy or source evidence');
    }
    const heading = slot + ' · ' + section;
    slots[slot] = { claim, terms, parameters: declaration.parameters };
    for (const lang of Object.keys(copy)) copy[lang][slot] = labels[lang];
    rules.push({ id: slot, kind: 'skill', statement: claim, misconception, sourceId: id, section: heading,
      accuracy: 'simplified', boundary: 'simplified', boundaryNote: boundary,
      verification: 'Replay a matching placement and a competing placement against the same target.', dependsOn: [] });
    sections.push('## ' + heading, claim, evidence);
  }
  if (Object.keys(authored.slots).length !== rules.length || 'rules' in authored || 'copy' in authored) {
    throw new Error('Invalid Card Duel declaration: author K1–K4 operators and parameters only');
  }
  const source = { id, publisher: 'Card Duel template maintainers', version: String(version),
    file: 'design/rulebook.md', summary: 'Derivations and boundaries for the ' + title.toLowerCase(), scope: 'public' };
  const evidence = ['# ' + title, 'Version ' + version + '. Reading unit ' + unit + '.', boundary, ...sections,
    '## References', Object.entries(references).map(([name, url]) => '- [' + name + '](' + url + ')').join('\n')].join('\n\n') + '\n';
  const knowledge = { version: authored.version, subject, topic, model: modelId, boundaryVersion, slots, copy, source, rules };
  const { beats, midgameTurn, climax } = levels;
  const mechanicalSlots = structuredClone(slots);
  mechanicalSlots.K4.parameters.scope = 'selected-socket';
  if (modelId === 'variance') mechanicalSlots.K3.parameters.reducer = 'divide by independent count';
  delete mechanicalSlots.K2.parameters.domain;
  const config = { slots: mechanicalSlots, beats, rounds: beats.reduce((total, beat) => total + beat.heats.length, 0),
    work: 2, practiceUndos: 2, bands: [.28, .83, 2.1], tiers: [24, 34, 44], browserTier: 2,
    midgameTurn: midgameTurn.level, climax };
  return { config, knowledge, documentation: {
    'design/knowledge.json': json(knowledge),
    [source.file]: evidence,
  } };
}

export function publicRuleDescription({ slots }) {
  const { scope, specialInput, output } = slots.K4.parameters;
  return { version: 1, slots: {
    K1: { parameters: { reducer: slots.K1.parameters.reducer } },
    K2: { parameters: { reducer: slots.K2.parameters.reducer } },
    K3: { parameters: { reducer: slots.K3.parameters.reducer } },
    K4: { parameters: { scope, specialInput, output } },
  } };
}

export function compileRules(config, calibration, domain) {
  return '// Generated by build-rules.mjs from the knowledge fill and the campaign.\n(() => {\n' +
    '  const config = ' + JSON.stringify(config) + ';\n' +
    calibration.replace(/^export function /gm, 'function ') + '\n' + domain + '})();\n';
}

if (process.argv[1] && existsSync(process.argv[1]) && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) {
  const { config, documentation } = compileFill(JSON.parse(read('./game/data/knowledge-input.json')),
    JSON.parse(read('./design/levels.json')), JSON.parse(read('./game/data/operators.json')));
  const output = {
    ...documentation,
    'game/rules.js': compileRules(config, read('./game/calibration.mjs'), read('./game/data/domain.source.txt')),
    'game/data/rules.json': json(config),
    'game/data/rule-description.json': json(publicRuleDescription(config)),
  };
  if (process.argv.includes('--check')) {
    const mismatched = Object.entries(output).filter(([name, expected]) => !existsSync(new URL(name, import.meta.url)) ||
      read(name) !== expected).map(([name]) => name);
    for (const name of mismatched) console.error(name + ' differs from the authored data and source');
    if (mismatched.length) process.exitCode = 1;
    else console.log('game/rules.js and rule evidence match authored inputs');
  } else {
    for (const [name, bytes] of Object.entries(output)) writeFileSync(new URL(name, import.meta.url), bytes);
  }
}
