import { line, oval, paperGrain, rect, shape } from '../../_shared/draw.mjs';

const ink = '#354039', pine = '#526555', moss = '#899480', sand = '#ddc9a0';
const sheet = '#f0dfb9', white = '#fff2d4', vermilion = '#a54d3c';
const lifted = (state) => state === 'ready' || state === 'hit' || state === 'won';
const tint = (state) => lifted(state) ? vermilion : pine;
const sheetEdge = (c, { x, y, width: w, height: h }, fill = sheet) =>
  shape(c, [[x,y+1],[x+w-2,y],[x+w,y+h-2],[x+1,y+h]], fill, ink, 1.6);

export const painters = {
  'timing-landscape': ({ ctx: c }, { bounds: b, variant }) => {
    const { width: w, height: h } = b;
    rect(c, 0, 0, w, h, sand);
    oval(c, w * .80, h * .27, h * .102, h * .102, '#e8c49c', vermilion, 1.1);
    for (let row = 0; row < 4; row++) {
      const horizon = Array.from({ length: 45 }, (_, i) => {
        const x = w * i / 44;
        return [x, h * (.38 + row * .108) + Math.cos(i * .17 + row) * (18 + row * 11) + Math.sin(i * .41) * 6];
      });
      shape(c, [...horizon, [w,h],[0,h]], ['#bfba93','#b2af8d','#9b9c7b','#7d8b72'][row], pine, .9);
      for (let i = 0; i < horizon.length; i += 2) {
        const [x, y] = horizon[i], scale = 6 + row * 3;
        if (variant === 'lantern') {
          line(c, [[x-3,y+scale],[x,y-scale]], ink, 1.2);
          oval(c, x, y - scale * .73, scale * .49, scale, moss, pine, .85, .31);
        } else line(c, [[x,y+scale],[x+scale,y+1],[x+scale*2,y+1]], pine, 2);
      }
    }
    paperGrain(c, b, 93, Math.round(w * h / 32));
  },
  'timing-station': ({ ctx: c }, { box: b, pivot, variant }) => {
    sheetEdge(c, { ...b, x: b.x + 8, y: b.y + 10 }, '#747e65');
    sheetEdge(c, b);
    const { x, y, width: w, height: h } = b;
    sheetEdge(c, { x: x + 13, y: y + 18, width: w - 26, height: h - 37 }, '#e3d1a9');
    for (let i = 16; i < w - 14; i += 6) {
      line(c, [[x+i-4,y+11],[x+i,y+4]], pine, .8);
      line(c, [[x+i-4,y+h-4],[x+i,y+h-10]], pine, .8);
    }
    paperGrain(c, b, 41, Math.round(w * h / 32));
    if (variant !== 'relay') oval(c, pivot.x, pivot.y, 15, 12, sand, ink, 2);
  },
  'timing-foreground': ({ ctx: c }, { bounds: { width: w, height: h }, state }) => {
    shape(c, [[0,h*.806],[w*.21,h*.9],[w*.62,h*.866],[w,h*.794],[w,h],[0,h]], pine, ink, 2);
    for (let i = 0; i < 32; i++) {
      const x = w * i / 31, y = h * (.915 + Math.sin(i * .61) * .014);
      line(c, [[x-11,y+20],[x+6,y-5]], state === 'won' ? sheet : moss, 1.2);
    }
  },
  'timing-instrument': ({ ctx: c }, { at: { x, y }, size: s, variant, state }) => {
    if (variant === 'lantern') {
      const points = [[-.27,-.43],[.28,-.43],[.48,-.24],[.39,.32],[.23,.45],[-.24,.43],[-.43,.25],[-.47,-.18]];
      shape(c, points.map(([u,v]) => [x + u*s, y + v*s]), lifted(state) ? white : sand, ink, 2.8);
      for (const f of [-.26,-.13,.13,.26]) line(c, [[x+s*f,y-s*.32],[x+s*f*1.13,y],[x+s*f*.78,y+s*.34]], pine, 1.2);
      line(c, [[x-s*.37,y-s*.32],[x+s*.38,y-s*.32]], ink, 4);
      line(c, [[x-s*.34,y+s*.34],[x+s*.36,y+s*.34]], ink, 3);
      shape(c, [[x,y-s*.24],[x+s*.091,y+s*.05],[x,y+s*.24],[x-s*.09,y+s*.05]], tint(state), ink, 1.2);
    } else {
      oval(c, x, y, s*.46, s*.43, pine, ink, 2, -.12);
      oval(c, x, y, s*.35, s*.33, lifted(state) ? white : sand, ink, 1.8);
      oval(c, x, y, s*.14, s*.17, tint(state), ink, 1.3, .24);
    }
  },
  'timing-operator': ({ ctx: c }, { at: { x,y }, size: s, pose }) => {
    const lean = pose === 'fail' ? -.08 : .045;
    const pt = (u,v) => [x + s*u, y + s*v];
    const path = (a) => a.map(([u,v]) => pt(u,v));
    line(c, path([[-.14,0],[-.1,-.34],[.1,-.4],[.12,-.03]]), ink, s*.065);
    shape(c, path([[-.18,-.37],[-.12,-.7],[.11,-.73],[.21,-.33]]), pine, ink, 1.7);
    line(c, path([[.05,-.64],[.21,-.53],[pose === 'idle' ? .23 : .37, pose === 'celebrate' ? -.84 : -.54]]), ink, s*.047);
    oval(c, x+s*lean, y-s*.77, s*.112,s*.145, sand, ink, 1.5,.24);
    shape(c, path([[-.187,-.85],[-.095,-.97],[.151,-.94],[.21,-.82]]), vermilion, ink, 1.6);
    line(c, path([[-.2,-.83],[.24,-.81]]), ink, s*.039);
  },
  'timing-receipt': ({ ctx: c }, { at: { x,y }, size: s, state }) => {
    oval(c, x,y,s*.37,s*.52,lifted(state) ? vermilion : sheet,ink,1.15,-.14);
    if (state === 'miss') line(c, [[x-s*.2,y+s*.23],[x+s*.22,y-s*.23]], ink, 1.2);
  },
  'timing-link': ({ ctx: c }, { points, state, width }) => {
    line(c, points, ['ready','band'].includes(state) ? vermilion : ink, width * .74);
    if (state === 'suspension') line(c, points.map(([x,y]) => [x+3,y]), pine, 1);
  },
  'timing-meter': ({ ctx: c }, { box: b, target, samples, ticks, value, state }) => {
    sheetEdge(c, b, white);
    rect(c, target.x,target.y,target.width,target.height, lifted(state) ? '#cc8067' : '#dfb093');
    if (samples) line(c, samples, ink, 2.5);
    else {
      for (const x of ticks) line(c, [[x,b.y+b.height-4],[x+1,b.y+b.height-9]], pine, 1);
      shape(c, [[value-6,b.y+2],[value+5,b.y+3],[value,b.y+b.height-7]], ink);
    }
  },
  'timing-marker': ({ ctx: c }, { at: { x,y } }) => shape(c, [[x-6,y+5],[x+6,y+5],[x,y-7]], vermilion, ink, 1),
  'timing-tray': ({ ctx: c }, { box }) => sheetEdge(c, box),
  'timing-payoff': ({ ctx: c }, { at: { x,y }, state, size, easedPhase }) => {
    const r = size * (.56 + easedPhase * .17);
    for (const side of [-1,1]) {
      line(c, [[x+side*r,y-12],[x+side*(r+8),y-3],[x+side*r,y+14]], tint(state), 3);
      line(c, [[x+side*(r+9),y-16],[x+side*(r+16),y-10]], ink, 1.5);
    }
  },
};
