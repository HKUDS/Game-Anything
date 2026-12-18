import { nativePlayer } from './qualifications.mjs';
import { sampleTasks } from './arena.mjs';
import { loadEnv } from './env.mjs';
import { completedSample } from './mastery.mjs';
import { resolvePolicyTrust, withVerifiedPolicies } from './policy-trust.mjs';
import { structureEvidence } from './structure-witness.mjs';

const SEEDS_PER_CELL = 4;
const SAMPLE_SEED = 819277;
const KNOWLEDGE_TAG = /^(K[0-9]+):(follow|violate)$/;
const CONTENT_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Count only knowledge tags on transitions that were executed in completed held-out episodes. */
export async function coverage(ctx) {
  const { pkg, trustedPackage = false } = ctx;
  let env;
  const ran = new Map();
  try {
    const structure = await structureEvidence(ctx);
    if (structure && structure.status !== 'PASS') {
      return { status: structure.status, summary: structure.summary, details: { structure: structure.details } };
    }
    const rules = new Map();
    const checkKnowledge = nativePlayer(pkg.manifest)
      ? pkg.manifest.claims?.knowledge === true : pkg.manifest.claims?.knowledge !== false;
    if (checkKnowledge && (!Array.isArray(pkg.knowledge?.rules) || !pkg.knowledge.rules.length)) {
      throw new Error('design/knowledge.json needs a nonempty rules list');
    }
    for (const { id } of checkKnowledge ? pkg.knowledge.rules : []) {
      if (!/^K[0-9]+$/.test(id) || rules.has(id)) throw new Error(`Invalid or duplicate knowledge rule ID: ${id}`);
      rules.set(id, { id, follow: 0, violate: 0, episodes: 0 });
    }
    const requiredPhases = checkKnowledge ? pkg.manifest.coverage?.requiredPhases ?? {} : {};
    if (!requiredPhases || typeof requiredPhases !== 'object' || Array.isArray(requiredPhases)) {
      throw new Error('coverage.requiredPhases must map rule IDs to phase IDs');
    }
    const byPhase = new Map();
    for (const [id, phases] of Object.entries(requiredPhases)) {
      if (!rules.has(id) || !Array.isArray(phases) || !phases.length || new Set(phases).size !== phases.length ||
          phases.some((phase) => typeof phase !== 'string' || !phase.trim())) {
        throw new Error(`coverage.requiredPhases.${id} needs a known rule and unique phase IDs`);
      }
      for (const phase of phases) {
        if (!byPhase.has(phase)) byPhase.set(phase, new Map());
        byPhase.get(phase).set(id, { id, phase, follow: 0, violate: 0, episodes: 0 });
      }
    }
    const ids = pkg.manifest.coverage?.content ?? [];
    if (!Array.isArray(ids) || !ids.every((id) => typeof id === 'string' && CONTENT_ID.test(id)) ||
        ids.length !== new Set(ids).size) throw new Error('coverage.content must list unique content IDs');
    const content = new Map(ids.map((id) => [id, { id, episodes: 0 }]));

    env = await loadEnv(pkg.root);
    const { manifest } = env;
    const taskSpec = manifest.env?.tasks;
    if (!taskSpec?.difficulties?.length) throw new Error('Coverage requires generated held-out tasks');
    const scenarios = taskSpec.scenarios?.length ? taskSpec.scenarios : [undefined];
    const extra = manifest.coverage?.policies ?? [];
    if (!Array.isArray(extra) || !extra.every((name) => typeof name === 'string' && name.length)) {
      throw new Error('coverage.policies must list local policies');
    }
    const names = [...new Set(['random', ...(manifest.baselines?.informed ? ['informed'] : []), ...extra])];
    const trust = await resolvePolicyTrust(pkg, manifest, names.filter((name) => name !== 'random' && name !== 'idle'), trustedPackage);
    const deferred = [...trust.deferred.keys()];
    const seatCount = manifest.env?.seats?.ids?.length ?? 1;
    const sampled = [];
    const unknownTags = new Set();

    for (const name of names.filter((name) => !deferred.includes(name))) {
      await withVerifiedPolicies(pkg, env, Array(seatCount).fill(name), { allowed: trust.allowed, ran }, async (policies) => {
        for (const scenario of scenarios) {
          for (const difficulty of taskSpec.difficulties) {
            const tasks = sampleTasks(env, { split: 'heldout', n: SEEDS_PER_CELL, scenario, difficulty, sampleSeed: SAMPLE_SEED });
            const exercised = new Set();
            for (const [index, task] of tasks.entries()) {
              const episodeRules = new Set();
              const episodePhases = new Set();
              const episodeContent = new Set();
              const observed = { ...env, step(move) {
                const phaseRules = byPhase.size ? byPhase.get(env.api.phase()) : undefined;
                const transition = env.step(move);
                for (const tags of Object.values(transition.tags)) {
                  for (const tag of new Set(tags)) {
                    if (tag.startsWith('content:')) {
                      const id = tag.slice('content:'.length);
                      if (content.has(id)) episodeContent.add(id);
                      else unknownTags.add(tag);
                    }
                    const match = checkKnowledge && KNOWLEDGE_TAG.exec(tag);
                    if (!match) continue;
                    const [, id, kind] = match;
                    const rule = rules.get(id);
                    if (!rule) { unknownTags.add(tag); continue; }
                    rule[kind]++;
                    episodeRules.add(id);
                    const phaseRule = phaseRules?.get(id);
                    if (phaseRule) {
                      phaseRule[kind]++;
                      episodePhases.add(phaseRule);
                    }
                  }
                }
                return transition;
              } };
              env.reset(task);
              await completedSample(observed, task, policies.slice(0, env.seats().length), (0x63da5 + index * 47) >>> 0);
              for (const id of episodeRules) {
                rules.get(id).episodes++;
                exercised.add(id);
              }
              for (const phaseRule of episodePhases) phaseRule.episodes++;
              for (const id of episodeContent) content.get(id).episodes++;
            }
            sampled.push({ runner: 'headless', policy: name, policyFile: trust.allowed.get(name)?.receipt.file ?? null,
              scenario, difficulty, seeds: tasks.map(({ seed }) => seed), exercised: [...exercised].sort() });
          }
        }
      });
    }

    const missing = [...rules.values()].filter(({ episodes }) => !episodes).map(({ id }) => id);
    const phases = [...byPhase.values()].flatMap((phase) => [...phase.values()]);
    const missingPhases = phases.filter(({ episodes }) => !episodes).map(({ id, phase }) => `${phase}/${id}`);
    const missingContent = [...content.values()].filter(({ episodes }) => !episodes).map(({ id }) => id);
    const covered = rules.size - missing.length;
    const episodes = sampled.length * SEEDS_PER_CELL;
    const exercise = [...(rules.size ? [`${covered}/${rules.size} rules`] : []),
      ...(content.size ? [`${content.size - missingContent.length}/${content.size} content IDs`] : [])];
    const pending = deferred.some((name) => extra.includes(name)) || (deferred.length && (missing.length || missingContent.length || missingPhases.length));
    const summary = `${exercise.join(' and ')} exercised in ${episodes} held-out episodes`
      + (missing.length ? `; uncovered: ${missing.join(', ')}` : '')
      + (missingPhases.length ? `; uncovered rule phases: ${missingPhases.join(', ')}` : '')
      + (missingContent.length ? `; unreachable content: ${missingContent.join(', ')}` : '')
      + (unknownTags.size ? `; undeclared tags: ${[...unknownTags].sort().join(', ')}` : '');
    return { status: unknownTags.size ? 'FAIL' : pending ? 'NOT_RUN' : missing.length || missingContent.length || missingPhases.length ? 'FAIL' : 'PASS',
      summary: summary + (deferred.length ? `; ${trust.guidance}` : ''),
      details: { covered, total: rules.size, fraction: rules.size ? covered / rules.size : null, episodes, rules: [...rules.values()],
        missing, phases, missingPhases, content: [...content.values()], missingContent, deferredPolicies: deferred,
        deferredPolicyDetails: [...trust.deferred.values()], trustedPolicies: [...ran.values()], unknownTags: [...unknownTags].sort(), sampled,
        ...(structure && { structure: structure.details }) } };
  } catch (error) {
    return { status: 'FAIL', summary: error.message, details: { trustedPolicies: [...ran.values()] } };
  } finally {
    env?.close();
  }
}
