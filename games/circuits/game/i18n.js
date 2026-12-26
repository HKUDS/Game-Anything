// Locale boot. Both tables load up front so the language can switch live without losing the run.
(() => {
  const requested = new URLSearchParams(location.search).get('lang');
  const base = document.currentScript.src;
  const load = (lang) => fetch(new URL(`i18n/${lang}.json`, base)).then((response) => {
    if (!response.ok) throw new Error(`Cannot load locale ${lang}: HTTP ${response.status}`);
    return response.json();
  });
  // th loads only when asked for, and falls back to the English table key by key.
  window.GAI18n = Promise.all([load('en'), load('zh-CN'), requested === 'th' ? load('th') : null]).then(([en, zh, th]) => {
    const tables = { en, 'zh-CN': zh };
    if (th) tables.th = th;
    const I = { lang: requested === 'zh-CN' || requested === 'th' ? requested : 'en' };
    I.t = (key, vars = {}) => {
      const find = (table) => key.split('.').reduce((node, part) => (node && Object.hasOwn(node, part) ? node[part] : undefined), table);
      let value = find(tables[I.lang]);
      if (value === undefined && I.lang === 'th') value = find(tables.en);
      if (value === undefined) throw new Error(`Missing ${I.lang} translation: ${key}`);
      if (typeof value !== 'string') return value;
      return value.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? `{${name}}`));
    };
    // The switch names the other language in that language's own table (its endonym).
    I.other = () => (I.lang === 'en' ? 'zh-CN' : 'en');
    I.otherName = () => tables[I.other()].lang;
    I.apply = () => {
      document.documentElement.lang = I.lang;
      for (const element of document.querySelectorAll('[data-i18n]')) element.textContent = I.t(element.dataset.i18n);
      for (const element of document.querySelectorAll('[data-i18n-label]')) element.setAttribute('aria-label', I.t(element.dataset.i18nLabel));
    };
    I.set = (lang) => {
      I.lang = lang;
      const url = new URL(location.href);
      url.searchParams.set('lang', lang);
      history.replaceState(null, '', url);
      I.apply();
    };
    I.apply();
    return I;
  });
})();
