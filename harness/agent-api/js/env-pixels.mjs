import vm from 'node:vm';

const VERSION = 1;
const WIDTH = 160;
const HEIGHT = 120;
const FORMAT = 'rgb8';
const MAX_RECTS = 4096;
const within = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;

// The scene receives a single seat's projected observation as a JSON primitive.
// A fresh realm prevents it from reading rules, page globals or a previous seat's input.
export function createPixelRenderer(source, timeout) {
  const script = new vm.Script(`"use strict";
    const parse = JSON.parse, stringify = JSON.stringify;
    const render = (() => {
      globalThis.Date = undefined;
      Math.random = undefined;
      ${source}
      return renderPixels;
    })();
    stringify(render(parse(__gaPixelInput)));
  `, { filename: 'game/ga-pixels.js' });

  return function renderPixels({ seat, observation, decisionIndex, tick }) {
    const stamp = { version: VERSION, width: WIDTH, height: HEIGHT, seat, decisionIndex,
      ...(tick !== undefined && { tick }) };
    let wire;
    try {
      wire = script.runInNewContext({ __gaPixelInput: JSON.stringify({ ...stamp, observation }) }, {
        timeout, contextCodeGeneration: { strings: false, wasm: false }, microtaskMode: 'afterEvaluate',
      });
    } catch {
      throw new Error('Pixel renderer could not complete inside the sandbox');
    }
    if (typeof wire !== 'string' || wire.length > MAX_RECTS * 40) throw new Error('Invalid pixel scene');
    const scene = JSON.parse(wire);
    if (scene?.version !== VERSION || scene.width !== WIDTH || scene.height !== HEIGHT) {
      throw new Error('Pixel renderer returned the wrong version or viewport');
    }
    if (scene.seat !== seat || scene.decisionIndex !== decisionIndex || scene.tick !== tick) {
      throw new Error('Pixel renderer returned the wrong seat, decision index or tick');
    }
    if (!Array.isArray(scene.rects) || scene.rects.length > MAX_RECTS) throw new Error('Invalid pixel rectangles');

    const pixels = Buffer.alloc(WIDTH * HEIGHT * 3);
    for (const rect of scene.rects) {
      if (!Array.isArray(rect) || rect.length !== 7) throw new Error('Invalid pixel rectangle');
      const [x, y, width, height, red, green, blue] = rect;
      if (!within(x, 0, WIDTH - 1) || !within(y, 0, HEIGHT - 1)
          || !within(width, 1, WIDTH - x) || !within(height, 1, HEIGHT - y)
          || ![red, green, blue].every((byte) => within(byte, 0, 255))) {
        throw new Error('Pixel rectangle exceeds the viewport or RGB range');
      }
      const color = Buffer.from([red, green, blue]);
      for (let row = y; row < y + height; row++) {
        const start = (row * WIDTH + x) * 3;
        pixels.fill(color, start, start + width * 3);
      }
    }
    return { ...stamp, format: FORMAT, data: pixels.toString('base64') };
  };
}
