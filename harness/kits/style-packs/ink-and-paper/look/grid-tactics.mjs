import { line, oval, paperGrain, rect, shape } from '../../_shared/draw.mjs';

const ink = '#343b34', graphite = '#65736a', paper = '#f5e6c5', pale = '#f8edcf';
const bark = '#b5a07d', wash = '#a7aa8b', mist = '#cbc3a3', vermilion = '#9e3b2b', pine = '#41604b';
const bevel = (g, x, y, w, h, fill, lip) => {
  shape(g, [[x,y],[x+w-8,y],[x+w,y+8],[x+w,y+h],[x+7,y+h],[x,y+h-7]], fill, ink, 1.4);
  shape(g, [[x,y],[x+w-8,y],[x+w,y+8],[x+8,y+8]], lip, ink, 1);
};
const hatch = (g, x, y, width, height, color = graphite) => {
  for (let i = 5; i < width - 8; i += 5) line(g, [[x+i,y+height],[x+i+6,y]], color, .8);
};
const focus = (g, x, y, r, color) => oval(g, x, y, r, r, null, color, 2);

export const painters = {
  'site-distance'({ ctx: g }, { bounds: { width: w, height: h }, variant }) {
    rect(g, 0, 0, w, h, paper);
    const ridge = [[0,h*.64],[w*.14,h*.48],[w*.31,h*.51],[w*.44,h*.68],[w*.66,h*.50],[w*.83,h*.41],[w,h*.43]];
    shape(g, [...ridge,[w,h],[0,h]], '#dbca9d');
    const bank = [[0,h*.77],[w*.14,h*.72],[w*.28,h*.74],[w*.39,h*.83],[w*.6,h*.8],[w*.82,h*.68],[w,h*.67]];
    shape(g, [...bank,[w,h],[0,h]], mist);
    for (let i = 0; i < 7; ++i) {
      line(g, ridge.map(([x,y]) => [x,y+i*12]), i % 3 === 0 ? '#817f64' : '#a59d79', i % 3 === 0 ? 1.6 : .8);
      line(g, bank.map(([x,y]) => [x,y+i*13]), '#898e72', .75);
    }
    if (variant !== 'quarry') for (let x = 22; x < w; x += 45) {
      line(g, [[x,h*.91],[x,h*.77],[x+21,h*.73],[x+41,h*.77],[x+41,h*.91]], '#8a8d73', 1);
    }
    paperGrain(g, { width: w, height: h }, 110, Math.floor(w*h/220));
  },
  'site-air'({ ctx: g, time }, { bounds: { width: w, height: h }, area }) {
    for (let i = 0; i < 7; i++) {
      const x = (i*127 + time*13) % w, y = h * (.36 + i%3*.04);
      if (x < area.x - 12 || x > area.x + area.width + 12) line(g, [[x,y],[x+8,y-3],[x+15,y]], '#7d8063', 1.1);
    }
  },
  'site-board'({ ctx: g }, { box: { x, y, width: w, height: h } }) {
    rect(g, x+6, y+9, w, h, '#383c3659');
    bevel(g, x, y, w, h, '#ab9270', pale);
    for (let i = 12; i < w - 8; i += 23) line(g, [[x+i,y+1],[x+i,y+5]], ink);
  },
  'site-notebook'({ ctx: g }, { box: { x, y, width: w, height: h } }) {
    rect(g, x+4, y+6, w, h, '#383c3655');
    bevel(g, x, y, w, h, paper, pale);
    for (let i = 15; i < h - 5; i += 17) line(g, [[x+6,y+i],[x+w-6,y+i]], '#986e592c');
    for (let i = 15; i < w - 8; i += 29) oval(g, x+i, y, 3, 5, ink);
  },
  'site-tile'({ ctx: g }, { footprint: { x, y, width: s }, state, seed }) {
    rect(g, x+.45, y+.45, s-.9, s-.9, seed%3 ? pale : '#eddfbb');
    g.translate(x, y); g.scale(s/80, s/80);
    if (state === 'floor') {
      line(g, [[9+seed%11,58],[19+seed%11,57],[22+seed%11,59]], '#ac9874', .9);
    } else if (state === 'pad') {
      oval(g, 40, 42, 27, 23, '#d2ceb0', pine, 1.5);
      oval(g, 40, 42, 20, 16, null, pine, 1);
      line(g, [[40,31],[40,53]], pine, 1.5); line(g, [[29,42],[51,42]], pine, 1.5);
    } else {
      const high = state === 'high', top = high ? 10 : 25;
      bevel(g, 9, top, 62, 64-top, high ? graphite : bark, high ? wash : mist);
      hatch(g, 13, top+12, 55, 52-top, high ? '#303a33' : '#7c7159');
      line(g, [[10,65],[67,65]], ink, 2);
    }
  },
  'site-track'({ ctx: g }, { points, width }) {
    line(g, points, graphite, 5*width); line(g, points, paper, 2*width);
  },
  'site-bearing'({ ctx: g, time }, { points: [[x,y],[u,v]], width, state }) {
    const color = state === 'clear' ? pine : vermilion;
    if (state !== 'clear') g.setLineDash([7, 3, 2, 3]);
    line(g, [[x,y],[u,v]], color, width);
    g.setLineDash([]);
    if (state === 'blocked') {
      line(g, [[u-5,v-5],[u+5,v+5]], color, 2); line(g, [[u-5,v+5],[u+5,v-5]], color, 2);
    } else if (state === 'clear') {
      const t = time*.7%1;
      oval(g, x+(u-x)*t, y+(v-y)*t, 3, 3, paper, color, 1.3);
    }
  },
  'site-landing'({ ctx: g, time }, { at: [x,y], size, state }) {
    const color = state === 'blocked' ? vermilion : pine;
    const radius = (state === 'guided' ? 24 + 2*Math.sin(time*4) : 18)*size;
    g.setLineDash(state === 'blocked' ? [3, 3] : []);
    focus(g, x, y, radius, color); g.setLineDash([]);
    line(g, [[x-5*size,y],[x+5*size,y]], color, 2); line(g, [[x,y-5*size],[x,y+5*size]], color, 2);
  },
  'site-sweep'({ ctx: g }, { box: { x, y, width: w } }) {
    g.strokeStyle = vermilion; g.setLineDash([5, 3]); g.lineWidth = 1.7; g.strokeRect(x,y,w,w);
    g.setLineDash([]); hatch(g, x+4, y+w*.28, w-8, w*.44, vermilion);
  },
  'site-rover'({ ctx: g }, { at: [x,y], size, variant, active, state, phase, spent }) {
    g.translate(x, y - (state === 'celebrate' ? 4*Math.sin(phase*Math.PI) : 0)); g.scale(size,size);
    g.rotate(state === 'fail' ? -.10 : variant ? .11 : -.08);
    oval(g, 2, 15, 23, 10, '#3d413850');
    for (const side of [-15, 15]) {
      oval(g, side, 0, 7, 20, graphite, ink, 2);
      for (const n of [-10, 0, 10]) line(g, [[side-5,n],[side+5,n-2]], paper, 1.1);
    }
    oval(g, 0, -1, 15, 19, variant ? wash : '#d49e70', ink, 2);
    oval(g, 0, -8, 9, 6, pine, ink, 1.4);
    line(g, [[0,-15],[7,-25],[13,-25]], ink, 1.8);
    g.font = 'bold 14px Georgia'; g.textAlign = 'center'; g.fillStyle = ink; g.fillText(variant ? 'B' : 'A',0,11);
    if (active) { focus(g, 0, 0, 28, pine); }
    if (spent !== null) oval(g, 22, 15, 4, 4, spent ? pale : pine, ink, 1.2);
  },
  'site-marker'({ ctx: g, time }, { at: [x,y], size, state, content }) {
    g.translate(x,y); g.scale(size,size);
    oval(g, 0, 8, 23, 16, '#cfa17f', ink, 1.4);
    if (content.visual.symbol === 'fiducial') {
      rect(g, -12, -19, 24, 32, vermilion); oval(g, 0, -6, 8, 8, pale, ink, 1.5);
    } else {
      shape(g, [[0,-25],[15,-2],[3,15],[-16,1]], pale, ink, 1.6);
      shape(g, [[0,-25],[15,-2],[3,15],[1,0]], vermilion, ink, 1);
    }
    if (state === 'active') focus(g,0,0,26+Math.sin(time*5)*2,vermilion);
  },
  'site-screen'({ ctx: g }, { at: [x,y], size }) {
    g.translate(x,y); g.scale(size,size);
    bevel(g,-25,-20,50,40,bark,pale); hatch(g,-22,-9,43,26,vermilion);
    for (const i of [-20,20]) oval(g, i, 22, 5, 5, ink);
  },
  'site-log'({ ctx: g }, { box: { x,y,width: s }, state }) {
    oval(g,x+s/2,y+s/2,s*.46,s*.46,paper,ink,1.3);
    if (state === 'pending') return;
    const at = [x+s/2,y+s/2];
    if (state === 'current') oval(g,...at,2.7,2.7,ink);
    else if (state === 'missed') line(g,[[x+s*.3,y+s*.7],[x+s*.7,y+s*.30]],vermilion,2);
    else line(g,[[x+s*.23,y+s*.50],[x+s*.43,y+s*.69],[x+s*.77,y+s*.29]],pine,2);
  },
  'site-result'({ ctx: g }, { box: { width: w,height: h }, state }) {
    rect(g,0,0,w,h,paper);
    paperGrain(g,{width:w,height:h},9,150);
    const s = Math.min(1,w/230,h/95); g.translate(0,h*(1-s)/2); g.scale(s,s);
    const color = state === 'won' ? pine : vermilion;
    oval(g,49,h/2,34,30,null,color,3,-.16); oval(g,49,h/2,29,25,null,color,1,-.16);
    const y = h/2;
    line(g,state === 'won' ? [[31,y],[43,y+11],[67,y-13]] : [[32,y+10],[65,y-10]],color,4);
  },
};
