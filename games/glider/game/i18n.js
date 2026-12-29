// Locale tables for the page. Rules emit stable message keys; the view translates them.
// The language can switch live without losing the flight.
(() => {
  const params = new URLSearchParams(location.search);
  const base = document.currentScript.src;
  const autoLang = (requested, fallback = 'en') => ['en', 'zh-CN', 'vi'].includes(requested) ? requested : (navigator.language?.startsWith('vi') ? 'vi' : navigator.language?.startsWith('zh') ? 'zh-CN' : navigator.language?.startsWith('en') ? 'en' : fallback);
  let lang = autoLang(params.get('lang'));
  let table = {};
  const listeners = [];

  function t(key, vars = {}) {
    if (!Object.hasOwn(table, key)) throw new Error(`Missing ${lang} translation: ${key}`);
    return table[key].replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? `{${name}}`));
  }

  function apply() {
    document.documentElement.lang = lang;
    for (const element of document.querySelectorAll('[data-i18n]')) element.textContent = t(element.dataset.i18n);
    for (const element of document.querySelectorAll('[data-i18n-label]')) element.setAttribute('aria-label', t(element.dataset.i18nLabel));
  }

  async function load(next) {
    const response = await fetch(new URL(`i18n/${next}.json`, base));
    if (!response.ok) throw new Error(`Cannot load locale ${next}: HTTP ${response.status}`);
    table = await response.json();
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
