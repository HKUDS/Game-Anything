// Locale boot: both tables load up front so the language can switch live without losing the run.
(() => {
  const requested = new URLSearchParams(location.search).get('lang');
  const base = document.currentScript.src;
  const load = (lang) => fetch(new URL(`i18n/${lang}.json`, base)).then((response) => {
    if (!response.ok) throw new Error(`Cannot load locale ${lang}: HTTP ${response.status}`);
    return response.json();
  });
  // The switch names the other language in its own script (an endonym), so it is not in the tables.
  // From th the switch goes to en, so it reads EN.
  const OTHER = { en: '中文', 'zh-CN': 'EN', th: 'EN' };
  // th loads only when asked for, and falls back to the English table key by key.
  window.GAI18n = Promise.all([load('en'), load('zh-CN'), requested === 'th' ? load('th') : null]).then(([en, zh, th]) => {
    const tables = { en, 'zh-CN': zh };
    if (th) tables.th = th;
    const api = {
      lang: requested === 'zh-CN' || requested === 'th' ? requested : 'en',
      t(key, vars = {}) {
        const table = tables[api.lang];
        const source = Object.hasOwn(table, key) ? table : api.lang === 'th' && Object.hasOwn(en, key) ? en : null;
        if (!source) throw new Error(`Missing ${api.lang} translation: ${key}`);
        return source[key].replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? `{${name}}`));
      },
      set(lang) {
        api.lang = lang;
        document.documentElement.lang = lang;
        const url = new URL(location.href);
        url.searchParams.set('lang', lang);
        history.replaceState(null, '', url);
        for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = api.t(el.dataset.i18n);
        const toggle = document.getElementById('locale');
        if (toggle) toggle.textContent = OTHER[lang];
        document.title = api.t('title');
      },
    };
    api.set(api.lang);
    return api;
  });
})();
