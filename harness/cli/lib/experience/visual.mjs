export function visualStatus(frame) {
  if(frame?.renderError) return 'render-error';
  if(frame?.clipped) return 'clipped';
  if(frame?.variance<40 || frame?.colors<12) return frame.hasText ? 'low-detail' : 'possibly-blank';
  return frame?.variance>=40 && frame?.colors>=12 ? (frame.animating?'animating':'rendered') : 'unknown';
}
