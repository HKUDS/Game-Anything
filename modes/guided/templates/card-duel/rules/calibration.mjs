const epsilon = 1e-9;
const positive = (n) => Number.isFinite(n) && n > 0;
const sum = (values) => values.reduce((total, value) => total + value, 0);
const group = (tile) => Array.isArray(tile) ? sum(tile) : tile;

export function place(slots, groups, card) {
  const { rule, socket, inputs, copies = 1 } = card;
  if (!Object.hasOwn(groups, socket)) return null;
  const current = groups[socket];
  const p = slots[rule].parameters;
  const values = [group(current), ...inputs.map(group)];
  let result;
  if (rule === 'K4') {
    if (card.scope !== p.scope || inputs.length !== 1 || inputs[0] !== p.specialInput) return null;
    result = p.output;
  } else if (p.reducer === 'sum') {
    result = sum(values);
  } else if (p.reducer === 'reciprocal sum') {
    if (!values.every(positive)) return null;
    result = 1 / sum(values.map((value) => 1 / value));
  } else if (rule === 'K3') {
    if (!inputs.length || !inputs.every((value) => positive(value) && value === inputs[0])) return null;
    if (p.reducer === 'divide by count') result = inputs[0] / inputs.length;
    else if (p.reducer === 'divide by independent count') {
      if (!Number.isSafeInteger(copies) || copies < 1 || inputs.length % copies) return null;
      result = inputs[0] / (inputs.length / copies);
    }
    else if (p.reducer === 'keep common value') result = inputs[0];
    else throw new Error('Unknown card reducer: ' + p.reducer);
  } else throw new Error('Unknown card reducer: ' + p.reducer);
  return groups.with(socket, result);
}

export function readBoard(groups) {
  return sum(groups.map(group));
}

export function grade(reading, target, bands) {
  const index = bands.findIndex((band) => Math.abs(reading - target) <= band + epsilon);
  return index === -1 ? 0 : bands.length - index;
}

export function line(slots, groups, hand, work, target, bands, depth = work) {
  const reading = readBoard(groups);
  let best = { slot: -1, score: grade(reading, target, bands), error: Math.abs(reading - target), cost: 0 };
  if (!depth) return best;
  for (const [slot, card] of hand.entries()) {
    if (!card || card.cost > work) continue;
    const nextGroups = place(slots, groups, card);
    if (!nextGroups) continue;
    const next = line(slots, nextGroups, hand.with(slot, null), work - card.cost, target, bands, depth - 1);
    const cost = card.cost + next.cost;
    if (next.score > best.score || (next.score === best.score && (next.error < best.error - epsilon ||
      (Math.abs(next.error - best.error) <= epsilon && cost < best.cost)))) {
      best = { slot, score: next.score, error: next.error, cost };
    }
  }
  return best;
}
