// Locale tables for the page. Rules emit stable message keys; the view translates them.
// The language can switch live without losing the flight.
(() => {
  const params = new URLSearchParams(location.search);
  const base = document.currentScript.src;
  let lang = params.get('lang') === 'zh-CN' || params.get('lang') === 'th' ? params.get('lang') : 'en';
  let table = {};
  let fallback = null;
  const listeners = [];

  function t(key, vars = {}) {
    const source = Object.hasOwn(table, key) ? table : fallback && Object.hasOwn(fallback, key) ? fallback : null;
    if (!source) throw new Error(`Missing ${lang} translation: ${key}`);
    return source[key].replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? `{${name}}`));
  }

  function apply() {
    document.documentElement.lang = lang;
    for (const element of document.querySelectorAll('[data-i18n]')) element.textContent = t(element.dataset.i18n);
    for (const element of document.querySelectorAll('[data-i18n-label]')) element.setAttribute('aria-label', t(element.dataset.i18nLabel));
  }

  async function fetchTable(code) {
    const response = await fetch(new URL(`i18n/${code}.json`, base));
    if (!response.ok) throw new Error(`Cannot load locale ${code}: HTTP ${response.status}`);
    return response.json();
  }

  async function load(next) {
    // th falls back to the English table for any key th.json does not have yet.
    [table, fallback] = await Promise.all([fetchTable(next), next === 'th' ? fetchTable('en') : null]);
    lang = next;
    apply();
    listeners.forEach((listener) => listener(lang));
  }

  window.GALocale = {
    t,
    get lang() { return lang; },
    on(listener) { listeners.push(listener); },
    async set(next) {
      await load(next);
      const url = new URL(location.href);
      url.searchParams.set('lang', next);
      history.replaceState(null, '', url);
    },
  };
  window.GAI18n = load(lang).then(() => t);
})();
