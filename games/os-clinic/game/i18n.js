// Three-language locale boot + synchronous live switcher.
(() => {
  const baseSrc = document.currentScript.src;
  const tables = {};
  const listeners = [];
  const supported = ['zh-CN', 'en', 'pl'];
  const requested = new URLSearchParams(location.search).get('lang');
  let currentLang = supported.includes(requested) ? requested : 'zh-CN';

  async function loadAll() {
    for (const code of supported) {
      const res = await fetch(new URL(`i18n/${code}.json`, baseSrc));
      if (!res.ok) throw new Error(`Cannot load locale ${code}: HTTP ${res.status}`);
      tables[code] = await res.json();
    }
  }

  function t(key, vars = {}) {
    const tbl = tables[currentLang] || {};
    if (!Object.hasOwn(tbl, key)) throw new Error(`Missing ${currentLang} translation: ${key}`);
    return tbl[key].replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? `{${name}}`));
  }

  function applyDom() {
    document.documentElement.lang = currentLang;
    for (const el of document.querySelectorAll('[data-i18n]')) {
      el.textContent = t(el.dataset.i18n);
    }
    for (const el of document.querySelectorAll('[data-i18n-label]')) {
      el.setAttribute('aria-label', t(el.dataset.i18nLabel));
    }
  }

  function setLang(next) {
    const lang = supported.includes(next) ? next : 'zh-CN';
    currentLang = lang;
    try {
      const url = new URL(location.href);
      url.searchParams.set('lang', lang);
      history.replaceState(null, '', url);
    } catch { /* ignore */ }
    applyDom();
    for (const fn of listeners) fn(lang);
  }

  const api = {
    t,
    supported: [...supported],
    get lang() { return currentLang; },
    setLang,
    onChange(fn) { listeners.push(fn); },
  };

  window.GAI18n = loadAll().then(() => {
    applyDom();
    return api;
  });
})();
