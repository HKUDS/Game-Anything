// Keep the template on the shared shell and substitute only Story RPG's presentation hooks.
export function storyShell(source) {
  const replace = (before, after) => {
    if (!source.includes(before)) throw new Error('Story RPG shell hook moved: ' + before);
    source = source.replace(before, after);
  };
  replace("import { playCue } from './sound.js';", "import { audio, reveal } from './story-audio.mjs';\nimport { attachStoryWitness } from './story-witness.mjs';");
  replace('const G = kernel.api;', 'const G = kernel.api;\nattachStoryWitness(G, kernel.def.parameters);\nscene.decorateShell();');
  replace('  if (!G.step(id)) return;', '  const before = kernel.S.round;\n  if (!G.step(id)) return;');
  replace("  if (sound) playCue(kernel.S.ok ? (G.status() === 'won' ? 'won' : 'good') : 'miss', palette.wave);",
    '  reveal(id, kernel.S, G.status(), before);');
  replace("  return el;\n}\nconst roles", "  return scene.decorateStat(el, opts);\n}\nconst roles");
  replace("    text($('#mast h1'), t('title'));", "    text($('#mast h1'), t('title'));\n    text($('#mast .story-subtitle'), t('subtitle'));");
  replace('    motion: !reducedMotion.matches, status: G.status(), effect,',
    '    motion: !reducedMotion.matches, status: G.status(), effect, visualAge: clockNow - actionTime,');
  replace("    effect = null;", "    audio.reset();\n    audio.setBed(flow === 'playing');\n    effect = null;");
  replace("  if (sound) playCue('good', palette.wave);", '  void audio.setEnabled(sound);');
  replace("  flow = 'playing';\n  dirty = true;\n  draw(lastTime);",
    "  flow = 'playing';\n  audio.setBed(true);\n  dirty = true;\n  draw(lastTime);");
  replace("  flow = next ? 'paused' : 'playing';",
    "  flow = next ? 'paused' : 'playing';\n  if (next || document.hidden) audio.pause();\n  else audio.resume();");
  replace("ui.start.onclick = start;", `document.addEventListener('visibilitychange', () => {
  if (document.hidden || paused) audio.pause();
  else audio.resume();
});
ui.start.onclick = start;`);
  replace("        if (sound) playCue('miss', palette.wave);\n", '');
  return source.replace('Math.min(2, devicePixelRatio || 1)', 'Math.min(3, devicePixelRatio || 1)');
}
