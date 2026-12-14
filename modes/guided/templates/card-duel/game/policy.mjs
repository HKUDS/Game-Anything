import { line } from '../rules/calibration.mjs';

export function conditionPolicy(description) {
  if (description?.version !== 1) throw new Error('Expected a version 1 Card Duel rule description');
  const rules = structuredClone({ slots: description.slots });
  return (view) => chooseAction(rules, view);
}

export function chooseAction(config, { observation: view, legal }) {
  if (legal.length === 1) return legal[0].id;
  const { groups, hand, work, target, bands, tried } = view;
  if (view.preview && !(tried & (tried - 1))) {
    return legal.find(({ id }) => id.startsWith('card-') && !(tried & (1 << Number(id.slice(-1)))))?.id ??
      legal.find(({ id }) => id === 'undo')?.id ?? legal[0].id;
  }
  const cardList = hand.map((card) => card.rule ? {
    ...card, inputs: card.inputs.map((values) => values.length === 1 ? values[0] : values),
  } : null);
  const result = line(config.slots, groups, cardList, work, target, bands);
  const id = result.slot === -1 ? 'lock' : 'card-' + result.slot;
  return legal.find((action) => action.id === id)?.id ?? legal[0].id;
}
