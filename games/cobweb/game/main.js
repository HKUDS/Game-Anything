const $ = (id) => document.getElementById(id);
// Resolve regional tags to a shipped table, preserving the Chinese writing system.
function language(tag) {
  try {
    const locale = new Intl.Locale(tag);
    if (locale.language === 'zh') return locale.maximize().script === 'Hant' ? 'zh-TW' : 'zh-CN';
    if (Object.hasOwn(locales, locale.language)) return locale.language;
  } catch {
    /* Invalid query parameter */
  }
  return 'en';
}
const lang = language(new URLSearchParams(location.search).get('lang') || navigator.language);
const t = locales[lang];
const sheepFarm = lang === 'ar' || lang === 'fa';
document.querySelector('.brand svg').innerHTML = sheepFarm
  ? '<path fill="#b9ada1" d="M17 18Q-1 13 2 28Q10 32 17 21M31 18Q49 13 46 28Q38 32 31 21"/>' +
    '<ellipse cx="24" cy="27" rx="14" ry="17" fill="#74645d"/>' +
    '<path fill="#fff9e8" d="M10 20Q2 9 14 9Q16 3 22 5Q30 0 34 8Q46 9 38 20Q33 24 28 20Q22 26 17 20Q14 23 10 20"/>' +
    '<g fill="white">' +
    '<circle cx="18" cy="27" r="2"/>' +
    '<circle cx="30" cy="27" r="2"/>' +
    '</g>' +
    '<path fill="#382e2c" d="M20 33h8l-4 4z"/>'
  : '<path fill="#f3a18a" d="M7 17 4 5l14 6q6-2 12 0l14-6-3 13q10 25-17 25T7 17"/>' +
    '<g fill="#203d33">' +
    '<circle cx="15" cy="22" r="2"/>' +
    '<circle cx="33" cy="22" r="2"/>' +
    '<rect x="14" y="26" width="20" height="12" rx="6"/>' +
    '</g>' +
    '<path stroke="#f3a18a" stroke-width="3" d="M21 30v4m6-4v4"/>';
document.documentElement.lang = lang;
document.documentElement.dir = ['ar', 'fa'].includes(lang) ? 'rtl' : 'ltr';
document.title = t.brand + ' · ' + t.title + ' v' + gameVersion;
$('version').textContent = 'v' + gameVersion;
document
  .querySelectorAll('[data-text]')
  .forEach((node) => (node.textContent = t[node.dataset.text]));
$('world').setAttribute('aria-label', t.world);
$('reset').title = t.reset;
$('reset').setAttribute('aria-label', t.reset);
const number = (n) => n.toLocaleString(lang, { maximumFractionDigits: 2 });
const euros = new Intl.NumberFormat(lang, {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 0,
});
const euro = (n) => euros.format(n);
const pigs = (n) => number(n) + ' ' + (n === 1 ? t.pig : t.pigs);
const month = (n) => t.month + ' ' + number(n);
const value = (id) => Number($(id).value);
// Move the same buttons so resizing preserves focus order and simulation state.
const narrowFarm = matchMedia('(max-width:1050px)');
const controls = document.querySelector('.controls');
function placeControls() {
  if (narrowFarm.matches) document.querySelector('.scene').after(controls);
  else $('note').after(controls);
}
narrowFarm.addEventListener('change', placeControls);
placeControls();
let market,
  timer,
  page = 0;
let unlocked = 1;
try {
  unlocked = Math.min(10, Math.max(1, Number(localStorage.getItem('cobweb.level')) || 1));
} catch {}
const mode = $('mode');
mode.setAttribute('aria-label', t.level + ' / ' + t.free);
mode.add(new Option(t.free, '0'));
levels.forEach((_, i) => mode.add(new Option(t.level + ' ' + number(i + 1), String(i + 1))));
// Only the highest unlocked level persists. A new attempt always gets fresh accounts.
function unlock(n) {
  unlocked = Math.max(unlocked, Math.min(n, levels.length));
  for (const opt of mode.options) opt.disabled = Number(opt.value) > unlocked;
  try {
    localStorage.setItem('cobweb.level', String(unlocked));
  } catch {}
}
unlock(unlocked);
mode.value = String(unlocked);
let labValues = [6, 4, 0.3];
mode.onchange = () => {
  if (market.limit === Infinity) labValues = ['delay', 'reaction', 'slope'].map(value);
  if (!value('mode'))
    ['delay', 'reaction', 'slope'].forEach((id, i) => ($(id).value = labValues[i]));
  restart();
};
function finished() {
  return market.history.length - 1 === market.limit;
}
// Compare displayed cents so a hidden fractional cent cannot break a tie.
function victory() {
  const m = market.history.at(-1);
  return Math.round(m.cash * 100) > Math.round(m.best * 100);
}
$('advance').onclick = () => {
  if (victory() && value('mode') < levels.length) mode.value = String(value('mode') + 1);
  else if (victory()) mode.value = '0';
  mode.onchange();
};
drawFarm();
// Rebuild the production queue and clear results without resetting unlocked levels.
function restart() {
  pause();
  const level = levels[value('mode') - 1];
  if (level?.[4] && !market?.lastPriceOnly) $('own').value = 100;
  if (level) {
    ['delay', 'reaction', 'slope'].forEach((id, i) => ($(id).value = level[i]));
  }
  market = createMarket(value('delay'), value('slope'), level ? 120 : Infinity, level?.[3], level?.[4]);
  $('goal').textContent = level ? t.goal : t.intro;
  $('rules').textContent = t.rules.replace('{cost}', number(market.cost));
  $('rivals').textContent = t.periods + ' · ' + (market.lastPriceOnly ? number(1) : windows.map(number).join(', '));
  $('initial').textContent = level ? t.opening + ' · ' + number(83) : t.initial;
  $('reaction').disabled = $('slope').disabled = !!level;
  render();
}
// Update the farm from the latest quote. Rendering never advances simulation time.
function render() {
  const m = market.history.at(-1),
    delay = value('delay');
  const level = value('mode'),
    done = finished();
  const selling = m.month + delay >= market.limit;
  $('month').textContent =
    month(Math.min(m.month + 1, market.limit)) + (level ? ' / ' + number(120) : '');
  $('result').hidden = !done;
  $('step').disabled = $('run').disabled = done;
  $('own').disabled = selling;
  if (done) {
    pause();
    const won = victory();
    if (won) unlock(level + 1);
    $('score').textContent = won ? (level === 10 ? t.complete : t.won) : t.retry;
    $('gap').textContent = t.mine + ' ' + euro(m.cash) + ' · ' + t.best + ' ' + euro(m.best);
    $('advance').textContent = won ? (level === 10 ? t.free : t.advance) : t.retry;
  }
  $('cash').textContent = euro(m.cash);
  $('price').textContent = euro(done ? market.history.at(-2).price : m.price);
  $('currentMonth').textContent = $('month').textContent;
  $('currentPrice').textContent = $('price').textContent;
  $('supply').textContent = pigs(done ? market.history.at(-2).supply : m.supply);
  $('quantity').textContent = pigs(selling ? 0 : value('own'));
  $('cost').textContent = selling
    ? t.sellout
    : t.cost
        .replace('{0}', euro(value('own') * market.cost))
        .replace('{1}', number(m.month + 1 + delay));
  $('duration').textContent =
    number(delay) +
    ' ' +
    (delay === 1 && !['zh-CN', 'zh-TW', 'ja', 'ko', 'ru'].includes(lang) ? t.month : t.months);
  $('rate').textContent = number(value('reaction')) + ' ' + t.pigs + '/€';
  $('sensitivity').textContent = euro(value('slope')) + '/' + t.pig;
  $('delay').disabled = !!level || m.month > 0;
  $('note').textContent = level
    ? t.pig + ' · ' + euro(market.cost)
    : m.month
      ? t.resetDelay
      : t.choose;
  const stock = market.queue.reduce((sum, c) => sum + c.own, 0);
  $('status').textContent = t.stock + ' ' + number(stock) + ' · ' + t.ready + ' ' + number(m.own);
  drawHerd(market.queue);
}
function step() {
  market.step(value('own'), value('reaction'), value('slope'));
  render();
}
function pause() {
  clearInterval(timer);
  timer = null;
  $('run').textContent = '▶ ' + t.start;
}
$('run').onclick = () => {
  if (timer) return pause();
  step();
  if (finished()) return;
  timer = setInterval(step, 950);
  $('run').textContent = 'Ⅱ ' + t.pause;
};
$('reset').onclick = restart;
$('step').onclick = () => {
  pause();
  step();
};
for (const id of ['own', 'delay', 'reaction', 'slope']) {
  $(id).oninput = () => (market.history.length === 1 ? restart() : render());
}
// Reading a report pauses automatic trading until the player explicitly resumes.
function switchScreen() {
  pause();
  const office = $('book').hidden;
  $('farm').hidden = office;
  $('book').hidden = !office;
  $('office').textContent = office ? t.farm + ' ↙' : t.office + ' ↗';
  if (office) report();
  window.scrollTo(0, 0);
}
$('office').onclick = $('door').onclick = switchScreen;
$('next').onclick = () => {
  page = (page + 1) % 4;
  report();
};
$('prev').onclick = () => {
  page = (page + 3) % 4;
  report();
};
const pages = [
  [t.price, 'price', t.priceInfo, 200],
  [t.supply, 'supply', t.supplyInfo, 1000],
  [t.cash, 'cash', t.cashInfo, 100000],
  [t.web, 'price', t.webInfo, 200],
];
// Market charts use observed prices and quantities. The account chart tracks settlements.
function report() {
  const [title, key, caption, base] = pages[page];
  const web = page === 3;
  // Balances include the opening account and all monthly settlements.
  const history = finished() && key !== 'cash' ? market.history.slice(0, -1) : market.history;
  // Keep the full history for the other reports while limiting clutter in the cobweb.
  const rows = web ? history.slice(-24) : history;
  const last = rows.at(-1);
  $('title').textContent = title;
  $('caption').textContent = caption.replace('{cost}', number(market.cost));
  const reading =
    key === 'cash'
      ? t.mine + ' ' + euro(last.cash) + ' · Ø ' + t.average + ' ' + euro(last.rivalCash)
      : key === 'supply'
        ? pigs(last.supply)
        : (web ? pigs(last.supply) + ' · ' : '') + euro(last[key]);
  $('reading').textContent = month(last.month + (key === 'cash' ? 0 : 1)) + ' · ' + reading;
  if (key === 'cash') {
    const legend = document.createElement('span');
    legend.id = 'leader';
    legend.textContent = ' · ' + t.best + ' ' + euro(last.best);
    $('reading').append(legend);
  }
  if (web)
    $('caption').textContent =
      month(rows[0].month + 1) + '–' + number(last.month + 1) + ' · ' + caption;
  $('page').textContent = number(page + 1) + ' / ' + number(4);
  const xs = rows.map((m) => (web ? m.supply : m.month + (key === 'cash' ? 0 : 1)));
  const ys = rows.map((m) => m[key]);
  const width = window.innerWidth < 650 ? 490 : 800;
  const left = 103,
    right = width - 24;
  const xmin = web ? Math.min(700, ...xs) : xs[0];
  const xmax = web ? Math.max(1300, ...xs) : Math.max(xmin + 12, xs.at(-1));
  const rivals = key === 'cash' ? rows.map((m) => m.rivalCash) : [];
  // The leading farm can change from month to month. Scale the chart for every series.
  const leaders = key === 'cash' ? rows.map((m) => m.best) : [];
  const pad = [40, 200, 10000, 70][page];
  const low = Math.min(base - pad, ...ys, ...rivals, ...leaders);
  const high = Math.max(base + pad, ...ys, ...rivals, ...leaders);
  const unit = Math.pow(10, Math.floor(Math.log10((high - low) / 4)));
  const gap = Math.ceil((high - low) / 4 / unit) * unit;
  const bottom = Math.floor(low / gap) * gap,
    top = Math.ceil(high / gap) * gap;
  const X = (x) => left + ((x - xmin) / (xmax - xmin)) * (right - left);
  const Y = (y) => 290 - ((y - bottom) / (top - bottom)) * 255;
  const label = (x, y, t, align = 'middle') =>
    '<text x="' +
    x +
    '" y="' +
    y +
    '" text-anchor="' +
    align +
    '" fill="#365547" font-size="16">' +
    t +
    '</text>';
  const line = (x, y, a, b, color, dash = '') =>
    '<path d="M' +
    x +
    ' ' +
    y +
    ' L' +
    a +
    ' ' +
    b +
    '" stroke="' +
    color +
    '" stroke-width="2" stroke-dasharray="' +
    dash +
    '"/>';
  let svg = label(left, 19, key === 'supply' ? t.pigs : '€', 'start');
  for (let i = bottom; i <= top; i += gap) {
    svg += label(left - 10, Y(i) + 5, number(i), 'end') + line(left, Y(i), right, Y(i), '#dbe1cf');
  }
  for (let i = 0; i <= 4; i++) {
    const x = Math.round(xmin + (i * (xmax - xmin)) / 4);
    svg += label(X(x), 316, number(x));
  }
  svg += label((left + right) / 2, 351, web ? t.supply : t.month);
  if (!web && key !== 'cash') svg += line(left, Y(base), right, Y(base), '#d67535', '6 6');
  if (rivals.length) {
    const lead = leaders
      .map((balance, i) => (i ? 'L' : 'M') + X(xs[i]) + ' ' + Y(balance))
      .join(' ');
    svg += '<path d="' + lead + '" stroke="#c56c32" stroke-width="2.5" fill="none"/>';
    const comparison = rivals
      .map((balance, i) => (i ? 'L' : 'M') + X(xs[i]) + ' ' + Y(balance))
      .join(' ');
    svg +=
      '<path d="' +
      comparison +
      '" stroke="#799eba" stroke-width="2.5" stroke-dasharray="7 4" fill="none"/><circle cx="' +
      X(xs.at(-1)) +
      '" cy="' +
      Y(rivals.at(-1)) +
      '" r="5" fill="#799eba"/>';
  }
  if (web)
    xs.forEach((x, i) => {
      svg +=
        '<circle cx="' +
        X(x) +
        '" cy="' +
        Y(ys[i]) +
        '" r="4" fill="#1b7353"><title>' +
        month(rows[i].month + 1) +
        ' · ' +
        pigs(x) +
        ' · ' +
        euro(ys[i]) +
        '</title></circle>';
    });
  let path = '';
  xs.forEach((x, i) => {
    path +=
      i === 0
        ? 'M' + X(x) + ' ' + Y(ys[i])
        : web
          ? ' H' + X(x) + ' V' + Y(ys[i])
          : ' L' + X(x) + ' ' + Y(ys[i]);
  });
  svg +=
    '<path d="' +
    path +
    '" stroke="#1b7353" stroke-width="3" fill="none" stroke-linejoin="round"/><circle cx="' +
    X(xs.at(-1)) +
    '" cy="' +
    Y(ys.at(-1)) +
    '" r="6" fill="#1b7353"/>';
  $('chart').setAttribute('viewBox', '0 0 ' + width + ' 360');
  $('chart').setAttribute('aria-label', title + ' – ' + $('reading').textContent);
  $('chart').innerHTML = svg;
}
window.onresize = () => {
  if (!$('book').hidden) report();
};
restart();
