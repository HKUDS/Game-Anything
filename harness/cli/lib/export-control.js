(() => {
  const { download, filename, local } = document.currentScript.dataset;
  const host = document.createElement('div');
  host.dataset.gaExportControl = '';
  const shadow = host.attachShadow({ mode: 'open' });
  shadow.innerHTML = `
    <style>
      :host {
        position: fixed !important;
        right: max(12px, env(safe-area-inset-right)) !important;
        bottom: max(12px, env(safe-area-inset-bottom), var(--ga-export-hud-clearance, 0px)) !important;
        z-index: 2147483647 !important;
        display: grid !important;
        justify-items: end;
        gap: 6px;
        font: 14px/1.4 system-ui, sans-serif;
        color: #fff;
      }
      button, p {
        color: inherit;
        background: #192330;
        border: 1px solid #778798;
        border-radius: 8px;
      }
      button {
        min-height: 44px;
        padding: 0 14px;
        font: inherit;
        font-weight: 600;
        cursor: pointer;
      }
      button:focus-visible { outline: 2px solid #80d6ff; outline-offset: 3px; }
      button:disabled { cursor: wait; }
      p { max-width: min(20rem, calc(100vw - 24px)); padding: 6px 10px; margin: 0; overflow-wrap: anywhere; }
      p:empty { display: none; }
    </style>
    <p role="status" aria-live="polite"></p>
    <button type="button"></button>
  `;
  const button = shadow.querySelector('button');
  const status = shadow.querySelector('p');
  const copy = () => {
    const lang = document.documentElement.lang || new URLSearchParams(location.search).get('lang') || navigator.language;
    return /^zh(?:-|$)/i.test(lang)
      ? { export: '导出 ZIP', building: '正在打包…', failed: '导出失败' }
      : { export: 'Export ZIP', building: 'Building ZIP…', failed: 'Export failed' };
  };

  function save(url) {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
  }

  async function exportZip() {
    if (local === undefined) {
      save(download);
      return;
    }
    if (button.disabled) return;
    button.disabled = true;
    button.textContent = copy().building;
    status.textContent = '';
    try {
      const response = await fetch(download, { method: 'POST' });
      if (!response.ok) throw new Error(await response.text());
      const url = URL.createObjectURL(await response.blob());
      save(url);
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
    } catch (error) {
      status.textContent = `${copy().failed}. ${error.message}`;
    } finally {
      button.disabled = false;
      button.textContent = copy().export;
    }
  }

  // Register before the game so its start/pause gates and input listeners do not receive export-control events.
  function handleInput(event) {
    if (!event.composedPath().includes(button)) return;
    event.stopImmediatePropagation();
    if (event.type === 'click') {
      event.preventDefault();
      void exportZip();
    }
  }
  for (const type of ['click', 'pointerdown', 'pointerup', 'keydown', 'keyup']) {
    addEventListener(type, handleInput, true);
  }
  function stayAboveGameHud() {
    const bars = [...document.querySelectorAll('footer, [data-ga-hud]')];
    function position() {
      const { left, right } = button.getBoundingClientRect();
      let clearance = 0;
      for (const bar of bars) {
        const bounds = bar.getBoundingClientRect();
        if (bounds.top > innerHeight / 2 && bounds.top < innerHeight &&
            bounds.bottom >= innerHeight - 80 && bounds.left < right && bounds.right > left) {
          clearance = Math.max(clearance, innerHeight - bounds.top + 8);
        }
      }
      host.style.setProperty('--ga-export-hud-clearance', `${clearance}px`);
    }
    const observer = new ResizeObserver(position);
    observer.observe(button);
    bars.forEach((bar) => observer.observe(bar));
    addEventListener('resize', position);
    position();
  }

  function mount() {
    document.body.append(host);
    button.textContent = copy().export;
    stayAboveGameHud();
    new MutationObserver(() => {
      button.textContent = button.disabled ? copy().building : copy().export;
    }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true });
  else mount();
})();
