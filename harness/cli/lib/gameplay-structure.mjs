import { structureEvidence } from './structure-witness.mjs';
import { openGame } from '../../core/runtime.mjs';

// Use the winning inputs again from the same fork, keeping the one changed rule in force.
// A newly illegal move invalidates this route without claiming the player has lost.
function replayChangedRules({ routes, cases }) {
  const game = window.__GA__;
  return cases.map(({ seed, phase, id, at, flip, previousParameter, startHash }) => {
    const route = routes.find((entry) => entry.seed === seed);
    const replay = (actions) => {
      for (const move of actions) {
        if (game.status() !== 'playing') break;
        const action = game.legalActions().find((candidate) => candidate.id === move);
        if (!action || game.step(action) === false) return move;
      }
      return null;
    };
    game.reset(seed);
    if (replay(route.actions.slice(0, at)) !== null || game.phase() !== phase ||
        game.status() !== 'playing' || window.__GA_AGENTS__.hash(game.state()) !== startHash) {
      throw new Error(`seed ${seed}: could not reproduce the matched fork for ${phase}/${id}`);
    }
    game.setStructureParameter(id, flip.key, flip.value);
    try {
      const blocked = replay(route.actions.slice(at));
      return { seed, phase, id, beforeRule: previousParameter, changedRule: flip,
        originalStatus: route.status, changedStatus: game.status(), blocked, finalPhase: game.phase() };
    } finally {
      game.setStructureParameter(id, flip.key, previousParameter);
    }
  });
}

// Difficulty consumes the same build-bound replay as ground truth and coverage.
// Its old mortality and pressure checks still run independently of the campaign result.
export async function gameplayStructure(ctx, levels, informedEpisodes = []) {
  if (!Object.hasOwn(levels, 'structure')) return null;
  const evidence = await structureEvidence(ctx, levels, informedEpisodes);
  const timing = evidence.timing;
  const campaign = {
    routes: evidence.phases.map(({ seed, phases, status, ending }) =>
      ({ seed, phases, reached: phases.length, status, ending })),
    newElements: evidence.details.introduced ?? [],
    ruleEffects: evidence.witnesses.filter(({ passed }) => passed).map(({ seed, phase, id, stage, branches }) =>
      ({ seed, phase, id, stage, correct: branches.correct, changedRule: branches.counterfactual })),
    qualifiedDuration: {
      status: timing.status === 'paced' ? 'verified' : timing.status === 'out-of-band' ? 'out-of-band' : 'unverified',
      targetSeconds: timing.targetSeconds,
      medianSeconds: timing.qualifiedMedianSeconds ?? null,
      completedPlayers: timing.qualifiedPlayersCompleted ?? null,
      reason: timing.reason,
    },
  };
  if (evidence.status === 'PASS' && timing.status === 'out-of-band') {
    return { ...evidence, status: 'FAIL', summary: timing.reason, campaign };
  }
  return { ...evidence, campaign };
}

export async function campaignOutcomes(ctx, structure) {
  const { details, campaign } = structure;
  const game = await openGame(ctx.browser, ctx.pkg, ctx.base);
  try {
    if (!game.agentReady) return { ...structure, status: 'NOT_RUN',
      summary: game.readinessError ?? 'Browser agent unavailable for matched campaign outcomes' };
    campaign.matchedOutcomes = await game.page.evaluate(replayChangedRules, { routes: details.routes, cases: details.cases });
    const changed = new Set(campaign.matchedOutcomes.filter(({ originalStatus, changedStatus, blocked }) =>
      originalStatus !== changedStatus || blocked !== null).map(({ id }) => id));
    const unaffected = [...new Set(details.cases.map(({ id }) => id))].filter((id) => !changed.has(id));
    if (unaffected.length) return { ...structure, status: 'FAIL',
      summary: `the matched campaign still wins after changing each scheduled case for ${unaffected.join(', ')}` };
    return structure;
  } catch (error) {
    return { ...structure, status: 'FAIL', summary: error.message.split('\n')[0] };
  } finally { await game.context.close(); }
}
