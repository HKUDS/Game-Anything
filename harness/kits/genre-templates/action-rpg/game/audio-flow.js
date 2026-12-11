export function encounterCues({ id, contact, good, newlyWarned, clipped }, status) {
  if (status === 'won') return [{ role: 'win' }];
  if (status === 'lost') return [{ role: 'loss' }];
  const cues = [];
  if (contact && good) cues.push({ role: 'contact', material: 'action-contact' });
  if (clipped || (contact && !good)) cues.push({ role: 'mistake' });
  if (newlyWarned) cues.push({ role: 'pressure', material: 'action-warning' });
  if (id === 'dodge' && good) cues.push({ role: 'success', material: 'action-avoidance' });
  if (id.startsWith('fit-') && good) cues.push({ role: 'success' });
  return cues;
}
