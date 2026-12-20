// Locale boot: both tables load up front so the language can switch live without resetting the shift.
(() => {
  const requested = new URLSearchParams(location.search).get('lang');
  const LOCALES = requested === 'th' ? ['zh-CN', 'en', 'th'] : ['zh-CN', 'en'];
  const base = document.currentScript.src;
  const load = (lang) => fetch(new URL(`i18n/${lang}.json`, base)).then((r) => {
    if (!r.ok) throw new Error(`Cannot load locale ${lang}: HTTP ${r.status}`);
    return r.json();
  });
  window.GAI18n = Promise.all(LOCALES.map(load)).then((tables) => {
    const byLang = Object.fromEntries(LOCALES.map((l, i) => [l, tables[i]]));
    const I = {
      lang: LOCALES.includes(requested) ? requested : 'zh-CN',
      t(key, vars = {}) {
        // th falls back to the English table for any key th.json does not have yet.
        const table = I.lang === 'th' && !Object.hasOwn(byLang.th, key) ? byLang.en : byLang[I.lang];
        if (!Object.hasOwn(table, key)) throw new Error(`Missing ${I.lang} translation: ${key}`);
        return table[key].replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? `{${name}}`));
      },
      has: (key) => Object.hasOwn(byLang[I.lang], key) || (I.lang === 'th' && Object.hasOwn(byLang.en, key)),
      set(lang) {
        I.lang = lang;
        document.documentElement.lang = lang;
        const url = new URL(location.href); url.searchParams.set('lang', lang); history.replaceState(null, '', url);
        I.apply();
      },
      apply() {
        for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = I.t(el.dataset.i18n);
        for (const el of document.querySelectorAll('[data-i18n-label]')) el.setAttribute('aria-label', I.t(el.dataset.i18nLabel));
        document.title = I.t('title');
      },
    };
    document.documentElement.lang = I.lang;
    I.apply();
    return I;
  });
})();
