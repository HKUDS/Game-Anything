// Locale boot. Rules only emit stable keys; both tables load so the language can switch live.
(() => {
  const requested = new URLSearchParams(location.search).get('lang');
  const autoLang = (requested, fallback = 'en') => ['en', 'zh-CN', 'vi'].includes(requested) ? requested : (navigator.language?.startsWith('vi') ? 'vi' : navigator.language?.startsWith('zh') ? 'zh-CN' : navigator.language?.startsWith('en') ? 'en' : fallback);
  const base = document.currentScript.src;
  const load = (lang) => fetch(new URL(`i18n/${lang}.json`, base)).then((r) => {
    if (!r.ok) throw new Error(`Cannot load locale ${lang}: HTTP ${r.status}`);
    return r.json();
  });
  window.GAI18n = Promise.all([load('en'), load('zh-CN'), load('vi')]).then(([en, zh, vi]) => {
    const tables = { en, 'zh-CN': zh, vi };
    const I = {
      lang: autoLang(requested),
      t(key, vars = {}) {
        const table = tables[I.lang];
        if (!Object.hasOwn(table, key)) throw new Error(`Missing ${I.lang} translation: ${key}`);
        return table[key].replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? `{${name}}`));
      },
      has: (key) => Object.hasOwn(tables[I.lang], key),
      set(lang) {
        I.lang = lang;
        document.documentElement.lang = lang;
        const url = new URL(location.href);
        url.searchParams.set('lang', lang);
        history.replaceState(null, '', url);
        for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = I.t(el.dataset.i18n);
      },
    };
    I.set(I.lang);
    return I;
  });
})();
