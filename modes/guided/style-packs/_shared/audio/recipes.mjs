export const roles = Object.freeze([
  'ack', 'contact', 'mistake', 'pressure', 'success', 'loss', 'win', 'draw', 'bed',
]);

export const materialRoles = Object.freeze({
  'card-seat': 'contact', 'card-miss': 'mistake', 'card-score': 'success',
  'action-warning': 'pressure', 'action-contact': 'contact', 'action-avoidance': 'success',
  'builder-placement': 'contact', 'builder-arrival': 'success', 'builder-flood': 'pressure',
});

const palettes = {
  'warm-pluck': { wave: 'triangle', root: 262, speed: 1, brightness: 0.8, bed: [1, 1.5, 2] },
  'dry-paper': { wave: 'sine', root: 196, speed: 1.15, brightness: 1.1, bed: [1, 1.5, 2.25] },
  'shutter-brass': { wave: 'square', root: 230, speed: 0.82, brightness: 1.35, bed: [1, 1.5, 2] },
  neutral: { wave: 'triangle', root: 220, speed: 1, brightness: 1, bed: [1, 1.5, 2] },
};

function makeRecipes({ wave, root, speed, brightness, bed }) {
  function tone(at, length, gain, pitch, end = pitch, type = wave) {
    return { type, at: at * speed, length: length * speed, gain, from: root * pitch, to: root * end };
  }
  function noise(at, length, gain, from, to = from) {
    return { type: 'noise', at: at * speed, length: length * speed, gain,
      from: from * brightness, to: to * brightness };
  }
  function notes(pitches, spacing, length, gain) {
    return pitches.map((pitch, index) => tone(index * spacing, length, gain, pitch));
  }
  return {
    ack: [tone(0, 0.038, 0.16, 3, 2.8, 'sine')],
    contact: [tone(0, 0.08, 0.28, 1.25, 0.68), noise(0, 0.04, 0.24, 1300, 620)],
    mistake: [tone(0, 0.1, 0.3, 1.28, 0.69), noise(0, 0.06, 0.16, 950, 480)],
    pressure: [tone(0, 0.12, 0.33, 1.9, 1.72), tone(0.15, 0.13, 0.39, 2.08, 1.87)],
    success: notes([2, 3], 0.075, 0.17, 0.37),
    loss: notes([2, 1.68, 1.19], 0.145, 0.29, 0.42),
    win: notes([1.5, 2, 2.5, 4], 0.105, 0.27, 0.43),
    draw: notes([1.5, 1.5], 0.14, 0.19, 0.26),
    bed: bed.map((pitch, index) => ({ type: 'sine', from: root * pitch / 2, gain: 0.14 / (index + 1) })),
    'card-seat': [noise(0, 0.065, 0.34, 2800, 1060), tone(0.047, 0.05, 0.19, 1.82, 1.53)],
    'card-miss': [noise(0, 0.115, 0.32, 1500, 480), tone(0.025, 0.14, 0.35, 1.5, 0.8)],
    'card-score': notes([2, 2.5, 3], 0.083, 0.16, 0.35),
    'action-warning': [tone(0, 0.09, 0.35, 2.3), tone(0.135, 0.15, 0.45, 2.65, 2.3)],
    'action-contact': [noise(0, 0.085, 0.47, 2700, 560), tone(0, 0.12, 0.56, 1.25, 0.38, 'sine')],
    'action-avoidance': [noise(0, 0.125, 0.3, 430, 1800), tone(0.02, 0.11, 0.24, 1.1, 2.35, 'sine')],
    'builder-placement': [noise(0, 0.075, 0.45, 770, 490), tone(0.004, 0.104, 0.44, 0.9, 0.49, 'sine')],
    'builder-arrival': [tone(0, 0.11, 0.34, 2), tone(0.12, 0.19, 0.44, 2.5), tone(0.16, 0.16, 0.2, 3)],
    'builder-flood': [noise(0, 0.34, 0.46, 480, 1600), tone(0.045, 0.32, 0.33, 0.95, 0.47, 'sine')],
  };
}

export function audioRecipes(palette) {
  if (!Object.hasOwn(palettes, palette)) throw new Error(`unknown audio palette "${palette}"`);
  return makeRecipes(palettes[palette]);
}
