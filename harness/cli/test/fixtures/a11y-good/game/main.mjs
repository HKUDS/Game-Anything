const lang = new URLSearchParams(location.search).get('lang') === 'zh-CN' ? 'zh-CN' : 'en';
const words = await fetch(`i18n/${lang}.json`).then((response) => response.json());
const el = (id) => document.getElementById(id);
document.documentElement.lang = lang;
document.querySelector('h1').textContent = document.title = words.title;
el('goal').textContent = words.goal;
for (const [id, key] of Object.entries({ crate: 'sort', start: 'start', pause: 'pause', resume: 'resume',
  reset: 'reset', retry: 'retry', sound: 'sound' })) el(id).textContent = words[key];
el('painted-label').textContent = words.sign;
const paint = document.querySelector('canvas').getContext('2d');
paint.fillStyle = '#f6d79f';
paint.fillRect(0, 0, 240, 60);

let sorted = 0;
let phase = 'ready';
const action = { id: 'sort' };
const game = {
  version: 1,
  reset() { sorted = 0; render(); },
  state: () => ({ sorted }),
  status: () => sorted === 2 ? 'won' : 'playing',
  legalActions: () => sorted === 2 ? [] : [action],
  step(move) {
    if (move.id === action.id && phase === 'playing' && game.status() === 'playing') sorted++;
    if (game.status() === 'won') phase = 'ended';
    render();
  },
};
function render() {
  document.documentElement.dataset.gaState = phase;
  el('status').textContent = words.progress[sorted];
  el('start').hidden = phase !== 'ready';
  el('crate').hidden = phase !== 'playing';
  el('pause').hidden = phase !== 'playing';
  el('retry').hidden = phase !== 'ended';
  el('menu').hidden = phase !== 'paused';
}
el('start').onclick = () => {
  phase = 'playing';
  render();
  el('crate').focus();
};
el('crate').onclick = () => {
  game.step(action);
  if (phase === 'ended') el('retry').focus();
};
el('pause').onclick = () => {
  phase = 'paused';
  render();
  el('resume').focus();
};
el('menu').onkeydown = (event) => {
  if (event.key !== 'Tab') return;
  event.preventDefault();
  el(document.activeElement === el('resume') ? 'reset' : 'resume').focus();
};
el('resume').onclick = () => {
  phase = 'playing';
  render();
  el('pause').focus();
};
el('reset').onclick = () => {
  phase = 'ready';
  game.reset();
  el('start').focus();
};
el('retry').onclick = () => {
  phase = 'playing';
  game.reset();
  el('crate').focus();
};
game.reset();
window.__GA__ = game;
