// Run a reviewed game's own page in an isolated, local harness context.
import { isDeepStrictEqual } from 'node:util';
import { existsSync } from 'node:fs';
import { browserProfile } from './browser-recipes.mjs';

function drive({ project, settings: p, seed }) {
  const api = window.__GA__,
    trace = [];
  const step = (action, details = {}) => trace.push({ action, ...details });
  const done = (success, metrics) => ({ success, metrics, trace });
  const key = (code) =>
    window.dispatchEvent(new KeyboardEvent('keydown', { key: code, code, bubbles: true }));
  const button = (id) => {
    const b = document.getElementById(id);
    if (!b || b.hidden) throw Error('Missing control ' + id);
    b.click();
  };
  if (project === 'garden') {
    api.reset();
    const levels = [];
    for (let level = 0; level < 4; level++) {
      const { amount, target, cap, best } = api.state();
      const queue = [[amount, []]],
        seen = new Set([amount.join()]);
      let route;
      for (const [state, path] of queue) {
        if (state.join() === target.join()) {
          route = path;
          break;
        }
        if (path.length >= p.maxPours) continue;
        for (let i = 0; i < 3; i++)
          for (let j = 0; j < 3; j++) {
            const n = Math.min(state[i], cap[j] - state[j]);
            if (i === j || !n) continue;
            const next = state.slice();
            next[i] -= n;
            next[j] += n;
            if (!seen.has(next.join())) {
              seen.add(next.join());
              queue.push([next, [...path, [i, j]]]);
            }
          }
      }
      if (!route) return done(false, { levels, reason: 'pour-limit' });
      for (const move of route) {
        api.step(move);
        step('pour', { move, amount: api.state().amount });
      }
      const s = api.state();
      levels.push({ pours: s.pours, best });
      if (!s.win) return done(false, { levels });
      if (level < 3) {
        api.step('next');
        step('next');
      }
    }
    return done(api.status() === 'won', { levels, optimal: levels.every((l) => l.pours === l.best) });
  }
  if (project === 'relay') {
    api.reset(seed);
    const docks = [
        [2.7, 13],
        [-2.6, 5],
        [2.6, -3.8],
      ],
      codes = ['..', '-.', '.-', '...', '-..', '.-.'];
    let guide = 0;
    for (let i = 0; i < 900 && api.status() === 'playing'; i++) {
      const s = api.state(),
        r = s.route[s.leg];
      let action = 'idle';
      if (s.mode === 'walk') {
        const [x, z] = docks[s.leg];
        action = Math.abs(x - s.x) > 0.3 ? (x > s.x ? 'right' : 'left') : z > s.z ? 'down' : 'up';
      } else if (s.mode === 'listen') {
        const delta = r.lights.find((l) => l.code === r.signal).angle - s.angle;
        action = Math.abs(delta) <= p.tolerance ? 'send' : delta > 0 ? 'right' : 'left';
      } else if (s.mode === 'reply') {
        action = codes[r.signal][s.reply.length] === '-' ? 'long' : 'short';
      } else if (s.mode === 'guide') {
        guide++;
        action = s.steer > p.deadband ? 'left' : s.steer < -p.deadband ? 'right' : 'idle';
      }
      api.step(action);
      step(action, { mode: s.mode, leg: s.leg });
    }
    const s = api.state();
    return done(api.status() === 'won', {
      docks: s.leg,
      misses: s.miss,
      guide,
      seconds: Math.round(s.time * 10) / 10,
    });
  }
  if (project === 'sky') {
    api.reset();
    const targets = [
      [0, 8, 23, 0],
      [3.8, 9.1, 25, 1.65],
      [-3, 8.5, 27, -2.35],
      [1, 10, 31, -2.2],
      [-2, 9.5, 32, 2.25],
    ];
    for (const [x, y, z, w] of targets) {
      const t = z / 10;
      const adjust = (error, plus, minus) => {
        for (let i = 0; i < Math.min(32, Math.round(Math.abs(error) / 0.18)); i++)
          key(error > 0 ? plus : minus);
      };
      adjust(x / t - (w * t * p.windScale) / 2 - api.state().aim.x, 'ArrowRight', 'ArrowLeft');
      adjust((y - 8.2) / t + 1.03 * t - api.state().aim.y, 'ArrowUp', 'ArrowDown');
      button('go');
      for (let n = 0; n < 80 && api.state().mode === 'flying'; n++) api.frame(0.05);
      const s = api.state();
      step('launch', { ...s });
      if (s.mode !== 'caught') break;
      if (s.leg < 4) button('next');
    }
    return done(api.status() === 'won', api.state());
  }
  if (project === 'brushwalk') {
    api.reset();
    const visited = new Set();
    for (let i = 0; i < 1600 && api.state().distance < 1800; i++) {
      const s = api.state();
      const target = p.amplitude * Math.sin((s.distance * Math.PI) / 150);
      const action =
        Math.abs(s.y - p.altitude) > 0.6
          ? s.y < p.altitude
            ? 'up'
            : 'down'
          : Math.abs(s.x - target) > 0.7
            ? s.x < target
              ? 'right'
              : 'left'
            : 'idle';
      const artwork = api.artwork();
      if (!visited.has(artwork)) {
        visited.add(artwork);
        step('visit', { artwork, turn: i });
      }
      if (!api.step(action)) throw Error('Invalid flight input');
      step(action);
    }
    const s = api.state();
    return done(visited.size === 12 && s.distance >= 1800, {
      paintings: visited.size,
      distance: Math.round(s.distance),
      turns: s.turn,
      status: api.status(),
    });
  }
  if (project === 'reef') {
    // Only visible feedback and the length of the accepted prefix. Never record notes or access the answer.
    button('go');
    let retries = 0,
      bounds = [],
      guess = -1;
    for (let i = 0; i < 1800 && api.status() !== 'won'; i++) {
      const s = api.state();
      if (s.mode === 'listen') {
        window.workshopTick();
        continue;
      }
      if (s.mode === 'good') {
        step('point', { points: s.points });
        button('next');
        bounds = [];
        guess = -1;
        continue;
      }
      if (s.mode === 'judge') {
        button(guess < 0 ? 'same' : 'guess' + guess);
        guess++;
        step('compare');
        if (api.state().mode !== 'good') retries++;
        continue;
      }
      if (s.mode === 'write') {
        if (document.getElementById('ask')) {
          button('ask');
          step('submit');
        } else {
          key(String(1 + p.firstGuess));
          step('input');
        }
        continue;
      }
      if (s.mode !== 'repeat') throw Error('Unexpected reef phase ' + s.mode);
      const pos = s.reply.length;
      const [low, high] = bounds[pos] ?? [0, 4];
      const test = s.turn === 0 ? (pos === 0 ? 2 : low === 0 ? 0 : 4) : Math.floor((low + high) / 2);
      const attempts = [...s.reply, test];
      key(String(test + 1));
      const next = api.state();
      step('attempt', { turn: s.turn, position: pos });
      if (next.tries > s.tries) {
        retries++;
        // Feedback refers to the first wrong input, possibly several positions before the last key.
        const miss = next.reply.length,
          tried = attempts[miss];
        const [lo, hi] = bounds[miss] ?? [0, 4];
        const hint = document.querySelector('p').textContent;
        if (hint.includes('lower')) bounds[miss] = [lo, tried - 1];
        else if (hint.includes('higher')) bounds[miss] = [tried + 1, hi];
        else throw Error('Missing directional feedback');
        if (bounds[miss][0] > bounds[miss][1]) throw Error('Contradictory feedback');
      }
    }
    return done(api.status() === 'won', { points: api.state().points, retries });
  }
  if (project === 'sunset-run') {
    // The shipped page exposes its deterministic race kernel, but has no __GA__.
    function steerCar(s, p) {
      // Replan in the original fixed-step kernel. Score near misses as well as actual contact.
      let frontier = [{ car: s, cost: 0 }];
      for (let i = 0; i < p.preview; i++) {
        const next = [],
          seen = new Set();
        for (const node of frontier) {
          if (node.car.done) {
            next.push(node);
            continue;
          }
          for (const steer of [-1, 0, 1])
            for (const brake of [false, true]) {
              const car = { ...node.car, racers: node.car.racers.map((r) => ({ ...r })) };
              const input = { left: steer < 0, right: steer > 0, brake };
              let risk = 0;
              for (let j = 0; j < 24; j++) {
                window.advance(car, input);
                if (j % 6 === 5) {
                  for (const r of car.racers) {
                    const dx = Math.abs(car.x - r.x),
                      dz = Math.abs(car.z - r.z);
                    if (dz < 7 && dx < 2.55) risk += 0.15 * (7 - dz) * (2.55 - dx);
                  }
                }
              }
              const cost =
                node.cost +
                200 * (car.hits - node.car.hits) +
                4 * Math.max(0, Math.abs(car.x) - 5.25) ** 2 +
                risk +
                0.035 * Math.abs(car.x - p.lane) +
                0.04 * Math.abs(car.side) +
                0.1 * brake;
              const value = car.z + 0.32 * car.v + 2.3 * car.charge - cost;
              next.push({ car, input: node.input ?? input, cost, value });
            }
        }
        frontier = [];
        for (const node of next.sort((a, b) => b.value - a.value)) {
          const bin =
            Math.round(node.car.x * 1.3) + ',' + Math.round(node.car.side / 2) + ',' + node.car.sliding;
          if (seen.has(bin)) continue;
          seen.add(bin);
          frontier.push(node);
          if (frontier.length >= 7) break;
        }
      }
      return frontier[0].input;
    }

    const s = window.race(p.direction);
    if (p.direction === 1) button('go');
    else window.start(-1);
    for (let i = 0; i < 600 && !s.done; i++) {
      const input = steerCar(s, p);
      for (const [field, code] of [
        ['left', 'ArrowLeft'],
        ['right', 'ArrowRight'],
        ['brake', 'Space'],
      ])
        window.dispatchEvent(new KeyboardEvent(input[field] ? 'keydown' : 'keyup', { code, bubbles: true }));
      for (let j = 0; j < 24; j++) window.advance(s, input);
      window.workshopTick();
      window.workshopTick();
      step(input.left ? 'left' : input.right ? 'right' : 'coast', { brake: input.brake, z: Math.round(s.z) });
    }
    const finish = document.getElementById('record').textContent;
    const rank = Number(document.getElementById('rank').textContent);
    if (rank !== s.place || !finish.includes('Hits ' + s.hits))
      throw Error('Race controls diverged: ' + rank + ' ' + finish + ' vs ' + s.place + ' ' + s.hits);
    button('home');
    button('sprint');
    button('leftLane');
    for (let i = 0; i < 120 && document.getElementById('launch').hidden; i++) window.workshopTick();
    const sprint = document.getElementById('record').textContent;
    return done(s.done && !!sprint, {
      place: s.place,
      seconds: Math.round(s.t * 1000) / 1000,
      hits: s.hits,
      finish,
      sprint,
    });
  }
  throw Error('Unsupported browser game');
}

export async function browserCommand(action, input, dir, trusted, informed) {
  if (!dir || !trusted || informed)
    throw Error('Review game code and pass --dir PROJECT --trusted-package without --informed');
  const replay = action === 'replay',
    profile = replay ? input.profile : input;
  if (profile?.schema !== 'ga.browser-controller/1') throw Error('Expected browser controller');
  const { project, seed, settings } = profile;
  const expected = browserProfile(dir, { id: project + '-session', seed });
  if (
    !expected ||
    seed !== expected.seed ||
    project !== expected.project ||
    (!isDeepStrictEqual(profile.sourceHashes, expected.sourceHashes) &&
      !isDeepStrictEqual(profile.sourceHashes, browserProfile(dir)?.sourceHashes))
  )
    throw Error('Game changed. Regenerate browser recipe.');
  if (
    !settings ||
    Object.keys(settings).length !== Object.keys(expected.settings).length ||
    !Object.keys(expected.settings).every((k) => Number.isFinite(settings[k])) ||
    (project === 'reef' &&
      (!Number.isInteger(settings.firstGuess) || settings.firstGuess < 0 || settings.firstGuess > 4)) ||
    (project === 'sunset-run' &&
      (![1, -1].includes(settings.direction) ||
        !Number.isInteger(settings.preview) ||
        settings.preview < 1 ||
        settings.preview > 10))
  )
    throw Error('Invalid browser settings');
  const local = new URL('../../../core/runtime.mjs', import.meta.url);
  const { openBrowser, serve } = await import(
    existsSync(local) ? local : 'game-anything/harness/core/runtime.mjs'
  ).catch((e) => {
    throw Error('Install the full game-anything package for browser games: ' + e.message);
  });
  const browser = await openBrowser('chromium');
  let host;
  try {
    host = await serve(dir, { scope: 'game' });
    const page = await browser.newPage({ viewport: { width: 640, height: 400 }, serviceWorkers: 'block' });
    await page.route('**/*', (route) =>
      route
        .request()
        .url()
        .startsWith(host.base + '/') && !/\.(mp3|ogg|wav|m4a)(\?|$)/i.test(route.request().url())
        ? route.continue()
        : route.abort(),
    );
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    if (['reef', 'sunset-run'].includes(project)) {
      await page.addInitScript(
        ({ project, seed }) => {
          let n = seed;
          if (project === 'reef')
            Math.random = () => ((n = Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296;
          let queue = [],
            now = 0;
          window.requestAnimationFrame = (fn) => queue.push(fn);
          window.workshopTick = () => {
            now = now ? now + 101 : performance.now() + 1000;
            const jobs = queue;
            queue = [];
            for (const fn of jobs) fn(now);
          };
        },
        { project, seed },
      );
    }
    await page.goto(host.base + '/game/index.html?lang=en', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(
      () => !!window.__GA__ || (!document.body.hidden && typeof window.race === 'function'),
      null,
      { polling: 50, timeout: 30000 },
    );
    const { trace, success, metrics } = await page.evaluate(drive, profile);
    if (errors.length) throw Error(errors.join(', '));
    const session = replay
      ? input.session
      : { id: crypto.randomUUID(), at: new Date(Date.now() - trace.length - 2).toISOString() };
    const names = ['start', ...trace.map((t) => 'action.' + t.action), success ? 'complete' : 'incomplete'];
    const events = names.map((event, i) => ({
      event,
      id: session.id + '.' + i,
      user: 'sim-' + seed,
      segment: 'browser',
      at: new Date(Date.parse(session.at) + i).toISOString(),
    }));
    const result = {
      schema: 'ga.browser-session/1',
      project,
      profile,
      game: { id: project },
      session,
      trace,
      verdict: { success, metrics },
      events,
      origin: 'simulation',
      steps: ['start', 'complete'],
      zone: 'UTC',
    };
    if (!replay) return result;
    if (!isDeepStrictEqual(result, input))
      throw Error('Browser replay diverged. Check input and game revision.');
    return { verified: true, decisions: trace.length, verdict: result.verdict };
  } finally {
    await browser.close();
    await host?.close();
  }
}
