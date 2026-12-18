// Draft only. Inputs are project data, never commands. Do not execute a provider or persist secrets.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { readProjectJsonBytes } from './init.mjs';

function read(root, name) {
  if (!existsSync(path.join(root, name))) return {};
  const bytes = readProjectJsonBytes(root, name, 'ga art plan');
  try { return JSON.parse(bytes) ?? {}; }
  catch { throw new Error(`ga art plan: invalid JSON in ${name}`); }
}

const first = (...items) => items.find((s) => typeof s === 'string' && s.trim())?.trim();
const join = (...parts) => [...new Set(parts.filter(Boolean))].join(' · ');

function sources(kind, tier, videos, route, fallback) {
  const choices = [];
  function add(provider, how, paid = false) { choices.push({ provider, paid, how }); }
  if (kind === 'video' && tier.facts.network) {
    for (const v of videos) if (v.ready) add(v.id,
      `With art.line gen and generated key art, use ga art make <dir> video --as <id> --provider ${v.id} --prompt "<motion>" --image <still> --seconds 5 --yes after cost approval.`, true);
  }
  if (kind === 'image' && tier.facts.hostImage?.status === 'available') {
    add('host', 'Generate with the host image tool and import with ga art add.');
  }
  const media = kind === 'video' ? null : tier.perMedia[kind];
  for (const o of media ? [media.best, ...media.alternatives] : []) {
    if (!o?.ready || (o.tier === 'T3' && !tier.facts.network)) continue;
    if (['code', 'captions', 'procedural'].includes(o.option)) continue;
    if (o.tier === 'T1') {
      add(o.option, o.option === 'family'
        ? 'Inspect ga art family <dir> --list and import matching groups from one family.'
        : `ga art search <dir> "<subject>" --kind ${kind}, then ga art use <dir> <id> with attribution.`);
    } else if (['openai', 'nano-banana-3'].includes(o.option)) {
      add(o.option, `Build a prompt with ga art prompt, then ga art gen <dir> --provider ${o.option} --as <id> --yes after cost approval and import with ga art add.`, true);
    } else {
      const input = kind === 'model' ? '--image <isolated-object.png>' : kind === 'voice' ? '--text "<line>"' : '--prompt "<brief>"';
      const anchor = kind === 'image' ? '' : 'With generated key art, use ';
      add(o.option, `${anchor}ga art make <dir> ${kind} --provider ${o.option} --as <id> ${input}`, o.tier === 'T3');
    }
  }
  add('engine', fallback);
  if (kind === 'model' && tier.facts.clis?.blender)
    add('blender', 'For an original prop recipe use ga assets blender <dir> <recipe.json> --author <name>, then place the imported GLB.');
  // Honour the recorded image route. Other media prefer ready free sources to paid upgrades.
  const preference = { gen: ['host', 'openai', 'nano-banana-3'], open: ['family', 'openverse'], local: ['comfyui', 'local'], code: ['engine'] };
  const preferred = kind === 'image' && Object.hasOwn(preference, route) ? preference[route] : undefined;
  const rank = (o) => {
    if (kind === 'model' && route === 'code' && o.provider === 'engine') return 0;
    if (o.provider === 'blender') return route === 'local' ? 0 : 3;
    if (preferred?.includes(o.provider)) return 0;
    if (o.paid) return 4;
    if (o.provider === 'engine') return 3;
    if (kind !== 'image' && ['system', 'local'].includes(o.provider) && !['gen', 'local'].includes(route)) return 5;
    return ['local', 'comfyui', 'system'].includes(o.provider) ? 2 : 1;
  };
  return choices.sort((a, b) => rank(a) - rank(b));
}

/** Build an editable, topologically ordered work list from the selected concept and installed engine. */
export function buildArtPlan(root, tier, { videos = [] } = {}) {
  const ga = read(root, 'ga.json');
  const design = (id) => read(root, `design/${id}.json`);
  const bible = design('art-bible');
  const chosen = design('kickoff').chosen ?? {};
  const pick = design('concept-pick').concept;
  const selected = pick && design('concept-scores').concepts?.find((c) => c.id === pick);
  const card = selected?.card ?? {};
  const subject = design('subject');
  const route = design('art-route').route ?? ga.art?.line ?? null;
  const title = first(selected?.title, bible.title, ga.title, ga.id);
  const topic = first(chosen.domainObject, subject.domain, bible.about, ga.domain, ga.knowledgeGoal, title);
  const object = first(card.opening?.object, topic);
  const choice = first(card.opening?.choice, card.decision, chosen.focus, subject.knowledgeGoal, ga.knowledgeGoal);
  const scene = first(card.firstScreenshot, bible.source, chosen.look, topic);
  const look = { medium: first(bible.medium, chosen.look, ga.look?.stylisation), camera: first(bible.camera, ga.look?.camera),
    light: bible.light?.key, palette: bible.palette, pack: ga.templateStyle?.pack };
  const has = (file) => existsSync(path.join(root, 'game', file));
  const engine = ga.engine ?? (has('diorama/diorama.js') ? 'diorama' : has('assets/three/three.module.js') ? '3d'
    : has('index.html') ? 'browser' : 'undecided');
  const three = ['3d', 'diorama'].includes(engine);
  const model = three || (engine === 'undecided' && /3d|three\.js|三维|立体模型/i.test(join(chosen.look, bible.medium)));
  const assets = [];
  const options = {};
  const fallback = {
    image: model ? 'Frame the staged meshes at the approved camera angle, light them and capture a clean still.'
      : 'Draw layered shapes with the approved palette in the game and capture a clean frame.',
    model: engine === 'diorama' ? 'Use d.prop or d.person in game/diorama, with a stable pickable id.'
      : has('three/optics.js') ? 'Use turnedProfile and ribbedGlass in game/three/optics.js. Bind cosmetic rigid bodies with makeDynamics in game/three/dynamics.js. See game/lamps.js.'
      : 'Group local meshes at the contact pivot. Instance repeated details and keep hit geometry separate.',
    texture: 'Use threeSurface from game/textures.js (copy art-kits/textures/textures.js for older projects) with a fixed seed and the approved palette.',
    animation: 'Animate the live object through anticipation, contact and recovery. Provide an instant reduced-motion state.',
    sound: 'Synthesize a short cue with ga-audio after user input and pair it with a visible change.',
    music: 'Use the ga-audio score kit with tension and rest variations of one motif.',
    voice: 'Show a timed, localized caption beside the speaking object.',
    video: 'Stage a skippable camera move in the engine and reuse the key frame for reduced motion.',
  };
  function add(id, kind, brief, bind, dependsOn = []) {
    const [source] = options[kind] ??= sources(kind, tier, videos, route, fallback[kind]);
    assets.push({ id, kind, brief, provider: source.provider, paid: source.paid, how: source.how, fallback: fallback[kind], bind, dependsOn });
  }
  add('keyart', 'image', join(scene, object, choice), 'Style anchor. Match the opening camera, light and silhouette.');
  if (model) {
    add('ground', 'texture', join(scene, bible.texture), 'Apply to the stage beneath the live object. Check seams at play scale.', ['keyart']);
  } else {
    add('backdrop', 'image', join(scene, look.camera), 'Behind the play layer. Leave the first choice unobstructed.', ['keyart']);
  }
  add('focus', model ? 'model' : 'image', join(object, card.opening?.cue), 'The first selectable object. Match its visible boundary to its hit target.', ['keyart']);
  for (const [id, role] of Object.entries(subject.roles ?? {})) {
    const noun = first(role?.noun?.[ga.i18n?.default], role?.noun?.en, role?.noun?.['zh-CN'], role?.noun);
    if (noun && noun !== object) add(`role-${id}`, model ? 'model' : 'image', join(noun, role.visual?.symbol), `Bind to subject role ${id}.`, ['keyart']);
  }
  const moves = selected?.choiceRationale?.options ?? [];
  if (moves.length) {
    for (const [i, move] of moves.entries()) add(`move-${i + 1}`, 'animation', join(move.move, move.consequence), 'Play on the matching input and show its consequence on the target.', ['focus']);
  } else {
    add('contact', 'animation', join(object, choice, card.best10s), 'Show accepted and rejected inputs on the live target.', ['focus']);
  }
  const musts = Array.isArray(chosen.musts) ? chosen.musts.join('\n') : String(chosen.musts ?? '');
  const silent = /\b(?:silent|no (?:audio|sound))\b|静音|无声|不要声音/iu.test(musts);
  if (!silent) {
    add('contact-sound', 'sound', join(object, choice), 'Trigger at contact, never on hover. Keep the visual cue when muted.', ['focus']);
    if (!/\bno music\b|无配乐|不要音乐/iu.test(musts)) {
      add('score', 'music', join(scene, card.best10s), 'Transition from pressure to payoff on game state.', ['contact-sound']);
    }
    if (/voiceover|voice acting|narrat(?:ion|or)|配音|旁白/iu.test(musts) && !/no (?:voice|narrat)|(?:不要|无|禁止)(?:配音|旁白)/iu.test(musts)) {
      add('voice', 'voice', join(card.role, object), 'Use an approved line and provide matching captions.', ['focus']);
    }
  }
  if (/happywan|seedance|cutscene|cinematic intro|video intro|片头|过场|视频/iu.test(musts) && !/no (?:video|cutscene|cinematic intro)|(?:不要|无|禁止)(?:视频|片头|过场)/iu.test(musts)) {
    add('cutscene', 'video', join(scene, card.best10s), 'Keep input and game state independent of playback.', ['keyart']);
  }
  return { version: 1, title, concept: pick ?? null, engine, look, tier: tier.tier, route, assets, options,
    review: [
      'Check ga art studio --json for matching local objects, actions, effects, sounds and camera moves. Use data-ga-studio slots or list selected IDs in plan.studio, then ga art assemble <dir>.',
      ...(tier.review?.configured && tier.facts.network
        ? ['Optional paid critique after approval: ga art critique <dir> --provider minimax-m4 --image <shot.png> --yes.'] : []),
      'Check source licences and costs before production. Only use paid alternatives with approval. Import generated key art before generated models, video or audio.',
      'Record credits and live bindings in game/assets/manifest.json. Bundle runtime assets locally and test without a network.',
      'Run ga shots <dir> --art. Compare the first input and both outcomes to the anchor at target size. Repair the failing asset and recapture.',
    ] };
}
