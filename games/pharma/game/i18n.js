// Locale tables for both languages load up front so the in-game switch keeps the running night.
(() => {
  const requested = new URLSearchParams(location.search).get('lang');
  const autoLang = (requested, fallback = 'en') => ['en', 'zh-CN', 'vi'].includes(requested) ? requested : (navigator.language?.startsWith('vi') ? 'vi' : navigator.language?.startsWith('zh') ? 'zh-CN' : navigator.language?.startsWith('en') ? 'en' : fallback);
  const base = document.currentScript.src;
  const load = (lang) => fetch(new URL(`i18n/${lang}.json`, base)).then((response) => {
    if (!response.ok) throw new Error(`Cannot load locale ${lang}: HTTP ${response.status}`);
    return response.json();
  });
  window.GAI18n = Promise.all([load('en'), load('zh-CN'), load('vi')]).then(([en, zh, vi]) => {
    const tables = { en, 'zh-CN': zh, vi };
    const state = { lang: autoLang(requested) };
    function t(key, vars = {}) {
      const table = tables[state.lang];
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
      state.lang = ['en', 'zh-CN', 'vi'].includes(lang) ? lang : 'en';
      const url = new URL(location.href);
      url.searchParams.set('lang', state.lang);
      history.replaceState(null, '', url);
      apply();
    };
    apply();
    return t;
  });
})();
