import { launchBrowser } from '../harness/core/runtime.mjs';

// Exercise the same runtime selection as games, before reading submission code.
// Failure is infrastructure failure, never a verdict about a submitted game.
const checks = [];
for (const engine of ['2d', '3d']) {
  const result = await launchBrowser(undefined, { manifest: { engine } });
  const { browser, ...details } = result;
  try {
    if (browser) {
      const page = await browser.newPage();
      await page.setContent('<title>Verifier environment</title>');
      if (await page.title() !== 'Verifier environment') throw new Error('Browser page did not execute');
      details.version = browser.version();
      if (engine === '3d') {
        details.webgl2 = await page.evaluate(() => {
          const gl = document.createElement('canvas').getContext('webgl2');
          if (!gl) throw new Error('WebGL2 context unavailable');
          gl.clearColor(1, 0, 0, 1);
          gl.clear(gl.COLOR_BUFFER_BIT);
          const pixel = new Uint8Array(4);
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
          if (pixel.join(',') !== '255,0,0,255') throw new Error('WebGL2 pixel readback failed');
          return { rgba: [...pixel], renderer: gl.getParameter(gl.RENDERER) };
        });
      }
    }
    checks.push({ requestedEngine: engine, ...details });
  } catch (error) {
    checks.push({ requestedEngine: engine, ...details, status: 'unavailable', message: error.message });
  } finally {
    await browser?.close();
  }
}
const status = checks.every(({ status }) => status === 'supported') ? 'PASS' : 'ENVIRONMENT_ERROR';
console.log(JSON.stringify({ scope: 'verifier-environment', platform: process.platform, arch: process.arch, status, checks }, null, 2));
// Inventory is diagnostic. The actual worker blocks on the channel selected by browserSettings.
if (!process.argv.includes('--inventory') && status !== 'PASS') process.exitCode = 2;
