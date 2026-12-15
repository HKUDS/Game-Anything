import { line, oval, paperGrain, rect, rng, shape } from '../../_shared/draw.mjs';

const ink = '#333c34', paper = '#f5e9c8', sage = '#526a56', rust = '#963f30', wash = '#b68754';
const tau = 2 * Math.PI;

function crook(g, x, y, r, angle, color) {
  g.beginPath();
  g.arc(x, y, r, angle, angle + 1.15);
  g.lineWidth = 2;
  g.strokeStyle = color;
  g.stroke();
}

export const painters = {
  'orbit-landscape'({ ctx: g }, { map: { w, h }, variant }) {
    rect(g, 0, 0, w, h, '#e9d9b3');
    const random = rng(710);
    for (let i = 0; i < 13; i++) {
      const edge = i < 6 ? 0 : h;
      const points = Array.from({ length: 45 }, (_, j) => {
        const x = w * j / 44;
        const slope = (i < 6 ? .07 + i * .033 : .74 + (i - 6) * .044) * h;
        return [x, slope + (.079 * Math.sin(j / 6 + i / 8) + .025 * Math.cos(j / 3 + i / 3)) * h + random() * 3];
      });
      shape(g, [[0, edge], ...points, [w, edge]], i < 6 ? '#6f866417' : '#9660341b');
      line(g, points, variant === 'greenhouse' ? '#64775450' : '#76543350', .7);
    }
    paperGrain(g, { width: w, height: h }, 119, Math.ceil(w * h / 45));
    for (const x of [17, w - 17]) {
      line(g, [[x, 24], [x, h - 22]], '#745d4444', 1);
      for (let y = 28; y < h - 28; y += 15) line(g, [[x - 3, y], [x + 3, y]], '#745d4459', 1);
    }
  },
  'orbit-field'({ ctx: g }, { at: { x, y }, radius: r, body }) {
    oval(g, x, y, r, r, '#a6563028', rust, 1.4);
    g.save();
    g.clip();
    for (let offset = -2 * r; offset < 2 * r; offset += 7) {
      line(g, [[x + offset - r * .55, y + r], [x + offset + r * .55, y - r]], '#93482e59', 1.05);
    }
    g.restore();
    const rock = [[-.97, .05], [-.64, -.52], [-.21, -.78], [.41, -.72], [.85, -.27],
      [.95, .34], [.59, .59], [-.38, .74], [-.82, .51]].map(([a, b]) => [x + a * body, y + b * body]);
    oval(g, x + 5, y + body * .6, body, body * .32, '#544a3655');
    shape(g, rock, '#8a8c63', ink, 1.7);
    g.clip();
    for (let i = -body; i < body; i += 4) {
      line(g, [[x - body, y + i], [x - body * .37, y + i - 4], [x + body * .08, y + i + 1], [x + body, y + i - 13]],
        i > 1 ? '#4f543bac' : '#e7d3a776', i > 0 ? 1.5 : 1);
    }
  },
  'orbit-track'({ ctx: g }, { state, at, radius, points, clock, unsafe }) {
    const [color, width, dash] = {
      guide: ['#555c4377', .9, [1, 5]], flight: [unsafe ? rust : ink, 2.5, []],
      preview: [rust, 1.9, [4, 5]], receiver: [sage, 2, [12, 5, 2, 5]], dock: [sage, 2, [2, 3]],
    }[state];
    g.lineCap = 'round';
    g.setLineDash(dash);
    if (state === 'receiver') g.lineDashOffset = -clock / 115;
    if (points) line(g, points, color, width);
    else oval(g, at.x, at.y, radius, radius, null, color, width);
  },
  'orbit-station'({ ctx: g }, { at: { x, y }, state, radius, rhythm, content }) {
    if (state === 'remote') {
      oval(g, x, y, 4.5, 4.5, paper, ink, 1.3);
      return;
    }
    const stroke = state === 'ready' ? rust : sage;
    for (let i = 0; i < 4; i++) crook(g, x, y, radius + 1, .17 + i * tau / 4, stroke);
    const fill = content.visual.symbol === 'greenhouse' ? '#a0ae79' : '#d3a46f';
    shape(g, [[x, y - 10], [x + 9, y], [x + 6, y + 8], [x - 8, y + 8], [x - 10, y - 1]], paper, ink, 1.5);
    oval(g, x, y, 4.5, 5, fill, ink, 1.15);
    line(g, [[x - 1, y - 7], [x - 1, y - 2 - rhythm * 4]], ink);
  },
  'orbit-skiff'({ ctx: g }, { at: { x, y }, heading, size, state, glow, content }) {
    g.translate(x, y);
    g.rotate(heading);
    g.scale(size, size);
    g.globalAlpha = state === 'fail' ? .58 : 1;
    g.beginPath();
    g.moveTo(18, 0);
    g.bezierCurveTo(6, -14, -3, -13, -17, -10);
    g.quadraticCurveTo(-9, 0, -17, 10);
    g.bezierCurveTo(-3, 13, 6, 14, 18, 0);
    g.fillStyle = paper;
    g.strokeStyle = ink;
    g.lineWidth = 1.8;
    g.fill();
    g.stroke();
    g.clip();
    for (let i = -18; i < 13; i += 2.8) line(g, [[i, 5], [i - 5, 12]], '#725135ac', .8);
    line(g, [[-13, 0], [-7, -2], [11, 0]], '#7d5736', 1);
    oval(g, 1, -2, 5, 3.6, content.visual.symbol === 'seed' ? '#a2a96d' : glow > .6 ? '#e9b570' : '#c58d55', ink, 1.1);
  },
  'orbit-heat'({ ctx: g }, { at: { x, y }, radius, clock }) {
    const drift = Math.sin(clock / 650) * .12;
    for (let i = 0; i < 5; i++) crook(g, x, y, radius - 3 - i * 1.1, i * 1.65 + drift, '#a9573547');
  },
  'orbit-move'({ ctx: g }, { state, at, heading, direction, length, points, phase }) {
    if (state === 'thrust') {
      g.translate(at.x, at.y);
      g.rotate(heading);
      for (const dy of [-4, 0, 4]) {
        line(g, [[direction * 13, dy], [direction * (15 + length * .65), dy * .6], [direction * (17 + length), dy * .22]], rust, dy ? 1 : 1.8);
      }
    } else if (state === 'wake') {
      g.setLineDash([2, 4]);
      line(g, points, '#4c735481', 2);
    } else {
      const r = 17 + phase * 28;
      crook(g, at.x, at.y, r, .6, rust);
      crook(g, at.x, at.y, r, 3.74, rust);
    }
  },
  presentation({ ctx: g }, { at, easedPhase, reducedMotion, state }) {
    const r = reducedMotion ? 24 : 16 + 20 * easedPhase;
    g.setLineDash([1.5, 2.5]);
    oval(g, at.x, at.y, r, r, null, state === 'lost' ? rust : sage, 3);
  },
  'orbit-prediction'({ ctx: g }, { at: { x, y } }) {
    oval(g, x, y, 6, 6, paper, rust, 1.4);
    line(g, [[x - 8, y], [x + 8, y]], rust);
    line(g, [[x, y - 8], [x, y + 8]], rust);
  },
  'orbit-tag'({ ctx: g }, { box: { left: x, top: y, right, bottom } }) {
    shape(g, [[x, y + 1], [right - 3, y], [right, bottom - 2], [x + 2, bottom]], paper, wash, 1);
    return ink;
  },
  mast() {}, control() {}, panel() {}, plate() {}, label() {},
};
