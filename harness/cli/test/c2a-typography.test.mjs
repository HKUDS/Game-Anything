import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const source = readFileSync(
  new URL('../../../integrations/skills/ga-threejs/references/interface.mjs', import.meta.url),
  'utf8'
).replace('export function legend', 'function legend');

test('Chinese and English captions retain all copy on narrow, wide and short viewports', async () => {
  const browser = await chromium.launch({ args: ['--use-mock-keychain'] });
  try {
    for (const [width, height, wideText] of [
      [320, 640],
      [320, 640, true],
      [320, 640, 'crowded'],
      [390, 844],
      [700, 360],
      [1100, 720],
    ])
      for (const english of [false, true])
        for (const mode of ['route', 'switch', 'queue', 'timing']) {
          const page = await browser.newPage({ viewport: { width, height } });
          await page.setContent(
            '<style>body{margin:0;background:repeating-linear-gradient(35deg,#6e8c64 0 35px,#b2a777 35px 80px)}canvas{position:fixed;inset:0;width:100vw;height:100vh}[data-legend]{position:fixed;inset:0;display:flex;flex-direction:column;pointer-events:none;text-align:left;box-sizing:border-box}</style><canvas></canvas><div data-legend><strong></strong><output></output></div>'
          );
          await page.addScriptTag({ content: source });
          // Exercise wider system-font metrics even on machines with a narrow default font.
          if (wideText) {
            await page.addStyleTag({
              content: `
                .tips { letter-spacing: 1px !important }
                .mark-label { letter-spacing: .85px !important }
                .hud-caption strong { letter-spacing: .07em !important }
              `,
            });
          }
          // Reproduce the measured box sizes of a tall caption and three rows of buttons.
          if (wideText === 'crowded') {
            await page.addStyleTag({
              content: `
                .hud-caption { min-height: 262px }
                .tips { min-height: 146px }
                .mark { min-height: 49px !important; min-width: 38vw !important }
              `,
            });
          }
          const result = await page.evaluate(
            ({ mode, english }) => {
              const title = english
                ? 'The Clockwork Gardener and the Returning Migratory Birds'
                : '发条园丁与归来的候鸟';
              const text = english
                ? 'Finish the urgent repairs before the bridge opens. Keep enough time for the next delivery, then return the borrowed tools.'
                : '在吊桥开启前完成紧急维修，留足时间接下一张工单，并把借来的工具送回原处。';
              document.querySelector('strong').textContent = title;
              window.hud = legend({ title, mode, count: 5, layout: 'arc', goal: text }, () => {});
              window.s = {
                mode,
                count: 5,
                level: 1,
                outcome: 'playing',
                score: 0,
                total: 3,
                remaining: 5,
                cursor: 0,
                slots: Array.from({ length: 5 }, (_, i) => ({
                  kind: i === 2 ? 'danger' : 'goal',
                  label: english ? 'Delayed delivery ' + (i + 1) : '等待交付的零件' + (i + 1),
                })),
                route: { legal: [1, 3], minSteps: 2, canFinish: true },
                goal: text,
                hint: text,
              };
              hud.render(s);
              hud.position(
                Array.from({ length: 5 }, (_, i) => ({ x: -0.72 + i * 0.36, y: -0.2 - (i % 2) * 0.15 })),
                s,
                60
              );
              const rect = (e) => {
                const r = e.getBoundingClientRect();
                return { x: r.x, y: r.y, w: r.width, h: r.height };
              };
              const caption = document.querySelector('.hud-caption');
              return {
                caption: rect(caption),
                children: [...caption.children].map(rect),
                copy: [document.querySelector('strong').textContent, document.querySelector('output').textContent],
                wanted: [title, text],
                textNodes: [
                  ...caption.querySelectorAll('strong,output,.story'),
                  ...document.querySelectorAll('.mark-label,.tips'),
                ].map((e) => ({ rect: rect(e), scroll: e.scrollWidth, client: e.clientWidth })),
                background: getComputedStyle(caption).backgroundColor,
                bodyWidth: document.body.scrollWidth,
                marks: [...document.querySelectorAll('.mark')].map(rect),
                tips: rect(document.querySelector('.tips')),
              };
            },
            { mode, english }
          );
          for (const c of result.children) {
            assert.ok(c.x >= result.caption.x - 0.5 && c.x + c.w <= result.caption.x + result.caption.w + 0.5, [
              width,
              mode,
              english,
              'caption width',
            ]);
            assert.ok(c.y + c.h <= result.caption.y + result.caption.h + 0.5, [
              width,
              mode,
              english,
              'caption height',
            ]);
          }
          for (const e of result.textNodes) {
            assert.ok(e.scroll <= Math.ceil(e.client) + 1, [width, mode, english, 'text overflow', e].join('/'));
            assert.ok(e.rect.x >= 0 && e.rect.x + e.rect.w <= width + 0.5, [width, mode, english, 'viewport']);
          }
          const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
          for (const [i, r] of result.marks.entries())
            assert.ok(
              ![result.tips, result.caption, ...result.marks.slice(i + 1)].some((q) => overlap(r, q)),
              JSON.stringify([
                width,
                height,
                mode,
                english,
                'control overlap',
                result.marks,
                result.tips,
                result.caption,
              ])
            );
          assert.equal(result.copy[0], result.wanted[0]);
          assert.ok(result.copy[1].includes(result.wanted[1]));
          assert.ok(result.bodyWidth <= width);
          if (mode === 'queue') assert.match(result.background, /0\.96|0\.961|245\)/);
          if (
            process.env.GA_TYPOGRAPHY_SHOTS &&
            ((width === 390 && mode === 'queue') || (width === 700 && mode === 'timing'))
          ) {
            mkdirSync(process.env.GA_TYPOGRAPHY_SHOTS, { recursive: true });
            await page.screenshot({
              path:
                process.env.GA_TYPOGRAPHY_SHOTS +
                '/' +
                mode +
                '-' +
                width +
                '-' +
                (english ? 'en' : 'zh') +
                '.jpg',
              quality: 90,
            });
          }
          await page.close();
        }
  } finally {
    await browser.close();
  }
});
