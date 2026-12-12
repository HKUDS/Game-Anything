// Percentages — the price-board canvas.
//
// The harness requires a painted scene (a first frame that is not blank), so
// the canvas is not decoration: it IS the working. It draws the question as
// a shop price board — the base, the rate, and the line the learner is
// filling in — so the base is always on screen next to the rate. That is the
// whole teaching point of the game, so it belongs in the picture, not in a
// tooltip.
//
// Pure of the rules: this file only READS state and draws.
(() => {
  function draw(canvas, S, opts) {
    const g = canvas.getContext('2d');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = canvas.clientWidth || 1280;
    const h = canvas.clientHeight || 800;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);

    const css = getComputedStyle(document.documentElement);
    const ink = css.getPropertyValue('--c-ink').trim() || '#1E3346';
    const paper = css.getPropertyValue('--c-paper').trim() || '#F2E3C2';
    const paperHi = css.getPropertyValue('--c-paper-hi').trim() || '#FFF4DA';
    const hot = css.getPropertyValue('--c-hot').trim() || '#E0592A';
    const cool = css.getPropertyValue('--c-cool').trim() || '#2F8C86';
    const warm = css.getPropertyValue('--c-warm').trim() || '#EDB23C';
    const deepRed = css.getPropertyValue('--c-deep-red').trim() || '#A8341A';
    const font = css.getPropertyValue('--font-family');
    const RM = matchMedia('(prefers-reduced-motion: reduce)');
    const clock = (opts && opts.t) || 0;

    // Paper ground with a subtle ruled grid, like a price board.
    g.fillStyle = paper;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(30,51,70,0.07)';
    g.lineWidth = 1;
    for (let y = 40; y < h; y += 40) {
      g.beginPath();
      g.moveTo(0, y + 0.5);
      g.lineTo(w, y + 0.5);
      g.stroke();
    }

    const task = S.task || {};
    const money = (x) => (x === null || x === undefined ? '—' : '£' + Number(x).toFixed(2));
    const pad = Math.max(24, Math.round(w * 0.06));
    let y = pad + 40;

    g.fillStyle = ink;
    g.font = '700 ' + Math.max(24, Math.round(Math.min(w, h) * 0.055)) + 'px ' + font;
    g.textBaseline = 'top';
    g.fillText('THE PERCENT BOARD', pad, y);
    y += Math.round(Math.min(w, h) * 0.075);

    g.strokeStyle = ink;
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(pad, y);
    g.lineTo(w - pad, y);
    g.stroke();
    y += 28;

    const rows = [];
    if (task.kind === 'of' && task.base !== undefined) {
      rows.push(['BASE', money(task.base)]);
      rows.push(['RATE', task.rate ? (task.rate.n / task.rate.d * 100) + '%' : '—']);
      rows.push(['ANSWER', S.answered ? money(S.lastAnswer) : '____']);
    } else if (task.kind === 'discount' && task.base !== undefined) {
      rows.push(['ORIGINAL PRICE', money(task.base)]);
      rows.push(['DISCOUNT', task.rate ? (task.rate.n / task.rate.d * 100) + '%' : '—']);
      rows.push(['YOU PAY', S.answered ? money(S.lastAnswer) : '____']);
    } else if (task.kind === 'chain' && task.base !== undefined) {
      const first = task.taxFirst ? task.tax : task.disc;
      const second = task.taxFirst ? task.disc : task.tax;
      rows.push(['ORIGINAL', money(task.base)]);
      rows.push(['FIRST', first ? (first.n / first.d * 100) + '%' : '—']);
      rows.push(['SECOND', second ? (second.n / second.d * 100) + '%' : '—']);
      rows.push(['TOTAL', S.answered ? money(S.lastAnswer) : '____']);
    }

    const rowH = Math.round(Math.min(w, h) * 0.075);
    const labelW = Math.round(w * 0.22);
    for (const [label, value] of rows) {
      g.fillStyle = ink;
      g.font = '700 ' + Math.round(rowH * 0.42) + 'px ' + font;
      g.fillText(label, pad, y + rowH * 0.3);

      g.fillStyle = paperHi;
      g.strokeStyle = ink;
      g.lineWidth = 2;
      g.fillRect(pad + labelW, y, w - pad * 2 - labelW, rowH * 0.82);
      g.strokeRect(pad + labelW, y, w - pad * 2 - labelW, rowH * 0.82);

      const isAnswer = label === 'ANSWER' || label === 'YOU PAY' || label === 'TOTAL';
      g.fillStyle = isAnswer ? hot : ink;
      g.font = (isAnswer ? '700 ' : '') + Math.round(rowH * (isAnswer ? 0.56 : 0.48)) + 'px ' + font;
      g.fillText(String(value), pad + labelW + 14, y + rowH * (isAnswer ? 0.16 : 0.24));
      y += rowH;
    }

    // A slow sweep across the ruled board: real motion on screen, and it
    // stops entirely under reduced motion.
    if (!RM.matches) {
      const sweepX = ((clock * 60) % (w + 240)) - 120;
      const grad = g.createLinearGradient(sweepX - 120, 0, sweepX + 120, 0);
      grad.addColorStop(0, 'rgba(255,244,218,0)');
      grad.addColorStop(0.5, 'rgba(255,244,218,0.5)');
      grad.addColorStop(1, 'rgba(255,244,218,0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, w, h);
    }

    if (!rows.length) {
      g.fillStyle = ink;
      g.font = '700 ' + Math.max(24, Math.round(Math.min(w, h) * 0.05)) + 'px ' + font;
      g.fillText('WAITING FOR A CUSTOMER…', pad, y);
    }

    // The answered mark.
    if (S.answered) {
      const ok = S.lastCorrect;
      g.save();
      g.translate(w - pad - 150, pad + 10);
      g.rotate(-0.12);
      g.strokeStyle = ok ? cool : deepRed;
      g.fillStyle = ok ? cool : deepRed;
      g.lineWidth = 5;
      g.strokeRect(0, 0, 140, 56);
      g.font = '700 30px ' + font;
      g.fillText(ok ? 'PAID' : 'CHECK', 16, 14);
      g.restore();
    }

    // The streak pips: a filled warm dot for each question answered
    // correctly, an outlined one for the rest. Round pips read as a row of
    // counters rather than as glyphs.
    const chipY = h - pad - 26;
    const r = 9;
    let chipX = pad + r;
    for (let i = 0; i < Math.max(1, S.total); i++) {
      const filled = i < S.correctCount;
      g.beginPath();
      g.arc(chipX, chipY, r, 0, Math.PI * 2);
      if (filled) {
        g.fillStyle = warm;
        g.fill();
        g.strokeStyle = ink;
        g.lineWidth = 2;
        g.stroke();
      } else {
        g.fillStyle = 'rgba(30,51,70,0.10)';
        g.fill();
        g.strokeStyle = ink;
        g.lineWidth = 2;
        g.stroke();
      }
      chipX += r * 3;
    }
  }

  window.GAPaint = { draw };
})();
