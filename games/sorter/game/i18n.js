// Locale tables for the view. Rules only emit stable message keys; every player-facing string lives
// in i18n/<lang>.json. `GAI18nLoad(lang)` lets the page switch language live without losing the run.
(() => {
  const base = document.currentScript.src;
  const pick = (lang) => (lang === 'zh-CN' || lang === 'th' ? lang : 'en');
  const fetchTable = (lang) => fetch(new URL(`i18n/${lang}.json`, base))
    .then((response) => {
      if (!response.ok) throw new Error(`Cannot load locale ${lang}: HTTP ${response.status}`);
      return response.json();
    });
  function load(lang) {
    lang = pick(lang);
    // th falls back to the English table for any key th.json does not have yet.
    return Promise.all([fetchTable(lang), lang === 'th' ? fetchTable('en') : null])
      .then(([table, fallback]) => {
        function t(key, vars = {}) {
          const source = Object.hasOwn(table, key) ? table : fallback && Object.hasOwn(fallback, key) ? fallback : null;
          if (!source) throw new Error(`Missing ${lang} translation: ${key}`);
          return source[key].replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? `{${name}}`));
        }
        t.lang = lang;
        document.documentElement.lang = lang;
        for (const element of document.querySelectorAll('[data-i18n]')) element.textContent = t(element.dataset.i18n);
        for (const element of document.querySelectorAll('[data-i18n-label]')) element.setAttribute('aria-label', t(element.dataset.i18nLabel));
        return t;
      });
  }
  window.GAI18nLoad = load;
  window.GAI18n = load(new URLSearchParams(location.search).get('lang'));
})();
