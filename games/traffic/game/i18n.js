// Locale tables for zh-CN and en. Rules emit stable keys only; the view switches language in place.
(() => {
  const base = document.currentScript.src;
  const requested = new URLSearchParams(location.search).get('lang');
  const tables = {};

  function fetchTable(lang) {
    tables[lang] = tables[lang] || fetch(new URL(`i18n/${lang}.json`, base)).then((response) => {
      if (!response.ok) throw new Error(`Cannot load locale ${lang}: HTTP ${response.status}`);
      return response.json();
    });
    return tables[lang];
  }

  function load(lang) {
    lang = lang === 'zh-CN' || lang === 'th' ? lang : 'en';
    // th falls back to the English table for any key th.json does not have yet.
    return Promise.all([fetchTable(lang), lang === 'th' ? fetchTable('en') : null]).then(([table, fallback]) => {
      function t(key, vars = {}) {
        const source = Object.hasOwn(table, key) ? table : fallback && Object.hasOwn(fallback, key) ? fallback : null;
        if (!source) throw new Error(`Missing ${lang} translation: ${key}`);
        return source[key].replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? `{${name}}`));
      }
      t.lang = lang;
      document.documentElement.lang = lang;
      for (const element of document.querySelectorAll('[data-i18n]')) element.textContent = t(element.dataset.i18n);
      for (const element of document.querySelectorAll('[data-i18n-label]')) {
        element.setAttribute('aria-label', t(element.dataset.i18nLabel));
      }
      return t;
    });
  }
  window.GALocale = { load };
  window.GAI18n = load(requested);
})();
