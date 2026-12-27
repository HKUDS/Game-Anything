export function create(ctx){const canvas=ctx.canvas,g=canvas.getContext('2d');let W=canvas.width,H=canvas.height,L;const shown={forage:80},reduced=matchMedia('(prefers-reduced-motion: reduce)');const hash = (n) => { let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16; return (x >>> 0) / 4294967296; };
const lerp = (a, b, k) => a + (b - a) * k;
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
function layout(W, H) {
    const wide = W / H >= 1.05;
    const u = wide ? Math.min(H / 800, W / 1280) : Math.min(W / 430, H / 900);
    if (wide) {
      return { wide, u, W, H, horizon: H * 0.5,
        herd: { x: W * 0.5, y: H * 0.69, rx: W * 0.17, ry: H * 0.06 },
        pack: { x: W * 0.83, y: H * 0.585, rx: W * 0.075, ry: H * 0.03 },
        barn: { x: W * 0.115, y: H * 0.62 }, crate: { x: W * 0.925, y: H * 0.86 }, saplings: { x: W * 0.6, y: H * 0.93 },
        // On a short landscape screen (a phone on its side) the end-season dock fills the bottom-right corner,
        // so Boone stands further in, between the warden and the dock.
        warden: { x: W * 0.34, y: H * 0.975 }, mira: { x: W * 0.07, y: H * 0.985 }, boone: { x: W * (H < 500 ? 0.56 : 0.705), y: H * 0.99 },
        chart: { x: W * 0.5, y: H * 0.255, w: Math.min(W * 0.36, 560 * u), h: H * 0.13 } };
    }
    return { wide, u, W, H, horizon: H * 0.36,
      herd: { x: W * 0.5, y: H * 0.585, rx: W * 0.33, ry: H * 0.045 },
      pack: { x: W * 0.74, y: H * 0.44, rx: W * 0.15, ry: H * 0.02 },
      barn: { x: W * 0.2, y: H * 0.44 }, crate: { x: W * 0.83, y: H * 0.77 }, saplings: { x: W * 0.17, y: H * 0.77 },
      warden: { x: W * 0.5, y: H * 0.84 }, mira: { x: W * 0.13, y: H * 0.9 }, boone: { x: W * 0.87, y: H * 0.9 },
      chart: { x: W * 0.5, y: H * 0.235, w: W * 0.88, h: H * 0.085 } };
  }
const depth = (y) => clamp(0.55 + 0.75 * (y - L.horizon) / (H - L.horizon), 0.45, 1.3);
function grass(v, now) {
      const cap = Math.max(1, v.meadowCap);
      const lush = clamp(shown.forage / cap, 0, 1);
      const rows = L.wide ? 7 : 6, per = L.wide ? 15 : 8;
      const sway = reduced.matches ? 0 : now / 900;
      for (let r = 0; r < rows; r++) {
        const y = lerp(L.horizon + 60 * L.u, H * 0.99, (r + 0.5) / rows);
        const d = depth(y);
        for (let i = 0; i < per; i++) {
          const n = r * 97 + i;
          if (hash(n) > 0.35 + lush * 0.65) continue;
          const x = ((i + hash(n + 5)) / per) * W;
          const h = (10 + 26 * lush * (0.6 + hash(n + 9))) * L.u * d;
          const lean = Math.sin(sway + n * 0.7) * 0.18;
          g.fillStyle = v.snow && v.autumn ? '#c9cdb9' : (lush > 0.45 ? (n % 3 ? '#6f8f5a' : '#88a56c') : (n % 2 ? '#a99a5c' : '#b89f63'));
          g.beginPath();
          for (const [dx, hh] of [[-6, 0.8], [0, 1], [6, 0.7]]) {
            const bx = x + dx * L.u * d;
            g.moveTo(bx - 3 * L.u * d, y); g.quadraticCurveTo(bx + lean * h, y - h * hh * 0.6, bx + lean * h * 1.6, y - h * hh); g.lineTo(bx + 3 * L.u * d, y);
          }
          g.fill();
        }
      }
    }
function clouds(now) {
      const drift = reduced.matches ? 0 : now / 60000;
      for (let i = 0; i < 3; i++) {
        const x = (((hash(i + 40) + drift * (0.4 + i * 0.15)) % 1.2) - 0.1) * W;
        const y = (0.12 + 0.07 * i) * H * (L.wide ? 1 : 0.8);
        const s = (60 + 30 * hash(i + 50)) * L.u;
        g.save(); g.translate(x, y); g.shadowColor = 'rgba(120, 80, 50, .22)'; g.shadowBlur = 8; g.shadowOffsetY = 4;
        g.fillStyle = '#f7ecd7';
        g.beginPath();
        g.ellipse(0, 0, s, s * 0.32, 0, 0, Math.PI * 2); g.ellipse(-s * 0.45, s * 0.05, s * 0.5, s * 0.26, 0, 0, Math.PI * 2);
        g.ellipse(s * 0.35, -s * 0.12, s * 0.45, s * 0.3, 0, 0, Math.PI * 2);
        g.fill(); g.restore();
      }
    }
function snowfall(v, now) {
      if (!(v.autumn && v.snow)) return;
      const n = 30 + v.snow * 25;
      g.fillStyle = 'rgba(255, 252, 244, .9)';
      for (let i = 0; i < n; i++) {
        const sp = 0.03 + 0.04 * hash(i + 900);
        const ty = reduced.matches ? 0 : now / 1000;
        const x = ((hash(i + 700) * W + Math.sin(ty + i) * 20 * L.u) % W + W) % W;
        const y = ((hash(i + 800) + ty * sp) % 1) * H;
        g.beginPath(); g.arc(x, y, (1.5 + 2.5 * hash(i + 1000)) * L.u, 0, Math.PI * 2); g.fill();
      }
    }
function resize(){W=canvas.width;H=canvas.height;L=layout(W,H)}resize();return {resize,draw(state,now){shown.forage=state.forage;const v={meadowCap:state.capacity,autumn:state.autumn,snow:state.snow};clouds(now);grass(v,now);snowfall(v,now)},dispose(){}};}