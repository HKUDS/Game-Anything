import { DELIVER_MS, SHOT_MS, shotTime } from './scene.js';

const terminal = { won: 'win', lost: 'loss', draw: 'draw' };

export function revealCues(status, S, effect) {
  const shots = shotTime(S, effect);
  if (terminal[status]) return [{ role: terminal[status], at: shots + 150 }];
  if (S.mode === 'brush') return [{ role: 'contact', at: DELIVER_MS }];
  const cues = S.lastShots.flatMap((shot, index) => shot.touched || shot.after.some(({ id }) => id === shot.rock.id)
    ? [{ role: 'contact', at: SHOT_MS * (index + .7), suffix: '/shot-' + index }] : []);
  if (S.mode === 'measure') {
    const { player, rival } = S.ends.at(-1);
    if (player || rival) cues.push({ role: player ? 'success' : 'mistake', at: shots });
  } else if (effect.from === 'brush') cues.push({ role: S.ok ? 'success' : 'mistake', at: shots });
  else if (effect.from === 'aim' && effect.id === 'wait') cues.push({ role: 'mistake', at: shots });
  if (effect.energy > 0 && S.energy === 0) cues.push({ role: 'pressure', at: shots });
  return cues;
}
