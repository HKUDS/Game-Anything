// Keep start, pause, input and history on the shared scene shell.
export function rogueliteShell(source) {
  const patches = [
    ["import { playCue } from './sound.js';", "import { audio, reveal, timeline } from './run-audio.mjs';"],
    ["  if (!G.step(id)) return;\n  wallClock = 0;\n  if (sound) playCue(kernel.S.ok ? (G.status() === 'won' ? 'won' : 'good') : 'miss', palette.wave);\n  draw(lastTime);",
      `  const before = G.state();
  if (!G.step(id)) return;
  wallClock = 0;
  draw(lastTime);
  const pressure = !scene.underPressure(before) && scene.underPressure(kernel.S);
  reveal({ id, before, after: kernel.S, status: G.status(), pressure });`],
    ["    age: reducedMotion.matches ? 1200 : clockNow - actionTime,", "    age: reducedMotion.matches ? 1200 : clockNow - actionTime,\n    elapsed: clockNow - actionTime,"],
    ["let prevRound = 0;", "let prevRound = 0;\nlet previous;"],
    ["    prevRound = kernel.S.round;", "    prevRound = kernel.S.round;\n    previous = kernel.S;\n    audio.reset();\n    audio.setBed(flow === 'playing' && kernel.S.mode === 'fight');"],
    ["    effect = { id: action.id, good: S.ok, newRound: S.round !== prevRound };",
      `    const target = Array.from(ui.objects.children).find((element) => element.dataset.gaAction === action.id);
    const rect = target?.getBoundingClientRect();
    const from = rect && action.id !== 'wait' ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : undefined;
    const intent = previous.encounter.intents[(previous.beat + previous.path) % 4];
    const tool = action.id.startsWith('card-') ? (Number(action.id.at(-1)) + previous.encounter.hand + previous.beat) % 4 : undefined;
    effect = { id: action.id, good: S.ok, newRound: S.round !== prevRound, mode: previous.mode, intent, tool, from };
    previous = { mode: S.mode, beat: S.beat, path: S.path, encounter: S.encounter };`],
    ["    previous = kernel.S;", "    previous = G.state();"],
    ["  if (sound) playCue('good', palette.wave);", "  void audio.setEnabled(sound);"],
    ["  flow = 'playing';\n  dirty = true;\n  draw(lastTime);", "  flow = 'playing';\n  syncAudio();\n  dirty = true;\n  draw(lastTime);"],
    ["  flow = next ? 'paused' : 'playing';", "  flow = next ? 'paused' : 'playing';\n  syncAudio();"],
    ["        if (sound) playCue('miss', palette.wave);", ''],
    ["ui.start.onclick = start;", `const syncAudio = () => timeline({ flow: flow === 'playing' && kernel.S.mode !== 'fight' ? 'rest' : flow, hidden: document.hidden });
document.addEventListener('visibilitychange', syncAudio);
addEventListener('pagehide', (event) => { if (!event.persisted) void audio.dispose(); });
ui.start.onclick = start;`],
  ];
  for (const [before, after] of patches) {
    if (!source.includes(before)) throw new Error('Card roguelite shell hook is missing: ' + before);
    source = source.replace(before, after);
  }
  return source;
}
