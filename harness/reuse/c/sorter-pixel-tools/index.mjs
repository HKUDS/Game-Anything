export function create(ctx){if(!ctx.canvas?.getContext)throw Error('Provide a 2D canvas');function freshCanvas(w=512,h=512){let c;if(ctx.canvas?.cloneNode)c=ctx.canvas.cloneNode(false);else if(typeof OffscreenCanvas==='function')c=new OffscreenCanvas(w,h);else throw Error('Provide an offscreen 2D canvas');c.width=w;c.height=h;return c;}const document={createElement:()=>freshCanvas()},INK='#182d34',PAPER='#f5edcf';const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const patterns = new Map();
function pat(ctx, level, fg, bg) {
    const key = `${level}|${fg}|${bg}`;
    if (patterns.has(key)) return patterns.get(key);
    const tile = document.createElement('canvas');
    tile.width = tile.height = 4;
    const tc = tile.getContext('2d');
    for (let i = 0; i < 16; i++) {
      const col = BAYER[i] < level ? fg : bg;
      if (!col) continue;
      tc.fillStyle = col;
      tc.fillRect(i % 4, i >> 2, 1, 1);
    }
    const p = ctx.createPattern(tile, 'repeat');
    patterns.set(key, p);
    return p;
  }
const fr = (c, x, y, w, h, col) => { if (w <= 0 || h <= 0) return; c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
const dr = (c, x, y, w, h, level, fg = PAPER, bg = INK) => { if (w <= 0 || h <= 0) return; c.fillStyle = pat(c, level, fg, bg); c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
function line(c, x0, y0, x1, y1, col) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    c.fillStyle = col;
    for (let guard = 0; guard < 4000; guard++) {
      c.fillRect(x0, y0, 1, 1);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }
function poly(c, pts, fill) {
    c.fillStyle = fill;
    c.beginPath();
    pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
    c.fill();
  }
function disc(c, cx, cy, r, col) {
    for (let y = -r; y <= r; y++) {
      const w = Math.round(Math.sqrt(r * r - y * y));
      fr(c, cx - w, cy + y, 2 * w + 1, 1, col);
    }
  }
function ring(c, cx, cy, r, col) {
    for (let a = 0; a < 64; a++) { const th = (a / 64) * Math.PI * 2; fr(c, cx + Math.cos(th) * r, cy + Math.sin(th) * r, 1, 1, col); }
  }
const FONT = {
    0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001111001111', 4: '101101111001001',
    5: '111100111001111', 6: '111100111101111', 7: '111001010010010', 8: '111101111101111', 9: '111101111001111',
    '+': '000010111010000', '-': '000000111000000', 'x': '000101010101000',
  };
function digits(c, text, x, y, col, scale = 1) {
    text = String(text);
    let cx = Math.round(x);
    for (const ch of text) {
      const glyph = FONT[ch];
      if (glyph) for (let i = 0; i < 15; i++) if (glyph[i] === '1') fr(c, cx + (i % 3) * scale, y + Math.floor(i / 3) * scale, scale, scale, col);
      cx += 4 * scale;
    }
  }
const g=ctx.canvas.getContext('2d');if(!g)throw Error('Canvas is not available for 2D drawing');return {rect:(...a)=>fr(g,...a),ditherRect:(...a)=>dr(g,...a),line:(...a)=>line(g,...a),polygon:(...a)=>poly(g,...a),disc:(...a)=>disc(g,...a),ring:(...a)=>ring(g,...a),digits:(...a)=>digits(g,...a),dispose(){patterns.clear();}};}