import { resolve, routeDistances, slotParameters, threatens, moves } from './geometry.mjs';

const slotsByConfig = new WeakMap();

export function chooseAction(config, { observation: S, legal }) {
  const ids = new Set(legal.map(({ id }) => id));
  if (S.mode === 'bench') return 'fit-long';
  if (S.guide === 1 && ids.has('dodge')) return 'dodge';

  const e = S.enemy;
  const tool = config.gear[S.gear];
  if (!slotsByConfig.has(config)) slotsByConfig.set(config, config.slots ?? slotParameters(config.knowledge));
  const slots = slotsByConfig.get(config);
  const paths = routeDistances(slots, tool, e);
  const d = (x, y) => paths.get(x + 7 * y) ?? 20;
  const urgent = e.stance === 'warn' && e.clock === 1;
  if (ids.has('fit-long') && d(S.x, S.y) === 20) return 'fit-long';
  if (e.stance === 'open') {
    for (const [line, id] of ['strike', 'cross-strike'].entries()) {
      if (ids.has(id) && resolve(slots, tool, e, S.x, S.y, line).release) return id;
    }
  }
  if (urgent && threatens(e, S.x, S.y) && ids.has('dodge')) return 'dodge';
  if (!urgent && ids.has('patch') && S.hp <= S.hpMax - config.patchHeal) return 'patch';
  const score = (x, y) => d(x, y) + Number(urgent && threatens(e, x, y)) * 30;
  const step = moves.find(({ id, dx, dy }) => ids.has(id) &&
    score(S.x + dx, S.y + dy) < score(S.x, S.y));
  if (step) return step.id;
  if (S.bay === 2 && ids.has('rewind') && d(-S.x, -S.y) < d(S.x, S.y)) return 'rewind';
  return 'wait';
}
