import { look } from './art-look.js';

export function makeProjector({ w, h, phone }) {
  const compact = !phone && h < 550;
  const left = phone ? 13 : Math.max(24, (w - 1530) / 2);
  const top = phone ? Math.min(216, h * .245) : compact ? 16 : Math.max(150, h * .205);
  const ledgerWidth = phone ? w - 40 : Math.min(290, Math.max(220, w * .211));
  const width = phone ? w - left * 2 : w - 3 * left - ledgerWidth;
  const height = phone ? Math.max(205, h - top - 208) : compact ? h - 2 * top : Math.max(205, h - top - 80);
  const at = (x, y) => ({ x: left + x * width / 100, y: top + y * height / 100 });
  const panel = phone ? { x: w * .5, y: top + height + 82, w: ledgerWidth }
    : { x: left * 2 + width + ledgerWidth / 2, y: top, w: ledgerWidth };
  const scale = Math.max(6, Math.min(width / 69, height / 60, 12));
  return { left, top, width, height, at, panel, scale, targetScale: Math.min(13, scale * 1.28),
    action: at(phone ? 76 : 87, phone ? 95 : 84), phone, compact };
}

export const benchSpot = (phone) => phone ? [53, 89] : [53, 86];
const crewSpots = (phone) => [[10, 95], phone ? [93, 79] : [89, 67]];
const crewSize = 1.45;
export const machineRole = (kind) => 'machine-' + kind;
export const cargoRole = (kind) => 'cargo-' + kind;

export function receiverAt(project, lanes) {
  const out = project.at(...lanes[0].at(-1));
  return { x: out.x - project.scale * 1.85, y: out.y };
}

export function crewAnchor(project, index) {
  const root = project.at(...crewSpots(project.phone)[index]);
  const height = project.scale * crewSize * 2.5;
  return { x: root.x, y: root.y - height, height, root };
}

export function footprint(at, size, width, above, below) {
  return { left: at.x - size * width, right: at.x + size * width, top: at.y - size * above, bottom: at.y + size * below };
}

export function fixedYard(project, layout) {
  const { left: x, top: y, width, height, scale } = project;
  look.background({ role: 'yard', bounds: { x, y, width, height }, depth: 'yard',
    viewport: { width: layout.w, height: layout.h }, landmarks: { size: scale } });
}

export function drawYard(project, { settings, lanes, sites, stations, time, gesture, running, initial, status, crew }) {
  const { scale, targetScale, at } = project;
  for (const [lane, route] of lanes.entries()) {
    const points = route.map((point) => at(...point));
    look.link({ role: 'belt', points, width: scale * 2.65, phase: time, state: running ? 'running' : 'idle' });
    look.entity({ role: 'intake', at: { x: points[0].x + scale * .9, y: points[0].y },
      size: scale, variant: lane });
  }

  sites.forEach((site, i) => {
    const point = at(...site);
    const [kind, level] = stations[i];
    const ready = initial && i === 0;
    look.tile({ role: 'pad', at: point, size: targetScale, state: ready ? 'ready' : 'idle' });
    if (kind >= 0) {
      look.entity({ role: 'machine', contentRole: machineRole(kind), at: point, size: targetScale,
        state: level ? 'upgraded' : 'installed' });
    }
    if (ready) look.hint({ role: 'focus', at: point, size: targetScale, state: 'ready' });
  });
  look.entity({ role: 'receiver', at: receiverAt(project, lanes), size: scale * 1.13,
    variant: settings.look === 'parcel', state: status });

  const root = at(...benchSpot(project.phone));
  const height = scale * 3.6;
  const actor = { root, height, bounds: { x: root.x - scale, y: root.y - height, width: scale * 2, height },
    face: { x: root.x - scale * .50, y: root.y - height * .87, width: scale, height: scale * .90 },
    contact: { point: root, surface: root } };
  look.entity({ role: 'worker', kind: 'actor', at: root, size: scale * crewSize,
    facing: 1, variant: 0, state: gesture ? 'work' : 'idle' });
  const hands = crewSpots(project.phone).map((_, index) => {
    const hand = crewAnchor(project, index);
    look.entity({ role: 'worker', kind: 'actor', at: hand.root, size: scale * crewSize,
      facing: index ? -1 : 1, variant: index, state: crew[index] });
    return hand;
  });
  return { actor, hands };
}

export function drawCargo(at, kind, scale, state, opacity) {
  look.entity({ role: 'cargo', contentRole: cargoRole(kind), variant: kind, at, size: scale * 1.17, state, opacity });
}
