// Locale boot. Both tables load up front so the language can switch live without losing the run.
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
    const I = { lang: autoLang(requested) };
    I.t = (key, vars = {}) => {
      const table = tables[I.lang];
      const value = key.split('.').reduce((node, part) => (node && Object.hasOwn(node, part) ? node[part] : undefined), table);
      if (value === undefined) throw new Error(`Missing ${I.lang} translation: ${key}`);
      if (typeof value !== 'string') return value;
      return value.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? `{${name}}`));
    };
    // The switch names the other language in that language's own table (its endonym).
    I.other = () => ({ en: 'zh-CN', 'zh-CN': 'vi', vi: 'en' })[I.lang];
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
