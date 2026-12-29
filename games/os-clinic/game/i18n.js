// Locale boot + synchronous live switcher (preloads zh-CN, en and vi).
(() => {
  const baseSrc = document.currentScript.src;
  const tables = {};
  const listeners = [];
  const autoLang = (requested, fallback = 'en') => ['en', 'zh-CN', 'vi'].includes(requested) ? requested : (navigator.language?.startsWith('vi') ? 'vi' : navigator.language?.startsWith('zh') ? 'zh-CN' : navigator.language?.startsWith('en') ? 'en' : fallback);
  let currentLang = autoLang(new URLSearchParams(location.search).get('lang'), 'zh-CN');

  async function loadAll() {
    for (const code of ['zh-CN', 'en', 'vi']) {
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
    const lang = ['en', 'zh-CN', 'vi'].includes(next) ? next : 'zh-CN';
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
    get lang() { return currentLang; },
    setLang,
    onChange(fn) { listeners.push(fn); },
  };

  window.GAI18n = loadAll().then(() => {
    applyDom();
    return api;
  });
})();
