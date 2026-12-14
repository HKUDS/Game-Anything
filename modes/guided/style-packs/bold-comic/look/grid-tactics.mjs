import { halftone, line, oval, rect, shape } from '../../_shared/draw.mjs';

const ink = '#282039', plum = '#60476e', haze = '#8d6784', violet = '#a26897';
const gold = '#f9d15d', tan = '#dba75b', white = '#fff1bc', red = '#a62755', cyan = '#276757';
const panel = (g, x, y, w, h, color) => {
  rect(g, x+5, y+6, w, h, ink); g.strokeStyle = ink; g.lineWidth = 3;
  rect(g, x, y, w, h, color); g.strokeRect(x,y,w,h);
};
const burst = (g, x, y, r, fill, edge = ink) => {
  const points = Array.from({ length: 16 }, (_, i) => {
    const a = i*Math.PI/8, radius = r*(i%2 ? .70 : 1);
    return [x+Math.cos(a)*radius,y+Math.sin(a)*radius];
  });
  shape(g,points,fill,edge,2.4);
};

export const painters = {
  'site-distance'({ ctx: g }, { bounds: { width: w,height: h }, variant }) {
    rect(g,0,0,w,h,'#edc97d');
    const far = [[0,h*.48],[w*.19,h*.35],[w*.29,h*.44],[w*.47,h*.40],[w*.61,h*.52],[w*.83,h*.34],[w,h*.26]];
    shape(g,[...far,[w,h],[0,h]],'#c28f88');
    halftone(g,{x:0,y:h*.42,width:w,height:h*.21},'#804c693b',{step:9,radius:1.25});
    const front = [[0,h*.81],[w*.15,h*.67],[w*.22,h*.72],[w*.48,h*.88],[w*.77,h*.69],[w*.91,h*.55],[w,h*.59]];
    shape(g,[...front,[w,h],[0,h]],haze,plum,2.5);
    for (const [x,y] of front.slice(1,-1)) shape(g,[[x,y],[x+w*.042,y+h*.11],[x+w*.12,y+h*.22],[x+w*.032,y+h*.18]],plum);
    if (variant !== 'quarry') for (let x = 21; x < w; x += 65) line(g,[[x,h*.94],[x+20,h*.72],[x+34,h*.93]],ink,3);
    halftone(g,{x:0,y:h*.84,width:w,height:h*.16},'#35254266',{step:11,radius:2});
  },
  'site-air'({ ctx: g, time }, { bounds: { width: w,height: h }, area }) {
    for (let i = 0; i < 10; i++) {
      const x = (i*151+time*22)%w, y = h*(.35+i%5*.072);
      if (x+24 < area.x || x > area.x+area.width+6) shape(g,[[x,y+4],[x+25,y],[x+9,y+6]],'#fff1bc99');
    }
  },
  'site-board'({ ctx: g }, { box: { x,y,width: w,height: h } }) {
    panel(g,x,y,w,h,ink); rect(g,x+2,y+2,w-4,4,gold);
    for (let i = 14; i < w-7; i += 30) line(g,[[x+i,y+3],[x+i+4,y+7]],white,2);
  },
  'site-notebook'({ ctx: g }, { box: { x,y,width: w,height: h } }) {
    panel(g,x,y,w,h,'#ffe174');
    rect(g,x+4,y+4,w-8,6,ink);
    halftone(g,{x:x+5,y:y+h-23,width:w-11,height:18},'#9835554d',{step:7,radius:1.4});
  },
  'site-tile'({ ctx: g }, { footprint: { x,y,width: s }, state,seed }) {
    rect(g,x+1,y+1,s-2,s-2,seed%3 ? '#f8d482' : '#edbf71');
    g.translate(x,y); g.scale(s/80,s/80);
    if (state === 'floor') {
      shape(g,[[11+seed%13,58],[28+seed%13,55],[25+seed%13,60]],tan);
    } else if (state === 'pad') {
      shape(g,[[40,10],[72,38],[43,70],[9,43]],cyan,ink,3);
      shape(g,[[40,23],[58,39],[42,56],[22,41]],white,ink,2);
    } else {
      const high = state === 'high', top = high ? 8 : 24;
      shape(g,[[9,top+13],[55,top],[73,top+18],[72,58],[30,71],[9,56]],high ? plum : '#a46767',ink,3);
      shape(g,[[9,top+13],[55,top],[73,top+18],[30,top+31]],high ? violet : '#e7a36a',ink,2);
      line(g,[[30,top+31],[30,71]],ink,2);
      for (const i of [39,49,59]) line(g,[[i,top+37],[i,67-(i-30)*.31]],'#422641',2);
    }
  },
  'site-track'({ ctx: g }, { points,width }) { line(g,points,ink,5*width); line(g,points,gold,1.6*width); },
  'site-bearing'({ ctx: g,time }, { points: [[x,y],[u,v]],width,state }) {
    const clear = state === 'clear', color = clear ? cyan : red;
    if (!clear) g.setLineDash([7,5]);
    line(g,[[x,y],[u,v]],ink,width+1.2); line(g,[[x,y],[u,v]],color,width);
    g.setLineDash([]);
    if (state === 'blocked') burst(g,u,v,8,white,red);
    if (clear) {
      const t = time*.7%1;
      oval(g,x+(u-x)*t,y+(v-y)*t,4,3,white,ink,1);
    }
  },
  'site-landing'({ ctx: g }, { at: [x,y],size,state }) {
    g.translate(x,y); g.scale(size,size);
    const color = state === 'blocked' ? red : cyan, r = state === 'guided' ? 26 : 19;
    for (const i of [-1,1]) line(g,[[i*(r-9),-r],[i*r,-r+7],[i*r,r-7],[i*(r-9),r]],color,3.2);
    shape(g,[[0,-8],[8,0],[0,8],[-8,0]],white,color,2.4);
  },
  'site-sweep'({ ctx: g }, { box: { x,y,width: s } }) {
    g.strokeStyle = red; g.setLineDash([4,3]); g.lineWidth = 2.5; g.strokeRect(x,y,s,s);
    g.setLineDash([]);
    for (const i of [.26,.46,.66]) line(g,[[x+s*i,y+s*.66],[x+s*(i+.14),y+s*.34]],red,2);
  },
  'site-rover'({ ctx: g }, { at: [x,y],size,variant,state,phase,active,spent }) {
    g.translate(x,y); g.scale(size,size);
    if (state === 'celebrate') g.translate(0,-5*Math.sin(phase*Math.PI));
    oval(g,3,14,26,11,'#2d214e84');
    if (active) burst(g,0,0,32,white,cyan);
    for (const i of [-20,10]) shape(g,[[i,-15],[i+10,-19],[i+13,16],[i+5,21],[i-2,16]],ink);
    shape(g,[[0,-23],[17,-12],[12,16],[-1,21],[-16,13],[-15,-11]],variant ? cyan : red,ink,3);
    shape(g,[[-12,-10],[0,-16],[12,-10],[7,-2],[-7,-2]],white,ink,2);
    g.font = '900 15px system-ui'; g.textAlign = 'center'; g.fillStyle = white; g.fillText(variant ? 'B' : 'A',0,14);
    if (spent !== null) oval(g,22,15,4,4,spent ? white : gold,ink,2);
  },
  'site-marker'({ ctx: g,time }, { at: [x,y],size,state,content }) {
    g.translate(x,y); g.scale(size,size);
    const r = state === 'active' ? 30 + Math.sin(time*7)*2 : 25;
    burst(g,0,0,r,white,red);
    if (content.visual.symbol === 'fiducial') {
      shape(g,[[-12,-16],[11,-18],[15,15],[-13,12]],red,ink,3); oval(g,0,0,7,7,gold,ink,2);
    } else {
      shape(g,[[0,-20],[16,0],[0,18],[-16,0]],red,ink,3);
      shape(g,[[0,-16],[12,0],[0,5],[-10,0]],gold,ink,1.5);
    }
  },
  'site-screen'({ ctx: g }, { at: [x,y],size }) {
    g.translate(x,y); g.scale(size,size);
    shape(g,[[-26,-12],[20,-22],[25,13],[-20,23]],red,ink,4);
    for (const i of [-18,-7,4,15]) line(g,[[i,-11],[i+4,11]],gold,3);
  },
  'site-log'({ ctx: g }, { box: { x,y,width: s },state }) {
    const color = state === 'recorded' ? cyan : state === 'missed' ? red : gold;
    shape(g,[[x+s/2,y],[x+s,y+s/2],[x+s/2,y+s],[x,y+s/2]],color,ink,1.5);
    if (state === 'recorded') line(g,[[x+s*.25,y+s*.49],[x+s*.45,y+s*.67],[x+s*.75,y+s*.32]],white,2);
    if (state === 'missed') for (const d of [-1,1]) line(g,[[x+s*.30,y+s*(.50-d*.20)],[x+s*.70,y+s*(.50+d*.20)]],white,2);
    if (state === 'current') oval(g,x+s/2,y+s/2,2.5,2.5,ink);
  },
  'site-result'({ ctx: g }, { box: { width: w,height: h },state }) {
    rect(g,0,0,w,h,gold);
    halftone(g,{width:w,height:h},'#84295050',{step:8,radius:1.5});
    const s = Math.min(1,w/240,h/95); g.translate(0,h*(1-s)/2); g.scale(s,s);
    burst(g,49,h/2,38,state === 'won' ? cyan : red);
    const y = h/2;
    line(g,state === 'won' ? [[30,y],[44,y+10],[66,y-12]] : [[32,y+11],[67,y-11]],white,5);
  },
};
