export function roomShell(source) {
  function patch(before, after) {
    if (source.split(before).length !== 2) throw new Error('Room shell integration point moved: ' + before);
    source = source.replace(before, after);
  }
  patch("import { playCue } from './sound.js';", `import { roomAudio } from './room-audio.mjs';
import witness from './structure-witness.json' with { type: 'json' };
const audio = roomAudio();`);
  patch('window.__GA__ = G;', `const { structureParameters, setStructureParameter } = kernel.def;
Object.assign(G, { structureWitness: () => structuredClone(witness), structureParameters, setStructureParameter });
window.__GA__ = G;`);
  patch("  if (!G.step(id)) return;", `  const before = { time: kernel.S.time, round: kernel.S.round };
  if (!G.step(id)) return;
  audio.reveal(kernel.S, G.status(), before, config, true);`);
  patch("  if (sound) playCue(kernel.S.ok ? (G.status() === 'won' ? 'won' : 'good') : 'miss', palette.wave);", '');
  patch("stat(t(scene.roundKey, { round, total: config.rounds }), { style: 'round' });",
    "scene.readout(stat(t(scene.roundKey, { round, total: config.rounds }), { style: 'round' }), 'round');");
  patch("    stat(t('deadline', { round: config.rounds, good: S.good, target: S.target }), {",
    "    scene.readout(stat(t('deadline', { round: config.rounds, good: S.good, target: S.target }), {");
  patch("deadline: { due: config.rounds, target: S.target } },\n    });",
    "deadline: { due: config.rounds, target: S.target } },\n    }), 'quota');");
  patch('motion: !reducedMotion.matches, status: G.status(), effect,',
    'motion: !reducedMotion.matches, status: G.status(), flow, effect, renderAge: clockNow - actionTime,');
  patch('let prevRound = 0;', 'let prevRound = 0;\nlet prevTime, prevGood;');
  patch("  if (event === 'reset' || event === 'restore') {", `  if (event === 'reset' || event === 'restore') {
    audio.reset(flow === 'playing');
    ({ time: prevTime, good: prevGood } = kernel.S);`);
  patch("effect = { id: action.id, good: S.ok, newRound: S.round !== prevRound };",
    `effect = { id: action.id, good: S.ok, newRound: S.round !== prevRound, notice: S.notice, guest: announcementGuest,
      timeDelta: S.time - prevTime, orderDelta: S.good - prevGood };
    ({ time: prevTime, good: prevGood } = S);`);
  patch("  if (sound) playCue('good', palette.wave);", "  void audio.enable(sound);");
  patch("  void audio.enable(sound);\n  dirty = true;\n};", `  void audio.enable(sound);
  dirty = true;
};
document.addEventListener('visibilitychange', () => audio.pause(document.hidden || flow === 'paused'));
window.addEventListener('pagehide', (event) => event.persisted ? audio.pause(true) : audio.dispose());
window.addEventListener('pageshow', (event) => { if (event.persisted) audio.pause(flow === 'paused'); });`);
  patch("  flow = 'playing';\n  dirty = true;", "  flow = 'playing';\n  audio.start();\n  dirty = true;");
  patch("  flow = next ? 'paused' : 'playing';", "  flow = next ? 'paused' : 'playing';\n  audio.pause(next || document.hidden);");
  patch("        const round = kernel.S.round;\n        G.step('wait');\n        wallClock = kernel.S.round === round ? wallClock - cost : 0;\n        if (sound) playCue('miss', palette.wave);",
    `        const before = { time: kernel.S.time, round: kernel.S.round };
        if (G.step('wait')) audio.reveal(kernel.S, G.status(), before, config, false);
        wallClock = kernel.S.round === before.round ? wallClock - cost : 0;`);
  patch('strings: tutorialStrings(), onReplay: restart', 'strings: tutorialStrings(), targetFor: scene.guideTarget, onReplay: restart');
  return source;
}
