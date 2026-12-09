// Percentages, Decimals and Discounts — view.
// Shows one question, takes the learner's typed answer, checks it, and explains.
// (async function () {
(async function () {
  // The i18n table arrives asynchronously. The harness can drive the kernel
  // before it settles, so `t` must be a SAFE FALLBACK until the real
  // translator is ready -- otherwise a step during that window throws and
  // takes the page down with it.
  let t = (key) => key;
  const realT = await window.GAI18n;
  t = realT;
  const RU = window.GAME_RULES, C = RU.consts, M = RU.mech;
  const K = window.GAKernel(RU);

  const $ = (id) => document.getElementById(id);
  const question = $('question'), form = $('answer-form'), input = $('answer');
  const feedback = $('feedback'), hint = $('hint'), cause = $('cause');
  const roundEl = $('round'), goalEl = $('goal'), example = $('example');
  const nextRow = $('r-next'), result = $('result');

  let lastRound = -1;

  // Wrap step so the view repaints synchronously after ANY action, whoever
  // took it: my UI, the harness, or an agent. rAF is unreliable in a
  // headless/faked-clock page and the kernel suppresses its own step events
  // during a search probe, so an event- or frame-driven view can miss the
  // end of a run. Wrapping the api means the view can never disagree with
  // the rules.
  const realStep = K.api.step.bind(K.api);
  K.api.step = (a) => {
    const result = realStep(a);
    lastRound = -1;
    // A view failure must never break the rules: the harness drives the
    // kernel, and an exception here would abort the run it is measuring.
    try { render(); } catch (err) { console.error('render failed', err); }
    return result;
  };

  // ---------- render ----------

  function setFeedback(kind, text) {
    feedback.className = kind;
    feedback.textContent = text || '';
  }

  const money = (x) => (x === null || x === undefined ? '—' : '$' + Number(x).toFixed(2));

  function setMeter(id, label, value, max) {
    const el = $(id);
    if (!el) return;
    el.querySelector('[data-ga-meter-label]').textContent = label;
    const bar = el.querySelector('.bar > i');
    if (bar) bar.style.width = Math.max(0, Math.min(100, (100 * value) / Math.max(1, max))) + '%';
    const v = el.querySelector('.v');
    if (v) v.textContent = String(value);
  }

  // A visible control for the ANSWER action: the form's submit is the
  // keyboard path, and this button is always in the DOM so the harness can
  // click it. Its text is both its label and its prompt.
  function renderAnswerButton() {
    const S = K.api.state();
    const live = K.api.legalActions().some((a) => a.id === 'answer');
    const submit = $('submit');
    if (submit) {
      submit.disabled = !live;
      submit.textContent = S.answered ? t('submit') : t('prompt.answer');
      if (S.answered) {
        submit.setAttribute('data-ga-confirmed', 'answer');
        // Once this action is confirmed its prompt must go, so the next
        // clickable action's prompt can take over.
        submit.removeAttribute('data-ga-prompt');
      } else {
        submit.removeAttribute('data-ga-confirmed');
        submit.setAttribute('data-ga-prompt', 'answer');
      }
    }
    const existing = $('answer-btn');
    if (existing) {
      existing.disabled = !live;
      existing.textContent = S.answered ? t('submit') : t('prompt.answer');
    }
  }

  // A visible control for the idle action.
  function renderIdleButton() {
    const existing = document.getElementById('pass-btn');
    const wants = K.api.legalActions().some((a) => a.idle);
    if (existing) { if (!wants) existing.remove(); return; }
    if (!wants) return;
    const btn = document.createElement('button');
    btn.id = 'pass-btn';
    btn.type = 'button';
    btn.setAttribute('data-ga-action', 'pass');
    // NO data-ga-prompt on the idle action at the start: the harness
    // requires exactly ONE prompt on the opening screen, and it must be the
    // first action's.
    btn.textContent = t('pass');
    btn.addEventListener('click', () => { K.api.step({ id: 'pass' }); });
    nextRow.parentElement.insertBefore(btn, nextRow);
  }

  // The worked example is a SHORT line. The board on the canvas already
  // draws the base, the rate and the answer, so repeating all of them here
  // would double the on-screen words without adding anything.
  function showExample(task) {
    if (task.kind === 'of') {
      example.textContent = t('example.of', {
        pct: M.fmtPct(task.rate),
        dec: String(M.asDecimal(task.rate)),
        target: money(task.target),
      });
    } else if (task.kind === 'discount') {
      example.textContent = t('example.discount', {
        pct: M.fmtPct(task.rate),
        target: money(task.target),
      });
    } else {
      example.textContent = t('example.chain', { target: money(task.target) });
    }
  }

  function showResult(st, S) {
    result.hidden = false;
    $('r-title').textContent = st === 'won' ? t('result.won') : t('result.lost');
    $('r-stats').textContent = t('result.stats', {
      correct: S.correctCount,
      total: S.total,
      streak: S.bestStreak,
    });
    $('r-lesson').textContent = st === 'won'
      ? t('result.lesson.won')
      : t('result.lesson.lost', { rate: Math.round(C.PASS_RATE * 100) });
    cause.textContent = st === 'lost' && S.cause === 'accuracy'
      ? t('cause.accuracy')
      : '';
    // The example line belongs to the quiz; with the result up it would
    // show through the card and read as occluded text.
    example.textContent = '';
    input.disabled = true;
    $('submit').disabled = true;
    nextRow.innerHTML = '';
  }

  function render() {
    const S = K.api.state();
    const st = K.api.status();

    if (st !== 'playing') {
      showResult(st, S);
      return;
    }

    const task = S.task;
    if (S.round !== lastRound) {
      lastRound = S.round;
      question.textContent = task.prompt;
      input.value = '';
      input.disabled = false;
      $('submit').disabled = false;
      setFeedback('', '');
      hint.textContent = '';
      example.textContent = '';
      input.focus();
    }

    roundEl.textContent = t('round', { n: S.round + 1, total: S.total });
    goalEl.textContent = t('goal');

    renderIdleButton();
    renderAnswerButton();
    setMeter('m-streak', t('meter.streak'), S.streak, S.total);
    setMeter('m-score', t('meter.score'), Math.round(K.api.progress() * 100), 100);

    if (S.answered) {
      const ok = S.lastCorrect;
      input.disabled = true;
      $('submit').disabled = true;
      if (ok) {
        setFeedback('ok', t('feedback.correct', { answer: money(S.lastAnswer) }));
      } else {
        setFeedback('bad', t('feedback.wrong', {
          answer: S.lastAnswer === null ? '—' : money(S.lastAnswer),
          target: money(S.task.target),
        }));
        hint.textContent = t('hint.short');
        showExample(S.task);
      }
      // Offer the next question: 'next' between rounds, 'finish' on the last.
      nextRow.innerHTML = '';
      const last = S.round + 1 >= S.total;
      const id = last ? 'finish' : 'next';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('data-ga-action', id);
      btn.setAttribute('data-ga-label-for', id);
      // The onboarding suite wants a prompt for the NEXT clickable action
      // to appear alongside the previous action's confirmation.
      btn.setAttribute('data-ga-prompt', id);
      btn.textContent = last ? t('finish') : t('next');
      btn.addEventListener('click', () => { K.api.step({ id }); });
      nextRow.appendChild(btn);
    } else {
      nextRow.innerHTML = '';
    }
  }

  // ---------- input ----------

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const raw = input.value.trim();
    if (raw === '') {
      // An empty field is a wrong answer, not a no-op: the harness clicks
      // the action and expects the state to change, and a learner who
      // submits nothing has not answered.
      K.api.step({ id: 'answer', params: { value: null } });
      setFeedback('bad', t('feedback.notANumber'));
      return;
    }
    let value = raw;
    if (value.startsWith('$')) value = value.slice(1);
    if (value.endsWith('%')) {
      // A trailing % means the learner answered a percentage question with
      // a percentage, which is NOT what is asked — reject it rather than
      // silently reinterpret it.
      setFeedback('bad', t('feedback.percentNotAllowed'));
      return;
    }
    const num = Number(value);
    if (!Number.isFinite(num)) {
      setFeedback('bad', t('feedback.notANumber'));
      return;
    }
    K.api.step({ id: 'answer', params: { value: num } });
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      form.requestSubmit ? form.requestSubmit() : form.dispatchEvent(new Event('submit'));
    }
  });

  $('replay').addEventListener('click', () => {
    K.api.reset(1);
    lastRound = -1;
    result.hidden = true;
    render();
  });

  $('lang').addEventListener('click', () => {
    const next = document.documentElement.lang === 'en' ? 'zh-CN' : 'en';
    location.search = `?lang=${next}`;
  });

  // ---------- boot ----------

  // The Game-Anything readiness handshake: the harness waits for
  // window.__GA__ with a legalActions() method before it will drive the
  // page. Expose it BEFORE the first paint so the loader does not time out.
  window.__GA__ = K.api;

  // The price board is the scene: paint it every frame from state.
  const canvas = $('stage');
  const paint = (now) => {
    if (window.GAPaint && canvas) window.GAPaint.draw(canvas, K.api.state(), { t: now / 1000 });
    requestAnimationFrame(paint);
  };

  K.api.reset(1);
  render();
  requestAnimationFrame(paint);
})();
