// Game-Anything kernel: turns a pure rules definition into window.__GA__.
// The random generator lives inside the state, so reset/snapshot/restore are exact for free.
(function () {
  function makeKernel(def, makeReset) {
    let S = null;
    const listeners = [];
    let quiet = false;
    const clone = (x) => JSON.parse(JSON.stringify(x));

    function rand() {
      S._rng = (S._rng + 0x6d2b79f5) >>> 0;
      let t = S._rng;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    const tools = {
      rand,
      int: (lo, hi) => lo + Math.floor(rand() * (hi - lo + 1)),
      pick: (arr) => arr[Math.floor(rand() * arr.length)],
      chance: (p) => rand() < p,
      log: (text, kind) => { S.log.push({ t: S.turn, text, kind: kind || 'info' }); if (S.log.length > 60) S.log.shift(); },
    };
    const emit = (ev, a) => { if (!quiet) listeners.forEach((f) => f(ev, a)); };
    // A synchronous rules probe can suppress view notifications while it explores a snapshot.
    function withoutNotifications(run) {
      const previous = quiet;
      quiet = true;
      try { return run(); }
      finally { quiet = previous; }
    }

    function resetState(seed, setup, descriptor) {
      seed = (seed >>> 0) || 1;
      S = { _rng: Math.imul(seed, 2654435761) >>> 0, seed, turn: 0, log: [] };
      Object.assign(S, def.init(seed, tools));
      if (setup) setup(S);
      emit('reset', descriptor);
    }
    function status() { return def.status(S); }
    function legalActions() { return status() === 'playing' ? def.actions(S) : []; }
    function find(a) {
      const id = typeof a === 'string' ? a : a && a.id;
      return legalActions().find((x) => x.id === id);
    }
    function step(a) {
      const act = find(a);
      if (!act) return false;
      def.apply(S, act, tools);
      S.turn += 1;
      emit('step', act);
      return true;
    }
    return {
      def,
      on: (f) => listeners.push(f),
      get S() { return S; },
      api: {
        version: 1,
        withoutNotifications,
        reset: makeReset ? makeReset(resetState) : (seed) => resetState(seed),
        state: () => clone(S),
        status,
        legalActions: () => clone(legalActions()),
        step,
        progress: () => Math.max(0, Math.min(1, def.progress(S))),
        snapshot: () => clone(S),
        restore: (snap) => { S = clone(snap); emit('restore'); },
        actionTags: (a) => { const act = find(a); return act && def.tags ? def.tags(S, act) : []; },
        phase: () => (def.phase ? String(def.phase(S)) : 'all'),
      },
    };
  }
  window.GAKernel = makeKernel;
  if (typeof document !== 'undefined' && document.documentElement) watchForGame();

  function watchForGame() {
    const root = document.documentElement;
    const ownsFlow = () => root.dataset.gaFlow === 'off' || document.querySelector('[data-ga-ui="start"]');
    if (ownsFlow()) return;

    let api, controls;
    let state;
    let lastFrame, gameTime;
    let inFrame = false;
    const requestFrame = window.requestAnimationFrame;
    // One native request per callback preserves cancellation and ordering. All callbacks
    // in a frame see the same timestamp, even if one of them pauses or resumes the game.
    if (requestFrame) window.requestAnimationFrame = (callback) => requestFrame.call(window, (now) => {
      if (now !== lastFrame) {
        if (!state || gameTime === undefined) gameTime = now;
        // Advance clock in playing and ended states so that result-screen animations
        // (e.g. a reveal sequence) can complete after the game finishes.
        else if ((state === 'playing' || state === 'ended') && lastFrame !== undefined) gameTime += Math.max(0, now - lastFrame);
        lastFrame = now;
      }
      inFrame = true;
      try { callback(gameTime); }
      finally { inFrame = false; }
      if (state === 'playing' && api && api.status() !== 'playing') setState('ended');
    });

    function setState(next) {
      if (state === next) return;
      // A background tab may have had no frames at all while paused.
      if (next === 'playing') lastFrame = undefined;
      state = next;
      root.dataset.gaState = next;
      controls.show(next);
    }

    const wrapped = new WeakSet();
    let resetArgs;
    function restart() {
      api.reset(...(resetArgs ?? [api.state().seed]));
    }
    function bind(game) {
      if (wrapped.has(game)) return;
      wrapped.add(game);
      const { step, reset, restore, withoutNotifications } = game;
      let probing = false;
      if (withoutNotifications) game.withoutNotifications = function (run) {
        const previous = probing;
        probing = true;
        try { return withoutNotifications.call(this, run); }
        finally { probing = previous; }
      };
      game.step = function (...args) {
        if (game !== api || probing) return step.apply(this, args);
        if (state === 'paused' || (state === 'ready' && inFrame)) return false;
        if (state === 'ready') setState('playing');
        const result = step.apply(this, args);
        if (game.status() !== 'playing') setState('ended');
        return result;
      };
      game.reset = function (...args) {
        const result = reset.apply(this, args);
        if (game === api && !probing) {
          resetArgs = args;
          setState('ready');
        }
        return result;
      };
      if (restore) game.restore = function (...args) {
        const result = restore.apply(this, args);
        if (game === api && !probing) {
          if (game.status() !== 'playing') setState('ended');
          else if (state === 'ended') setState('playing');
        }
        return result;
      };
    }

    Object.defineProperty(window, '__GA__', {
      configurable: true, enumerable: true,
      get: () => api,
      set(game) {
        if (api === game) return;
        api = game;
        if (!game || typeof game.step !== 'function' || typeof game.reset !== 'function') return;
        if (!controls) {
          // Markup may have been parsed after the kernel script, before publication.
          if (ownsFlow()) {
            if (requestFrame) window.requestAnimationFrame = requestFrame;
            Object.defineProperty(window, '__GA__', { value: game, writable: true, configurable: true, enumerable: true });
            return;
          }
          controls = flowControls(setState, restart);
          if (!document.querySelector('[data-ga-turn]')) root.dataset.gaTurn = 'turn';
        }
        resetArgs = undefined;
        bind(game);
        setState('ready');
      },
    });
  }

  function flowControls(setState, restart) {
    const root = document.documentElement;
    const host = document.createElement('div');
    host.dataset.gaFlowControls = '';
    const style = document.createElement('style');
    style.textContent = `
      [data-ga-flow-controls] { position: fixed; inset: 0; z-index: 2147483647; pointer-events: none; }
      [data-ga-flow-controls]::before { content: ''; position: fixed; inset: 0; background: rgba(0,0,0,0.01); }
      [data-ga-flow-controls] [hidden] { display: none !important; }
      [data-ga-flow-controls] .ga-panel {
        position: absolute; inset: 50% auto auto 50%; transform: translate(-50%, -50%);
        box-sizing: border-box; margin: 0; width: min(24rem, 92vw); max-height: 86dvh; overflow: auto;
        padding: var(--ga-space-lg, 1rem); background: var(--ga-surface, revert); color: var(--ga-ink, revert);
        pointer-events: auto; overflow-wrap: anywhere;
      }
      [data-ga-flow-controls] :is(h2, p, ul) { margin: 0 0 var(--ga-space-md, .75rem); }
      [data-ga-flow-controls] ul { padding-inline-start: 1.25em; }
      [data-ga-flow-controls] button { min-height: 44px; min-width: 44px; pointer-events: auto; }
      [data-ga-flow-controls] button + button { margin-inline-start: var(--ga-space-sm, .5rem); }
      [data-ga-flow-controls] > button { position: absolute; inset-inline-end: var(--ga-space-sm, .5rem); top: 25%; }
    `;
    document.head.append(style);

    function element(tag, parent) {
      const el = document.createElement(tag);
      parent.append(el);
      return el;
    }
    function panel() {
      const el = element('dialog', host);
      el.className = 'ga-panel';
      el.setAttribute('aria-modal', 'true');
      el.open = true;
      return el;
    }
    function button(parent, name, action) {
      const el = element('button', parent);
      el.type = 'button';
      el.className = 'ga-button';
      el.dataset.gaUi = name;
      el.addEventListener('click', (event) => {
        event.stopPropagation();
        action();
      });
      return el;
    }
    const play = () => setState('playing');
    const pause = button(host, 'pause', () => setState('paused'));
    const ready = panel();
    const title = element('h2', ready);
    const goal = element('p', ready);
    const rules = element('ul', ready);
    const first = element('li', rules);
    const second = element('li', rules);
    const start = button(ready, 'start', play);
    const menu = panel();
    const heading = element('h2', menu);
    const resume = button(menu, 'resume', play);
    const reset = button(menu, 'reset', restart);
    (document.body || root).append(host);

    const strings = {
      en: { title: 'Ready to play', goal: 'Follow the prompts in the game.',
        first: 'Start with Enter or Space.', second: 'Press Esc to pause or resume.',
        start: 'Start', pause: 'Pause', heading: 'Paused', resume: 'Resume', reset: 'Restart' },
      zh: { title: '准备开始', goal: '跟随游戏提示完成目标。',
        first: '按回车键或空格键开始。', second: '按 Esc 暂停或继续。',
        start: '开始', pause: '暂停', heading: '已暂停', resume: '继续', reset: '重来' },
    };
    const sourceTitle = document.querySelector('[data-ga-copy="title"]');
    const sourceGoal = document.querySelector('[data-ga-goal]');
    function translate() {
      const copy = /^zh/i.test(root.lang) ? strings.zh : strings.en;
      title.textContent = sourceTitle?.textContent.trim() || document.title || copy.title;
      goal.textContent = sourceGoal?.textContent.trim() || copy.goal;
      for (const [key, el] of Object.entries({ first, second, start, pause, heading, resume, reset })) {
        el.textContent = copy[key];
      }
      ready.setAttribute('aria-label', title.textContent);
      menu.setAttribute('aria-label', heading.textContent);
    }
    const observer = new MutationObserver(translate);
    observer.observe(root, { attributes: true, attributeFilter: ['lang'] });
    for (const source of [sourceTitle, sourceGoal, document.querySelector('title')]) {
      if (source) observer.observe(source, { childList: true, subtree: true, characterData: true });
    }
    translate();

    const allowed = '[data-ga-ui], [data-ga-locale-switch], #mute, .toggles';
    function gate(event) {
      const state = root.dataset.gaState;
      const control = event.target.closest?.(allowed);
      let action;
      if (event.type === 'keydown' && !event.ctrlKey && !event.metaKey && !event.altKey) {
        if (event.key === 'Escape' && state === 'playing') action = () => setState('paused');
        if (event.key === 'Escape' && state === 'paused') action = play;
        if (event.key.toLowerCase() === 'r' && (state === 'paused' || state === 'ended')) action = restart;
        if ((event.key === 'Enter' || event.key === ' ') && state === 'ready' && (!control || control === start)) action = play;
      }
      if (action) {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (!event.repeat) action();
      } else if (state === 'ready' || state === 'paused') {
        // A game-action click in ready state starts the game and passes through so the
        // game's own handler (which may not go via api.step) can run.
        if (state === 'ready' && event.type === 'click' && event.target.closest?.('[data-ga-action]')) {
          setState('playing');
        } else {
          // Native button activation and Tab still work. A focused menu button must
          // not leak gameplay shortcuts to document/window keydown handlers.
          if (event.type === 'keydown' || !control) {
            if (!control && event.key !== 'Tab') event.preventDefault();
            event.stopImmediatePropagation();
          }
        }
      } else if (state === 'ended' && event.type === 'click' && control?.matches('[data-ga-ui="restart"]')) {
        // Some native end screens start a fresh round without calling the published API.
        queueMicrotask(() => { if (root.dataset.gaState === 'ended') setState('ready'); });
      }
    }
    for (const type of ['keydown', 'pointerdown', 'click']) window.addEventListener(type, gate, true);

    return {
      show(state) {
        ready.hidden = state !== 'ready';
        menu.hidden = state !== 'paused';
        pause.hidden = state !== 'playing';
        // A game's animated ending may not have revealed its own restart button yet.
        (state === 'ended' ? host : menu).append(reset);
        if (state === 'ready') start.focus({ preventScroll: true });
        if (state === 'paused') resume.focus({ preventScroll: true });
      },
    };
  }
})();
