export function create(ctx){const g=ctx.canvas.getContext('2d'),REDUCED=matchMedia('(prefers-reduced-motion: reduce)').matches,P={"sky":"#101c44","surface":"#1a2858","ink":"#f2f6ff","accent":"#3ff0ff","on-accent":"#0b1433","danger":"#ff5a3c","success":"#ffb84d","mid":"#ff4fa3","night":"#0b1433","ground":"#24346e"};const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)),A=(name,a)=>{const [r,g,b]=rgb(P[name]);return 'rgba('+r+','+g+','+b+','+a+')'};const css = getComputedStyle(document.documentElement);
const role = (name) => css.getPropertyValue(`--ga-${name}`).trim();
const wave = (now, period, phase = 0) => (REDUCED ? 0 : Math.sin(now / period + phase));
function catenary(x1, y1, x2, y2, sag) {
    g.moveTo(x1, y1);
    g.quadraticCurveTo((x1 + x2) / 2, Math.max(y1, y2) + sag, x2, y2);
  }
function lineState(line) {
    const over = line.amps > line.fuse + 1e-9;
    const load = Math.min(1.4, line.amps / line.fuse);
    return { over, load, live: line.open && !line.blown };
  }
function bunting(line, row, poles, now) {
    const st = lineState(line);
    const y0 = row.wire + 58, sag = 18;
    const colours = ['success', 'mid', 'accent'];
    g.save(); g.globalCompositeOperation = st.live ? 'lighter' : 'source-over';
    g.strokeStyle = A('ground', 0.9); g.lineWidth = 1.5;
    g.beginPath();
    for (let i = 0; i < poles.length - 1; i++) catenary(poles[i] + 5, y0, poles[i + 1] - 5, y0, sag);
    g.stroke();
    let n = 0;
    for (let i = 0; i < poles.length - 1; i++) {
      const x1 = poles[i] + 5, x2 = poles[i + 1] - 5;
      for (let x = x1 + 18; x < x2 - 10; x += 30, n++) {
        const u = (x - x1) / (x2 - x1);
        const y = y0 + sag * 2 * u * (1 - u) + 6;
        const role = colours[n % 3];
        const on = st.live && !(st.over && wave(now, 60, n) > 0.3);
        if (on) {
          const k = 0.75 + 0.25 * wave(now, 400, n * 0.7);
          g.fillStyle = A(role, 0.22 * k); g.beginPath(); g.arc(x, y, 11, 0, Math.PI * 2); g.fill();
          g.fillStyle = A(role, 0.95 * k);
        } else g.fillStyle = A('ground', 1);
        g.beginPath(); g.ellipse(x, y, 4.5, 6, 0, 0, Math.PI * 2); g.fill();
      }
    }
    g.restore();
  }
return {draw:bunting,dispose(){}};}