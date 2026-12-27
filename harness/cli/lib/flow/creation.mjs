export const lightweight = flow => flow?.version === 9 && flow.engine === 'creation';

export function creationStage(current, discovering = false) {
  if (discovering) return 'discover';
  if (['deliver', 'delivered'].includes(current)) return 'deliver';
  if (['verify', 'slice', 'review'].includes(current)) return 'improve';
  return 'create';
}

export async function adoptionGate(project) {
  const {templateGate}=await import('../flow.mjs');
  templateGate(project);
}
