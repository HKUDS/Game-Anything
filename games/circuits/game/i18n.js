// Locale boot. All tables load up front so the language can switch live without losing the run.
(() => {
  const requested = new URLSearchParams(location.search).get('lang');
  const base = document.currentScript.src;
  const load = (lang) => fetch(new URL(`i18n/${lang}.json`, base)).then((response) => {
    if (!response.ok) throw new Error(`Cannot load locale ${lang}: HTTP ${response.status}`);
    return response.json();
  });
  const order = ['en', 'zh-CN', 'pt-BR', 'th'];
  window.GAI18n = Promise.all(order.map(load)).then((loaded) => {
    const tables = Object.fromEntries(order.map((lang, index) => [lang, loaded[index]]));
    const I = { lang: order.find((lang) => lang.toLowerCase() === (requested || '').toLowerCase()) ?? 'en' };
    I.t = (key, vars = {}) => {
      const find = (table) => key.split('.').reduce((node, part) => (node && Object.hasOwn(node, part) ? node[part] : undefined), table);
      const value = find(tables[I.lang]) ?? (I.lang === 'th' ? find(tables.en) : undefined);
      if (value === undefined) throw new Error(`Missing ${I.lang} translation: ${key}`);
      if (typeof value !== 'string') return value;
      return value.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? `{${name}}`));
    };
    // The switch cycles through the shipped languages and names the next one in its own table (its endonym).
    I.other = () => order[(order.indexOf(I.lang) + 1) % order.length];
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
