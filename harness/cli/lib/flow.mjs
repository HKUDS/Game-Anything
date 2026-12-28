import {buildForRequest,stageKit} from '../../capabilities/creation.mjs';
import { listingMessage } from './listing-preview.mjs';
import { safeRelative } from './reuse-files.mjs';
import { creationMode } from '../../core/mode.mjs';
import { creationLines } from './flow/next.mjs';
import { nativeStages } from '../../../modes/native/workflow.mjs';
import { lightweight, creationStage } from './flow/creation.mjs';
import { FLOW_FILE, read } from './flow/state.mjs';
import { recordHandover, deliveryFile, disclosureDigest, deliveryRecordShape, validDelivery, verifyDeliveryLink } from './flow/delivery.mjs';
export { FLOW_FILE, verifyDeliveryLink };
// The making flow behind `ga start` and `ga next`. A request such as "make a game about bubble sort"
// becomes a project whose next step is always one command away. Each stage names the files it
// expects, checks them, and only then hands out the next step, so a template is never applied
// before the guided design passes.
import { createHash } from 'node:crypto';
import { existsSync, linkSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { inspectBuildSourceReview, inspectSourcePassage, SOURCE_REVIEW, sourceReviewProblem } from '../../evaluation/rule-sources.mjs';
import { BIBLE_FIELDS, checkBible } from './art-recipe.mjs';
import { playableIdentity } from './blind.mjs';
import { checkpointRuntimeDigest, greyboxMotionProblems, motionPlanProblems, sliceArtProblems } from './checkpoint.mjs';
import { experienceGate, experienceSignals } from './experience-gate.mjs';
import { handoffExperienceProblems, PLAY_EXPERIENCE_REPORT } from './play-experience.mjs';
import { BROWSER_READY_MS, loadPackage, openBrowser, openGame, UsageError } from '../../core/runtime.mjs';
import { driveWitness, witnessMatches, witnessObservation } from './live-input.mjs';
import { boundAdoptionProblem, readProjectJsonBytes } from './init.mjs';
import { lintRequirements } from '../../evaluation/suites.mjs';
import { inputProfiles } from './cold-input.mjs';
import { animPlanProblem } from './anim.mjs';
import { canonicalLocale, gamePlatforms, localeConfig, platformViewport, readingUnits, tabletViewports } from './presentation.mjs';
import { topicMatch } from './residue.mjs';
import { nativePlayer, requestedCapabilities } from './qualifications.mjs';
import { basicQualityProblems } from './basic-quality.mjs';
import { evidenceSetProblems, suiteApplicability, verificationDigest, verificationPlan } from './registry.mjs';

// Records the flow writes into the game folder while it is made; `ga publish` still keeps them out of a release.
export const FLOW_RECORDS = /^(?:production\/(?:flow|checkpoints|adoption)\.json|production\/evidence\/.+|design\/(?:kickoff|concept-scores|concept-pick|slice-scores|art-plan|art-family|art-play|polish-\d+)\.json|design\/sources\/.+|design\/(?:concept|animation)\.md|qa\/audio(?:-route\.json|\/.+)|qa\/(?:environment|offline-route|play-experience|source-review|quality-review)\.json|qa\/reuse\/(?:(?:recommendation|observation)\.json|case-\d+-(?:before|after|failure)\.png)|qa\/experience\/.+|qa\/sessions\/(?:creation-(?:budget|trial|replay-[0-9a-f-]{36})\.json|flow-creation\.jsonl|flow-discovery\.json|delivery-input\.json|flow-(?:timeline|delivery-\d+|classroom-\d+)\.json|classroom-[\w-]+\/.+))$/;
export const ENVIRONMENT_REPORT = 'qa/subsets/env/verification.json';
export const ENVIRONMENT_PLAN = 'qa/environment.json';
const ENVIRONMENT_CARD = 'env-card.md';
const PYTHON_RESET = 'https://github.com/HKUDS/Game-Anything/blob/main/README.md#agent-training';
const RUBRIC = ['experience target', 'dynamics chain', 'real decisions', 'knowledge in the rules',
  'feedback and first minute', 'place, cast and screenshot', 'fun to watch', 'replay'];
const PASS_TOTAL = 13;
const DECISIONS = 2; // index of "real decisions" in RUBRIC
const ROUTES = ['gen', 'local', 'open', 'code'];
const SKILLS = fileURLToPath(new URL('../../../integrations/skills', import.meta.url));

const text = (value) => typeof value === 'string' && value.trim().length > 0;
const delegated = (value) => /^(?:你定|您定|你决定|你来定|听你的|you decide|up to you)[.!。！\s]*$/iu.test(value ?? '');
const total = (scores) => scores.reduce((sum, score) => sum + score, 0);
const json = (value) => `${JSON.stringify(value, null, 2)}\n`;
const cardDigest = ({ id, title, card }) => createHash('sha256').update(json({ id, title, card })).digest('hex');
const agentSupport = (manifest) => manifest?.entry && nativePlayer(manifest)
  ? requestedCapabilities(manifest).environment : manifest?.claims?.agents !== false;
const knowledgeShapes = new Set(JSON.parse(readFileSync(new URL('../../core/schemas/structure.schema.json', import.meta.url))).$defs.shape.enum);
const DELIVERY_MODES = ['self', 'offline-file', 'classroom-link'];
const DEVICES = ['desktop', 'phone', 'tablet'];
const kickoffChoice = (root) => read(root, 'design/kickoff.json')?.chosen;
const classroomMode = (root) => {
  const mode = kickoffChoice(root)?.deliveryMode;
  return mode === 'offline-file' || mode === 'classroom-link' ? mode : undefined;
};
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const classroomFile = (flow) => `qa/sessions/flow-classroom-${flow?.round ?? 1}.json`;
const optionLabel = /^[A-Z]$/u;
const shownOption = (row, question) => optionLabel.test(row?.label ?? '') && text(row.rendered) &&
  question?.includes?.(row.rendered) && new RegExp(`(^|[\\s(（\\[【])${row.label}(?=$|[\\s.)）\\]】、:：–—-])`, 'u').test(row.rendered);

/** Problems with one 8-part rubric score list, or [] when it is well formed. */
function scoreShape(scores, label) {
  if (!Array.isArray(scores) || scores.length !== RUBRIC.length || !scores.every((s) => [0, 1, 2].includes(s))) {
    return [`${label}: scores must be ${RUBRIC.length} numbers, each 0, 1 or 2, in this order: ${RUBRIC.join(', ')}`];
  }
  return [];
}
// Evidence is a real quote: long enough to say something, and a different line for each dimension.
const flat = (value) => String(value ?? '').replace(/[*_`#>]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
const substantiveQuote = (quote) => /\p{Script=Han}/u.test(quote) ? readingUnits(quote, 'zh-CN') >= 8 : flat(quote).length >= 12;
function evidenceProblems(evidence, label, source) {
  if (!Array.isArray(evidence) || evidence.length !== RUBRIC.length || !evidence.every(text)) return [];
  const problems = [];
  if (evidence.some((e) => !substantiveQuote(e))) problems.push(`${label}: each evidence line must quote at least a phrase (12 characters, or 8 Chinese reading units)`);
  if (new Set(evidence.map(flat)).size < evidence.length) problems.push(`${label}: each dimension needs its own evidence line`);
  if (source !== undefined) {
    const missing = evidence.filter((e) => !flat(source).includes(flat(e)));
    if (missing.length) problems.push(`${label}: evidence must be quoted word for word from design/concept.md (not found: "${String(missing[0]).slice(0, 60)}")`);
  }
  return problems;
}
export const passes = (scores) => total(scores) >= PASS_TOTAL && !scores.includes(0) && scores[DECISIONS] === 2;

function conceptSourceProblems(root, concept, conceptDigest, contract) {
  const { claim, passage, normal, contrast, consequence, shape, fit } = concept.card?.knowledge ?? {};
  if (![claim, consequence, fit, normal?.situation, normal?.outcome, contrast?.situation, contrast?.outcome].every(text) ||
      !knowledgeShapes.has(shape) || !['boundary', 'misconception'].includes(contrast.kind) ||
      flat(normal.situation) === flat(contrast.situation) || flat(normal.outcome) === flat(contrast.outcome)) {
    return ['card.knowledge needs a claim, normal and boundary or misconception examples with different situations and outcomes, a visible consequence, a knowledge shape and how both examples fit the topic'];
  }
  const evidence = inspectSourcePassage(root, contract, passage, { playable: read(root, 'ga.json')?.entry?.split('/')[0] });
  if (evidence.problem) return [`card.knowledge: ${evidence.problem}`];
  const digest = sha256(json([conceptDigest, cardDigest(concept), evidence.digest]));
  const problem = sourceReviewProblem(digest, concept.sourceReview);
  return problem ? [`sourceReview: ${problem}`] : [];
}

const caseFamilies = (value) => Array.isArray(value) ? value : [];
const meaningful = (value) => text(value) && substantiveQuote(value) && !/^(?:x{3}|todo|tbd|dummy|placeholder|sample)(?:[\s.:_-]|$)/iu.test(value.trim());
function agentPlanProblems(plan) {
  const families = caseFamilies(plan?.caseFamilies);
  const fields = [plan?.task, plan?.publicInputs, plan?.legalActions, plan?.shortcut, plan?.terminalWitness];
  if (!text(plan?.capability) || !fields.every(meaningful) ||
      new Set(fields.map(flat)).size !== fields.length ||
      families.length < 2 || !families.every((family) => text(family?.id) && meaningful(family.case)) ||
      new Set(families.map((family) => flat(family.id))).size !== families.length ||
      new Set(families.map((family) => flat(family.case))).size !== families.length) {
    return ['name the capability, task, public inputs, legal actions, shortcut, two distinct case families and terminal witness'];
  }
  return [];
}

export function conceptProblems(root) { return checkConcept(root); }

function checkConcept(root) {
  const problems = [];
  if (!existsSync(path.join(root, 'design', 'concept.md'))) problems.push('design/concept.md is missing');
  const s = read(root, 'design/concept-scores.json');
  if (!s) return [...problems, 'design/concept-scores.json is missing'];
  if (s.__error) return [...problems, `design/concept-scores.json is not JSON: ${s.__error}`];
  const conceptFile = path.join(root, 'design', 'concept.md');
  const conceptText = existsSync(conceptFile) ? readFileSync(conceptFile, 'utf8') : undefined;
  const digest = conceptText !== undefined && createHash('sha256').update(conceptText).digest('hex');
  if (digest && s.conceptDigest !== digest) {
    const missing = s.concepts?.flatMap?.((c) => Array.isArray(c?.evidence) ? c.evidence : [])
      ?.find((quote) => text(quote) && !flat(conceptText).includes(flat(quote)));
    problems.push(`refresh review for this revision: scores must review the current design/concept.md; ${missing
      ? `the prior quote “${missing.slice(0, 60)}” is missing` : 'the recorded concept text digest differs'}; record conceptDigest "${digest}" after review`);
  }
  const cal = s.calibration ?? {};
  if (!text(cal.design)) problems.push('calibration.design: write the obvious design for this topic in a few lines');
  const calShape = scoreShape(cal.scores, 'calibration');
  problems.push(...calShape);
  if (!calShape.length && (passes(cal.scores) || cal.scores[DECISIONS] !== 0)) {
    problems.push('calibration: the obvious design must fail with "real decisions" at 0; if it does not, the scoring is too generous — rescore everything more strictly');
  }
  const concepts = Array.isArray(s.concepts) ? s.concepts : [];
  const requiresPassage = isFlowProject(root);
  const agentCards = isFlowProject(root) && agentSupport(read(root, 'ga.json'));
  const contract = requiresPassage ? read(root, 'requirements.json') : undefined;
  if (concepts.length < 3) problems.push('concepts: draft and score at least three different concepts');
  const ids = new Set();
  for (const [i, c] of concepts.entries()) {
    const label = `concepts[${i}]${c?.id ? ` (${c.id})` : ''}`;
    if (!text(c?.id) || ids.has(c.id)) problems.push(`${label}: needs a unique id`);
    ids.add(c?.id);
    problems.push(...scoreShape(c?.scores, label));
    if (!Array.isArray(c?.evidence) || c.evidence.length !== RUBRIC.length || !c.evidence.every(text)) {
      problems.push(`${label}: evidence must quote the line behind each of the ${RUBRIC.length} scores`);
    } else {
      problems.push(...evidenceProblems(c.evidence, label, conceptText));
      const decision = c.evidence[DECISIONS];
      if (c.scores?.[DECISIONS] === 2 &&
          /\b(?:every|all) other (?:button|move|action)s? (?:is|are) disabled\b|(?:其余|其他)(?:按键|按钮|操作|动作)(?:都|均)(?:被禁用|不可用)/iu.test(decision)) {
        problems.push(`${label}: the decision quote describes a forced move; cite the actual competing choices and their consequences or revise the score`);
      }
    }
    if (!scoreShape(c?.scores, label).length && passes(c.scores)) {
      const { options, why, payoff } = c.choiceRationale ?? {};
      const issues = [];
      if (!Array.isArray(options) || options.length !== 2) issues.push('options needs exactly two entries');
      else {
        for (const key of ['move', 'consequence']) {
          if (flat(options[0]?.[key]) === flat(options[1]?.[key])) issues.push(`options must differ in ${key}`);
        }
      }
      const quotes = [['payoff', payoff]];
      if (Array.isArray(options)) options.forEach((option, i) => {
        for (const key of ['move', 'consequence']) quotes.push([`options[${i}].${key}`, option?.[key]]);
      });
      for (const [field, phrase] of quotes) {
        if (!text(phrase) || !substantiveQuote(phrase)) issues.push(`${field} needs 12 characters or 8 Chinese reading units`);
        else if (!flat(conceptText).includes(flat(phrase))) issues.push(`${field} does not match design/concept.md`);
      }
      if (!text(why) || !substantiveQuote(why)) issues.push('why needs 12 characters or 8 Chinese reading units');
      if (issues.length) {
        problems.push(`${label}: choiceRationale needs two reachable moves, a distinct observable consequence for each and a payoff quoted from design/concept.md, plus why a player would choose either line. ${issues.join('. ')}`);
      }
      if (requiresPassage) problems.push(...conceptSourceProblems(root, c, digest, contract).map((problem) => `${label}: ${problem}`));
    }
    if (!text(c?.reviewer) || /^(self|me|author|same)$/i.test(c.reviewer.trim())) {
      problems.push(`${label}: reviewer must name the separate reviewer (another session, a fresh agent or a person)`);
    }
    for (const field of ['role', 'decision', 'firstScreenshot', 'best10s']) {
      if (!text(c?.card?.[field])) problems.push(`${label}: card.${field} is missing`);
    }
    if (agentCards) problems.push(...agentPlanProblems(c?.card?.agent).map((problem) => `${label}: card.agent: ${problem}`));
    if (isFlowProject(root)) {
      const { device, object, cue, choice } = c?.card?.opening ?? {};
      const primary = read(root, 'design/kickoff.json')?.chosen?.primaryDevice ??
        (read(root, FLOW_FILE)?.mode === 'polish' ? gamePlatforms(read(root, 'ga.json') ?? {})[0] : undefined);
      if (!['desktop', 'phone', 'tablet'].includes(device) || device !== primary ||
          ![object, cue, choice].every(text)) {
        problems.push(`${label}: card.opening needs the kickoff primaryDevice, the first purposeful object, its cue and the choice that follows`);
      }
    }
  }
  const passing = concepts.filter((c) => !scoreShape(c?.scores, '').length && passes(c.scores));
  if (concepts.length && passing.length < 2) {
    problems.push(`${passing.length ? 'only one concept passes' : 'no concept passes'} (at least ${PASS_TOTAL}/16, no zero, "real decisions" at 2): the person chooses between at least two, so revise the weakest dimension or find a new concept`);
  }
  if (!passing.some((c) => c.id === s.recommended)) problems.push('recommended must name a passing concept');
  return problems;
}

export function kickoffProblems(root) {
  const k = read(root, 'design/kickoff.json');
  if (!k) return ['design/kickoff.json is missing: send the person the one kickoff message and record their reply'];
  if (k.__error) return [`design/kickoff.json is not JSON: ${k.__error}`];
  const problems = [];
  if (!text(k.question)) problems.push('question: paste the message you sent');
  if (!text(k.answer)) problems.push('answer: paste the person\'s reply verbatim');
  for (const field of ['focus', 'audience', 'length', 'look']) if (!text(k.chosen?.[field])) problems.push(`chosen.${field} is missing`);
  if (!Array.isArray(k.chosen?.musts)) problems.push('chosen.musts: list what the person said the game must or must not have (empty list if none)');
  if (!Array.isArray(k.assumed)) problems.push('assumed: list the choices you made for the person (empty list if none)');
  if (isFlowProject(root)) {
    if (!DEVICES.includes(k.chosen?.primaryDevice)) {
      problems.push('chosen.primaryDevice: record desktop, phone or tablet');
    }
    const fields = ['focus', 'audience', 'primaryDevice', 'length', 'look'];
    if (isFlowProject(root) || k.chosen?.deliveryMode !== undefined) {
      fields.splice(3, 0, 'deliveryMode');
      if (!DELIVERY_MODES.includes(k.chosen?.deliveryMode)) {
        problems.push('chosen.deliveryMode: record self, offline-file or classroom-link from the device question');
      }
      const { devices, network, browserFloor } = k.chosen?.deliveryTarget ?? {};
      if (!Array.isArray(devices) || !devices.includes(k.chosen?.primaryDevice) ||
          devices.some((device) => !DEVICES.includes(device)) || new Set(devices).size !== devices.length ||
          !text(network) || !text(browserFloor)) {
        problems.push('chosen.deliveryTarget: record devices including primaryDevice, school network constraints and the lowest browser/version. Record unknown details as "unknown".');
      }
    }
    if (isFlowProject(root)) fields.splice(0, 1, 'domainObject', 'focus', 'learningEvidence');
    const map = k.optionMap;
    const invalid = Array.isArray(map) ? map.findIndex(row => !fields.includes(row?.field) ||
      !text(row.value) || !shownOption(row, k.question)) : -1;
    if (!Array.isArray(map) || invalid >= 0) {
      const row = map?.[invalid];
      const why = !Array.isArray(map) ? 'missing array' : !fields.includes(row?.field) ? 'unknown field'
        : !text(row.value) ? 'missing value' : !optionLabel.test(row.label ?? '') ? 'label must be one uppercase letter'
        : !text(row.rendered) || !k.question?.includes?.(row.rendered) ? 'rendered must be copied verbatim from question'
        : 'label must stand alone in the displayed text, e.g. A) option';
      const at = invalid < 0 ? '' : `[${invalid}] ${row?.field ?? ''}`;
      problems.push(`kickoff.optionMap${at}: ${why}. Save the actual options with field, label, value and rendered text. Never invent a choice.`);
    } else {
      const letters = delegated(k.answer) ? [] : (/^[A-Z](?:[A-Z]|[ ,，\/]+[A-Z])*[.!。！]?$/iu.test(k.answer?.trim() ?? '')
        ? k.answer.trim().toUpperCase().match(/[A-Z]/gu) : null);
      if (letters?.length > fields.length) problems.push('kickoff reply has more letters than the rendered options');
      for (const [index, field] of fields.entries()) {
        const rows = map.filter((row) => row.field === field);
        const label = letters?.[index];
        const assumed = Array.isArray(k.assumed) && k.assumed.includes(field);
        const row = label ? rows.find((option) => option.label === label) : rows.find((option) => option.recommended === true);
        if (rows.length < 2 || rows.length > 3 || new Set(rows.map(({ label }) => label)).size !== rows.length ||
            (field === 'deliveryMode' && !DELIVERY_MODES.every((mode) => rows.some(({ value }) => value === mode))) ||
            (field === 'learningEvidence' && (rows.length !== 2 || !['rules-only', 'assess-learning'].every((value) => rows.some((row) => row.value === value)))) ||
            rows.filter((option) => option.recommended === true).length !== 1) {
          problems.push(`kickoff.optionMap: show two or three distinct options for ${field} and mark one recommendation`);
        } else if ((label || assumed || letters) && (row?.value !== k.chosen?.[field] || (!label && !assumed))) {
          problems.push(`kickoff.optionMap: ${field} does not match ${label ? `reply ${label}` : 'the recorded recommendation'}`);
        }
      }
    }
  }
  const req = read(root, 'requirements.json');
  if (isFlowProject(root)) {
    if (!text(k.chosen?.domainObject)) problems.push('chosen.domainObject: name the object or situation the player will judge');
    if (!['rules-only', 'assess-learning'].includes(k.chosen?.learningEvidence)) {
      problems.push('chosen.learningEvidence: record rules-only or assess-learning from the kickoff reply');
    } else if (k.chosen.learningEvidence === 'assess-learning' ? !text(req?.learningClaim) : req?.learningClaim !== undefined) {
      problems.push('requirements.json.learningClaim: record the claimed improvement only if the kickoff requests a learning assessment');
    }
  }
  if (!req?.frozen || !Array.isArray(req.requirements) || !req.requirements.length) {
    problems.push('requirements.json: write one requirement per answer (R1, R2, …) and set "frozen": true');
  } else {
    problems.push(...lintRequirements(req).map((issue) => `requirements.json: ${issue}`));
    if (text(k.answer) && !String(req.userWords ?? '').split(/\r?\n/u).some((line) => line === k.answer)
        && !String(req.userWords ?? '').endsWith(`\n${k.answer}`)) {
      problems.push('requirements.json: append the exact kickoff reply on its own line in userWords');
    }
    const user = req.requirements.filter((requirement) => requirement?.source === 'user');
    if (!user.length || (!delegated(k.answer) && !user.some(({ quote }) => text(quote) && String(k.answer ?? '').includes(quote)))) {
      problems.push('requirements.json: map the person’s kickoff reply to user requirements and mark delegated defaults assumed');
    }
    if (delegated(k.answer) && !k.assumed?.length) problems.push('assumed: record the recommendations used for the delegated reply');
  }
  return problems;
}

// Build only the public question and its exact option mapping. The host
// must still ask the person and record their reply before choosing a card.
function conceptPickDraft(root, flow, manifest) {
  const previous = read(root, 'design/concept-pick.json');
  if (previous && (flow.mode !== 'polish' || previous.round === flow.round)) return;
  const scores = read(root, 'design/concept-scores.json');
  if (!Array.isArray(scores?.concepts)) return;
  const passing = scores.concepts.filter(c => !scoreShape(c?.scores, '').length && passes(c.scores));
  const recommended = passing.find(c => c.id === scores.recommended);
  if (!recommended || passing.length < 2) return;
  const cards = passing.slice(0, 3);
  if (!cards.includes(recommended)) cards[2] = recommended;
  const zh = flow.lang === 'zh-CN';
  const optionMap = cards.map((concept, i) => {
    const { id, title, card } = concept;
    const label = 'ABC'[i];
    const { opening, knowledge } = card;
    const mark = concept === recommended ? (zh ? '（推荐）' : ' (recommended)') : '';
    const lines = [`${label}. ${title || id}${mark}`, card.role, card.decision,
      card.firstScreenshot, [opening.object, opening.cue, opening.choice].join(' → '),
      ...[knowledge.normal, knowledge.contrast].map(row => `${row.situation} → ${row.outcome}`),
      knowledge.consequence, card.best10s];
    if (agentSupport(manifest)) lines.push(card.agent.task);
    return { label, concept: id, rendered: lines.join('\n'), cardDigest: cardDigest(concept) };
  });
  const prompt = zh ? '请回复选项字母，或回复“你定”采用推荐方案。'
    : 'Reply with a letter or say “you decide” to choose the recommendation.';
  const question = [...optionMap.map(row => row.rendered), prompt].join('\n\n');
  return { question, optionMap, ...(flow.mode === 'polish' && { round: flow.round }) };
}


export function pickProblems(root) {
  const p = read(root, 'design/concept-pick.json');
  if (!p) return ['design/concept-pick.json is missing: show the person the passing concept cards and record their choice'];
  if (p.__error) return [`design/concept-pick.json is not JSON: ${p.__error}`];
  const problems = [];
  if (!text(p.question)) problems.push('question: paste the message with the concept cards you sent');
  if (!text(p.answer)) problems.push('answer: paste the person\'s reply verbatim');
  const scores = read(root, 'design/concept-scores.json');
  const passing = new Map((Array.isArray(scores?.concepts) ? scores.concepts : [])
    .filter((c) => !scoreShape(c?.scores, '').length && passes(c.scores)).map((c) => [c.id, c]));
  if (!passing.has(p.concept)) problems.push('concept must be the id of a passing concept from design/concept-scores.json');
  if (delegated(p.answer) && p.concept !== scores?.recommended) problems.push('a delegated concept pick must use the recommended concept');
  if (isFlowProject(root)) {
    const chosen = passing.get(p.concept);
    const map = p.optionMap;
    if (!Array.isArray(map) || map.length < 2 || map.length > 3 ||
        new Set(map.map((row) => row?.label)).size !== map.length ||
        new Set(map.map((row) => row?.concept)).size !== map.length ||
        map.some((row) => !shownOption(row, p.question) || !passing.has(row.concept))) {
      problems.push('concept-pick.optionMap: save the label, concept ID and exact rendered text for every card shown');
    } else {
      const label = /^([A-Z])[.!。！]?$/iu.exec(text(p.answer) ? p.answer.trim() : '')?.[1]?.toUpperCase();
      if (!map.some(({ concept }) => concept === p.concept) ||
          label && map.find((row) => row.label === label)?.concept !== p.concept) {
        problems.push('concept-pick: the recorded concept does not match the option shown for the reply');
      }
      const changed = map.find((row) => row.cardDigest !== cardDigest(passing.get(row.concept)));
      if (changed) problems.push(`refresh review for this revision: card ${changed.label} (${changed.concept}) changed since it was shown`);
      else {
        const missing = map.find(({ concept, rendered }) => {
          const opening = passing.get(concept).card?.opening;
          return !['object', 'cue', 'choice'].every((key) => text(opening?.[key]) && flat(rendered).includes(flat(opening[key])));
        });
        if (missing) problems.push(`concept-pick.optionMap: show the opening object, cue and choice on card ${missing.label}`);
        if (isFlowProject(root)) {
          const omitted = map.find(({ concept, rendered }) => {
            const { normal, contrast, consequence } = passing.get(concept).card?.knowledge ?? {};
            return ![normal?.situation, normal?.outcome, contrast?.situation, contrast?.outcome, consequence]
              .every((line) => text(line) && flat(rendered).includes(flat(line)));
          });
          if (omitted) problems.push(`concept-pick.optionMap: show both cases and the visible consequence on card ${omitted.label}`);
        }
        if (isFlowProject(root) && agentSupport(read(root, 'ga.json'))) {
          const omitted = map.find(({ concept, rendered }) => {
            const task = passing.get(concept).card?.agent?.task;
            return !text(task) || !flat(rendered).includes(flat(task));
          });
          if (omitted) problems.push(`concept-pick.optionMap: show the agent task on card ${omitted.label}`);
        }
      }
    }
    if (chosen && p.cardDigest !== cardDigest(chosen)) {
      problems.push(`refresh review for this revision: record the chosen ${chosen.id} card digest after its review`);
    }
  }
  return problems;
}

// Only a reviewed choice can refine the original request. Keep the card text local.
export function pickedMechanic(root) {
  const flow = read(root, FLOW_FILE);
  if (flow?.creationMode !== 'guided' || flow.version !== 9 || pickProblems(root).length) return '';
  const pick = read(root, 'design/concept-pick.json');
  const row = read(root, 'design/concept-scores.json')?.concepts?.find(c => c.id === pick?.concept);
  if (!row?.card || cardDigest(row) !== pick?.cardDigest) return '';
  const { decision, opening, knowledge } = row.card;
  return [decision, opening?.choice, knowledge?.consequence].filter(text).join(' ');
}

/** The latest owner decision for a checkpoint stage ('target' is the style review). */
function lastDecision(root, stage, round) {
  const ledger = read(root, 'production/checkpoints.json');
  return (Array.isArray(ledger?.decisions) ? ledger.decisions : []).findLast((d) => d.stage === stage && (round === undefined || d.round === round));
}

function approved(d, label, how, digest, runtimeDigest) {
  if (!d) return [`the person has not reviewed the ${label} yet: ${how}`];
  if (d.verdict !== 'approve') {
    const shots = Array.isArray(d.shots) ? d.shots.map((shot) => shot.path).filter(text) : [];
    const attachments = shots.length ? `\n    Open each feedback screenshot before fixing:\n${shots.map((shot) => `    ${shot}`).join('\n')}` : '';
    return [`the person asked for changes to the ${label} ("${d.note}"): make them, then open the review again${attachments}`];
  }
  if (digest && (!d.buildDigest || !d.runtimeDigest)) {
    return [`the previous ${label} approval has no build or runtime digest; request review for this revision: ${how}`];
  }
  if (digest && (d.buildDigest !== digest || d.runtimeDigest !== runtimeDigest)) {
    return [`the ${label} approval is for an older build: ${how}`];
  }
  return [];
}

export function artProblems(root) {
  const problems = [];
  if (isFlowProject(root)) problems.push(...motionPlanProblems(root));
  const bible = read(root, 'design/art-bible.json');
  if (!bible) problems.push('design/art-bible.json is missing: write it directly or use ga art bible <dir> for a blank template');
  else if (bible.__error) problems.push(`design/art-bible.json is not JSON: ${bible.__error}`);
  else problems.push(...checkBible(bible).map((p) => `art bible: ${p}`));
  const r = read(root, 'design/art-route.json');
  if (!r) return [...problems, 'design/art-route.json is missing'];
  if (r.__error) return [...problems, `design/art-route.json is not JSON: ${r.__error}`];
  if (!ROUTES.includes(r.route)) problems.push(`route must be one of ${ROUTES.join(', ')}`);
  if (!text(r.why)) problems.push('why: say what this machine and host can do (paste the ga art tier lines you used)');
  if (r.route === 'open' && !text(r.family)) problems.push('family: name the one open asset family (ga art family) or search ids the cast and props come from');
  if (r.route === 'open' && text(r.family)) {
    const tried = read(root, 'design/art-family.json')?.attempts;
    const searched = read(root, 'design/art-search.json');
    if (!(Array.isArray(tried) && tried.some((a) => a?.id === r.family && a.ok === true && Number.isInteger(a.files) && a.files > 0)) &&
        !searched?.results?.some?.((asset) => asset?.id === r.family)) {
      problems.push(`family: "${r.family}" has no successful ga art family run recorded (design/art-family.json) and no ga art search record; run ga art family <dir> --list, then ga art family <dir> <id>`);
    }
  }
  return problems;
}

export function styleProblems(root, flow) {
  flow ??= read(root, FLOW_FILE);
  const route = read(root, 'design/art-route.json');
  const problems = [];
  if (route?.route === 'open') {
    const ledger = read(root, 'game/assets/manifest.json');
    const prefix = `family/${route.family}/`;
    const search = read(root, 'design/art-search.json')?.results;
    const selected = Array.isArray(search) && search.find((asset) => asset?.id === route.family);
    const imported = Array.isArray(ledger?.assets) && ledger.assets.some((asset) =>
      typeof asset?.path === 'string' && (asset.path.startsWith(prefix) || selected?.pageUrl && selected.pageUrl === asset.source?.url) &&
      !asset.path.split('/').some((part) => part === '..') && asset.source?.kind === 'reuse' && text(asset.source.license)
      && lstatSync(path.join(root, 'game/assets', asset.path), { throwIfNoEntry: false })?.isFile());
    if (!imported) problems.push('import the named open family and keep its files and licences in the asset ledger before asking for style approval');
  }
  const round = flow?.mode === 'polish' ? flow.round : undefined;
  const decision = lastDecision(root, 'target', round);
  // Personal reviews remain available, but new community flows do not require
  // a named owner's approval or manufacture one when the checks pass.
  if (!decision) return problems;
  const how = 'run ga shots <dir> --art, then open ga checkpoint <dir> style --still <key art> and record their verdict';
  if (decision?.verdict === 'approve' &&
      !/^qa\/shots\/art-[a-f0-9-]{36}\/art\.json$/u.test(decision.artCapture ?? '')) {
    problems.push(`the style approval needs the in-engine first move: ${how}`);
  }
  return problems.length ? problems : approved(decision, 'style', how);
}

function adoptionSelection(root, flow) {
  const id = read(root, 'design/concept-pick.json')?.concept;
  const scores = read(root, 'design/concept-scores.json');
  const chosen = scores?.concepts?.find(({ id: candidate }) => candidate === id);
  return { locale: flow?.lang, concept: { id, digest: scores?.conceptDigest, cardDigest: chosen && cardDigest(chosen) } };
}

function inheritedEnvironment(root, manifest, receipt) {
  if (!agentSupport(manifest) || !manifest?.entry) return;
  const binding = read(root, 'game/data/content-binding.json');
  const knowledge = read(root, 'design/knowledge.json');
  const levelPlan = read(root, 'design/levels.json');
  const structure = receipt?.structure?.id ?? levelPlan?.structure?.id;
  const template = typeof structure === 'string' && /^[a-z0-9-]+$/.test(structure) ?
    read(SKILLS, `ga-game-design/structures/${structure}.json`) : undefined;
  const bindings = Object.entries(binding?.slots ?? knowledge?.slots ?? {}).map(([id, slot]) => ({
    id, shape: slot?.shape, operator: slot?.operator, unit: slot?.unit, claim: slot?.claim, parameters: slot?.parameters,
  }));
  const examples = (template?.examples ?? []).map(({ subject, topic }) => topic ?? subject).filter(text);
  const cases = [...(Array.isArray(knowledge?.ruleCases) ? knowledge.ruleCases : []),
    ...(Array.isArray(levelPlan?.levels) ? levelPlan.levels : [])].map(({ id }) => id).filter(text);
  const toolsDir = localFile(root, 'tools');
  const bundledTools = toolsDir && lstatSync(toolsDir).isDirectory()
    ? readdirSync(toolsDir, { withFileTypes: true }).filter((entry) => entry.isFile()).map(({ name }) => `tools/${name}`)
    : [];
  const tools = [...new Set(['build-rules.mjs', manifest.baselines?.informed, ...bundledTools]
    .filter((file) => localFile(root, file)))];
  return { source: manifest.template ?? manifest.engine, bindingSource: binding ? 'authored' : 'inherited',
    slots: bindings, sampleCases: [...new Set([...examples, ...cases])], tools,
    scenarios: manifest.env?.tasks?.scenarios ?? [], splits: Object.keys(manifest.env?.tasks?.splits ?? {}) };
}

function templateProblems(root, flow) {
  const manifest = read(root, 'ga.json') ?? {};
  const adopted = read(root, 'production/adoption.json');
  if (manifest.contentBindingVersion === 1 || adopted?.version === 2) {
    if (adopted?.version !== 2) return ['the content-bound starter is missing production/adoption.json'];
    const problem = boundAdoptionProblem(root, manifest, adopted, adoptionSelection(root, flow));
    if (problem) return [problem];
  }
  const starter = [1, 2].includes(adopted?.version) && adopted.game === manifest.id && adopted.entry === manifest.entry;
  if (starter && ['godot', 'unity'].includes(manifest.engine) && !existsSync(path.join(root, 'game/web/index.html'))) {
    return ['Web export missing. Build trusted editor sources with ga build <dir>, then run ga verify <dir>.'];
  }
  if (starter) {
    try { playableIdentity(root, manifest); return []; } catch { /* Report the missing adopted entry below. */ }
  }
  return ['the playable starter is missing: add the template or engine starter with ga init --adopt (writing an entry path alone is insufficient)'];
}

function capturedFrame(root, shot, digest, runtime) {
  if (typeof shot !== 'string' || !/^qa\/shots\/[a-f0-9-]{36}\/(?:path|moment)-\d+\.png$/u.test(shot)) return false;
  const file = path.join(root, shot);
  const index = read(root, path.posix.join(path.posix.dirname(shot), 'path.json'));
  if (index?.buildDigest !== digest || (runtime && index.runtimeDigest !== runtime) || !['won', 'lost'].includes(index.status) ||
      !lstatSync(file, { throwIfNoEntry: false })?.isFile()) return false;
  return index.frames?.[shot] === createHash('sha256').update(readFileSync(file)).digest('hex');
}

/** Current pictures and target devices needed to invite the first player. */
export function firstPlayableProblems(root) {
  const manifest = read(root, 'ga.json');
  const problems = targetDeviceProblems(root, manifest);
  let digest, runtime;
  try {
    digest = playableIdentity(root, manifest).digest;
    runtime = checkpointRuntimeDigest(manifest);
  } catch (error) { return [...problems, `Cannot identify the build: ${error.message}`]; }
  const folder = path.join(root, 'qa/shots');
  const frames = existsSync(folder) ? readdirSync(folder).filter((name) => /^[a-f0-9-]{36}$/u.test(name))
    .flatMap((name) => Object.keys(read(root, `qa/shots/${name}/path.json`)?.frames ?? {})) : [];
  if (new Set(frames.filter((shot) => capturedFrame(root, shot, digest, runtime))).size < 3) {
    problems.push('capture opening, mid-play and result images of the current build: run npx --no-install ga shots <dir>');
  }
  return problems;
}

function targetDeviceProblems(root, manifest) {
  const problems = [];
  const req = read(root, 'requirements.json');
  if (classroomMode(root) && Array.isArray(kickoffChoice(root).deliveryTarget?.devices)) {
    const missing = kickoffChoice(root).deliveryTarget.devices.filter((device) => !gamePlatforms(manifest ?? {}).includes(device));
    if (missing.length) problems.push(`ga.json platforms must include the classroom targets ${missing.join(', ')}`);
  }
  for (const [device, words] of [['phone', /phone|mobile|手机|移动端/i], ['tablet', /tablet|ipad|平板/i]]) {
    const requested = Array.isArray(req?.requirements) && req.requirements.some((r) => words.test(`${r?.text ?? ''} ${r?.quote ?? ''}`));
    const missing = device === 'phone' ? Array.isArray(manifest?.platforms) && !manifest.platforms.includes(device)
      : !(Array.isArray(manifest?.platforms) && manifest.platforms.includes(device));
    if (requested && missing) problems.push(`a requirement asks for a ${device}, but ga.json platforms leaves out "${device}": add it so the ${device} checks run`);
  }
  return problems;
}

function sliceBuildProblems(root, round) {
  const s = read(root, 'design/slice-scores.json');
  if (!s) return ['design/slice-scores.json is missing: score the rubric again on the build'];
  if (s.__error) return [`design/slice-scores.json is not JSON: ${s.__error}`];
  const problems = scoreShape(s.scores, 'slice');
  if (round !== undefined && s.round !== round) problems.push(`slice: score polish round ${round} and set "round": ${round} in design/slice-scores.json`);
  const manifest = read(root, 'ga.json');
  problems.push(...targetDeviceProblems(root, manifest));
  if (read(root, 'production/flow.json') && manifest?.entry) {
    const problem = animPlanProblem(manifest.anim);
    if (problem) problems.push(`animation preflight: ${problem}`);
  }
  if (!Array.isArray(s.evidence) || s.evidence.length !== RUBRIC.length || !s.evidence.every(text)) {
    problems.push(`slice: evidence must quote what is on screen for each of the ${RUBRIC.length} scores`);
  } else problems.push(...evidenceProblems(s.evidence, 'slice'));
  // Scores belong to one build: a changed game is scored again.
  let digest;
  try { digest = playableIdentity(root, manifest ?? {}).digest; } catch { digest = undefined; }
  if (digest && s.buildDigest !== digest) {
    problems.push(`slice: "buildDigest" must be the current build (${digest}, from ga build-id <dir>); a changed build is scored again`);
  }
  const runtime = digest ? checkpointRuntimeDigest(manifest) : undefined;
  if (runtime && s.runtimeDigest !== runtime) {
    problems.push(`slice: re-review the current runtime and record runtimeDigest "${runtime}"; keep the previous owner decision as history`);
  }
  if (!text(s.reviewer) || /^(self|me|author|same)$/i.test(s.reviewer.trim())) {
    problems.push('slice: reviewer must name the separate reviewer who scored the build from the shots (a fresh agent or session, or a person)');
  }
  const shots = Array.isArray(s.shots) ? s.shots : [];
  if (new Set(shots).size < 3) problems.push('slice: shots lists distinct opening, mid-play and result images you looked at');
  if (digest && shots.some((shot) => !capturedFrame(root, shot, digest, runtime))) {
    problems.push('slice: shots must be unchanged frames from a ga shots run of the current build and runtime');
  }
  if (problems.length) return problems;
  if (!passes(s.scores)) problems.push(`the build scores ${total(s.scores)}/16: it must reach ${PASS_TOTAL}, no zero, "real decisions" at 2`);
  const scores = read(root, 'design/concept-scores.json');
  const pick = read(root, 'design/concept-pick.json');
  const chosen = (scores?.concepts ?? []).find((c) => c.id === pick?.concept);
  if (chosen) {
    // A first playable may lose one point on a dimension against the concept's promise, never more.
    const dropped = RUBRIC.filter((_, i) => s.scores[i] < chosen.scores[i] - 1);
    if (dropped.length) problems.push(`the build lost more than a point against the concept on: ${dropped.join(', ')}; fix these and score again`);
  }
  return problems;
}

export function sliceProblems(root, flow) {
  flow ??= read(root, FLOW_FILE);
  const problems = [...targetDeviceProblems(root, read(root, 'ga.json')),
    ...basicQualityProblems(root, undefined, { since: flow?.mode === 'polish' ? flow.startedAt : undefined })];
  if (!problems.length) problems.push(...classroomProblems(root, flow, { firstOnly: true }));
  return problems;
}

/** All deferred quality requirements retain their current-build checks. */
export function deferredQualityProblems(root, flow) {
  const round = flow.mode === 'polish' ? flow.round : undefined;
  const problems = sliceBuildProblems(root, round);
  if (problems.length) return problems;
  problems.push(...greyboxReviewProblems(root, flow, { quality: true }));
  if (problems.length) return problems;
  const manifest = read(root, 'ga.json');
  problems.push(...sliceArtProblems(root, manifest), ...motionPlanProblems(root));
  if (problems.length) return problems;
  const measured = read(root, 'qa/quality-review.json');
  if (measured?.version !== 1 || measured.buildDigest !== playableIdentity(root, manifest).digest ||
      measured.runtimeDigest !== checkpointRuntimeDigest(manifest) || measured.artCapture !== read(root, 'design/slice-scores.json')?.artReview?.capture ||
      (round !== undefined && measured.round !== round)) {
    return ['capture the current quality and motion evidence: run ga checkpoint <dir> greybox --quality'];
  }
  return greyboxMotionProblems(root, manifest, measured);
}

// Checks a player meets in the first two minutes; they pass before the person is asked to play.
export const QUICK_CHECK = ['launch', 'render', 'input', 'controls', 'onboarding', 'readability', 'ux', 'outcome', 'difficulty', 'groundTruth', 'i18n'];
// Checks that need a person, a model host or `ga trust`; the full run may leave them NOT_RUN.
const statusOf = (suite) => suite?.status ?? suite;
function measuredLearning(suite, buildDigest) {
  const { status, details } = suite?.details?.evidence ?? {};
  if (text(buildDigest) && suite?.status === 'PASS' && status === 'PASS' && details?.origin === 'human' &&
      details.identity?.buildDigest === buildDigest && details.attempts?.length === 5 &&
      details.ablation?.pairs?.length >= 2 && details.transfer?.correct === true) {
    return { attempts: details.attempts.length, ablationPairs: details.ablation.pairs.length };
  }
}

function disclosureRows(suites) {
  const rows = Object.entries(suites).filter(([id, suite]) =>
    ['NOT_RUN', 'PENDING'].includes(statusOf(suite)) || (id === 'experience' && statusOf(suite) === 'FAIL') || (id === 'audio' && statusOf(suite) === 'NOT_APPLICABLE'));
  if (suites.audio) {
    for (const [check, summary] of Object.entries(suites.audio.details?.skipped ?? {})) {
      if (['music', 'loudness'].includes(check) && summary !== suites.audio.summary) {
        rows.push([`audio.${check}`, { status: 'NOT_RUN', summary }]);
      }
    }
  }
  return rows;
}

export function verificationDisclosure(suites, commandFor, lang) {
  const pending = disclosureRows(suites);
  const chinese = lang === 'zh-CN';
  const checks = suites.a11y?.details?.manual?.checks;
  const a11yPending = Array.isArray(checks)
    ? checks.filter((check) => check?.status === 'PENDING' && typeof check.id === 'string').map(({ id }) => id)
    : [];
  return [chinese ? '尚未验证' : 'Not verified', ...pending.map(([id, suite]) =>
    `- ${id} (${statusOf(suite)}) — ${suite.summary || (chinese ? '未记录原因。' : 'No reason recorded.')}\n  ${chinese ? '运行' : 'Run'}: ${commandFor(id.split('.')[0], id)}`),
    ...(a11yPending.length ? [`- a11y (PENDING) — ${chinese ? '人工无障碍检查待完成' : 'Manual accessibility review pending'} (${a11yPending.join(', ')}).`] : []),
    measuredLearning(suites.groundTruth, suites.groundTruth?.details?.evidence?.details?.identity?.buildDigest)
      ? (chinese ? '这些检查未涵盖本次评估范围之外的学习效果、长时间游玩及 ga.json 未声明的设备。'
        : 'Beyond these checks: learning outside the recorded assessment, long play sessions, and devices outside the platforms declared in ga.json.')
      : (chinese ? '这些检查未涵盖真实玩家的学习效果、长时间游玩及 ga.json 未声明的设备。'
        : 'Beyond these checks: real players’ learning, long play sessions, and devices outside the platforms declared in ga.json.')].join('\n');
}

const hasDisclosure = (v) => {
  const block = String(v?.notVerified ?? '');
  if (v?.level === 'basic') return block.trim().length > 0;
  const commands = [...block.matchAll(/^  (?:Run|运行): (.+)$/gm)].map((match) => match[1]);
  const pending = disclosureRows(v.suites).length;
  return commands.length === pending && block === verificationDisclosure(v.suites, () => commands.shift(), block.startsWith('尚未验证') ? 'zh-CN' : 'en');
};

const measuredStatuses = new Set(['PASS', 'FAIL', 'NOT_RUN']);
function validReportSuite(manifest, id, suite, root) {
  const applicability = suiteApplicability(manifest, id, { root });
  if (!suite || typeof suite.summary !== 'string' || !suite.details || typeof suite.details !== 'object') return false;
  if (applicability) return suite.status === applicability.status;
  return measuredStatuses.has(suite.status) || (id === 'spec' && suite.status === 'PENDING');
}

function reportContext(root) {
  const manifest = read(root, 'ga.json');
  const { digest: buildDigest } = playableIdentity(root, manifest);
  return { manifest, buildDigest, runtimeDigest: checkpointRuntimeDigest(manifest), plan: verificationPlan(manifest) };
}

function localFile(root, file) {
  if (!text(file)) return;
  const parts = file.split('/');
  if (!parts.every((part) => part && part !== '.' && part !== '..' && !/[\\:\0]/.test(part))) return;
  let current = root;
  for (const [index, part] of parts.entries()) {
    current = path.join(current, part);
    const info = lstatSync(current, { throwIfNoEntry: false });
    if (!info || info.isSymbolicLink() || (index < parts.length - 1 && !info.isDirectory())) return;
  }
  return current;
}

// The runtime digest binds env itself, but not training policies or the playtest budget.
export function environmentInputDigest(manifest) {
  return sha256(json([manifest.baselines, manifest.playtest, manifest.claims?.agents]));
}

function checkedTerminal(result) {
  return typeof result?.success === 'boolean' && text(result.outcome) && Number.isFinite(result.score);
}

function terminalSample(task) {
  return json([task?.split, task?.scenario ?? null, task?.difficulty, task?.seed]);
}

function exactTerminalRoutes(manifest, proof) {
  if (proof?.scope !== 'structured-winning-and-losing-routes' || proof.mismatchAt !== -1) return;
  const routes = ['won', 'lost'].map((kind) => {
    const route = proof.routes?.[kind];
    const declared = manifest.env?.benchmark?.parityRoutes?.[kind];
    return route?.terminal === true && route.mismatchAt === -1 && route.restores > 0 &&
      route.steps > 0 && checkedTerminal(route.outcome) && route.outcome.outcome === kind &&
      route.outcome.success === (kind === 'won') && Number.isSafeInteger(route.descriptor?.seed) &&
      route.steps === declared?.actions?.length && terminalSample(route.descriptor) === terminalSample(declared.task)
      ? { ...route, actions: declared.actions } : undefined;
  });
  if (routes.every(Boolean) && routes.reduce((sum, route) => sum + route.steps, 0) === proof.steps) return routes;
}

// The report index uses a summary for all supported wire versions. Derive it from
// the exact replay before the existing registry checks consume the suite result.
export function environmentReplayEvidence(manifest, suite) {
  const proof = suite.details?.equivalence;
  const routes = suite.status === 'PASS' && exactTerminalRoutes(manifest, proof);
  if (!routes) return suite;
  const actions = routes.flatMap((route) => route.actions);
  return { ...suite, details: { ...suite.details, equivalence: { ...proof,
    descriptor: routes[0].descriptor, terminal: true, continuedAfterRestore: true,
    joint: actions.some((action) => Object.keys(action.moves ?? {}).length > 1),
    structured: actions.some((action) => Object.values(action.moves ?? { action: action.action })
      .some((move) => move && typeof move === 'object' && !Array.isArray(move))),
    clocked: Boolean(manifest.env.clock && actions.some((action) => Number.isSafeInteger(action.tick))),
  } } };
}

function structuredBenchmark(manifest, { equivalence, taskFamilies, leak } = {}) {
  const folds = manifest.env?.benchmark?.familyFolds;
  const cells = taskFamilies?.cells;
  const comparisons = taskFamilies?.familyComparisons;
  if (!Array.isArray(folds?.train) || !folds.train.length || !Array.isArray(folds.heldout) || !folds.heldout.length ||
      !Array.isArray(cells) || !cells.length || !Array.isArray(comparisons) || leak?.pass !== true ||
      !folds.heldout.every((name) => taskFamilies?.familyFolds?.heldout?.includes(name) &&
        taskFamilies.support?.[name]?.distinctTasks > 0 &&
        cells.every((cell) => cell?.openingReplay?.evaluation?.[name]?.reference?.completed > 0) &&
        folds.train.every((train) => comparisons.some(({ right, left, overlap, sharedMechanicsSignatures }) =>
          right === name && left === train && overlap?.distinctTasks === 0 && sharedMechanicsSignatures?.length === 0))) ||
      !exactTerminalRoutes(manifest, equivalence)) return { status: 'not-measured' };
  return { status: 'family-holdout-evaluated', trainFamilies: folds.train.length, heldoutFamilies: folds.heldout.length };
}

function environmentScope(manifest, suite) {
  const { tasks, windows, equivalence, taskFamilies, leak } = suite?.details ?? {};
  const rows = Array.isArray(tasks) ? tasks.filter((row) => checkedTerminal(row?.result) &&
    text(row.split) && Number.isSafeInteger(row.seed) && Number.isSafeInteger(row.difficulty)) : [];
  const passedWindows = Array.isArray(windows) ? windows.filter((row) => row?.pass && row.heldoutEpisodesPerPolicyPerTier > 0 &&
    Array.isArray(row.witnesses) && row.witnesses.every((witness) => Number.isFinite(witness?.rate))) : [];
  return {
    status: suite?.status ?? 'NOT_RUN', summary: suite?.summary, terminalTasks: rows.length,
    splits: [...new Set(rows.map(({ split }) => split))],
    scenarios: [...new Set(rows.map(({ scenario }) => scenario ?? 'default'))],
    difficulties: [...new Set(rows.map(({ difficulty }) => difficulty))].sort((a, b) => a - b),
    parity: equivalence?.mismatchAt === -1 && equivalence.steps > 0
      ? { scope: equivalence.scope, steps: equivalence.steps } : null,
    privacy: leak?.pass === true ? { variants: leak.variants, scope: 'counterfactual' } : null,
    windows: passedWindows.map(({ scenario, witnesses, policySources, heldoutEpisodesPerPolicyPerTier, maxSteps }) =>
      ({ scenario, witnesses, policySources, episodesPerPolicyPerTier: heldoutEpisodesPerPolicyPerTier, maxSteps })),
    taskSupport: [taskFamilies?.support?.heldout?.episodes, taskFamilies?.support?.heldout?.distinctTasks,
      taskFamilies?.sameDistributionOverlap?.distinctTasks].every(Number.isSafeInteger) && {
      sampled: taskFamilies.support.heldout.episodes, distinct: taskFamilies.support.heldout.distinctTasks,
      shared: taskFamilies.sameDistributionOverlap?.distinctTasks,
    },
    benchmark: suite?.status === 'PASS' ? structuredBenchmark(manifest, suite.details) : { status: 'not-measured' },
    learning: 'not-measured', pythonReset: PYTHON_RESET,
  };
}

function currentEnvironmentReport(root, context, since) {
  const file = localFile(root, ENVIRONMENT_REPORT);
  const report = file && lstatSync(file).isFile() && read(root, ENVIRONMENT_REPORT);
  const { manifest, buildDigest, runtimeDigest, plan } = context;
  if (report?.version !== 1 || report.scope !== 'subset' || report.profile !== 'default' ||
      report.reportFile !== ENVIRONMENT_REPORT || report.game !== manifest.id || report.gameVersion !== manifest.version ||
      report.buildDigest !== buildDigest || report.runtimeDigest !== runtimeDigest || report.infrastructureError ||
      report.environmentInputDigest !== environmentInputDigest(manifest) ||
      !Number.isFinite(Date.parse(report.at)) || (since && Date.parse(report.at) < Date.parse(since)) ||
      !validReportSuite(manifest, 'env', report.suites?.env, root) || report.status !== report.suites.env.status ||
      evidenceSetProblems(plan, report, buildDigest).length) return;
  const used = report.suites.env.details.trustedPolicies ?? [];
  if (!Array.isArray(used) || used.some((policy) => !policy?.hashes || Object.entries(policy.hashes).some(([input, digest]) => {
    // A dynamic policy's trust receipt may capture the entire package. Flow records and the
    // derived card change as approvals are collected. They are checked separately from policy code.
    if (input !== policy.file && (input === ENVIRONMENT_CARD || FLOW_RECORDS.test(input))) return false;
    const local = localFile(root, input);
    return !local || !lstatSync(local).isFile() || sha256(readFileSync(local)) !== digest;
  }))) return;
  return report;
}

function environmentCard(context, plan, measured, witnesses) {
  const line = (value) => String(value).replace(/\s+/gu, ' ').trim();
  return [
    '# Environment card', '',
    `Build \`${context.buildDigest}\` · runtime \`${context.runtimeDigest}\` · ${line(context.manifest.id)} ${line(context.manifest.version)}`,
    `Capability · ${line(plan.capability)} · ${line(plan.task)}`,
    `Public inputs · ${line(plan.publicInputs)}`, `Legal actions · ${line(plan.legalActions)}`,
    `Shortcut to defeat · ${line(plan.shortcut)}`,
    ...witnesses.map(({ id, case: description, sample, result }) => `Case family ${line(id)} · ${line(description)} · ${sample.split}/${sample.scenario ?? 'default'}/tier ${sample.difficulty} · ${line(result.outcome)} · success=${result.success} · score=${result.score}`),
    `Terminal witness · ${line(plan.terminalWitness)}`,
    `Measured · ${measured.terminalTasks} terminal tasks · ${measured.splits.join(', ')} · tiers ${measured.difficulties.join(', ')} · ${measured.scenarios.join(', ')}`,
    `Browser parity · ${measured.parity.scope} · ${measured.parity.steps} matching transitions`,
    `Privacy · ${measured.privacy.variants} initial counterfactual variants · sampled task resets`,
    `Task support · ${measured.taskSupport.distinct} distinct held-out tasks in ${measured.taskSupport.sampled} sampled episodes · ${measured.taskSupport.shared} shared with train`,
    ...measured.windows.map(({ scenario, policySources, witnesses: tiers, maxSteps, episodesPerPolicyPerTier }) => {
      const bands = (tiers ?? []).map(({ policy, difficulty, rate }) => `${line(policy)} at tier ${difficulty} (${(rate * 100).toFixed(1)}%)`);
      const sources = Object.entries(policySources ?? {}).map(([id, source]) => `${id} = ${line(source)}`);
      return `Difficulty window · ${scenario ?? 'default'} · ${bands.join(', ')} · ${episodesPerPolicyPerTier} episodes per policy and tier · ${maxSteps} steps max · ${sources.join(', ')}`;
    }),
    `Benchmark scope · ${measured.benchmark.status}`,
    `Limits · ${line(plan.limits)}. Agent learning over checkpoints, sample efficiency and transfer remain unverified.`,
    `[Python reset example](${PYTHON_RESET})`, '',
  ].join('\n');
}

export function inspectEnvironment(root, { flow = read(root, FLOW_FILE), context, readCard = true } = {}) {
  const manifest = context?.manifest ?? read(root, 'ga.json');
  if (!agentSupport(manifest)) return { required: false, problems: [], measured: { status: 'NOT_APPLICABLE' } };
  const authoredFile = localFile(root, ENVIRONMENT_PLAN);
  const authored = authoredFile && lstatSync(authoredFile).isFile() && read(root, ENVIRONMENT_PLAN);
  const required = Boolean(flow) || Boolean(authored);
  const problems = [];
  try { context ??= reportContext(root); } catch { return { required, problems: ['identify the playable build before measuring the environment'] }; }
  const report = currentEnvironmentReport(root, context, flow?.mode === 'polish' ? flow.startedAt : undefined);
  const suite = report?.suites?.env;
  const measured = environmentScope(manifest, suite);
  const how = 'run npx --no-install ga verify <dir> --only env --details';
  if (!report) problems.push(`no env subset result for the current build and policy inputs: ${how}`);
  else if (suite.status !== 'PASS') problems.push(`the env subset ${suite.status}: ${suite.summary}. Fix the task or rules and ${how}`);
  if (!authored || authored.__error || authored.version !== 1 || agentPlanProblems(authored).length ||
      !meaningful(authored.limits) || !Array.isArray(manifest.env?.capabilities) ||
      !manifest.env.capabilities.some((capability) => capability?.id === authored.capability) ||
      ![undefined, 'family-holdout'].includes(authored.research)) {
    problems.push(`${ENVIRONMENT_PLAN}: record the selected capability, public task, shortcut, case families, terminal witness and limits`);
    return { required, problems, measured };
  }
  const picked = read(root, 'design/concept-pick.json')?.concept;
  const selected = read(root, 'design/concept-scores.json')?.concepts?.find((candidate) => candidate.id === picked)?.card?.agent;
  if (flow?.creationMode !== 'native' && (selected?.capability !== authored.capability ||
      !caseFamilies(selected?.caseFamilies).every(({ id }) => authored.caseFamilies.some((row) => row.id === id)))) {
    problems.push(`${ENVIRONMENT_PLAN}: keep the capability and case family ids from the selected concept's agent task`);
  }
  if (authored.research && measured.benchmark.status !== 'family-holdout-evaluated') {
    problems.push('research family-holdout claim needs measured named held-out families and exact browser win and loss replays');
  }
  if (suite?.status !== 'PASS') return { required, problems, measured };
  const tasks = Array.isArray(suite.details.tasks) ? suite.details.tasks : [];
  const witnesses = authored.caseFamilies.map(({ id, case: description, sample, expected }) => {
    const result = tasks.find((task) => terminalSample(task) === terminalSample(sample))?.result;
    if (!Number.isSafeInteger(sample?.seed) || !Number.isSafeInteger(sample.difficulty) ||
        !checkedTerminal(expected) || !checkedTerminal(result) ||
        !['success', 'outcome', 'score'].every((key) => result[key] === expected[key])) return;
    return { id, case: description, sample, result };
  });
  if (witnesses.some((row) => !row) ||
      new Set(witnesses.filter(Boolean).map(({ sample }) => json([sample.scenario ?? null, sample.difficulty]))).size < 2) {
    problems.push(`${ENVIRONMENT_PLAN}: match each family to a measured terminal descriptor and expected outcome, with at least two scenario or difficulty settings`);
  }
  if (!measured.parity || !measured.privacy || !measured.windows.length || !measured.taskSupport || !measured.terminalTasks) {
    problems.push(`the passing env result lacks browser parity, privacy, task-support, terminal or difficulty evidence: ${how}`);
  }
  if (problems.length) return { required, problems, measured };
  measured.capability = authored.capability;
  const card = environmentCard(context, authored, measured, witnesses);
  const receipt = localFile(root, ENVIRONMENT_CARD);
  if (readCard && (!receipt || !lstatSync(receipt).isFile() || readFileSync(receipt, 'utf8') !== card)) {
    problems.push(`${ENVIRONMENT_CARD} must be generated from the current capability evidence: ${how}`);
  }
  return { required, problems, measured, card, digest: sha256(card) };
}

export function writeEnvironmentCard(root) {
  const { card, problems } = inspectEnvironment(root, { readCard: false });
  if (problems.length) return problems[0];
  const draft = mkdtempSync(path.join(root, '.ga-env-card-'));
  try {
    const file = path.join(draft, ENVIRONMENT_CARD);
    writeFileSync(file, card);
    renameSync(file, path.join(root, ENVIRONMENT_CARD));
  } finally { rmSync(draft, { recursive: true, force: true }); }
}

function currentReports(root, { manifest, plan, buildDigest, runtimeDigest }) {
  const dir = path.join(root, 'qa/subsets');
  const reports = existsSync(dir) ? readdirSync(dir).map((name) => read(root, `qa/subsets/${name}/verification.json`)).filter(Boolean) : [];
  return reports.filter((v) => v.version === 1 && v.scope === 'subset' && v.profile === 'default' &&
    v.game === manifest.id && v.gameVersion === manifest.version && v.buildDigest === buildDigest &&
    v.runtimeDigest === runtimeDigest && !v.infrastructureError && Number.isFinite(Date.parse(v.at)) &&
    !evidenceSetProblems(plan, v, buildDigest).length)
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

function currentExperience(root, context, suite, { signals, phase, since }) {
  const file = path.join(root, PLAY_EXPERIENCE_REPORT);
  const receipt = lstatSync(file, { throwIfNoEntry: false })?.isFile() ? readFileSync(file) : undefined;
  let startedAt;
  try { startedAt = receipt && JSON.parse(receipt).startedAt; } catch { /* The suite reports the invalid receipt. */ }
  const device = kickoffChoice(root)?.primaryDevice ?? gamePlatforms(context.manifest)[0];
  const problems = experienceGate(suite, { ...context, receiptDigest: receipt && sha256(receipt),
    device, since, startedAt, signals, phase });
  if (phase === 'greybox' && !problems.length) {
    problems.push(...handoffExperienceProblems(root, context.manifest, context.buildDigest, device));
  }
  return problems;
}

export function greyboxReviewProblems(root, flow, { measuredExperience, environment, quality = false } = {}) {
  if (!flow) return [];
  let context;
  try { context = reportContext(root); } catch (error) { return [`Cannot identify the build: ${error.message}`]; }
  const { manifest } = context;
  if (quality) {
    environment ??= inspectEnvironment(root, { flow, context });
    if (environment.required && environment.problems.length) return environment.problems;
  }
  const since = flow.mode === 'polish' ? flow.startedAt : undefined;
  const diagnostics = currentReports(root, context);
  const reports = since ? diagnostics.filter((report) => Date.parse(report.at) >= Date.parse(since)) : diagnostics;
  const full = read(root, 'qa/verification.json');
  // A warning stays relevant while the runtime stays the same. New approvals still need this round's proof.
  const signals = [...new Set([...reviewSignals(diagnostics), ...experienceSignals(
    full?.runtimeDigest === context.runtimeDigest && full.buildDigest === context.buildDigest &&
      !full.infrastructureError ? full.suites : {})])].sort();
  const latest = reports.find((v) => QUICK_CHECK.every((id) => validReportSuite(manifest, id, v.suites?.[id], root)));
  const how = `run npx --no-install ga verify <dir> --only ${QUICK_CHECK.join(',')} before the person plays`;
  if (!latest) return [`no quick check of the current build and runtime (${context.buildDigest}): ${how}`];
  const failing = QUICK_CHECK.filter((id) => statusOf(latest.suites[id]) === 'FAIL');
  const notRun = QUICK_CHECK.filter((id) => statusOf(latest.suites[id]) === 'NOT_RUN');
  const input = latest.suites.input;
  const live = input.details?.target || input.details?.desktop?.details?.target
    || Object.values(input.details?.profiles ?? {}).some(({ details }) => details?.target)
    || input.details?.witness?.records?.some(({ events }) => events?.length);
  const problems = [];
  if (failing.length) problems.push(`the quick check fails ${failing.map((id) => id + ' (' + latest.suites[id].summary + ')').join(', ')}: fix the game, then ${how}`);
  if (notRun.length) problems.push(`the quick check did not run ${notRun.map((id) => id + ' (' + latest.suites[id].summary + ')').join(', ')}, then ${how}`);
  if (latest.suites.launch.status !== 'PASS') {
    const launch = latest.suites.launch.details;
    const cause = launch.readinessError || launch.errors?.[0] || latest.suites.launch.summary;
    problems.push(`launch for ${context.buildDigest}: ${cause}${launch.url ? ' at ' + launch.url : ''}`);
  }
  if (input.status === 'PASS' && !live) problems.push(`the quick check lacks a live input result: ${how}`);
  if (latest.suites.controls.status === 'PASS') {
    const profiles = Object.keys(inputProfiles(loadPackage(root)));
    const missing = profiles.filter((name) => latest.suites.controls.details.profiles?.[name]?.status !== 'PASS');
    if (missing.length) problems.push(`controls lacks measured results on ${missing.join(', ')}: ${how}`);
  }
  if (!problems.length && quality) {
    const measured = reports.find((report) => report.suites?.experience);
    problems.push(...currentExperience(root, context, measuredExperience ?? measured?.suites.experience,
      { signals, phase: 'greybox', since }));
  }
  return problems;
}

function reviewSignals(reports) {
  const suites = Object.fromEntries(['ux', 'art'].map((id) => [id, reports.find((report) => report.suites?.[id])?.suites[id]]));
  return experienceSignals(suites);
}

function handoverKnowledge(root, context, report) {
  const contract = read(root, 'requirements.json');
  const knowledge = read(root, 'design/knowledge.json');
  const current = report?.scope === 'full' && report.profile === 'default' && !report.infrastructureError &&
    report.buildDigest === context.buildDigest && report.runtimeDigest === context.runtimeDigest &&
    report.digest === verificationDigest(root);
  const suite = current ? report.suites?.groundTruth : undefined;
  const rules = suite?.details?.ruleEvidence;
  const cases = rules?.details?.identity?.buildDigest === context.buildDigest && rules.details.rows;
  const replays = rules?.status === 'PASS' && Array.isArray(cases) && cases.length && cases.every((row) => row.pass === true);
  const rulesClaimed = context.manifest.claims?.knowledge ??
    Boolean(context.manifest.knowledgeGoal || knowledge?.rules?.length || contract?.ruleSources?.length ||
      (!context.manifest.play && read(root, FLOW_FILE)));
  const review = rulesClaimed && read(root, SOURCE_REVIEW);
  const sources = review && inspectBuildSourceReview(root, contract, knowledge, review, context,
    { playable: context.manifest.entry.split('/')[0] });
  const summary = (Array.isArray(knowledge?.rules) ? knowledge.rules : []).flatMap((rule) => {
    if (!text(rule?.boundary)) return [];
    const source = Array.isArray(contract?.ruleSources) && contract.ruleSources.find((source) => source?.id === rule.sourceId);
    return [{ ruleId: rule.id, boundary: rule.boundary,
      ...(source?.scope === 'public' && { publisher: source.publisher, revision: source.version ?? source.date,
        section: rule.section, boundaryNote: rule.boundaryNote }) }];
  });
  const learning = measuredLearning(suite, context.buildDigest);
  return { sourceSupport: sources?.passages ? 'reviewed' : rulesClaimed ? 'pending' : 'not-applicable',
    sources: rulesClaimed ? sources?.passages ?? summary : [],
    ...(sources?.problem && { sourceProblem: sources.problem }),
    rules: { status: suite?.status ?? (rulesClaimed ? 'NOT_RUN' : 'NOT_APPLICABLE'), ...(replays && { cases: cases.length }),
      ...(suite?.details?.rules?.length > 0 && { policyComparison: true }) },
    learning: learning ? { status: 'measured', ...learning }
      : { status: text(contract?.learningClaim) ? 'pending' : 'not-claimed' } };
}

export function handoverReview(root, flow, report) {
  const context = reportContext(root);
  const since = flow?.mode === 'polish' ? flow.startedAt : undefined;
  const problems = basicQualityProblems(root, report, { since });
  return { state: problems.length ? 'preview' : 'verified', quality: 'basic', problems, signals: [],
    buildDigest: context.buildDigest, runtimeDigest: context.runtimeDigest,
    knowledge: handoverKnowledge(root, context, report) };
}

export function verifyProblems(root, flow, { includeClassroom = true } = {}) {
  const problems = basicQualityProblems(root, undefined, { since: flow?.mode === 'polish' ? flow.startedAt : undefined });
  if (includeClassroom && !problems.length) problems.push(...classroomProblems(root, flow));
  return problems;
}

function classroomCommand(mode, format = 'zip') {
  return `ga next <dir> ${mode === 'offline-file' ? `--classroom-export ${format}` : '--classroom-link <student-url>'}`;
}

function studentURL(link) {
  let url;
  try { url = new URL(link); } catch { /* Report the same repair for an incomplete URL. */ }
  const host = url?.hostname.replace(/\.$/u, '');
  if (!url || !['https:', 'http:'].includes(url.protocol) || url.username || url.password ||
      /(?:^|\.)localhost$|^127\.|^0\.0\.0\.0$|^\[(?:::1?\]|::ffff:(?:7f[\da-f]{2}:|0:0\]))/iu.test(host)) {
    throw new UsageError('use a student-facing HTTP(S) entry reachable from the target network');
  }
  return url;
}

function classroomIdentity(root, manifest, chosen) {
  return {
    buildDigest: playableIdentity(root, manifest).digest,
    runtimeSha256: sha256(json(manifest)),
    targetSha256: sha256(json(chosen.deliveryTarget)),
    routeSha256: sha256(readProjectJsonBytes(root, 'qa/offline-route.json', 'classroom trial route')),
  };
}

function testedLocales(tested, locales) {
  return Array.isArray(tested) && tested.every((row) => text(row?.device) && locales.includes(row.locale)) &&
    locales.length > 0 && locales.every((locale) => tested.some((row) => row.locale === locale));
}

function classroomDelivery(root, flow, { firstOnly = false } = {}) {
  const mode = classroomMode(root);
  if (!mode) return;
  const chosen = kickoffChoice(root);
  const proof = read(root, classroomFile(flow));
  const manifest = read(root, 'ga.json');
  const identity = classroomIdentity(root, manifest, chosen);
  if (proof?.version !== 1 || proof.mode !== mode || !Number.isFinite(Date.parse(proof.checkedAt)) ||
      Object.entries(identity).some(([key, value]) => proof[key] !== value)) {
    throw new UsageError('the classroom first move needs a trial from the current delivery entry');
  }
  if (firstOnly) return;
  const { locales } = localeConfig(root, manifest);
  const target = chosen.deliveryTarget;
  const chinese = flow?.lang === 'zh-CN';
  const unverified = chinese ? '实体设备、最低浏览器版本及学校实际网络仍需在目标环境确认。'
    : 'Physical devices, the minimum browser version and the school network still need a check in the target environment.';
  if (mode === 'classroom-link') {
    const link = studentURL(proof.link).href;
    if (!testedLocales(proof.tested, locales)) throw new UsageError('the student link needs a first move in every shipped language');
    return { mode, link, locales, tested: proof.tested, target, unverified, howTo: chinese
      ? ['在学校允许的网络上用浏览器打开链接。', '选择语言（如有选项）并开始游戏。']
      : ['Open the link in a browser on the allowed school network.', 'Choose a language if offered and start the game.'] };
  }
  const format = proof.format;
  if (!['zip', 'html'].includes(format) || !/^classroom-[\w-]+$/u.test(proof.candidate ?? '')) {
    throw new UsageError('the classroom file needs an export receipt from this round');
  }
  const artifact = `qa/sessions/${proof.candidate}/student.${format}`;
  const receiptFile = `${artifact}.receipt.json`;
  const receiptBytes = readProjectJsonBytes(root, receiptFile, 'classroom export receipt');
  const receipt = JSON.parse(receiptBytes);
  if (proof.receiptSha256 !== sha256(receiptBytes) || receipt.version !== 1 || receipt.format !== format ||
      receipt.game !== manifest.id || receipt.gameVersion !== manifest.version || receipt.buildDigest !== identity.buildDigest ||
      !/^[a-f0-9]{64}$/u.test(receipt.sha256) || !Number.isSafeInteger(receipt.bytes) || receipt.bytes <= 0 ||
      !testedLocales(receipt.tested, locales)) {
    throw new UsageError('the export receipt must match the current game, artifact and shipped languages');
  }
  const file = path.join(root, artifact);
  if (!lstatSync(file, { throwIfNoEntry: false })?.isFile()) throw new UsageError(`classroom file is missing: ${artifact}`);
  const bytes = readFileSync(file);
  if (bytes.length !== receipt.bytes || sha256(bytes) !== receipt.sha256) {
    throw new UsageError('the classroom file bytes do not match the export receipt');
  }
  const howTo = format === 'zip' ? (chinese ? ['将整个 ZIP 解压到一个文件夹。', '在浏览器中打开解压后的 index.html。']
    : ['Extract the entire ZIP to a folder.', 'Open the extracted index.html in the browser.'])
    : (chinese ? ['将 HTML 文件保存到设备。', '使用浏览器打开该文件并开始游戏。']
      : ['Save the HTML file on the device.', 'Open the file in a browser and start the game.']);
  return { mode, artifact, receiptFile, format, sha256: receipt.sha256, bytes: receipt.bytes,
    locales, tested: receipt.tested, target, howTo, unverified };
}

function classroomProblems(root, flow, options) {
  flow ??= read(root, FLOW_FILE);
  try { classroomDelivery(root, flow, options); return []; }
  catch (error) { return [classroomRepair(root, flow, error)]; }
}

function classroomRepair(root, flow, error) {
  const format = read(root, classroomFile(flow))?.format === 'html' ? 'html' : 'zip';
  return `${error.message}. Run ${classroomCommand(classroomMode(root), format)} again.`;
}

async function tryClassroomLink(pkg, chosen, link, identity) {
  await verifyDeliveryLink(pkg.root, { ...identity, link: link.href });
  const { offlineRouteFile } = await import('../../../gamehub/offline/export.mjs');
  const { offlineRoute } = await import('../../../gamehub/offline/verify.mjs');
  const route = offlineRouteFile(pkg.root);
  const browser = await openBrowser();
  const tested = [];
  try {
    const devices = chosen.deliveryTarget.devices;
    const viewports = {
      ...Object.fromEntries(devices.filter((device) => device !== 'tablet').map((device) => [device, platformViewport(pkg.manifest, device)])),
      ...(devices.includes('tablet') && tabletViewports(pkg.manifest)),
    };
    for (const [device, { width, height, dpr }] of Object.entries(viewports)) {
      for (const locale of pkg.languages.locales) {
        const plan = offlineRoute(route, locale);
        const url = new URL(link);
        if (locale !== pkg.languages.default || url.searchParams.has('lang')) url.searchParams.set('lang', locale);
        const hasTouch = device !== 'desktop';
        const { page, context, errors, readinessError } = await openGame(browser, pkg, link.origin, {
          entryURL: url.href, viewport: { width, height }, deviceScaleFactor: dpr, hasTouch,
          browserLocale: locale, injectAgent: false, start: false,
        });
        try {
          if (readinessError) throw new Error(readinessError);
          if (page.url() !== url.href) throw new Error('the classroom entry redirected');
          await page.waitForFunction((expected) => document.documentElement.lang.toLowerCase() === expected,
            canonicalLocale(locale).toLowerCase(), { timeout: BROWSER_READY_MS });
          // The touch route uses the same eligible controls as the offline exporter.
          const drive = async (events) => {
            const started = performance.now();
            for (const event of events) {
              if (!hasTouch || event.kind !== 'click') {
                await driveWitness(page, [{ ...event, atMs: Math.max(0, (event.atMs ?? 0) - (performance.now() - started)) }]);
                continue;
              }
              if (event.when) await page.waitForFunction(witnessMatches, { check: event.when }, { timeout: BROWSER_READY_MS });
              const remaining = (event.atMs ?? 0) - (performance.now() - started);
              if (remaining > 0) await delay(remaining);
              await page.locator(event.target).first().tap({ timeout: BROWSER_READY_MS,
                ...(event.x !== undefined && { position: { x: event.x, y: event.y } }) });
            }
          };
          await drive(plan.start ?? []);
          if (await page.locator(plan.result.target).first().isVisible()) throw new Error('the result was visible before the first move');
          const previous = await page.evaluate(witnessObservation, plan.firstState);
          await drive(plan.first);
          await page.waitForFunction(witnessMatches, { check: plan.firstState, previous, requireChange: true }, { timeout: BROWSER_READY_MS });
          if (errors.length) throw new Error(errors[0]);
          tested.push({ device: `${browser.browserType().name()} ${browser.version()} · ${device}${hasTouch ? ' emulation' : ' (mouse)'} · ${width}×${height}`, locale });
        } finally { await context.close(); }
      }
    }
  } finally { await browser.close(); }
  return tested;
}

/** Try the student entry and save the evidence for this round before hand-over. */
export async function tryClassroomEntry(dir, { format, link }) {
  const status = flowStatus(dir);
  const { root, current } = status;
  const mode = classroomMode(root);
  if (!['slice', 'verify', 'deliver'].includes(current.id) || status.delivery) {
    throw new UsageError('try the classroom entry during slice, verification or an unsent hand-over');
  }
  if ((mode === 'offline-file' && (link !== undefined || !['zip', 'html'].includes(format))) ||
      (mode === 'classroom-link' && (format !== undefined || !text(link))) || !mode) {
    throw new UsageError(mode ? `run ${classroomCommand(mode)}` : 'choose classroom delivery in the kickoff record');
  }
  const flow = read(root, FLOW_FILE);
  const chosen = kickoffChoice(root);
  const pkg = loadPackage(root);
  const missing = chosen.deliveryTarget.devices.filter((device) => !gamePlatforms(pkg.manifest).includes(device));
  if (missing.length) throw new UsageError(`ga.json platforms must include the classroom targets ${missing.join(', ')}`);
  const identity = classroomIdentity(root, pkg.manifest, chosen);
  for (const dir of [path.join(root, 'qa'), path.join(root, 'qa/sessions')]) {
    try { mkdirSync(dir); } catch (error) { if (error.code !== 'EEXIST') throw error; }
    if (!lstatSync(dir).isDirectory()) throw new UsageError('classroom evidence needs real qa/sessions directories');
  }
  const stage = mkdtempSync(path.join(root, 'qa/sessions/classroom-'));
  let saved = false;
  try {
    let result;
    if (mode === 'offline-file') {
      const { exportOffline } = await import('../../../gamehub/offline/export.mjs');
      const exported = await exportOffline({ root, manifest: pkg.manifest, format,
        out: path.join(stage, `student.${format}`), evidenceDir: stage, expectedDigest: identity.buildDigest });
      result = { format, candidate: path.basename(stage), receiptSha256: sha256(readFileSync(exported.receiptFile)) };
    } else {
      const url = studentURL(link);
      result = { link: url.href, tested: await tryClassroomLink(pkg, chosen, url, identity) };
      await verifyDeliveryLink(root, { ...identity, link: result.link });
    }
    if (mode === 'classroom-link' && !testedLocales(result.tested, pkg.languages.locales)) {
      throw new UsageError('the student link needs a first move in every shipped language');
    }
    const draft = path.join(stage, 'entry.json');
    writeFileSync(draft, json({ version: 1, mode, ...identity, ...result, checkedAt: new Date().toISOString() }));
    withFlowLock(root, () => {
      const currentIdentity = classroomIdentity(root, read(root, 'ga.json'), kickoffChoice(root));
      if (json(read(root, FLOW_FILE)) !== json(flow) || classroomMode(root) !== mode || json(currentIdentity) !== json(identity) ||
          existsSync(path.join(root, deliveryFile(flow.round)))) {
        throw new UsageError('the classroom build, target, round or delivery changed during the trial');
      }
      renameSync(draft, path.join(root, classroomFile(flow)));
      saved = mode === 'offline-file';
    });
  } catch (error) { throw new UsageError(error.message); }
  finally { if (!saved) rmSync(stage, { recursive: true, force: true }); }
  return { ...flowStatus(dir), classroomTrial: classroomDelivery(root, flow) };
}

function withFlowLock(root, action) {
  const lock = path.join(root, 'production/flow.json.lock');
  try { mkdirSync(lock); }
  catch (error) {
    if (error.code === 'EEXIST') throw new UsageError('another process is updating this round. Run ga next again.');
    throw error;
  }
  try { return action(); }
  finally { rmSync(lock, { recursive: true, force: true }); }
}

const ref = (file) => path.join(SKILLS, file);
const artFields = BIBLE_FIELDS.join(', ');
const artRoutes = ROUTES.join(' / ');
function artSteps(zh) {
  const art = ref('game-anything/references/generated-art.md');
  const motion = ref('ga-animation/workflow.md');
  return zh ? [
    `阅读 ${art} 和 ${motion}。沿用选定方案与画风，直接写齐以下三份文件，已有内容只补缺项。`,
    `design/art-bible.json 写 ${artFields}、light.key、palette 和 avoid。source 用至少 8 个词说明题材依据，medium 用至少 4 个具体词描述媒介与笔触。palette 用 5–9 个角色名映射到 #rrggbb，avoid 是非空数组。`,
    `design/art-route.json 的 route 四选一（${artRoutes}），用 why 说明为何适合玩法和当前工具（可查 ga art tier <dir>）。可直接选 code。open 还需 family 和对应的素材搜索或成功的素材包记录。`,
    'design/animation.md 用五列 Markdown 表，每行首尾保留 |，首列逐行写 decision、mistake、ending 各一次。其余四列依次写反馈对象、操作前画面、操作后画面、减弱动态时的等效反馈。',
  ] : [
    `Read ${art} and ${motion}. Use the selected concept and look to write all three files together, preserving existing work.`,
    `design/art-bible.json needs ${artFields}, light.key, palette and avoid. Ground source in the subject in at least 8 words. Describe the medium and marks in at least 4 specific words. Map 5–9 named palette roles to #rrggbb and give a nonempty avoid array.`,
    `In design/art-route.json choose one route (${artRoutes}) and use the why field to explain its fit for gameplay and available tools (see ga art tier <dir>). Code can be the first choice. For open assets include family and the corresponding search or successful family record.`,
    'In design/animation.md use a five-column Markdown table with leading and trailing |. Start one row each with decision, mistake and ending. Follow with target, visible before, visible after and reduced-motion equivalent.',
  ];
}

const handoverSteps = [
  'Include the evidence summary below and copy the Not verified block as-is into the hand-over message.',
  'Ask once whether the direction is right and what should change first. Start another polish round with `npx --no-install ga start <dir> "<their reply, word for word>"` when they ask for changes.',
  'After sending, copy deliveryIdentity from `ga next <dir> --json` into a version 1 receipt with link, route and verifiedAt. Run `ga next <dir> --delivered qa/sessions/delivery-input.json`.',
];

const classroomSteps = {
  en: {
    slice: 'Use the delivery command shown below to try the student’s first move from the actual file or student link before the owner plays. Keep the frozen preview for their existing greybox approval.',
    verify: 'Verify against the current classroom trial. For files, check the ga export receipt for offline play through result and restart. Keep the full verification report and its disclosure.',
    deliver: ['Send the file or student link printed below, together with the languages, tested devices, two steps and any unknowns. Describe the game, assumed choices and art route.',
      ...handoverSteps.slice(0, 2),
      'After sending, copy deliveryIdentity from `ga next <dir> --json` into a version 1 receipt with route and verifiedAt. Use route offline-file or classroom-link. Run `ga next <dir> --delivered qa/sessions/delivery-input.json`.'],
  },
  'zh-CN': {
    slice: '先按下方命令，从学生实际收到的文件或链接试做第一步。仍用冻结的预览完成原有试玩确认。',
    verify: '核对本轮课堂试跑。离线文件按 ga export 回执核对首步、结算和重开，交付须保留完整验证报告及其中的缺口。',
    deliver: ['把下方文件或学生链接发给老师，并附上游戏语言、实测设备、两步说明和待确认项。说明玩法、代选项及美术来源。',
      '逐字附上报告末尾的验证缺口。只问一次方向是否合适，以及最想先改什么。需要修改时，用 `npx --no-install ga start <dir> "<回复原话>"` 开启新一轮。',
      '发送后，将 `ga next <dir> --json` 的 deliveryIdentity 写入第 1 版回执，加入 route（offline-file 或 classroom-link）和 verifiedAt，再运行 `ga next <dir> --delivered qa/sessions/delivery-input.json`。'],
  },
};

export const STAGES = [
  {
    id: 'ask', title: 'Ask for every requirement at the start',
    check: kickoffProblems,
    steps: [
      'Check the host image tools as well as `ga art tier <dir>`. For another device, arrange a private host preview if available; checkpoint links on 127.0.0.1 are accessible on this machine only.',
      'Settle every requirement now, in ONE message in the person\'s language, and wait for the reply. Later steps only show work for the person to choose or approve; they never ask for new requirements.',
      'Each question offers two or three concrete options with one recommended, so a reply of letters is enough:',
      '  1. Identify the object or situation the player will work with, the judgement they should make in play, and whether the owner needs evidence for a learning claim. Recommend rule fidelity alone unless the request calls for an assessment;',
      '  2. who plays, on which devices, and how long one run lasts (the default outcome check requires a median of at least 20 winning moves). In the same device question offer three delivery choices: play myself, send a file to the class offline, or send a link reachable by students. Include the target devices, school network constraints and oldest browser/version in the recommendation or ask for corrections in the same reply;',
      '  3. the look: two or three directions from the topic\'s own world that the art tier can reach, or bring an image;',
      '  4. anything the game must have or must avoid, including any stated sound restrictions.',
      '  End by offering a reply with letters, or “you decide” (“你定”) to use the recommended choices.',
      'If they say to decide, or answer only part, use the recommended choices for the rest and list them in "assumed".',
      'In requirements.json, add the reply to the userWords text, write one requirement per answer and set "frozen": true. Each requirement:',
      '  { "id": "R1", "text": "<what the game must do>", "source": "user", "quote": "<the person\'s exact words, copied from userWords>", "check": { "kind": "play" } }',
      '  A default they left to you has "assumed": true instead of "quote". check.kind is play, visual or state (state needs "expect").',
      'Write design/kickoff.json:',
      '  { "question": "<message sent>", "answer": "<reply verbatim>",',
      '    "chosen": { "focus": "...", "audience": "...", "primaryDevice": "desktop|phone|tablet", "length": "...", "look": "...", "musts": [ ... ] }, "assumed": [ ... ] }',
      'Also save chosen.deliveryMode (self, offline-file or classroom-link) and chosen.deliveryTarget { devices: ["desktop", "phone", "tablet"] using just the requested devices, network, browserFloor }. Record unknown details as "unknown". Freeze these answers in requirements.json.',
      'Record the object in chosen.domainObject and the judgement goal in chosen.focus. Set chosen.learningEvidence to rules-only or assess-learning. Only for assess-learning, put the claimed improvement in requirements.json.learningClaim.',
      'Show one lettered choice per field in one message, using labels like A) and B). Ask separately whether to assess learning. A topic choice cannot answer that question. Keep the original wording when recording responses.',
      'For new projects save optionMap rows in reply order (domainObject, focus, learningEvidence, audience, primaryDevice, deliveryMode, length, look). Use field, label, value, rendered (the exact text shown) and recommended: true on one row per field.',
    ],
  },
  {
    id: 'concept', title: 'Design the experience',
    check: conceptProblems,
    steps: [
      `Read ${ref('ga-game-design/references/activity-first.md')}, ${ref('ga-game-design/references/hooks.md')} and ${ref('ga-game-design/references/mda.md')}.`,
      'Design for the focus, audience, length, look and musts in design/kickoff.json. Never turn the topic\'s procedure into buttons, and never mark the next move on screen.',
      'Find the real activity around the topic, list its frictions, and draft at least three different concepts backwards: the experience as a moment a player would retell, the dynamics that produce it, then the rules.',
      'Write the obvious design for the topic in a few lines and score it: it must fail with "real decisions" at 0.',
      'Have a separate reviewer (a fresh agent or session, or a person) score each concept with only the design text and mda.md, quoting the line behind every score. Revise the weakest dimension up to three rounds. At least two concepts must pass: the person chooses between them next.',
      'Write design/concept.md (the concepts and the vetoes) and design/concept-scores.json:',
      '  { "calibration": { "design": "...", "scores": [8 numbers] },',
      '    "concepts": [ { "id": "...", "title": "...", "card": { "role": "...", "decision": "...", "firstScreenshot": "...", "best10s": "..." },',
      '                    "scores": [8 numbers], "evidence": [8 distinct quotes of at least 12 characters or 8 Chinese reading units], "reviewer": "..." } ],',
      '    In each card include opening with device, object, cue and choice for the opening-to-first-choice plan.',
      '    For each passing concept record choiceRationale with options [{move, consequence}, {move, consequence}], payoff and why. Quote both moves, their visible consequences and the payoff from design/concept.md. Explain when each move is attractive.',
      `For each passing card include knowledge with its claim, findable source passage, normal and boundary or misconception cases, visible consequence, rule shape and why the pair fits this topic. Follow ${ref('ga-domain/workflow.md')} for the passage and sourceReview formats. Ask a separate reviewer to read the source and judge whether it supports this bounded claim.`,
      '    "conceptDigest": "<SHA-256 of design/concept.md, printed here after the file is written>",',
      '    "recommended": "<id of the passing concept you recommend>" }',
      `Scores are 0, 1 or 2 in this order: ${RUBRIC.join(', ')}.`,
    ],
  },
  {
    id: 'pick', title: 'Let the person choose the concept',
    check: pickProblems,
    steps: [
      'Send the person ONE message with two or three passing concept cards (role, decision, first screen, best ten seconds, both rule examples and their visible consequence), with the recommendation marked. Wait for the reply. Keep private source text in the design record.',
      'End with: reply with a letter, or say "you decide" and I will build the recommended one.',
      'Write design/concept-pick.json with question, answer, concept, the chosen cardDigest and optionMap rows with label, concept, rendered text and cardDigest. Each digest is the SHA-256 of JSON.stringify({ id, title, card }, null, 2) followed by a newline.',
      'In the local audio brief, name the chosen hook’s signature sound event, the main action, the public pressure signal and the payoff. Record what the player sees when sound is off.',
      'Set "title" in ga.json to the chosen concept\'s English title; its Chinese title goes to ga init as --title-zh in the template step.',
    ],
  },
  {
    id: 'art', title: 'Write the art bible and choose the art route',
    check: artProblems,
    steps: artSteps(false),
  },
  {
    id: 'template', title: 'Add the template that carries the concept',
    check: templateProblems,
    steps: [
      `Pick the genre template whose dynamics fit the chosen concept from the index in ${ref('../templates/README.md')}, or an engine starter when none does; never bend the concept to a template.`,
      'Use the chosen knowledge shape and example pair below to identify the template slot or the engine rule they fit. Keep the reviewed examples when authoring the new fill.',
      'For a template with a version 1 content materializer, write `design/subject.json` against the installed structure and choose a compatible pack. Install the browser reported by `ga doctor`.',
      'For classroom delivery, use the kickoff device, network and browser floor to choose the engine and assets. An offline file needs locally shippable runtime resources.',
      'Run `ga init <dir> --adopt --id <id in ga.json> --title "<title in ga.json>" --template <name> --pack <pack> --content design/subject.json`.',
      'For a template still using sample content, omit --content and select its supported look. If no template fits, use --engine <name> in place of the template, pack and content flags.',
      'For procedural 3D use --engine 3d and game/three. Optional original props use ga assets blender <dir> <recipe> --author <name>. For trusted Godot or Unity projects run ga build <dir> before the browser checks.',
      'Check whether the template exposes the main action, pressure signal and payoff at their public reveal. Add missing events in the playable slice.',
    ],
  },
  {
    id: 'style', title: 'Make the art and offer an optional style review',
    check: styleProblems,
    steps: [
      'Open design/art-plan.json (ga art plan <dir>). Match each asset to a real object or event. Produce and bind the first move first. Use the fallback for unavailable or unapproved tools. Compare the captured action with the chosen look, remake the weakest asset and replay before expanding.',
      'Check `ga art studio --json` for offline actors, props, effects and other assets. For a fitting scene or planned media, add the canvas or media slots described in generated-art.md and run `ga art assemble <dir>`. Inspect the selected frame and remaining issues. Keep the actual game controls visible and replay after changes.',
      'Make the art on the chosen route: gen or local — show the world and main action in the key art and render the title and interface separately; use `ga art prompt` / `ga art gen` / `ga art add`. Open — `ga art family <dir> <id> --only <groups>`. Code — use the bible’s palette and light.',
      `Follow ${ref('ga-audio/workflow.md')} to audition the audio palette against the signature event and write the score plan for pressure and rest beats.`,
      `Follow ${ref('ga-art-direction/workflow.md')} to capture the actual first move on desktop and each target layout with \`ga shots <dir> --art\`. Record the key-art anchor and decisive live bindings in the asset ledger. Set ga.json art.line to the route (a local model counts as gen).`,
      'On the still and first contact, point out the first term the player needs to understand and the world object it acts on. Show the visible feedback that gives the term its meaning.',
      'Offer a personal style review if requested.',
    ],
  },
  {
    id: 'slice', title: 'Build and play',
    check: sliceProblems,
    steps: basicQualitySteps('en'),
  },
  {
    id: 'verify', title: 'Verify the build',
    check: verifyProblems,
    steps: basicQualitySteps('en'),
  },
  {
    id: 'deliver', title: 'Hand over the playable build',
    check: (root, flow) => classroomProblems(root, flow),
    steps: [
      'Use `npx --no-install ga serve <dir> --json` and share the link for the person’s device. If access is this-device, say that separate-device preview is unavailable. Describe the game, assumptions and art route.',
      ...handoverSteps,
    ],
  },
];

const polishFile = (round) => `design/polish-${round}.json`;

function polishAskProblems(root, flow) {
  const req = read(root, 'requirements.json');
  const problems = lintRequirements(req);
  if (flow.polishScope === 'clarify') {
    const p = read(root, polishFile(flow.round));
    const requirement = Array.isArray(req?.requirements) && req.requirements.find((r) => r?.id === p?.requirementId);
    if (!text(p?.question) || !text(p.answer) || !text(p.chosen) || !requirement || requirement.source !== 'user' ||
        !req.userWords?.includes?.(p.answer) || (!requirement.assumed && requirement.quote !== p.answer)) {
      problems.push(`record the chosen change and exact reply in ${polishFile(flow.round)} and freeze the requirement`);
    }
  }
  return problems;
}

function polishStages(root, flow) {
  const file = polishFile(flow.round);
  const reply = read(root, file);
  const slice = STAGES.find(({ id }) => id === 'slice');
  const verify = STAGES.find(({ id }) => id === 'verify');
  const deliver = STAGES.find(({ id }) => id === 'deliver');
  const stages = (...ids) => ids.map((id) => STAGES.find((stage) => stage.id === id));
  const reviseConcept = flow.polishFrom === 'concept' && stages('concept', 'pick').map((stage) => {
    const file = stage.id === 'concept' ? 'design/concept-scores.json' : 'design/concept-pick.json';
    const roundNote = `For this revised mechanic, set "round": ${flow.round} in ${file} after review.`;
    return { ...stage, steps: [roundNote, ...stage.steps], check: (dir) => read(dir, file)?.round !== flow.round
      ? [roundNote] : stage.check(dir) };
  });
  return [
    {
      id: 'ask', title: 'Confirm the change for this round', check: polishAskProblems,
      steps: flow.polishScope === 'specified' ? ['Use the recorded change and fix any listed requirement contract errors.'] : [
        reply?.question ? `Use the one question already recorded in ${file}. Wait for their reply if it is still pending.`
          : `Inspect the current game and write one question in ${file} as { "question": "<message>" }. Send that message with two or three specific changes and one recommended option. “You decide” or “你定” means the recommended choice.`,
        `After they reply, add "answer" (their exact words), "chosen" (the selected change) and "requirementId" to ${file}. Append the answer verbatim to requirements.json userWords and record the change as a new user requirement. Use the reply as its quote, or "assumed": true for a delegated choice. Set "frozen": true.`,
      ],
    },
    ...(reviseConcept || []),
    ...(flow.polishFrom === 'style' ? stages('style') : []),
    slice,
    verify,
    {
      ...deliver,
      steps: ['Use `npx --no-install ga serve <dir> --json` and share the link for the person’s device. If access is this-device, say that separate-device preview is unavailable. Describe what changed and any choices you assumed.', ...handoverSteps],
    },
  ];
}

// Recognise common concrete requests at the CLI. The agent can supply --polish-scope when the wording is less direct.
function namesChange(request) {
  return /\b(?:add|remove|reduce|increase|replace|shorten|lengthen|enlarge|slow down|speed up|fix)\s+\S|\bmake\s+.+\b(?:larger|smaller|faster|slower|shorter|longer|brighter|darker|easier|harder)\b/i.test(request) ||
    /(?:放大|缩小|减少|降低|提高|增大|加快|减慢|缩短|延长|修复|去掉|移除|新增|添加|改成|改为|更换)(?=\S)|把.+(?:放大|缩小|调大|调小|调快|调慢)/u.test(request.replace(/\s+/g, ''));
}

function earliestPolishStage(request) {
  if (/\b(?:add|remove|replace|introduce|change)\s+(?:(?:a|an|the)\s+)?(?:new\s+)?(?:core\s+)?(?:mechanic|rule|player action)s?\b|(?:新增|添加|改写|替换|移除)(?:一个|一种|核心)?(?:机制|玩法|规则)/iu.test(request)) return 'concept';
  if (/\b(?:palette|art style|key art|visual style)\b|画风|配色|主视觉/iu.test(request)) return 'style';
  return 'slice';
}

function startPolish(root, request, lang, polishScope, polishFrom, creation, prepared) {
  const production = path.join(root, 'production');
  mkdirSync(production, { recursive: true });
  if (!lstatSync(production).isDirectory()) throw new UsageError('production must be a real directory');
  const lock = path.join(production, 'flow.json.lock');
  try { mkdirSync(lock); } catch (error) {
    if (error.code === 'EEXIST') throw new UsageError('another round is starting in this game');
    throw error;
  }
  try {
    const flow = read(root, FLOW_FILE);
    if (flow?.__error) throw new UsageError(`cannot read ${FLOW_FILE}: ${flow.__error}`);
    if (flow && flow.version !== 9) throw new UsageError('This flow version is no longer supported. Start a new v9 project.');
    const previousDelivery = flow && read(root, deliveryFile(flow.round));
    const sent = deliveryRecordShape(previousDelivery) && Number.isFinite(Date.parse(previousDelivery.deliveredAt));
    if (flow && !sent && inspectFlow(root, flow, false).current.id !== 'deliver') {
      if (flow.mode === 'polish' && flow.request === request) return;
      throw new UsageError('this game has a round in progress. Run npx --no-install ga next <dir> to continue it.');
    }
    const round = (flow?.round ?? (flow ? 1 : 0)) + 1;
    const previous = read(root, 'requirements.json');
    if (previous?.__error || (previous !== undefined && !Array.isArray(previous?.requirements))) {
      throw new UsageError('requirements.json must contain a requirements array before starting a polish round');
    }
    const previousIds = previous?.requirements?.map(r => r.id) ?? [];
    const specified = polishScope === 'specified';
    const req = { version: 1, requirements: [], ...previous, frozen: specified,
      userWords: [previous?.userWords, `[polish round ${round}]\n${request}`].filter(text).join('\n\n') };
    if (specified) {
      const nextId = req.requirements.reduce((max, r) => Math.max(max, Number(/^R(\d+)$/.exec(r?.id)?.[1]) || 0), 0) + 1;
      req.requirements.push({ id: `R${nextId}`, text: request, source: 'user', quote: request, check: { kind: 'play' } });
    }
    const startedAt = new Date().toISOString();
    const next = { ...flow, creationKit:stageKit(root,prepared), creationMode: creation, version: 9, originalRequest: flow?.originalRequest ?? (flow?.mode !== 'polish' ? flow?.request : undefined),
      ...((creation === 'native' || lightweight(flow)) && { previousIds }), request, lang, created: flow?.created ?? startedAt, mode: 'polish', round, polishScope, polishFrom, startedAt };
    const reqPath = path.join(root, 'requirements.json');
    const reqDraft = path.join(lock, 'requirements.json');
    const flowDraft = path.join(lock, 'flow.json');
    const original = previous === undefined ? undefined : readFileSync(reqPath);
    writeFileSync(reqDraft, json(req));
    writeFileSync(flowDraft, json(next));
    renameSync(reqDraft, reqPath);
    try { renameSync(flowDraft, path.join(root, FLOW_FILE)); }
    catch (error) {
      if (original === undefined) rmSync(reqPath);
      else {
        writeFileSync(reqDraft, original);
        renameSync(reqDraft, reqPath);
      }
      throw error;
    }
  } finally {
    rmSync(lock, { recursive: true, force: true });
  }
}

/** Start a project from one request. */
export function newProject(dir, request, { lang = /[㐀-鿿]/.test(request) ? 'zh-CN' : 'en', again = false, engine, mode, model, polishScope, polishFrom, recipe } = {}) {
  if (!dir || !text(request)) throw new UsageError('ga start <dir> "<the person\'s request, word for word>"');
  const root = path.resolve(dir);
  const prepared=buildForRequest(request,recipe,existsSync(path.join(root,'ga.json'))&&existsSync(path.join(root,'game'))?root:undefined);
  const prior = read(root, FLOW_FILE);
  const creation = creationMode({ mode, model, previous: prior ? prior.creationMode ?? 'guided' : undefined });
  if (existsSync(path.join(root, 'ga.json'))) {
    if (polishScope !== undefined && !['specified', 'clarify'].includes(polishScope)) {
      throw new UsageError('--polish-scope requires specified or clarify');
    }
    if (polishFrom !== undefined && !['concept', 'style', 'slice'].includes(polishFrom)) {
      throw new UsageError('--polish-from requires concept, style or slice');
    }
    const first = polishFrom ?? earliestPolishStage(request);
    const scope = polishScope ?? (namesChange(request) || first !== 'slice' ? 'specified' : 'clarify');
    startPolish(root, request, lang, scope, first, creation, prepared);
    return root;
  }
  if (polishScope !== undefined || polishFrom !== undefined) throw new UsageError('polish options need an existing game with ga.json');
  if ([FLOW_FILE, 'requirements.json', 'ga.json'].some(file => lstatSync(path.join(root, file), { throwIfNoEntry: false }))) {
    throw new UsageError(`${dir} already holds a project: run ga next ${dir}`);
  }
  const twin = again ? null : findProjects(process.cwd()).map((p) => [p, read(p, FLOW_FILE)])
    .find(([, flow]) => sameTopic(flow?.mode === 'polish' ? flow.originalRequest : flow?.request, request));
  if (twin) {
    const [folder, flow] = twin;
    const where = path.relative(process.cwd(), folder) || '.';
    throw new UsageError(`a game on this topic was already started in ${where} ("${flow.originalRequest ?? flow.request}"): run ga next ${where} to continue it (add --again to ga start only when the person asked for a second game)`);
  }
  const id = path.basename(root).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'game';
  for (const sub of ['design', 'production']) mkdirSync(path.join(root, sub), { recursive: true });
  const creationKit=stageKit(root,prepared);
  writeFileSync(path.join(root, 'ga.json'), json({ id, title: id, version: '0.1.0' }), { flag: 'wx' });
  writeFileSync(path.join(root, 'requirements.json'), json({ version: 1, frozen: false, userWords: request, requirements: [] }), { flag: 'wx' });
  writeFileSync(path.join(root, FLOW_FILE), json({ version: 9, engine, creationKit, creationMode: creation, request, lang, created: new Date().toISOString() }), { flag: 'wx' });
  return root;
}

export function isFlowProject(root) { return existsSync(path.join(root, FLOW_FILE)); }

/** Two requests ask for the same topic when every topic word of one appears in the other. */
export function sameTopic(a, b) {
  if (!text(a) || !text(b)) return false;
  if (a.trim() === b.trim()) return true;
  const share = (x, y) => { const m = topicMatch(x, y); return m.judged ? m.matched.length / m.terms.length : 0; };
  return Math.max(share(a, b), share(b, a)) === 1;
}

/** Flow projects in the folders above, the folder itself and three levels below it. */
export function findProjects(dir) {
  const found = new Set();
  for (let up = path.resolve(dir), i = 0; i < 4; i += 1) {
    if (isFlowProject(up)) found.add(up);
    const parent = path.dirname(up);
    if (parent === up) break;
    up = parent;
  }
  const walk = (folder, depth) => {
    let entries = [];
    try { entries = readdirSync(folder, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (!e.isDirectory() || e.name.startsWith('.') || e.name === 'node_modules') continue;
      const sub = path.join(folder, e.name);
      if (isFlowProject(sub)) found.add(sub);
      else if (depth > 1) walk(sub, depth - 1);
    }
  };
  walk(path.resolve(dir), 3);
  return [...found];
}

/** The first stage whose files do not pass yet, with every stage's status. */
export function flowStatus(dir, { record = true } = {}) {
  let root = path.resolve(dir);
  // Typing the project's own name from inside it still finds it.
  if (!isFlowProject(root) && isFlowProject(process.cwd()) && path.basename(process.cwd()) === path.basename(root)) root = process.cwd();
  if (!isFlowProject(root)) {
    const nearby = findProjects(process.cwd()).map((p) => path.relative(process.cwd(), p) || '.');
    throw new UsageError(`${dir} was not started with ga start${nearby.length ? `; projects here: ${nearby.join(', ')} (run ga next <one of them>)` : ': run ga start <dir> "<request>"'}`);
  }
  const flow = read(root, FLOW_FILE);
  if (!text(flow?.request)) throw new UsageError(`cannot read a request from ${FLOW_FILE}`);
  const status = inspectFlow(root, flow, true);
  status.creationMode = creationMode({ previous: flow.creationMode ?? 'guided' });
  if (lightweight(flow)) status.stage = creationStage(status.current.id);
  // A revision note remains useful after an edit, even though approval evidence
  // belongs to the earlier build. Keep the original version and round with it.
  if (!status.delivery) {
    const round = flow.mode === 'polish' ? flow.round : undefined;
    const revisions = ['target', 'greybox'].map(stage => lastDecision(root, stage, round))
      .filter(d => d?.verdict === 'revise' && d.round === round && text(d.note));
    if (revisions.length) status.revisions = revisions;
  }
  if (record) status.timeline = recordStageBoundary(root, flow, status);
  return status;
}

/** Read observed stage intervals without changing the flow or verification identity. */
export function flowTiming(dir, { now = Date.now() } = {}) {
  const root = path.resolve(dir);
  const flow = read(root, FLOW_FILE);
  if (!text(flow?.request)) throw new UsageError(`${dir} was not started with ga start`);
  if (flow.version !== 9) throw new UsageError('This flow version is no longer supported. Start a new v9 project.');
  const timeline = flow.timeline ?? [];
  if (!Array.isArray(timeline)) throw new UsageError('flow timeline must be a JSON array');
  const order = ['ask', 'concept', 'pick', 'art', 'template', 'style', 'create', 'slice', 'verify', 'deliver', 'delivered'];
  const visits = [];
  for (const row of timeline) {
    if (!order.includes(row?.stage) || !Number.isFinite(Date.parse(row.at))) continue;
    const round = row.round ?? 1;
    const prior = visits.at(-1);
    if (prior?.stage === row.stage && prior.round === round) continue;
    if (prior) {
      prior.leftAt = row.at;
      if (prior.round === round && order.indexOf(row.stage) > order.indexOf(prior.stage)) prior.passedAt = row.at;
    }
    visits.push({ round, stage: row.stage, enteredAt: row.at });
  }
  for (const visit of visits) visit.elapsedMs = visit.stage === 'delivered' ? 0
    : Math.max(0, (visit.leftAt ? Date.parse(visit.leftAt) : now) - Date.parse(visit.enteredAt));
  return { version: 1, clock: 'wall', observedAt: new Date(now).toISOString(), visits };
}

function recordStageBoundary(root, flow, status) {
  const stage = status.delivery ? 'delivered' : status.current.id;
  const first = status.stages.find((item) => item.id === stage)?.problems[0];
  const reason = status.delivery ? 'delivery recorded' : first ?? 'waiting for the delivery receipt';
  const timelineOf = current => Array.isArray(current.timeline) ? current.timeline : [];
  const timeline = timelineOf(flow);
  const round = flow.round ?? 1;
  const isCurrent = (row) => row?.stage === stage && row.round === round && row.reason === reason;
  if (Array.isArray(flow.timeline) && isCurrent(timeline.at(-1))) return timeline;
  const lock = path.join(root, 'production/flow.json.lock');
  try { mkdirSync(lock); }
  catch (error) {
    if (error.code === 'EEXIST') return timeline;
    throw error;
  }
  try {
    const latest = read(root, FLOW_FILE);
    if (!latest || latest.request !== flow.request || latest.round !== flow.round) return timeline;
    const entries = timelineOf(latest);
    const now = Date.now();
    const last = entries.at(-1);
    const from = Date.parse((last?.round === round && last.at) || latest.startedAt || latest.created);
    const entry = { round, stage, reason, at: new Date(now).toISOString(),
      ...(Number.isFinite(from) && { elapsedMs: Math.max(0, now - from) }) };
    const next = isCurrent(last) ? entries : [...entries, entry];
    const draft = path.join(lock, 'flow.json');
    writeFileSync(draft, json({ ...latest, timeline: next }));
    renameSync(draft, path.join(root, FLOW_FILE));
    return next;
  } finally { rmSync(lock, { recursive: true, force: true }); }
}

function basicQualitySteps(lang) {
  return lang === 'zh-CN' ? [
    '实现需求中的真实操作、规则与可见后果；检查当前画面、核心循环和重试，保留来源与素材许可。',
    '判断类玩法试一次固定位置盲选，再从相同起点改变一个关键选择，对比画面和结果。复用场景时，对照原作检查操作中能否看清反馈。先写完 RUN.md 再验证。',
    '运行 `ga verify <dir> --profile portfolio --level basic`，修复安全、启动、输入、核心玩法和重开失败。基础质量通过即可交付，无需用户本人试玩或补写批准。',
    '保留报告中的未验证说明。训练、领域保真与独立评审只有实际通过才标注；双 loop 实验另需原作对照和组件运行证据。',
  ] : [
    'Implement the requested actions, rules and visible consequences. Inspect the live scene, core loop and Retry; retain source and asset licences.',
    'For judgement games, try picking by position alone. From the same start, change one key choice and compare visible results. Compare reused scenes with the original during play for obscured feedback. Finish RUN.md before verification.',
    'Run `ga verify <dir> --profile portfolio --level basic` and fix safety, launch, input, core-loop and restart failures. Passing basic quality permits delivery without a personal owner play session or an approval record.',
    'Keep the report’s unverified disclosures. Training, rule fidelity and independent review earn labels only from actual checks. Dual-loop experiments also need source comparisons and component execution evidence.',
  ];
}

function inspectFlow(root, flow, requireDisclosure) {
  const polish = flow.mode === 'polish';
  if (flow.version !== 9) throw new UsageError('This flow version is no longer supported. Start a new v9 project.');
  let plan = lightweight(flow) || flow.creationMode === 'native'
    ? nativeStages(flow, Object.fromEntries(STAGES.map(stage => [stage.id, stage])))
    : polish ? polishStages(root, flow) : STAGES;
  plan = plan.map((stage) => ['slice', 'verify'].includes(stage.id) ? { ...stage,
    ...(stage.id === 'slice' && { title: polish ? 'Polish and verify the playable build' : 'Build and verify the first playable' }), steps: basicQualitySteps(flow.lang) }
    : stage.id === 'style' ? { ...stage, title: 'Inspect the art and first action', steps: [flow.lang === 'zh-CN'
      ? '检查实际画面与首次操作；保留所用素材的许可。个人画风审阅可选，不需要生成 owner 批准。'
      : 'Inspect the live scene and first action; retain asset licences. A personal style review is optional and needs no invented owner approval.'] }
    : stage);
  const report = requireDisclosure && read(root, 'qa/verification.json');
  const recorded = requireDisclosure && read(root, deliveryFile(flow.round));
  const historical = deliveryRecordShape(recorded) && Number.isFinite(Date.parse(recorded.deliveredAt)) ? recorded : undefined;
  const priorRound = requireDisclosure && polish && read(root, deliveryFile(flow.round - 1));
  const priorDelivery = deliveryRecordShape(priorRound) && Number.isFinite(Date.parse(priorRound.deliveredAt)) ? priorRound : undefined;
  try {
    if (historical?.preview && historical.verificationDigest === verificationDigest(root) &&
        historical.preview.runtimeDigest === checkpointRuntimeDigest(read(root, 'ga.json')) &&
        (!historical.artifact || sha256(readFileSync(path.join(root, historical.artifact))) === historical.artifactSha256)) {
      return { root, flowVersion: flow.version, request: flow.request, lang: flow.lang, current: { id: 'delivered' },
        stages: plan.map(({ id, title }) => ({ id, title, status: 'done', problems: [] })),
        delivery: historical, handover: historical.handover, notVerified: historical.notVerified,
        ...(polish && { mode: 'polish', round: flow.round }) };
    }
  } catch { /* A removed or changed revision is historical. */ }
  const stages = [];
  let current = null;
  let notVerified;
  let deliveryIdentity;
  let classroom;
  let handover;
  for (const stage of plan) {
    const problems = current ? null : stage.id === 'deliver' && classroom ? [] : stage.check(root, flow, { includeClassroom: false });
    if (!current && stage.id === 'verify' && !problems.length) {
      try { classroom = classroomDelivery(root, flow); }
      catch (error) { problems.push(classroomRepair(root, flow, error)); }
    }
    if (!current && stage.id === 'verify' && !problems.length && requireDisclosure) {
      if (report?.scope === 'full' && hasDisclosure(report)) {
        notVerified = report.notVerified;
        handover = handoverReview(root, flow, report);
        if (['reviewed', 'verified'].includes(handover.state)) {
          deliveryIdentity = { buildDigest: report.buildDigest, disclosureDigest: disclosureDigest(report),
            ...(classroom?.artifact && { artifact: classroom.artifact, artifactSha256: classroom.sha256 }),
            ...(classroom?.link && { link: classroom.link }) };
        } else problems.push(...handover.problems);
      }
      else problems.push('the full report needs the Not verified block for hand-over. Run npx --no-install ga verify <dir> again.');
    }
    const done = !current && problems.length === 0 && stage.id !== 'deliver';
    stages.push({ id: stage.id, title: stage.title, status: done ? 'done' : current ? 'waiting' : 'current', problems: problems ?? [] });
    if (!done && !current) {
      current = stage;
      if (stage.id === 'ask' && !polish && text(read(root, 'design/kickoff.json')?.question)) {
        current = { ...stage, waitingForKickoff: true, steps: [
          'Use the kickoff message already recorded. If the person has replied, finish the frozen requirements and record their exact reply. Otherwise wait for that reply.',
          ...stage.steps.slice(-7),
        ] };
      }
    }
  }
  if (!current) current = plan.at(-1);
  if (requireDisclosure && !handover && ['slice', 'verify'].includes(current.id)) {
    try {
      const context = reportContext(root);
      const reports = [report, ...currentReports(root, context)].filter((candidate) =>
        candidate?.buildDigest === context.buildDigest && candidate.runtimeDigest === context.runtimeDigest &&
        !candidate.infrastructureError);
      if (reports.some((candidate) => candidate.suites?.launch?.status === 'PASS')) {
        const receipt = read(root, PLAY_EXPERIENCE_REPORT);
        const match = receipt && reports.find((candidate) =>
          candidate.suites?.experience?.details?.sessionId === receipt.sessionId);
        const review = handoverReview(root, flow, match);
        const problems = stages.find((stage) => stage.id === current.id).problems;
        handover = { ...review, state: 'preview', problems: [...new Set([...problems, ...review.problems])] };
      }
    } catch { /* A missing or invalid build cannot be previewed. */ }
  }
  if (handover?.state === 'preview') handover.command = 'npx --no-install ga next <dir> --preview';
  const picked = current.id === 'template' && read(root, 'design/concept-pick.json')?.concept;
  const cardKnowledge = picked && read(root, 'design/concept-scores.json')?.concepts?.find((row) => row.id === picked)?.card?.knowledge;
  const manifest = read(root, 'ga.json');
  const adoption = ['template', 'style', 'slice'].includes(current.id) &&
    inheritedEnvironment(root, manifest, read(root, 'production/adoption.json'));
  const pickDraft = current.id === 'pick' &&
    stages.some(stage => stage.id === 'concept' && stage.status === 'done') && conceptPickDraft(root, flow, manifest);
  return { root, flowVersion: flow.version, request: flow.request, lang: flow.lang, stages, current, notVerified, deliveryIdentity, agentSupport: agentSupport(manifest),
    ...(pickDraft && { pickDraft }),
    ...(cardKnowledge && { knowledgeFit: { shape: cardKnowledge.shape, normal: cardKnowledge.normal,
      contrast: cardKnowledge.contrast, consequence: cardKnowledge.consequence, fit: cardKnowledge.fit } }),
    ...(handover && { handover }),
    ...(adoption && { inheritedEnvironment: adoption }),
    ...(classroomMode(root) && { classroomMode: classroomMode(root) }),
    ...(classroom && { classroom }),
    ...((historical || priorDelivery) && { historicalDelivery: historical ?? priorDelivery }),
    ...(polish && { mode: 'polish', round: flow.round }) };
}

/** Refuse to add a template to a flow project before its design, kickoff and art route pass. */
export function templateGate(root, { content = false } = {}) {
  if (!isFlowProject(root)) return;
  const flow = read(root, FLOW_FILE);
  if (flow?.mode === 'polish') throw new UsageError('a polish round uses the existing game. Continue with npx --no-install ga next <dir>.');
  if (lightweight(flow) || flow?.creationMode === 'native') {
    const requirements = read(root, 'requirements.json');
    const problems = lintRequirements(requirements ?? {});
    if (requirements?.frozen !== true || !requirements.userWords?.includes(flow.request) ||
        !requirements.requirements?.some(row => row.source === 'user' && (flow.request.includes(row.quote) || row.assumed === true))) {
      problems.push('freeze requirements.json with the original request before adopting a starting point');
    }
    if (problems.length) throw new UsageError(problems.join('; '));
    if (!content) return;
  }
  for (const [id, check] of [['ask', kickoffProblems], ['concept', conceptProblems], ['pick', pickProblems], ['art', artProblems]]) {
    const problems = check(root);
    if (problems.length) throw new UsageError(`the ${id} step is not done (${problems[0]}): run ga next ${path.relative(process.cwd(), root) || '.'}`);
  }
  return adoptionSelection(root, flow);
}

/** Record the already-sent file or link against the current full report. No owner answer is implied. */
export async function recordDelivery(dir, relative) {
  const status = flowStatus(dir);
  const { root, round, classroom } = status;
  if (status.delivery) {
    let duplicate;
    try { duplicate = JSON.parse(readProjectJsonBytes(root, relative, '--delivered')); }
    catch (error) { throw new UsageError(error.message); }
    const { delivery } = status;
    if (['link', 'artifact', 'route', 'buildDigest', 'disclosureDigest'].every((field) => delivery[field] === duplicate[field])) return status;
    throw new UsageError('this round already has a delivery receipt');
  }
  if (status.current.id !== 'deliver' || !status.notVerified) {
    const problem = status.stages.find((stage) => stage.id === status.current.id)?.problems[0];
    throw new UsageError(`finish current flow checks before recording delivery${problem ? `: ${problem}` : ''}`);
  }
  const report = read(root, 'qa/verification.json');
  let receipt;
  try { receipt = JSON.parse(readProjectJsonBytes(root, relative, '--delivered')); }
  catch (error) { throw new UsageError(error.message); }
  if (!validDelivery(receipt, report, classroom)) {
    const detail = classroom ? `the current ${classroom.mode} from ga next <dir> --json` : 'a verified HTTP(S) link';
    throw new UsageError(`delivery receipt needs version 1, ${detail}, route, verifiedAt, buildDigest ${report.buildDigest} and disclosureDigest ${disclosureDigest(report)}`);
  }
  const { version, buildDigest, disclosureDigest: disclosure, link, route, verifiedAt, artifact, artifactSha256 } = receipt;
  let preview;
  if (link) {
    preview = await verifyDeliveryLink(root, receipt);
    if (verificationDigest(root) !== report.digest) throw new UsageError('verification inputs changed during the delivery link check');
  }
  if (artifact) preview = { artifact, scope: artifact, buildDigest,
    runtimeDigest: checkpointRuntimeDigest(read(root, 'ga.json')), verifiedAt: new Date().toISOString() };
  const publish = () => {
    const flow = read(root, FLOW_FILE);
    if ((flow.round ?? 1) !== (round ?? 1) || (classroom && json(classroomDelivery(root, flow)) !== json(classroom)) ||
        verificationDigest(root) !== report.digest || json(read(root, 'qa/verification.json')) !== json(report)) {
      throw new UsageError('the handover changed during the delivery check: run ga next <dir> again');
    }
    const file = path.join(root, deliveryFile(round));
    for (const directory of [path.join(root, 'qa'), path.dirname(file)]) {
      if (!existsSync(directory)) mkdirSync(directory);
      if (!lstatSync(directory).isDirectory()) throw new UsageError('delivery receipt needs real qa/sessions directories');
    }
    const stage = mkdtempSync(path.join(path.dirname(file), '.flow-delivery-'));
    try {
      const pending = path.join(stage, 'receipt.json');
      writeFileSync(pending, json({ version, buildDigest, disclosureDigest: disclosure, link, route,
        ...(preview && { preview }),
        verificationDigest: report.digest, verificationReportSha256: sha256(readFileSync(path.join(root, 'qa/verification.json'))),
        notVerified: report.notVerified, handover: status.handover,
        ...(classroom && { classroom, ...(artifact && { artifact, artifactSha256 }) }),
        verifiedAt: isFlowProject(root) ? new Date().toISOString() : verifiedAt, deliveredAt: new Date().toISOString() }));
      try { linkSync(pending, file); recordHandover(root,buildDigest,round); } catch (error) {
        if (error.code === 'EEXIST') throw new UsageError('this round already has a delivery receipt');
        throw error;
      }
    } finally { rmSync(stage, { recursive: true, force: true }); }
  };
  withFlowLock(root, publish);
  return flowStatus(dir);
}

const chineseTitles = {
  ask: '一次确认所有需求', concept: '设计玩法方案', pick: '请玩家选择方案', art: '确定美术指南和素材来源',
  template: '导入适合玩法的模板', style: '制作美术并确认画风', slice: '制作首个可玩版本并试玩',
  verify: '验证当前版本', deliver: '交付可玩版本',
};
const chineseGuidance = {
  ask: [
    '检查宿主绘图工具和 `ga art tier <dir>`。如需用另一台设备试玩，先确认宿主能否提供私有预览。本机 127.0.0.1 链接只能在本机打开。',
    '只发一条需求消息。一次确认玩家操作或观察的对象、要做的判断、是否需要评估学习效果，以及玩家和设备、单局时长、画风、必需或禁用项及声音限制。在设备问题中一并给出自己试玩、给全班离线发文件、给学生发可访问链接三个选项，同时确认设备、校内外网络和最低浏览器版本。「你定」采用推荐。默认检查要求胜局操作次数的中位数至少为 20。',
    '把原话及选项含义写入 requirements.json，把问题和原回复写入 design/kickoff.json。冻结需求，并在 assumed 中记录代选项。',
    '一条消息内按 optionMap 顺序逐项列选项，字母单独写，例如「A) 只保证规则真实（推荐）」「B) 评估学习效果」。学习测评要单独给选项，不要借用题材选项的字母。按原文记录实际问答。',
    '记录 chosen.domainObject、focus 和 learningEvidence（rules-only 或 assess-learning）。只有明确要评估学习时才填写 requirements.json.learningClaim。记录 primaryDevice、deliveryMode 和 deliveryTarget（devices、network、browserFloor），未知时填 unknown。optionMap 的顺序为 domainObject、focus、learningEvidence、audience、primaryDevice、deliveryMode、length、look。逐项保存 field、label、value、展示原文 rendered 和唯一推荐 recommended。',
  ],
  concept: [
    `阅读 ${ref('ga-game-design/references/activity-first.md')}、${ref('ga-game-design/references/hooks.md')} 和 ${ref('ga-game-design/references/mda.md')}，沿用 design/kickoff.json 中的已定目标。`,
    '先查领域里的真实活动和摩擦。写至少三个不同的方案，并请独立评审对照一个只有照提示点按钮的反例。',
    '在 design/concept.md 和 design/concept-scores.json 写下方案、八项评分、评审者和当前 conceptDigest。引文逐项对应，各不相同，每条至少 8 个中文阅读单位或 12 个字符。至少两个方案通过。',
    '每张 card 写 role、decision、firstScreenshot、best10s，以及 opening 的 device、object、cue 和 choice。',
    '每个通过方案的 choiceRationale.options 写两组 {move, consequence}。两种行动、各自可见的后果和 payoff 逐项引用 design/concept.md 原文。在 why 解释玩家为何会分别选这两条路线。',
    `每张入选卡在 knowledge 写明规则主张、可定位的来源段落、常规与边界或误解对照、游戏内可见后果、规则形状及两例为何适用于题目。按 ${ref('ga-domain/workflow.md')} 记录 passage 和 sourceReview。请独立评审亲自读原文，判断原文是否支持该有边界的主张。`,
  ],
  pick: ['只发一条消息，给两个或三个通过的方案，标记推荐。每张卡展示两条规则对照及可见后果，私有原文只留在设计记录。「你定」采用推荐。在 design/concept-pick.json 记录问题、回复原话、所选方案 ID 和 cardDigest。optionMap 逐张记录 label、concept、rendered 和 cardDigest。摘要取 JSON.stringify({ id, title, card }, null, 2) 加换行后的 SHA-256。',
    '在本地音频简报中写下所选玩法的代表性声音、核心动作、玩家能看见的压力信号和结果，并写明关闭声音后如何读懂这些信息。在 ga.json 设置所选方案的英文标题，中文标题在导入时用 --title-zh。'],
  art: artSteps(true),
  template: [`按所选玩法查 ${ref('../templates/README.md')}，选择模板或引擎。模板支持第 1 版内容绑定时，按已安装的关卡结构编写 \`design/subject.json\`，选择兼容的素材包并安装 \`ga doctor\` 指出的浏览器。`,
    '用下方的规则形状和对照例核对模板插槽或引擎规则，换题填充时保留已复核的两例。',
    '按课上实际设备、网络和最低浏览器版本选择引擎和素材。离线文件所需的运行资源要随文件交付。',
    '运行 `ga init <dir> --adopt --id <id> --title "<游戏名>" --template <模板> --pack <素材包> --content design/subject.json`，id 和标题沿用 ga.json。仍使用示例内容的模板可省略 --content；没有合适模板时用 --engine <引擎>。',
    '纯代码 3D 选 --engine 3d，复用 game/three。原创道具可用 ga assets blender <dir> <recipe> --author <name>。可信的 Godot 或 Unity 项目先用 ga build <dir> 导出再验收。',
    '核对模板是否在玩家看到核心动作、压力和结果时公开相应事件。缺失的事件在首个可玩版本中补上。'],
  deliver: ['运行 `npx --no-install ga serve <dir> --json`，交付对方设备能打开的链接。若 access 为 this-device，说明其他设备暂时无法预览。说明玩法、代选项及美术来源，附上证据摘要并逐字附上报告末尾的验证缺口。',
    '发送后，用 `ga next <dir> --json` 中的 deliveryIdentity 写第 1 版回执，加上 link、route 和 verifiedAt，再运行 `ga next <dir> --delivered qa/sessions/delivery-input.json`。',
    '只问一次方向是否合适，以及最想先改什么。如果有修改意见，用 `npx --no-install ga start <dir> "<回复原话>"` 开启新一轮。'],
};

// Catalog paths are inspection hints, not a claim that a rule is isolated.
function reuseHint(row, chinese) {
  if (row.kind === 'component') {
    if (!safeRelative(row.entry)) return '';
    const api = typeof row.api === 'string' ? row.api.split(';')[0].trim() : '';
    return [chinese ? '安装后入口' : 'Entry after installation',
      `game/reuse/${row.id}/${path.posix.basename(row.entry)}`, api.length <= 120 ? api : ''].filter(Boolean).join(' ');
  }
  const files = role => (Array.isArray(row.fileMap?.[role]) ? row.fileMap[role] : [])
    .map(file => file?.path).filter(name => safeRelative(name) && name.startsWith('game/') &&
      !/^game\/(vendor|reuse)\//.test(name));
  const rules = files('rules');
  const main = files('code').find(name => /\/main\.m?js$/.test(name));
  const hints = [rules.find(name => /\/rules\.m?js$/.test(name)) ?? rules[0], files('scene')[0], main].filter(Boolean);
  return hints.length ? [chinese ? '可先查看' : 'Inspect first', ...hints].join(' ') : '';
}

// Keep the whole shortlist visible before the author commits to a source.
// Detailed file maps, lineage and observations remain available via next --all.
export function reuseShortlist(rows, chinese) {
  return rows.map(row => {
    const { kind, id, score, matched, mechanicMatches, viaStarter, evidenceTieBreak, runtimeFeedback } = row;
    const source = kind === 'starter' ? row.source : row;
    const { version, author, license, buildDigest } = source;
    return { kind, id, label: row.label, description: row.description, hint: reuseHint(row, chinese),
      ...(kind === 'starter'
        ? { labels: row.labels, source: { id: source.id, version, author, license, buildDigest } }
        : { game: row.game, componentKind: row.componentKind, entry: row.entry, api: row.api, revision: row.revision, version, author, license }),
      score, matched, mechanicMatches, viaStarter, evidenceTieBreak, runtimeFeedback };
  });
}

// Keep the verification stage and its problems intact for delivery. The
// default local action is just a scoped preview until a report exists.
export function localPlaySteps(status) {
  if (!['slice', 'verify'].includes(status.current.id) || status.classroomMode ||
      status.current.awaitingPlay || status.handover || status.mode === 'polish' ||
      existsSync(path.join(status.root, 'qa/verification.json'))) return;
  const { lang } = status;
  return lang === 'zh-CN' ? [
    '运行 ga serve <dir> --json，保持会话运行，立即分享本地试玩链接并注明未验收。已有当前版本链接就直接使用。修改后重启预览。',
    '本地试玩默认不跑验收。继续完成用户要求的内容。需要验收或正式交付时用 ga next <dir> --all 查看完整步骤。',
  ] : [
    'Run ga serve <dir> --json in a live session and share the unverified local link immediately. Reuse a running preview of this build. Restart after edits.',
    'Skip verification for local play by default. Finish the requested content. For requested checks or formal delivery use ga next <dir> --all.',
  ];
}

export function formatNext(status, typed, { all = false } = {}) {
  const { stages, current, request } = status;
  // Commands name the folder as seen from where they will run, even when the person typed its name from inside it.
  const relative = status.root ? (path.relative(process.cwd(), status.root) || '.') : typed;
  const dir = /^[\w./-]+$/.test(relative) ? relative : `'${relative.replaceAll("'", "'\\''")}'`;
  const chinese = status.lang === 'zh-CN';
  const polish = status.mode === 'polish';
  const native = status.creationMode === 'native' || Boolean(status.stage);
  const local = !all && localPlaySteps(status);
  const title = (stage) => local && stage.id === current.id ? (chinese ? "本地试玩（未验收）" : "Local play (unverified)") : !chinese ? stage.title : stage.id === 'slice' ? '制作并验证可玩版本' : stage.id === 'style' ? '检查画面与首次操作' : polish && stage.id === 'ask' ? '确认本轮修改' : stage.id === 'create' ? '自主创作可玩版本' : chineseTitles[stage.id];
  const lines = [status.creationMode === 'native' ? 'Native · modes/native/creation.md' : 'Guided · modes/guided/creation.md', ...(polish ? [chinese ? `第 ${status.round} 轮打磨` : `Polish round ${status.round}`] : []), `${chinese ? '需求' : 'Request'}: ${request}`, ''];
  lines.push(...creationLines(status,all).map(line=>line.replaceAll('<dir>',()=>dir)));
  for (const revision of status.revisions ?? []) {
    lines.push(chinese ? '玩家修改意见' : 'Requested changes', revision.note);
    const paths = Array.isArray(revision.shots) ? revision.shots.map(shot => shot?.path).filter(text) : [];
    if (paths.length) lines.push(chinese ? '修改前查看反馈截图' : 'Open each feedback screenshot before fixing', ...paths);
  }
  function packageReminder() {
    if (status.packagePreflight) {
      const { problems, fix } = status.packagePreflight;
      lines.push('', chinese ? '基础验证前需修复的包问题' : 'Package issues to fix before basic verification',
        ...problems.slice(0, 6).map(problem => '  ' + problem));
      if (problems.length > 6) lines.push(chinese ? `其余问题见 ga next ${dir} --json` : `See ga next ${dir} --json for the remaining issues.`);
      lines.push('  ' + fix);
    }
  }
  if(!all && !polish && (status.loop?.installed?.calculation || status.loop?.installed?.spatial) && !status.delivery &&
     !status.historicalDelivery && (!status.budget || status.budget.phase==='explore')){
    if(status.loop.installed.spatial){
      lines.push(chinese?'先做自己的核心动作，试两种手法，看结果是否值得再试。玩法、镜头和实现都可推翻。':'Design the interaction, play it two ways and judge whether it invites another attempt. Everything is replaceable.',
        `npx --no-install ga next ${dir} --try '{"a":[{"click":"#arena","stroke":[[0.35,0.6]]},800],"b":["#arena",800]}'`);
    } else lines.push(chinese?'先动手做一个想玩的动作，改 game/index.html 或 game/rules.mjs，随时试。':'Build an interaction in game/index.html or game/rules.mjs. Try it now.',
      `npx --no-install ga next ${dir} --try '["#selector",400]'`,`npx --no-install ga next ${dir} --all`);
    packageReminder();
    return lines.join('\n');
  }
  if(!all && !polish && status.loop?.turn.phase==='design' && !status.discovery && !status.reusePlayback && !status.learning && !status.selfPlay && !status.loop.installed &&
      !status.loop.evidence.build && !status.historicalDelivery && !status.delivery &&
      !status.reuse?.candidates?.length && !status.lessons?.length && !status.packagePreflight &&
      status.current.id==='create') {
    lines[0]=status.creationMode==='native'?'Native':'Guided';
    lines.push(chinese?'你决定玩法、实现与搜索方式。保留原话中的具体操作和反馈。可直接写 game/index.html。':
      'Design the game yourself. Preserve the requested interactions and feedback. You can write game/index.html directly.',
      chinese ? `目标 3–5 分钟内可玩。用 ga serve ${dir} --json 试玩一次真实操作后分享临时链接，注明未验收。`
        : `Aim for local play in 3–5 minutes. Try one real input with ga serve ${dir} --json and share the unverified preview.`,
      'node_modules/game-anything/modes/'+status.creationMode+'/creation.md',
      ...Object.entries(status.loop.tools ?? {}).filter(([name])=>name!=="verify" && name!=="runtime").map(([name,item])=>
        (name==='gameHub'?'GameHub':name)+' · '+item.replaceAll('<dir>',()=>dir)));
    return lines.join('\n');
  }
  const compact = !all && current.id === 'slice';
  if (!compact) stages.forEach((s, i) => lines.push(`${s.status === 'done' ? '✓' : s.status === 'current' ? '→' : '·'} ${i + 1}. ${title(s)}`));
  if (status.delivery) return [...lines, '', `${chinese ? '已交付' : 'Delivered'} ${status.delivery.link ?? path.join(status.root, status.delivery.artifact)}`,
    ...handoverLines(status.handover, chinese, dir)].join('\n');
  if (status.historicalDelivery) lines.push('', `${chinese ? '历史交付' : 'Previous delivery'} ${status.historicalDelivery.link ?? path.join(status.root, status.historicalDelivery.artifact)}`);
  lines.push('');
  const index = stages.findIndex((s) => s.id === current.id);
  lines.push(`${chinese ? '步骤' : 'Step'} ${index + 1}/${stages.length}: ${title(current)}`);
  if (current.id === 'concept') lines.push(chinese
    ? '评审前，用玩家的语言简短写好卡片正文、开场选择、两组对照和可见后果。这些文字将原样进入选题消息。'
    : 'Before review, write concise public cards in the player’s language. The opening choice, both examples and visible consequence will appear verbatim in the question.');
  if (status.pickDraft) lines.push(chinese
    ? `运行 ga next ${dir} --json 读取 pickDraft。确认语言合适且不含私有原文后，原样发送 question，保留 optionMap。收到真实回复后再填 answer，并从所选行复制 concept 和 cardDigest 到顶层。`
    : `Read pickDraft from ga next ${dir} --json. Check language and privacy, send question verbatim, keep optionMap, then record the actual answer and copy concept and cardDigest from the chosen row to the top level.`);
  if (['template', 'create'].includes(current.id) && status.reuse &&
      (all || !status.loop?.supply?.games?.length || status.reuse.candidates.length || status.discovery?.candidates?.length)) {
    lines.push('', chinese ? '可复用的整款与组件' : 'Whole-game starting points and components');
    for (const row of status.reuse.candidates) {
      const label = row.kind === 'starter' && Array.isArray(row.labels?.localized)
        ? [...row.labels.localized, row.labels.mechanic, row.labels.engine, row.labels.dimension].filter(Boolean).join(' · ') : '';
      lines.push(`  ${row.kind === 'starter' ? (chinese ? '整款' : 'Starting point') : (chinese ? '组件' : 'Component')} ${row.id}: ${row.kind === 'component' && row.componentKind ? `[${row.componentKind}] ` : ''}${label || row.label}`);
      const hint = reuseHint(row, chinese);
      if (hint) lines.push('    ' + hint);
      if (row.mechanicMatches?.length) lines.push(chinese
        ? `    同分时匹配所选玩法关键词 ${row.mechanicMatches.join('、')}`
        : `    Selected mechanic terms used for ties: ${row.mechanicMatches.join(', ')}`);
      if (row.viaStarter) lines.push(chinese
        ? `    整款 ${row.viaStarter.id} 在操作期间调用了该组件${row.viaStarter.inherited ? "（随整作继承）" : ""}。`
        : `    Called by ${row.viaStarter.id} during observed input.${row.viaStarter.inherited ? ' Inherited component.' : ''}`);
      const feedback = row.runtimeFeedback;
      if (feedback?.repeatedChoices) lines.push(chinese
        ? '    衍生作有通过路线在至少三组选项中重复相同按钮序号。请复查盲选能否通关，尚不能归因于此来源。'
        : '    A passing derivative route repeated button positions across at least three option sets. Test blind choices before attributing this to the source.');
      if (feedback?.distinctBuilds) lines.push(chinese
        ? `    同版本运行记录：${feedback.passingBuilds} 成功 / ${feedback.failingBuilds} 失败；同分参考 ${row.evidenceTieBreak}，有效贡献仍待对照。`
        : `    Same-revision observations: ${feedback.passingBuilds} passing / ${feedback.failingBuilds} failing; tie-break ${row.evidenceTieBreak}. Useful contribution still needs comparison.`);
    }
    if (!status.reuse.candidates.length && !status.discovery?.candidates.length) lines.push(chinese ? '当前没有词面匹配；可查看完整目录，也可不采用。' : 'No keyword match; inspect the full catalog or choose none.');
    if (status.reuse.unavailable) lines.push(`${chinese ? '目录暂不可用' : 'Catalog unavailable'}: ${status.reuse.unavailable}`);
    if (status.reuse.componentCount > 0 && !status.reuse.candidates.some(row => row.kind === 'component')) {
      lines.push(chinese ? '没有直接匹配的组件。想好玩家操作后，可按机制再搜一次，或从零实现。'
        : 'No direct component match. Search by the player action once designed, or build from scratch.');
      lines.push(`  npx --no-install ga reuse ${dir} --query "${chinese ? '操作或机制关键词' : 'action or mechanic'}"`);
    }
    lines.push(`  npx --no-install ga reuse ${dir} --list`);
    lines.push(chinese ? '由需求决定玩法：可保留整款的场景和交互基础，拆换机制并加入其他作品的组件。对照原作说明新的玩家决策、规则与可见后果；只改文案、美术或参数不算完成。'
      : 'Choose mechanics from the request. Keep a source scene and interaction foundation where useful, replace rules and add components from other works. Compare the new player decisions, rules and visible consequences with the source; changing copy, art or parameters alone is insufficient.');
  }
  if (status.listingPreview) lines.push('', listingMessage(status.listingPreview, chinese));
  packageReminder();
  if (status.reusePlayback) {
    const { entries, pending, called, unobserved, invalid, damaged, unavailable, result, route, failures = [] } = status.reusePlayback;
    lines.push('', chinese ? '玩家操作记录（可选）' : 'Input evidence (optional)');
    if (unavailable) lines.push(unavailable);
    if (entries) {
      lines.push(chinese ? '已安装，尚无操作路线。让玩家操作触发所需组件，并用 play.steps 写出可见后果。'
        : 'Installed, no input route yet. Connect the chosen components to player actions and record visible outcomes in play.steps.');
      for (const entry of entries) lines.push('  ' + entry);
    }
    if (damaged) lines.push((chinese ? '请恢复已审版本 ' : 'Restore reviewed versions of ') + damaged.join(', '));
    if (pending) lines.push((chinese ? '当前版本待验证 ' : 'Unverified on this build: ') + pending.join(', '));
    if (result) lines.push((chinese ? '实测路线 ' : 'Observed route ') + result);
    for (const failed of failures.slice(0, all ? failures.length : 3)) {
      const message = String(failed.failure || failed.id).replace(/[\x00-\x1f\x7f]/gu, ' ');
      lines.push('  ✗ ' + message);
    }
    if (!all && failures.length > 3) lines.push('  npx --no-install ga next ' + dir + ' --all');
    if (called?.length) lines.push((chinese ? '操作期间已调用 ' : 'Called during input: ') + called.join(', '));
    if (unobserved?.length) lines.push((chinese ? '这条路线未观察到调用，请检查接线和操作覆盖范围 ' :
      'No calls seen on this route. Check integration and route coverage for ') + unobserved.join(', '));
    for (const { id, reason, entry } of status.reusePlayback.idle ?? []) {
      const hint = {
        'no-script': chinese ? '未见脚本加载，检查入口导入路径和触发加载的分支。' : 'No script seen. Check the import path and the branch that loads it.',
        'initialization-only': chinese ? '只在初始化时调用，检查玩家操作是否触发组件。' : 'Called only at initialization. Check whether player input triggers this component.',
        loaded: chinese ? '已加载，检查事件处理函数和路线是否到达组件调用处。' : 'Loaded. Check the event handler and whether the route reaches the call.',
        unverified: chinese ? '无法确认加载状态，先检查路线与脚本版本。' : 'Load status unknown. Check the route and script revision.',
      }[reason];
      lines.push(`  ${entry ?? id} · ${hint}`);
    }
    if (invalid?.length) lines.push((chinese ? '调用记录与组件不符，请重新观测 ' :
      'Call records inconsistent with installed components. Repeat observation for ') + invalid.join(', '));
    if (pending || invalid?.length || unobserved?.length || result === 'FAIL') {
      if (route) lines.push(chinese
        ? '  请用原场景 JSON 复测。@play 会用默认路线覆盖当前记录。'
        : '  Replay the original scenario JSON. @play would replace this evidence with the default route.');
      else lines.push(`  npx --no-install ga reuse ${dir} --observe @play`);
    }
  }
  const open = stages.find((s) => s.id === current.id).problems;
  if (!local && open.length) {
    lines.push('', chinese ? '待完成' : 'Not done yet:', ...(compact ? open.slice(0, 1) : open).map((p) =>
      `  ✗ ${p.startsWith('the person asked for changes to the ') ? p : p.replaceAll('<dir>', dir)}`));
  }
  let steps = current.steps;
  if (chinese && (!native || current.id === 'deliver')) {
    steps = chineseGuidance[current.id];
    if (current.waitingForKickoff) steps = ['沿用 design/kickoff.json 中已记录的问题，等候原回复或据此冻结需求。'];
    if (polish && current.id === 'ask') steps = [`沿用 design/polish-${status.round}.json 中已记录的问题。如果尚未询问，只为本轮修改发一条带推荐的问题。记录原回复并冻结需求。`];
    if (polish && ['concept', 'pick'].includes(current.id)) steps = [
      `本轮评审完成后，在 ${current.id === 'concept' ? 'design/concept-scores.json' : 'design/concept-pick.json'} 写入 "round": ${status.round}。`,
      ...steps,
    ];
  }
  const classroom = classroomSteps[chinese ? 'zh-CN' : 'en'];
  if (status.flowVersion === 9) {
    if (['slice', 'verify'].includes(current.id)) steps = basicQualitySteps(chinese ? 'zh-CN' : 'en');
    if (current.id === 'style') steps = current.steps;
    if (current.id === 'deliver' && !status.classroomMode) steps = [chinese
      ? '先确认宿主退出后玩家还能打开交付物。临时预览随会话结束就失效时，给出本地重启命令或验证可独立打开的文件，不把临时网址登记为已交付。'
      : 'Check what players can open after the host exits. If a preview expires with the session, give local restart instructions or verify a standalone file. Never record an expiring preview as delivered.', ...steps];
  }
  if (status.classroomMode && current.id === 'slice') {
    steps = [...steps, classroom.slice, classroomCommand(status.classroomMode)];
  }
  if (status.classroomMode && current.id === 'verify') steps = [...steps, classroom.verify];
  if (status.classroomMode && current.id === 'deliver') steps = classroom.deliver;
  // The concept and pick cards show the requested agent task.
  if (status.agentSupport &&
      ['concept', 'pick'].includes(current.id)) {
    const agentSteps = {
      concept: chinese
        ? '沿用已确认的物件、判断目标和限制。在每张方案卡的 card.agent 中写明 capability、task、publicInputs、legalActions、shortcut、两类 caseFamilies（id、case）与 terminalWitness。'
        : 'Reuse the kickoff object, judgement and constraints. In each card.agent link the player decision to capability, task, publicInputs, legalActions, shortcut, two caseFamilies (id and case), and terminalWitness.',
      pick: chinese ? '在已有方案选择消息中为每张卡附上对应的训练任务。' : 'Include each card’s trainable task in the same concept message.',
    };
    if (agentSteps[current.id]) steps = [agentSteps[current.id], ...steps];
  }
  if (local) steps = local;
  else if (compact) {
    const first = open[0] ?? '';
    const action = /(?:quick check|launch for|controls lacks)/u.test(first) ? steps.find((step) => step.includes('--only'))
      : /(?:capture opening|shots|frames)/u.test(first) ? steps.find((step) => step.includes('ga shots'))
        : /classroom|课堂/u.test(first) ? steps.find((step) => step.includes('--classroom')) : undefined;
    steps = [action ?? steps[0]];
  }
  lines.push('', chinese ? '接下来' : 'Do:', ...steps.map((step) => `  ${step.replaceAll('<dir>', dir)}`));
  if (compact && !local) lines.push(chinese ? `其余检查会在完成后逐项提示；完整清单：ga next ${dir} --all`
    : `Further checks appear after this item. Full checklist: ga next ${dir} --all`);
  if (status.knowledgeFit) {
    const { shape, normal, contrast, consequence, fit } = status.knowledgeFit;
    const label = contrast.kind === 'boundary' ? (chinese ? '边界例' : 'Boundary case') : (chinese ? '误解例' : 'Misconception');
    lines.push('', `${chinese ? '规则形状' : 'Knowledge shape'} · ${shape}`,
      `${chinese ? '常规例' : 'Normal case'} · ${normal.situation} → ${normal.outcome}`,
      `${label} · ${contrast.situation} → ${contrast.outcome}`,
      `${chinese ? '可见后果' : 'Visible consequence'} · ${consequence}`, `${chinese ? '与题目的关系' : 'Fit to the topic'} · ${fit}`);
  }
  if (status.inheritedEnvironment) {
    const { bindingSource, slots, sampleCases, tools, scenarios, splits } = status.inheritedEnvironment;
    const listed = (items) => items.join(', ') || (chinese ? '无' : 'none');
    lines.push('', chinese ? '导入的环境材料' : 'Adopted environment materials',
      `${chinese ? '插槽绑定' : 'Slot bindings'} (${bindingSource}) · ${listed(slots.map(({ id, shape, operator, unit, claim }) =>
        [id, shape, operator, unit, claim].filter(Boolean).join(' / ')))}`,
      `${chinese ? '示例用例' : 'Sample cases'} · ${listed(sampleCases)}`,
      `${chinese ? '工具' : 'Tools'} · ${listed(tools)}`,
      `${chinese ? '场景与数据划分' : 'Scenarios and splits'} · ${listed(scenarios)} · ${listed(splits)}`);
  }
  if (current.id !== 'deliver' && status.classroomTrial) {
    const { artifact, receiptFile, link } = status.classroomTrial;
    lines.push('', `${chinese ? '已试跑' : 'Trial passed'} ${link ?? path.join(status.root, artifact)}`);
    if (receiptFile) lines.push(`${chinese ? '导出回执' : 'Export receipt'} ${path.join(status.root, receiptFile)}`);
  }
  if (current.id === 'deliver' && status.classroom) {
    const { artifact, receiptFile, link, locales, tested, target, howTo, unverified } = status.classroom;
    lines.push('', link ?? path.join(status.root, artifact));
    if (receiptFile) lines.push(`${chinese ? '导出回执' : 'Export receipt'} ${path.join(status.root, receiptFile)}`);
    lines.push(`${chinese ? '语言' : 'Languages'} ${locales.join(', ')}`,
      `${chinese ? '实测设备' : 'Tested devices'} ${tested.map(({ device, locale }) => `${device} (${locale})`).join(', ')}`,
      `${chinese ? '课堂目标' : 'Classroom target'} ${target.devices.join(', ')} · ${target.network} · ${target.browserFloor}`,
      ...howTo.map((step, index) => `${index + 1}. ${step}`), unverified);
  }
  if (current.id !== 'deliver') lines.push('', `${chinese ? '完成后运行' : 'Then run:'} npx --no-install ga next ${dir}`);
  if (!compact) lines.push(...handoverLines(status.handover, chinese, dir));
  if (status.environment) lines.push(...environmentLines(status.environment, chinese));
  if (status.notVerified) lines.push('', status.notVerified);
  return lines.join('\n');
}

function environmentLines(environment, chinese) {
  if (!environment || environment.status === 'NOT_APPLICABLE') return [];
  const { status, capability, summary, terminalTasks, parity, splits, difficulties, benchmark, pythonReset, card, pending, mastery } = environment;
  const lines = ['', [chinese ? '智能体环境' : 'Agent environment', status, capability].filter(Boolean).join(' · ')];
  if (status !== 'PASS') lines.push(summary ?? (chinese ? '当前版本的环境检查待运行。' : 'The current build is awaiting its environment check.'));
  if (terminalTasks > 0) lines.push(chinese
    ? `已取得 ${terminalTasks} 个终局验证结果，划分 ${splits.join(', ')}，难度 ${difficulties.join(', ')}，场景 ${environment.scenarios.join(', ')}。`
    : `${terminalTasks} terminal results measured on ${splits.join(', ')} at tiers ${difficulties.join(', ')} in ${environment.scenarios.join(', ')}.`);
  if (parity) lines.push(`${chinese ? '浏览器与无界面运行一致' : 'Browser/headless parity'} · ${parity.scope} · ${parity.steps}`);
  if (benchmark?.status === 'family-holdout-evaluated') lines.push(chinese
    ? `已检查 ${benchmark.heldoutFamilies} 个独立留出任务族的参考策略及开场记忆基线。`
    : `Reference and opening-only replay measured on ${benchmark.heldoutFamilies} held-out task families.`);
  if (mastery) {
    const scores = mastery.policies.map(({ policy, successRate }) => `${policy} ${(successRate * 100).toFixed(1)}%`).join(' → ');
    const interval = mastery.interval.map((value) => (value * 100).toFixed(1)).join(', ');
    lines.push(chinese ? `策略实测 · ${scores} · ${mastery.pairs} 个配对留出样本 · 95% 区间 [${interval}] 个百分点`
      : `Policy comparison · ${scores} · ${mastery.pairs} paired held-out tasks · 95% interval [${interval}] pp`);
  }
  if (card) lines.push(`${chinese ? '环境卡' : 'Environment card'} · ${card}`);
  if (status === 'PASS' && pending) lines.push(pending);
  if (pythonReset) lines.push(`${chinese ? 'Python 重置示例' : 'Python reset example'} · ${pythonReset}`,
    chinese ? '训练曲线、样本效率和迁移效果待验证。' : 'Training curves, sample efficiency and transfer remain unverified.');
  return lines;
}

function handoverLines(handover, chinese, dir) {
  if (!handover) return [];
  const labels = chinese ? { opening: '开场', middle: '中段', ending: '结局', a: '路线 A', b: '路线 B' }
    : { opening: 'Opening', middle: 'Middle', ending: 'Ending', a: 'Route A', b: 'Route B' };
  const lines = [''];
  if (handover.state === 'preview') {
    lines.push(chinese ? '预览，待复核' : 'Preview · review pending',
      handover.link ?? handover.command?.replaceAll('<dir>', dir),
      ...(handover.preview ? [handover.preview.reachability] : []),
      ...handover.problems.map((problem) => `  ${problem.replaceAll('<dir>', dir)}`));
  } else lines.push(handover.quality === 'basic'
    ? (chinese ? '基础质量已验证；未记录个人试玩批准' : 'Basic quality verified; no personal play approval recorded')
    : (chinese ? '已复核版本' : 'Reviewed build'));
  if (handover.knowledge) {
    const { sourceSupport, sources, sourceProblem, rules, learning } = handover.knowledge;
    const support = {
      reviewed: chinese ? '出处支持已独立复核。' : 'Source support reviewed independently.',
      pending: chinese ? '出处支持待独立复核。' : 'Independent source support is pending.',
      'not-applicable': chinese ? '本项目关闭了规则保真检查。' : 'This project opts out of rule fidelity checks.',
    };
    lines.push(chinese ? '规则与学习证据' : 'Rule and learning evidence', support[sourceSupport]);
    if (sourceProblem) lines.push(`  ${sourceProblem}`);
    const [first] = sources;
    if (first) {
      const citation = first.publisher && [first.publisher, first.revision, first.section].filter(Boolean).join(' · ');
      lines.push(`  ${[first.ruleId, citation || (chinese ? '出处细节留在项目记录' : 'Source details are in the project record'),
        first.boundaryNote || first.boundary].filter(Boolean).join(' · ')}`);
      if (sources.length > 1) lines.push(chinese ? `  另有 ${sources.length - 1} 条规则见项目记录。` : `  See the project record for ${sources.length - 1} more rules.`);
    }
    const ruleDetails = [rules.cases && (chinese ? `${rules.cases} 个规则用例重放通过` : `${rules.cases} rule cases replayed as expected`),
      rules.policyComparison && (chinese ? '已比较正确策略与误解策略' : 'informed and misconception policies compared')].filter(Boolean);
    lines.push([chinese ? '规则实测' : 'Rule checks', rules.status, ...ruleDetails].join(' · '));
    if (learning.status === 'measured') lines.push(chinese
      ? `真人学习证据限于同一人 ${learning.attempts} 次试玩、${learning.ablationPairs} 组消融对照和首次迁移作答。`
      : `Human learning evidence covers one player’s ${learning.attempts} attempts, ${learning.ablationPairs} matched ablations and first transfer answer.`);
    else lines.push(learning.status === 'pending' ? (chinese ? '真人学习效果待验证。' : 'Human learning remains unverified.')
      : (chinese ? '本项目未提出真人学习效果主张。' : 'This project makes no human learning claim.'));
  }
  lines.push(...environmentLines(handover.environment, chinese));
  if (handover.scene) {
    lines.push(chinese ? '场景复核' : 'Scene review');
    for (const [key, verdict] of Object.entries(handover.scene)) {
      lines.push(`  ${labels[key]} · ${verdict.status} · ${verdict.reason}`);
      for (const [branch, result] of Object.entries(verdict.branches ?? {})) {
        lines.push(`    ${labels[branch]} · ${result.status} · ${result.reason}`);
      }
    }
  }
  for (const answer of handover.answers ?? []) {
    lines.push(`  ${answer.signal} · ${answer.activity} · ${answer.reason}`);
  }
  return lines.filter(Boolean);
}
