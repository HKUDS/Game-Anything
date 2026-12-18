import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { packageBytes, packageJSON, playableIdentity } from '../cli/lib/blind.mjs';
import { sha256 } from '../cli/lib/encoding.mjs';
import { AGENT_SCRIPT, BROWSER_READY_MS, gameReady, openBrowser, openGame, pressStart, UsageError } from '../core/runtime.mjs';
import { driveWitness, validIdleInput } from '../cli/lib/live-input.mjs';
import { gamePlatforms, platformSkipped, platformViewport, shippedLocale } from '../cli/lib/presentation.mjs';

const exec = promisify(execFile);
const fps = 25;
const imageExtensions = /\.(avif|gif|jpe?g|png|svg|webp)$/i;
const escape = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const relativeUrl = (from, to) => path.relative(from, to).split(path.sep).map(encodeURIComponent).join('/');
const seconds = (ms) => Math.round(ms) / 1000;

function integer(value, name, max = 0xffffffff, min = 1) {
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < min || n > max) throw new UsageError(`${name} must be an integer from ${min} to ${max}`);
  return n;
}

async function episodeTraces(ctx, seed, outcome, lang) {
  const game = await openGame(ctx.browser, ctx.pkg, ctx.base, { seed, lang });
  try {
    if (!game.agentReady) {
      throw new Error(`Cannot plan recording: HTTP ${game.httpStatus}, ${[game.readinessError, ...game.errors].filter(Boolean).join('; ')}`);
    }
    const opts = { ...ctx.pkg.playtest, keepTrace: true };
    return await game.page.evaluate(({ seed, outcome, opts }) => {
      const run = (agent, s) => window.__GA_AGENTS__.episode(agent, s, opts);
      const seeds = seed ? [seed] : Array.from({ length: opts.episodes }, (_, i) => 1000 + i);
      const find = (agents, seeds, outcome) => {
        for (const agent of agents) {
          for (const s of seeds) {
            const result = run(agent, s);
            if (result.error) throw new Error(`${agent} seed ${s}: ${result.error}`);
            if (result.status === outcome && result.trace.length) return result;
          }
        }
        throw new Error(`No ${outcome} trace from ${agents.join('/')} on seed(s) ${seeds.join(', ')}`);
      };
      const loss = (candidates) => find(['idle', 'random'], candidates, 'lost');
      const runs = outcome === 'loss' ? [loss(seeds)] : [find(['informed'], seeds, 'won')];
      if (outcome === 'both') runs.push(loss([runs[0].seed, ...seeds.filter((s) => s !== runs[0].seed)]));
      const api = window.__GA__, hash = window.__GA_AGENTS__.hash;
      for (const run of runs) {
        api.reset(run.seed);
        run.hashes = [hash(api.state())];
        for (const id of run.trace) {
          api.step(id);
          run.hashes.push(hash(api.state()));
        }
      }
      return runs;
    }, { seed, outcome, opts });
  } finally {
    await game.context.close();
  }
}

export async function trustedStep(page, id, isPhone, expected) {
  const initial = await page.evaluate((id) => {
    const api = window.__GA__;
    if (api.status() !== 'playing' || !api.legalActions().some((action) => action.id === id)) throw new Error(`Action ${id} is unavailable`);
    return window.__GA_AGENTS__.hash(api.state());
  }, id);
  if (expected.initial !== initial) throw new Error(`Action ${id} begins in a different state from the planned replay`);
  if (expected.hash === initial) throw new Error(`Action ${id} has no observable state transition`);
  const selector = await page.evaluate((id) => `[data-ga-action="${CSS.escape(id)}"]:visible`, id);
  const target = page.locator(selector).first();
  // An idle action may be driven by its declared time, key or drag input instead of a control.
  const declared = await page.evaluate((id) => window.__GA__.legalActions().find((action) => action.id === id && action.idle)?.input, id);
  if (validIdleInput(declared) && !await target.count()) {
    if (declared.kind !== 'time') await driveWitness(page, [declared]);
  } else if (isPhone) await target.tap({ timeout: 2500 });
  else await target.click({ timeout: 2500 });
  await page.waitForFunction(({ hash }) => window.__GA_AGENTS__.hash(window.__GA__.state()) === hash, expected,
    { polling: 50, timeout: declared?.kind === 'time' ? Math.max(2500, declared.everyMs + 1500) : 2500 });
  return page.evaluate(() => {
    const api = window.__GA__, events = api.state().events;
    return { status: api.status(), phase: api.phase?.() ?? null,
      events: Array.isArray(events) ? events.map((event) => event?.kind ?? event?.type ?? event).filter((event) => typeof event === 'string') : [] };
  });
}

async function capture(ctx, run, viewport, device, videoSize, raw, { tickMs, input, lang, compact, ceremonyStep }) {
  const isPhone = device !== 'desktop';
  const context = await ctx.browser.newContext({ viewport, deviceScaleFactor: isPhone ? 2 : 1,
    isMobile: isPhone, hasTouch: isPhone, reducedMotion: 'no-preference' });
  const errors = [];
  let page, httpStatus = 0, stage = 'startup';
  try {
    page = await context.newPage();
    // Realtime views use the existing driver marker to let the agent own rule advancement.
    await page.addInitScript({ content: AGENT_SCRIPT });
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    const { seed, trace } = run;
    const query = new URLSearchParams({ seed: String(seed), ...(lang && { lang }) });
    const entry = ctx.pkg.manifest.entry.split('/').map(encodeURIComponent).join('/');
    const response = await page.goto(`${ctx.base}/${entry}?${query}`, { waitUntil: 'domcontentloaded', timeout: 8000 });
    httpStatus = response?.status() ?? 0;
    if (httpStatus !== 200) throw new Error('entry did not return HTTP 200');
    await page.waitForFunction(gameReady, null, { polling: 50, timeout: BROWSER_READY_MS });
    await page.evaluate((seed) => window.__GA__.reset(seed), seed);
    if (input === 'trusted') {
      const startControl = page.locator('[data-ga-ui="start"]:visible').first();
      if (await startControl.count()) {
        if (isPhone) await startControl.tap({ timeout: 2500 });
        else await startControl.click({ timeout: 2500 });
      }
    } else await pressStart(page);
    const start = await page.evaluate(async () => {
      const game = window.__GA__;
      let deadline;
      try {
        await Promise.race([
          document.fonts.ready.then(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))),
          new Promise((_, reject) => { deadline = setTimeout(() => reject(new Error('first rendered frame timed out')), 8000); }),
        ]);
      } finally { clearTimeout(deadline); }
      return { status: game.status(), phase: game.phase?.() ?? null, locale: document.documentElement.lang || null };
    });
    if (start.status !== 'playing') throw new Error(`Recording started with status ${start.status}`);

    // browser automation saves wall-clock video. Plan in fast mode on another page so search never
    // fires presentation effects in the recorded world.
    stage = 'capture';
    ctx.progress?.(`record: ${device} capturing ${run.status} seed ${seed}, ${trace.length} ${input} steps`);
    const startedAt = performance.now();
    await page.screencast.start({ path: raw, size: videoSize, fps });
    const elapsed = () => seconds(performance.now() - startedAt);
    const moments = [];
    const windows = [];
    let windowStart = 0;
    let phase = start.phase;
    let status = start.status;
    let ending = null;
    const interval = tickMs ?? Math.max(1000, Math.ceil(26000 / trace.length));
    // Keep the opening, selected beat and approach to the loss at the ordinary review pace.
    // Between those windows the browser still applies every action, without artificial pauses.
    const beat = ceremonyStep ?? Math.ceil(trace.length / 2);
    await wait(2200);
    let due = performance.now();
    for (const [index, id] of trace.entries()) {
      if (status !== 'playing') throw new Error(`Replay ended early before step ${index + 1}`);
      const time = elapsed();
      const skipHold = compact && index >= 15 && index < trace.length - 6 && Math.abs(index + 1 - beat) > 3;
      if (skipHold && windowStart !== null) { windows.push([windowStart, time]); windowStart = null; }
      if (!skipHold && windowStart === null) windowStart = time;
      const state = input === 'trusted' ? await trustedStep(page, id, isPhone, { initial: run.hashes[index], hash: run.hashes[index + 1] })
        .catch((error) => { throw new Error(`Action ${id} at step ${index + 1}: ${error.message}`); })
        : await page.evaluate((id) => {
          const game = window.__GA__;
          const action = game.legalActions().find((a) => a.id === id);
          if (!action || game.step(action) === false) throw new Error(`Action ${id} is unavailable in the normal-speed replay`);
          const events = game.state().events;
          return { status: game.status(), phase: game.phase?.() ?? null,
            events: Array.isArray(events) ? events.map((e) => e?.kind ?? e?.type ?? e).filter((e) => typeof e === 'string') : [] };
        }, id);
      const phaseChanged = phase !== state.phase;
      moments.push({ step: index + 1, action: id, time, events: state.events, phase: state.phase, phaseChanged });
      ({ phase, status } = state);
      if (status === 'playing') {
        if (skipHold) continue;
        if (tickMs === undefined) await wait(Math.max(interval, state.events.length || phaseChanged ? 1400 : 0));
        else {
          due = state.events.length || phaseChanged ? performance.now() + Math.max(interval, 1400) : due + interval;
          await wait(Math.max(0, due - performance.now()));
        }
      }
      else ending = elapsed();
    }
    if (status !== run.status) throw new Error(`Replay ended ${status}; ${run.agent} trace ended ${run.status}`);
    const terminalHash = await page.evaluate(() => window.__GA_AGENTS__.hash(window.__GA__.state()));
    if (input === 'trusted' && terminalHash !== run.hashes.at(-1)) throw new Error('Terminal state changed after the last input');
    await wait(Math.max(5400, 33800 - (performance.now() - startedAt)));
    const end = elapsed();
    windows.push([windowStart, end]);
    // Stop the game's render loop while browser automation drains the encoder. The cut ends before
    // this navigation.
    await page.goto('about:blank', { waitUntil: 'commit' });
    await page.screencast.stop();
    return { moments, ending, end, windows, terminalHash, locale: start.locale ?? lang ?? null, errors: [...new Set(errors)] };
  } catch (error) {
    let renderer;
    if (stage === 'startup') renderer = await page?.evaluate(() => ({
      readyState: document.readyState, world: !!document.querySelector('[data-ga-world]'),
      canvas: document.querySelectorAll('canvas').length,
      status: document.querySelector('[data-ga-renderer-status]')?.getAttribute('data-ga-renderer-status') ?? null,
    })).catch(() => null);
    throw new Error(`${device} recording ${stage} failed (planned ${run.status} on seed ${run.seed}, HTTP ${httpStatus}): ${error.message.split('\n')[0]}; browser: ${errors.join('; ') || 'no page or console errors'}${renderer ? `; renderer ${JSON.stringify(renderer)}` : ''}`);
  } finally {
    await context.close();
  }
}

function highlight(timeline, ceremonyStep, duration, compact) {
  // Discard the encoder's trailing hold. Assign longer runs a cold open and two later windows.
  const end = Math.min(timeline.end - 0.2, duration - 0.2);
  const candidates = timeline.moments.filter(({ time }) => time < timeline.ending);
  const events = candidates.filter((moment) => moment.events.length > 0);
  if (!events.length && timeline.moments.at(-1).events.length) events.push(timeline.moments.at(-1));
  const choices = events.length ? events : candidates.filter((moment) => moment.phaseChanged);
  const midpoint = (22 + timeline.ending) / 2;
  const pick = ceremonyStep ? timeline.moments[ceremonyStep - 1] : [...choices].sort((a, b) =>
    Math.abs(a.time - midpoint) - Math.abs(b.time - midpoint))[0];
  const ending = [Math.max(0, timeline.ending - 6), end];
  const ceremony = pick ? [Math.max(0, pick.time - 4), Math.min(end, pick.time + 5)] : null;
  function sections(opening) {
    const windows = [[0, opening], ...(ceremony ? [ceremony] : []), ending].sort(([a], [b]) => a - b);
    const merged = [];
    for (const [start, stop] of windows) {
      const last = merged.at(-1);
      if (last && start <= last[1]) last[1] = Math.max(last[1], stop);
      else merged.push([start, stop]);
    }
    return merged;
  }
  const length = (windows) => windows.reduce((n, [a, b]) => n + b - a, 0);
  let opening = Math.min(21, end);
  let cuts = end <= 43 ? [[0, end]] : sections(opening);
  while (length(cuts) < 32 && opening < end) {
    opening = Math.min(opening + 1, end);
    cuts = sections(opening);
  }
  if (compact && timeline.windows.length > 1) {
    cuts = timeline.windows.map(([start, stop]) => [start, Math.min(stop, end)]);
  }
  return {
    cuts,
    samples: [
      { label: 'Opening', sourceTime: compact ? 1.8 : Math.min(3, timeline.ending) },
      ...(pick ? [{ label: 'Ceremony candidate', sourceTime: pick.time + 0.3, step: pick.step,
        phase: pick.phase, events: pick.events, selected: ceremonyStep ? 'step' : events.length ? 'event' : 'phase' }] : []),
      { label: 'Ending', sourceTime: timeline.ending + 1.8 },
    ],
  };
}

async function loadVideo(page, file, player) {
  await page.goto(pathToFileURL(player).href);
  await page.locator('video').evaluate((video, url) => { video.src = url; }, pathToFileURL(file).href);
  await page.waitForFunction(() => {
    const video = document.querySelector('video');
    return video.readyState >= 2 || video.error;
  }, null, { timeout: 20000, polling: 100 });
  return page.locator('video').evaluate((video) => {
    if (video.error) throw new Error(video.error.message || 'Cannot decode recording');
    return video.duration;
  });
}

async function seekVideo(page, at) {
  await page.locator('video').evaluate((video, at) => {
    if (Math.abs(video.currentTime - at) >= 0.01) video.currentTime = at;
  }, at);
  await page.waitForFunction(() => {
    const video = document.querySelector('video');
    return !video.seeking && video.readyState >= 2;
  }, null, { timeout: 15000, polling: 50 });
}

async function browserCut(page, output, viewport, cuts, samples) {
  // The full `ffmpeg` CLI is optional. Play the selected pieces of the browser automation WebM in
  // The verification browser and record that playback if only browser automation’s bundled encoder is available.
  const startedAt = Date.now();
  await page.screencast.start({ path: output, size: viewport, fps });
  const sampleTimes = new Map();
  try {
    for (const [from, to] of cuts) {
      await seekVideo(page, from);
      const targets = samples.map((sample) => sample.sourceTime).filter((time) => from <= time && time <= to);
      await page.locator('video').evaluate((video, targets) => {
        const presented = [];
        window.__gaReviewTimes = presented;
        const pending = [...targets].sort((a, b) => a - b);
        function stamp(_, frame) {
          if (window.__gaReviewTimes !== presented) return;
          while (pending.length && pending[0] <= frame.mediaTime) {
            presented.push([pending.shift(), performance.timeOrigin + frame.expectedDisplayTime]);
          }
          if (pending.length) video.requestVideoFrameCallback(stamp);
        }
        if (pending.length) video.requestVideoFrameCallback(stamp);
        return video.play();
      }, targets);
      await page.waitForFunction((end) => {
        const video = document.querySelector('video');
        if (video.currentTime < end && !video.ended) return false;
        video.pause();
        return true;
      }, to, { timeout: Math.ceil((to - from) * 1000) + 15000 });
      for (const [target, at] of await page.evaluate(() => window.__gaReviewTimes)) {
        sampleTimes.set(target, seconds(at - startedAt));
      }
    }
  } finally { await page.screencast.stop(); }
  return sampleTimes;
}

async function ffmpegCut(ffmpeg, raw, output, cuts) {
  const parts = cuts.map(([start, end], i) => `[0:v]trim=start=${start}:end=${end},setpts=PTS-STARTPTS[v${i}]`);
  const inputs = cuts.map((_, i) => `[v${i}]`).join('');
  const filter = `${parts.join(';')};${inputs}concat=n=${cuts.length}:v=1:a=0[v]`;
  await exec(ffmpeg, ['-v', 'error', '-y', '-i', raw, '-filter_complex', filter, '-map', '[v]',
    '-c:v', 'libvpx-vp9', '-crf', '20', '-b:v', '0', '-deadline', 'realtime', '-cpu-used', '8', '-threads', '2', output]);
}

async function makeClip(ctx, run, device, scratch, player, ffmpeg, ceremonyStep, options) {
  const isPhone = device !== 'desktop';
  const size = isPhone ? platformViewport(ctx.pkg.manifest, device) : ctx.pkg.viewport;
  const viewport = { width: size.width, height: size.height };
  // Bound encoding work without changing the game's actual layout viewport.
  const scale = Math.min(1, 960 / Math.max(viewport.width, viewport.height));
  const videoSize = { width: 2 * Math.floor(viewport.width * scale / 2), height: 2 * Math.floor(viewport.height * scale / 2) };
  const kind = run.status === 'won' ? 'win' : 'loss';
  const name = `${kind}-${device}`;
  const raw = path.join(scratch, `${name}-raw.webm`);
  const file = `${name}.webm`;
  const output = path.join(scratch, file);
  const timeline = await capture(ctx, run, viewport, device, videoSize, raw, { ...options, ceremonyStep });
  ctx.progress?.(`record: ${name} preparing highlight`);
  const page = await ctx.browser.newPage({ viewport: videoSize });
  try {
    const duration = await loadVideo(page, raw, player);
    if (!Number.isFinite(duration) || duration < 30) throw new Error(`Incomplete recording from the browser for ${name} (${duration}s)`);
    const reviewStep = ceremonyStep ?? (options.compact && timeline.windows.length > 1 ? Math.ceil(run.trace.length / 2) : undefined);
    const { cuts, samples } = highlight(timeline, reviewStep, duration, options.compact);
    const warnings = timeline.errors.map((error) => `${name} browser: ${error}`);
    let playedTimes;
    if (ffmpeg) {
      try { await ffmpegCut(ffmpeg, raw, output, cuts); }
      catch (error) {
        warnings.push(`${name} encoder cut failed; used the browser fallback: ${(error.stderr || error.message).trim()}`);
        playedTimes = await browserCut(page, output, videoSize, cuts, samples);
      }
    } else playedTimes = await browserCut(page, output, videoSize, cuts, samples);
    const actual = await loadVideo(page, output, player);
    if (!Number.isFinite(actual) || actual < 30 || actual > 60) throw new Error(`Highlight ${name} is ${actual}s; expected 30–60s`);

    let mp4 = null;
    if (ffmpeg) {
      const candidate = `${name}.mp4`;
      try {
        await exec(ffmpeg, ['-v', 'error', '-y', '-i', output, '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
          '-preset', 'veryfast', '-threads', '2', '-movflags', '+faststart', path.join(scratch, candidate)]);
        mp4 = candidate;
      } catch (error) { warnings.push(`${name} MP4 conversion failed: ${(error.stderr || error.message).trim()}`); }
    }
    if (playedTimes) await loadVideo(page, raw, player);
    for (const [i, sample] of samples.entries()) {
      const index = cuts.findIndex(([from, to]) => from <= sample.sourceTime && sample.sourceTime <= to);
      if (index < 0) throw new Error(`Gameplay moment at ${sample.sourceTime}s was outside ${name}`);
      const offset = cuts.slice(0, index).reduce((total, [from, to]) => total + to - from, 0);
      const measured = playedTimes?.get(sample.sourceTime);
      if (playedTimes && measured == null) warnings.push(`${name}: estimated timestamp for ${sample.label}`);
      sample.at = Number((measured ?? offset + sample.sourceTime - cuts[index][0]).toFixed(2));
      await seekVideo(page, playedTimes ? sample.sourceTime : sample.at);
      sample.file = `frames/${name}-${i + 1}.jpg`;
      await page.locator('video').screenshot({ path: path.join(scratch, sample.file) });
    }
    if (!samples.some((sample) => sample.step) && kind === 'win') {
      warnings.push(`${name}: no ceremony step, rules event or phase change was found`);
    }
    const terminal = { hash: timeline.terminalHash, sourceTime: timeline.ending, at: samples.at(-1).at };
    return { file, mp4, device, viewport, videoSize, agent: run.agent, seed: run.seed, outcome: run.status,
      locale: timeline.locale, input: options.input, terminal,
      steps: run.trace.length, sourceDuration: duration, duration: actual, cuts, samples, warnings,
      timeline: timeline.moments, pacing: options.tickMs === undefined ? { mode: options.compact ? 'highlight' : 'turn' }
        : { mode: 'fixed', tickMs: options.tickMs, tickToSourceSeconds: timeline.moments.map(({ time }) => time) } };
  } finally {
    await page.close();
  }
}

async function references(root, given) {
  async function collect(dir, ownerOnly) {
    const items = (await readdir(dir, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name));
    const out = [];
    for (const item of items) {
      if (ownerOnly && !item.name.startsWith('owner-')) continue;
      const file = path.join(dir, item.name);
      const info = await stat(file);
      if (item.isDirectory()) out.push(...await collect(file, false));
      else if (info.isFile() && imageExtensions.test(item.name)) out.push(file);
    }
    return out;
  }
  const folder = given ? path.resolve(given) : path.join(root, 'design', 'refs');
  try { return await collect(folder, !given); }
  catch (error) { if (!given && error.code === 'ENOENT') return []; throw error; }
}

function reviewPage(title, body) {
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escape(title)}</title>
<style>
*{box-sizing:border-box}body{margin:0;padding:24px;background:#f4ead8;color:#2b2118;font:16px/1.45 "PingFang SC",system-ui,sans-serif}
h1,h2{margin:0 0 10px}article{margin:0 0 24px}.columns,.row{display:grid;gap:12px;align-items:start}
.columns{grid-template-columns:1fr 1fr}.row{grid-template-columns:repeat(3,minmax(0,1fr))}
figure{margin:0;background:#fbf5ea;border:1px solid #d5c7b2;padding:10px}img{display:block;width:100%;height:240px;object-fit:contain}
a{color:#735025}figcaption{margin-top:8px}
</style><main><h1>${escape(title)}</h1>${body}</main></html>`;
}

async function writeReviewFiles(ctx, clips, refs, scratch, out) {
  const gameplay = clips.map((clip) => `<article><h2>${escape(`${clip.device} · ${clip.outcome}`)}</h2>
<p><a href="${clip.file}">WebM</a>${clip.mp4 ? ` · <a href="${clip.mp4}">MP4</a>` : ''} · ${clip.agent} · seed ${clip.seed}</p>
<div class="row">${clip.samples.map(({ file, label, at }) => `<figure><img src="${file}" alt="${escape(label)}"><figcaption>${escape(label)} · ${at.toFixed(2)} s</figcaption></figure>`).join('')}</div></article>`).join('');
  const contact = path.join(scratch, 'contact-sheet.html');
  await writeFile(contact, reviewPage(`${ctx.pkg.manifest.title} gameplay`, gameplay));
  const page = await ctx.browser.newPage({ viewport: { width: 1250, height: 800 } });
  try {
    await page.goto(pathToFileURL(contact).href);
    await page.evaluate(() => Promise.all([...document.images].map((image) => image.decode())));
    await page.screenshot({ path: path.join(scratch, 'contact-sheet.png'), fullPage: true });
  } finally { await page.close(); }
  if (!refs.length) return;
  const owner = refs.map((file) => {
    const url = escape(relativeUrl(out, file));
    const label = escape(path.basename(file));
    return `<figure><a href="${url}"><img src="${url}" alt="${label}"></a><figcaption>${label}</figcaption></figure>`;
  }).join('');
  await writeFile(path.join(scratch, 'board.html'), reviewPage(`${ctx.pkg.manifest.title} and owner references`,
    `<div class="columns"><section><h2>Owner reference frames</h2>${owner}</section><section><h2>Recorded gameplay</h2>${gameplay}</section></div>`));
}

export async function checkAudioCompanion(root, relative, clips, stage) {
  const evidence = await packageJSON(root, relative);
  const { id: game } = await packageJSON(root, 'ga.json');
  const result = {};
  const toleranceSeconds = 0.12;
  for (const clip of clips) {
    const id = `${clip.outcome === 'won' ? 'win' : 'loss'}-${clip.device}`;
    const provided = evidence.clips?.[id];
    if (!provided || !Array.isArray(provided.events) || !provided.events.length) throw new Error(`audio companion needs event timestamps for ${id}`);
    if (!/\.(wav|ogg|mp3|m4a|webm)$/i.test(provided.file ?? '')) throw new Error(`audio companion for ${id} needs an audio file`);
    const bytes = await packageBytes(root, provided.file);
    if (!bytes.length) throw new Error(`audio companion for ${id} is empty`);
    const probe = await packageJSON(root, provided.probe);
    if (probe?.game !== game || !probe.checks || !Object.keys(probe.checks).length) {
      throw new Error(`audio companion for ${id} needs probe results for ${game}`);
    }
    const offset = provided.sourceOffsetSeconds ?? 0;
    if (!Number.isFinite(offset)) throw new Error(`audio companion for ${id} needs a finite source offset`);
    const events = provided.events.map(({ step, audioSeconds }) => {
      const moment = clip.timeline.find((frame) => frame.step === step);
      if (!moment || !Number.isFinite(audioSeconds) || audioSeconds < 0 ||
        (!moment.events.length && !moment.phaseChanged && step !== clip.steps)) throw new Error(`audio companion ${id}: unknown event at step ${step}`);
      const skewSeconds = Math.abs(moment.time - (audioSeconds + offset));
      if (skewSeconds > toleranceSeconds) throw new Error(`audio companion ${id}: event at step ${step} is out of sync by ${skewSeconds.toFixed(3)}s`);
      return { step, audioSeconds, videoSourceSeconds: moment.time, skewSeconds };
    });
    const media = stage && `audio/${id}${path.extname(provided.file).toLowerCase()}`;
    if (media) await writeFile(path.join(stage, media), bytes);
    result[id] = { file: provided.file, probe: provided.probe, ...(media && { media }), sourceOffsetSeconds: offset, events };
  }
  return { manifest: relative, toleranceSeconds, clips: result };
}

/**
 * Record using {pkg, base} and an optional caller-owned browser. File names are relative to the result dir.
 * `outcome: 'loss'` records loss only, `losing` records both, and the default records a win.
 * channel selects the browser automation channel when record owns the browser.
 */
export async function record(ctx, opts = {}) {
  if (ctx.browser) return recordWithBrowser(ctx, opts);
  const browser = await openBrowser(undefined, { manifest: ctx.pkg.manifest, channel: opts.channel });
  try { return await recordWithBrowser({ ...ctx, browser }, opts); }
  finally { await browser.close(); }
}

async function recordWithBrowser(ctx, opts) {
  const seed = opts.seed == null ? undefined : integer(opts.seed, 'seed');
  const round = opts.round == null ? undefined : integer(opts.round, 'round', 999, 0);
  const choice = opts.ceremonyStep ?? opts['ceremony-step'];
  const ceremonyStep = choice == null ? undefined : integer(choice, 'ceremony-step');
  const out = ctx.pkg.path('qa', 'video', ...(round != null ? [`r${String(round).padStart(2, '0')}`] : []));
  const refs = await references(ctx.pkg.root, opts.refs);
  const tickMs = opts.tickMs == null ? undefined : integer(opts.tickMs, 'tick-ms', 60000);
  if (opts.outcome !== undefined && !['win', 'loss'].includes(opts.outcome)) throw new UsageError('--outcome must be win or loss');
  const both = opts.losing === true || opts.losing === 'yes';
  if (both && opts.outcome) throw new UsageError('Choose either --losing or --outcome');
  const outcome = both ? 'both' : (opts.outcome ?? 'win');
  const lang = opts.lang === undefined ? ctx.pkg.languages?.default : shippedLocale(ctx.pkg.languages, opts.lang);
  if (opts.lang !== undefined && !lang) throw new UsageError(`The game does not ship locale ${opts.lang}`);
  const platforms = gamePlatforms(ctx.pkg.manifest);
  const input = opts.trustedInput ? 'trusted' : 'api';
  const compact = outcome === 'loss' && tickMs === undefined;
  const { game, digest: buildDigest } = playableIdentity(ctx.pkg.root, ctx.pkg.manifest);
  ctx.progress?.('record: planning gameplay');
  const runs = await episodeTraces(ctx, seed, outcome, lang);
  ctx.progress?.(`record: planned ${runs.map(({ seed, status, trace }) => `${status} seed ${seed} (${trace.length} steps)`).join(', ')}`);
  if (ceremonyStep > runs[0].trace.length) throw new UsageError('ceremony-step is past the selected ending');
  let ffmpeg = opts.ffmpeg === false ? null : opts.ffmpeg || 'ffmpeg';
  if (ffmpeg) {
    try { await exec(ffmpeg, ['-version']); }
    catch (error) { if (error.code !== 'ENOENT') throw error; ffmpeg = null; }
  }
  await mkdir(path.dirname(out), { recursive: true });
  const scratch = await mkdtemp(path.join(path.dirname(out), '.ga-record-'));
  try {
    await mkdir(path.join(scratch, 'frames'));
    const player = path.join(scratch, 'player.html');
    await writeFile(player, '<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#000}video{display:block;width:100vw;height:100vh;object-fit:contain}</style><video muted playsinline preload="auto"></video>');
    const clips = [];
    for (const [i, run] of runs.entries()) {
      const runDevice = (device) => makeClip(ctx, run, device, scratch, player, ffmpeg,
        i === 0 ? ceremonyStep : undefined, { input, tickMs, lang, compact });
      if (opts.serial) {
        for (const device of platforms) clips.push(await runDevice(device));
      } else {
        const jobs = await Promise.allSettled(platforms.map(runDevice));
        for (const job of jobs) if (job.status === 'rejected') throw job.reason;
        clips.push(...jobs.map((job) => job.value));
      }
    }
    await writeReviewFiles(ctx, clips, refs, scratch, out);
    const dir = path.relative(ctx.pkg.evidenceRoot ?? ctx.pkg.root, out);
    if (opts.audioEvidence) await mkdir(path.join(scratch, 'audio'));
    const audioCompanion = opts.audioEvidence ? await checkAudioCompanion(ctx.pkg.root, opts.audioEvidence, clips, scratch) : null;
    const skipped = ['desktop', 'phone'].filter((device) => !platforms.includes(device)).map(platformSkipped);
    const result = { game, buildDigest, ...(skipped.length && { skipped }), dir, manifest: path.join(dir, 'recording.json'), clips, input, audio: false, audioCompanion,
      contactSheet: 'contact-sheet.png', contactSheetHtml: 'contact-sheet.html', board: refs.length ? 'board.html' : null,
      warnings: [...(!ffmpeg ? ['Media encoder unavailable. MP4 was not generated.'] : []), ...clips.flatMap((clip) => clip.warnings)] };
    const media = [result.contactSheet, ...clips.flatMap((clip) => [clip.file, clip.mp4, ...clip.samples.map((sample) => sample.file)]),
      ...Object.values(audioCompanion?.clips ?? {}).map(({ media }) => media)].filter(Boolean);
    result.media = {};
    for (const file of media) result.media[file] = sha256(await readFile(path.join(scratch, file)));
    const index = 'recording.json';
    await writeFile(path.join(scratch, index), `${JSON.stringify(result, null, 2)}\n`);
    await mkdir(path.join(out, 'frames'), { recursive: true });
    if (audioCompanion) await mkdir(path.join(out, 'audio'), { recursive: true });
    const current = await packageJSON(ctx.pkg.root, 'ga.json');
    if (playableIdentity(ctx.pkg.root, current).digest !== buildDigest) throw new Error('Playable build changed during recording');
    for (const file of [...media, result.contactSheetHtml, result.board, index].filter(Boolean)) {
      await rename(path.join(scratch, file), path.join(out, file));
    }
    return result;
  } finally { await rm(scratch, { recursive: true, force: true }); }
}
