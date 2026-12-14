import { line, oval, paperGrain, rect, shape } from '../../_shared/draw.mjs';

const ink = '#373b34', paper = '#f4e7c5', ochre = '#bb8d58', rust = '#a94c38';
const slate = '#376367', teal = '#729a94', moss = '#617761', mist = '#a7af8f';
function wash(g, w, h, y, color, offset) {
  g.beginPath(); g.moveTo(0, y);
  for (let x = 0; x < w; x += 24) {
    const at = (u) => y + h * (.065 * Math.sin(u / w * 11 + offset) + .018 * Math.cos(u / w * 27));
    g.quadraticCurveTo(x + 12, at(x + 12), x + 24, at(x + 24));
  }
  g.lineTo(w, h); g.lineTo(0, h); g.fillStyle = color; g.fill();
}
function hatch(g, x, y, width, height, color, step = 7) {
  for (let i = 0; i < width; i += step) {
    line(g, [[x + i, y + height], [x + i + step * .8, y]], color, .85);
  }
}
function brush(g, points, color, width) {
  g.lineCap = 'round'; g.lineJoin = 'round';
  line(g, points, color, width);
}
export const painters = {
  valley({ ctx: g }, { bounds: { width: w, height: h } }) {
    const fade = g.createLinearGradient(0, 0, w * .65, h);
    fade.addColorStop(0, '#fff3d4'); fade.addColorStop(.53, paper); fade.addColorStop(1, '#d0ad7d');
    g.fillStyle = fade; g.fillRect(0, 0, w, h);
    oval(g, w * .77, h * .143, Math.min(w * .085, 57), Math.min(w * .085, 57), '#bf674232');
    wash(g, w, h, h * .245, '#797b6549', 2);
    wash(g, w, h, h * .292, '#666f5148', 2.22);
    wash(g, w, h, h * .49, '#86875d49', 3);
    wash(g, w, h, h * .925, '#536c50a0', 4.2);
    paperGrain(g, { width: w, height: h }, 918, Math.ceil(w * h / 170));
    for (let i = 0; i < 9; i++) {
      const x = w * (.09 + i * .104), y = h * (.67 + .24 * Math.sin(i * 8) ** 2);
      hatch(g, x, y, 24 + i % 3 * 10, 8, '#5c5f3d58');
    }
  },
  current({ ctx: g }, { at, size, marks }) {
    oval(g, at.x, at.y, size, size * .27, '#455e5b44');
    for (const { x, y, width } of marks) {
      g.beginPath(); g.moveTo(x - width / 2, y);
      g.quadraticCurveTo(x - width / 8, y + 8, x + width / 2, y + 1);
      g.strokeStyle = paper; g.lineWidth = 1.5; g.stroke();
      brush(g, [[x - 6, y + 8], [x + 7, y + 10]], '#283e453b', 1);
    }
  },
  waterway({ ctx: g }, { points, width }) {
    brush(g, points, '#515f59a0', width + 8);
    brush(g, points, teal, width);
    brush(g, points.map(([x, y]) => [x - width * .22, y]), '#a5b9a4', width * .35);
    brush(g, points.map(([x, y]) => [x + width * .38, y]), '#354c4d90', 2);
  },
  roadway({ ctx: g }, { points, width, state }) {
    const road = state === 'road';
    brush(g, points, road ? ink : '#957e59', width + 4);
    brush(g, points, road ? '#b7a687' : '#d7b783', width);
    if (road) {
      g.setLineDash([2, 8]);
      brush(g, points, paper, 1.7);
    }
  },
  dispatch({ ctx: g }, { points, variant }) {
    g.setLineDash([1, 7]);
    brush(g, points, variant === 'rig' ? rust : slate, 4);
  },
  tree({ ctx: g }, { at: { x, y }, size, variant }) {
    g.translate(x, y); g.scale(size, size);
    oval(g, 4, 1, 19, 4, '#424b3840');
    brush(g, [[0, 2], [1, -25]], ink, 2);
    if (variant === 'orchard') {
      oval(g, 0, -23, 19, 15, '#72856b99', moss, 1);
      for (const [u, v] of [[-10, -22], [2, -16], [8, -24], [-2, -32]]) oval(g, u, v, 2, 2, rust);
    } else {
      for (const [u, v] of [[13, -12], [9, -22], [5, -31]]) {
        shape(g, [[1, v - 13], [-u, v + 4], [u + 2, v + 1]], '#61776180', moss, 1);
      }
    }
  },
  station({ ctx: g }, { at: { x, y }, size, variant }) {
    g.translate(x, y); g.scale(size, size);
    oval(g, 2, 4, 59, 12, '#5b593746');
    shape(g, [[-44, -46], [39, -48], [35, 0], [-47, -1]], '#dfc498', ink, 2);
    hatch(g, 11, -34, 22, 29, '#805c4269', 5);
    shape(g, [[-51, -42], [-32, -70], [21, -75], [51, -48], [32, -40]], rust, ink, 2);
    brush(g, [[-31, -69], [-12, -44], [38, -48]], '#f2d692a0', 2);
    shape(g, [[-18, -29], [-1, -30], [1, 0], [-19, 0]], ink);
    if (variant === 'mill') {
      oval(g, -43, -15, 17, 17, paper, ink, 2);
      for (let i = 0; i < 8; i++) brush(g, [[-43, -15], [-43 + Math.cos(i * .785) * 17, -15 + Math.sin(i * .785) * 17]], rust, 1.7);
    } else brush(g, [[27, -60], [28, -84], [48, -77], [28, -73]], ink, 2);
  },
  crossing({ ctx: g }, { at: { x, y }, size: w, state }) {
    g.translate(x, y);
    shape(g, [[-w / 2, -24], [w / 2, -21], [w / 2, 23], [-w / 2, 27]],
      state === 'building' ? '#b58c62' : '#e5cea5', ink, 2.2);
    hatch(g, -w / 2 + 6, -19, w - 14, 38, '#67483762', 8);
    brush(g, [[-w / 2, 23], [w / 2, 22]], state === 'built' ? moss : rust, 5);
    if (state === 'built') {
      for (let i = -1; i <= 1; i++) oval(g, i * w * .23, 7, w * .10, 10, slate, ink, 1.3);
    } else brush(g, [[-w * .38, -3], [-w * .03, -1], [w * .36, -4]], paper, 3);
  },
  stockpile({ ctx: g }, { at: { x, y }, size, count, variant }) {
    g.translate(x, y); g.scale(size, size);
    oval(g, 0, 1, 42, 11, '#87694c4b');
    for (let i = 0; i < count; i++) {
      const u = (i % 4) * 20 - 34, v = -Math.floor(i / 4) * 10;
      oval(g, u, v - 8, 8.8, 11, variant === 'near' ? paper : ochre, ink, 1.5, (i % 3 - 1) * .2);
      brush(g, [[u - 4, v - 12], [u, v - 12], [u + 1, v - 17]], ochre, 1.1);
    }
  },
  vehicle({ ctx: g }, { at: { x, y }, size, variant, state }) {
    g.translate(x, y); g.scale(size, size);
    oval(g, 2, 5, 31, 7, '#393c3550');
    shape(g, [[-27, -7], [-24, -24], [-8, -28], [-3, -15], [25, -19], [28, -2], [-22, 1]],
      variant === 'rig' ? rust : variant === 'scout' ? moss : ochre, ink, 2);
    for (const u of [-16, 16]) oval(g, u, 1, 6, 5, paper, ink, 2);
    shape(g, [[-21, -22], [-9, -24], [-7, -15], [-22, -15]], paper, ink, 1);
    if (variant === 'hauler') brush(g, [[6, -11], [19, -24], [30, -13], [29, -5]], ink, 3);
    else oval(g, 12, -15, 11, 8, teal, ink, 2);
    if (state !== 'idle') brush(g, [[7, -28], [10, -32], [14, -28]], rust, 1.5);
  },
  worker({ ctx: g, time }, { at: { x, y }, size, variant, signal, state }) {
    g.translate(x, y); g.scale(size, size);
    const stride = state === 'walk' ? 2 * Math.sin(time * 8) : 0;
    oval(g, 1, 1, 8, 2, '#41423860');
    brush(g, [[-3 - stride, 0], [-1, -11], [4 + stride, 0]], ink, 2.7);
    shape(g, [[-2, -18], [3, -18], [8, -6], [-7, -6]], variant === 'scout-tech' ? moss : rust, ink, 1);
    oval(g, 0, -20, 4, 4.7, paper, ink, 1.3);
    brush(g, [[-7, -23], [1, -26], [6, -23]], ochre, 2.2);
    if (signal) brush(g, [[4, -14], [11, -16], [10, -23]], rust, 2.3);
  },
  portrait({ ctx: g }, { box: { width, height } }) { rect(g, 0, 0, width, height, paper); },
  crest({ ctx: g }, { at: { x, y }, size, state }) {
    if (state === 'flooded') {
      oval(g, x, y + 2, size * .54, 24, slate);
      for (let i = 0; i < 6; i++) {
        const u = x + (i - 3) * size * .148;
        brush(g, [[u, y - 2], [u + 5, y + 5], [u + 15, y + 5]], paper, 1.4);
      }
    }
    brush(g, [[x - size / 2, y + 29], [x, y + 27], [x + size / 2, y + 30]], state === 'dry' ? moss : rust, 3);
  },
  'order-response'({ ctx: g }, { at: { x, y }, state, easedPhase }) {
    const r = 15 + 26 * easedPhase, color = state === 'flooded' ? rust : slate;
    oval(g, x, y, r, r * .49, null, color, 2.2, -.12);
    oval(g, x + 4, y - 3, r * .82, r * .41, null, color, .8, -.16);
  },
  'crest-report'({ ctx: g }, { box: { width, height }, rows, font }) {
    const w = width / rows.length;
    rows.forEach((row, index) => {
      const x = index * w;
      rect(g, x + 2, 2, w - 4, height - 4, paper);
      hatch(g, x + 5, 4, w - 14, height - 8, '#87694c58', 9);
      for (const { lane, spill } of row) {
        const u = x + w * (.28 + .44 * lane), y = height * .44;
        brush(g, [[u + 4, 7], [u - 3, y], [u + 1, height - 20]], teal, 7);
        oval(g, u, y, 9, 9, spill ? rust : moss, ink);
        brush(g, spill ? [[u - 4, y - 4], [u + 4, y + 4], [u, y], [u + 4, y - 4], [u - 4, y + 4]]
          : [[u - 4, y], [u - 1, y + 3], [u + 5, y - 4]], paper, 1.6);
      }
      g.fillStyle = ink; g.font = '700 13px ' + font; g.textAlign = 'center';
      g.fillText(index + 1, x + w / 2, height - 9);
    });
  },
};
