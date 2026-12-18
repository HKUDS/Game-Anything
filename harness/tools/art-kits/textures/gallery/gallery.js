import { DEFAULT_PALETTES, TEXTURES, textureDataURL } from '../textures.js';

const $ = (id) => document.getElementById(id);
const palettes = structuredClone(DEFAULT_PALETTES);
let selected = TEXTURES[0];

function draw(name) {
  const url = textureDataURL(name, { seed: Number($('seed').value) || 0, size: Number($('size').value), palette: palettes[name] });
  document.querySelector(`[data-name="${name}"] .swatch`).style.backgroundImage = `url(${url})`;
}

function select(name) {
  selected = name;
  document.querySelectorAll('figure').forEach((f) => f.classList.toggle('on', f.dataset.name === name));
  $('editing').textContent = `${name}:`;
  for (const role of ['base', 'dark', 'light', 'accent']) $(role).value = palettes[name][role];
}

for (const name of TEXTURES) {
  const figure = document.createElement('figure');
  figure.dataset.name = name;
  figure.innerHTML = `<div class="swatch"></div><figcaption>${name}</figcaption>`;
  figure.addEventListener('click', () => select(name));
  $('grid').append(figure);
}
for (const role of ['base', 'dark', 'light', 'accent']) {
  $(role).addEventListener('input', (e) => { palettes[selected][role] = e.target.value; draw(selected); });
}
for (const id of ['seed', 'size']) $(id).addEventListener('change', () => TEXTURES.forEach(draw));
TEXTURES.forEach(draw);
select(selected);
