import assert from 'node:assert/strict';
import test from 'node:test';

test('Chinese launcher waits for the matching origin, frame and build before sending a play event', async (t) => {
  const buildDigest = 'sha256:' + 'a'.repeat(64);
  const origin = 'https://pond.play.example.net';
  const fixtures = [
    { stats: null, expect: 0, direct: true },
    { stats: null, expect: 0 },
    { stats: 'https://stats.example.org', expect: 1 },
    { stats: 'https://stats.example.org/unsafe-path', expect: 0 },
    { stats: null, expect: 0, active: '#back' },
    { stats: 'https://stats.example.org', expect: 0, timeout: true },
    { stats: 'https://stats.example.org', expect: 0, localPreview: true },
  ];
  for (const [index, { stats, expect, active, timeout, localPreview, direct }] of fixtures.entries()) {
    await t.test(localPreview ? 'legacy loopback preview' : String(stats) + (active ? ` with ${active} focused` : ''), async (test) => {
      const nodes = new Map();
      function element() {
        const attributes = new Map();
        return Object.assign(new EventTarget(), {
          setAttribute(name, value) { attributes.set(name, value); },
          getAttribute(name) { return attributes.get(name); },
          append() {},
          remove() { this.removed = true; },
          contentWindow: {},
          focus(options) { this.focused = options; },
        });
      }
      let frame;
      const document = {
        documentElement: {},
        querySelector(key) {
          if (!nodes.has(key)) nodes.set(key, element());
          return nodes.get(key);
        },
        createElement: element,
        body: { append(value) { frame = value; } },
      };
      document.activeElement = active ? document.querySelector(active) : document.body;
      const globals = {
        document,
        window: new EventTarget(),
        location: new URL('/hub/play/pond/?lang=zh-CN', direct ? 'https://play.example.net' : localPreview ? 'http://localhost:4000' : 'https://hub.example.org'),
      };
      for (const [key, value] of Object.entries(globals)) {
        Object.defineProperty(globalThis, key, { value, writable: true, configurable: true });
        test.after(() => { delete globalThis[key]; });
      }
      let destination;
      globals.location.replace = value => { destination = String(value); };
      const events = [];
      const entry = localPreview ? 'http://127.0.0.1:4001/game/index.html' : origin + '/game/index.html';
      test.mock.method(globalThis, 'fetch', async (url, options) => {
        if (url === './launch.json') return Response.json({
          id: 'pond', entry, titles: { en: 'Pond', 'zh-CN': '池塘' },
          locales: ['en', 'zh-CN'], defaultLocale: 'en', stats,
          ...(!localPreview && { buildDigest }),
        });
        events.push({ url: url.href, options });
        throw new Error('stats service unavailable');
      });
      test.mock.timers.enable({ apis: ['setTimeout'] });
      await import(`../../../gamehub/play.mjs?test=${index}`);
      assert.equal(document.documentElement.lang, 'zh-CN');
      assert.equal(document.querySelector('#language').getAttribute('aria-label'), '游戏语言');
      assert.equal(events.length, 0);
      if (direct) {
        assert.equal(destination, entry + '?lang=zh-CN');
        assert.equal(frame, undefined);
        return;
      }
      assert.equal(destination, undefined);
      assert.equal(frame.src, entry + '?lang=zh-CN');
      frame.dispatchEvent(new Event('load'));
      const status = document.querySelector('#status');
      const data = { type: 'gamehub:ready', id: 'pond', buildDigest };
      const send = (from, source, payload) => {
        window.dispatchEvent(Object.assign(new Event('message'), { origin: from, source, data: payload }));
      };
      if (localPreview) {
        send(new URL(entry).origin, frame.contentWindow, data);
        test.mock.timers.tick(15000);
        assert.ok(status.removed);
        assert.equal(events.length, 0);
        return;
      }
      send('https://other.example.net', frame.contentWindow, data);
      send(origin, {}, data);
      send(origin, frame.contentWindow, { ...data, id: 'other-game' });
      send(origin, frame.contentWindow, { ...data, buildDigest: 'sha256:' + 'b'.repeat(64) });
      assert.ok(!status.hidden);
      assert.equal(events.length, 0);
      if (timeout) {
        test.mock.timers.tick(15000);
        send(origin, frame.contentWindow, data);
        assert.match(status.textContent, /没能打开/);
        assert.ok(!status.hidden);
        assert.equal(events.length, 0);
        return;
      }
      send(origin, frame.contentWindow, data);
      send(origin, frame.contentWindow, data);
      assert.equal(document.querySelector('#status').hidden, true);
      assert.deepEqual(frame.focused, active ? undefined : { preventScroll: true });
      assert.equal(events.length, expect);
      if (expect) {
        assert.equal(events[0].url, 'https://stats.example.org/event');
        assert.equal(events[0].options.method, 'POST');
        assert.equal(events[0].options.credentials, 'omit');
        assert.deepEqual(JSON.parse(events[0].options.body), { game: 'pond', kind: 'play' });
      }
    });
  }
});
