// Browser locale boot for a standalone package. Rules only emit stable message keys.
(() => {
  const requested = new URLSearchParams(location.search).get('lang');
  const lang = requested === 'zh-CN' || requested === 'th' ? requested : 'en';
  document.documentElement.lang = lang;
  const base = document.currentScript.src;
  const load = (code) => fetch(new URL(`i18n/${code}.json`, base)).then((response) => {
    if (!response.ok) throw new Error(`Cannot load locale ${code}: HTTP ${response.status}`);
    return response.json();
  });

  // th falls back to the English table for any key th.json does not have yet.
  window.GAI18n = Promise.all([load(lang), lang === 'th' ? load('en') : null])
    .then(([table, fallback]) => {
      function t(key, vars = {}) {
        const source = Object.hasOwn(table, key) ? table : fallback && Object.hasOwn(fallback, key) ? fallback : null;
        if (!source) throw new Error(`Missing ${lang} translation: ${key}`);
        return source[key].replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? `{${name}}`));
      }

      for (const element of document.querySelectorAll('[data-i18n]')) {
        element.textContent = t(element.dataset.i18n);
      }
      for (const element of document.querySelectorAll('[data-i18n-label]')) {
        element.setAttribute('aria-label', t(element.dataset.i18nLabel));
      }
      return t;
    });
})();
