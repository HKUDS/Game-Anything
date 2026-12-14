// Locale tables for both languages load up front so the in-game switch keeps the running night.
(() => {
  const requested = new URLSearchParams(location.search).get('lang');
  const base = document.currentScript.src;
  const load = (lang) => fetch(new URL(`i18n/${lang}.json`, base)).then((response) => {
    if (!response.ok) throw new Error(`Cannot load locale ${lang}: HTTP ${response.status}`);
    return response.json();
  });
  window.GAI18n = Promise.all([load('en'), load('zh-CN'), requested === 'th' ? load('th') : null]).then(([en, zh, th]) => {
    const tables = { en, 'zh-CN': zh, ...(th && { th }) };
    const pick = (lang) => (lang === 'zh-CN' || (lang === 'th' && tables.th) ? lang : 'en');
    const state = { lang: pick(requested) };
    function t(key, vars = {}) {
      // th falls back to the English table for any key th.json does not have yet.
      const table = state.lang === 'th' && !Object.hasOwn(tables.th, key) ? tables.en : tables[state.lang];
      if (!Object.hasOwn(table, key)) throw new Error(`Missing ${state.lang} translation: ${key}`);
      return table[key].replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? `{${name}}`));
    }
    function apply() {
      document.documentElement.lang = state.lang;
      document.title = t('title');
      for (const element of document.querySelectorAll('[data-i18n]')) element.textContent = t(element.dataset.i18n);
      for (const element of document.querySelectorAll('[data-i18n-label]')) element.setAttribute('aria-label', t(element.dataset.i18nLabel));
    }
    t.lang = () => state.lang;
    t.set = (lang) => {
      state.lang = pick(lang);
      const url = new URL(location.href);
      url.searchParams.set('lang', state.lang);
      history.replaceState(null, '', url);
      apply();
    };
    apply();
    return t;
  });
})();
