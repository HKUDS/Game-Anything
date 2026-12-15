// Preserve the shared shell's UI and rules wiring while replacing its template audio hooks.
export function campShell(source) {
  const entries = [
    ["import { playCue } from './sound.js';", `import { audio, newRun, occurrence, reveal } from './camp-audio.js';
import nightWitness from './night-witness.js';`],
    ['window.__GA__ = G;', 'G.nightWitnesses = () => structuredClone(nightWitness);\nwindow.__GA__ = G;'],
    ['  if (!G.step(id)) return;', `  const before = kernel.def.env.observe(kernel.S);
  if (!G.step(id)) return;
  const at = occurrence();
  audio.emit({ role: 'ack', occurrence: at });`],
    ["  if (sound) playCue(kernel.S.ok ? (G.status() === 'won' ? 'won' : 'good') : 'miss', palette.wave);\n  draw(lastTime);",
      `  draw(lastTime);
  reveal({ id, before, after: kernel.def.env.observe(kernel.S), status: G.status(), at,
    witness: { result: $('#end h2'), action: ui.objects, feedback: ui.news, pressure: $('#stats .ledger') } });`],
    ["    if (event === 'reset') {", "    newRun();\n    audio.setBed(flow === 'playing');\n    if (event === 'reset') {"],
    ["ui.sound.onclick = () => {\n  sound = !sound;\n  if (sound) playCue('good', palette.wave);\n  dirty = true;\n};",
      `ui.sound.dataset.gaAudio = 'mute';
ui.sound.onclick = () => {
  sound = !sound;
  const at = occurrence();
  void audio.setEnabled(sound).then((enabled) => {
    if (!enabled || !sound) return;
    ui.sound.dataset.gaAudioOccurrence = at;
    audio.emit({ role: 'ack', occurrence: at });
  });
  dirty = true;
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden) audio.pause();
  else if (flow !== 'paused') void audio.resume();
});
window.addEventListener('pagehide', (event) => { if (!event.persisted) void audio.dispose(); });`],
    ["  flow = 'playing';\n  dirty = true;", `  flow = 'playing';
  audio.setBed(true);
  audio.emit({ role: 'ack', occurrence: occurrence() });
  dirty = true;`],
    ["  paused = next;\n  flow", "  if (next) audio.pause();\n  else if (!document.hidden) void audio.resume();\n  paused = next;\n  flow"],
    ["        if (sound) playCue('miss', palette.wave);\n", ''],
    ["    age: reducedMotion.matches ? 1200 : clockNow - actionTime,", "    age: clockNow - actionTime,"],
  ];
  for (const [before, after] of entries) {
    if (!source.includes(before)) throw new Error('Survival crafting shell hook changed: ' + before);
    source = source.replace(before, after);
  }
  return source.replace('Math.min(2, devicePixelRatio || 1)', '(devicePixelRatio || 1)');
}
