import { halftone, line, oval, rect, shape } from '../../_shared/draw.mjs';

const ink = '#221d35', burgundy = '#632b53', mauve = '#b85d8b', sun = '#ffcf58';
const pale = '#fff1be', aqua = '#83dcc1', orange = '#ef885a';
const live = (state) => ['ready', 'hit', 'won'].includes(state);
const beat = (state) => live(state) ? aqua : ['miss','lost'].includes(state) ? orange : sun;
const face = (c, { x,y,width:w,height:h }, fill, stroke = 3) =>
  shape(c, [[x,y+5],[x+w-9,y],[x+w,y+11],[x+w-3,y+h],[x+7,y+h-3],[x,y+h-12]], fill, ink, stroke);

function foregroundMarks(c, w, h, color) {
  for (const side of [-1,1]) for (let i = 1; i <= 4; i++) {
    const x = w/2 + side*w*(.25+i*.056);
    shape(c, [[x,h*.91],[x+side*w*.08,h*.882],[x+side*w*.065,h*.947]], color);
  }
}

export const painters = {
  'timing-landscape': ({ ctx: c }, { bounds: b, variant }) => {
    const { width:w,height:h } = b;
    rect(c, 0, 0, w, h, sun);
    oval(c, w*.81,h*.30,h*.17,h*.17,pale,ink,4);
    shape(c, [[0,h*.42],[w*.27,h*.33],[w*.48,h*.51],[w,h*.38],[w,h],[0,h]], orange, ink, 6);
    shape(c, [[0,h*.57],[w*.36,h*.47],[w*.65,h*.66],[w,h*.51],[w,h],[0,h]], mauve, ink, 5);
    halftone(c, { x:0,y:h*.54,width:w,height:h*.36 }, '#702f63', { step:10, radius:1.9 });
    for (let i = -2; i <= 13; i++) {
      const x = w*i/11, y = h*(.64 + .083*Math.sin(i*.74)), s = 27 + i%3*5;
      const crown = variant === 'lantern' ? [[x-s,y],[x-s*.54,y-s],[x,y-s*.62],[x+s*.18,y-s],[x+s,y]] :
        [[x-s,y],[x-s,y-s*.82],[x+s*.44,y-s],[x+s,y]];
      shape(c, crown, burgundy, ink, 3);
      line(c, [[x,y-12],[x-4,y+17]], ink, 5);
    }
    shape(c, [[0,h*.79],[w*.37,h*.905],[w*.7,h*.875],[w,h*.77],[w,h],[0,h]], burgundy, ink, 5);
    foregroundMarks(c,w,h,mauve);
  },
  'timing-station': ({ ctx: c }, { box:b,pivot,variant }) => {
    face(c, { ...b, x:b.x+9,y:b.y+12 }, ink, 5);
    face(c, b, burgundy, 6);
    face(c, { x:b.x+12,y:b.y+17,width:b.width-24,height:b.height-30 }, '#392340', 4);
    for (const u of [.04,.96]) {
      const x = b.x + u*b.width;
      line(c, [[x,b.y+29],[x-4,b.y+b.height-22]], mauve, 4);
    }
    line(c, [[b.x+18,b.y+15],[b.x+b.width-30,b.y+12]], pale, 3);
    if (variant !== 'relay') oval(c, pivot.x,pivot.y,16,14,sun,ink,4,-.24);
  },
  'timing-foreground': ({ ctx: c }, { bounds:{width:w,height:h},state }) => {
    if (state === 'won') foregroundMarks(c,w,h,aqua);
  },
  'timing-instrument': ({ ctx:c }, { at:{x,y},size:s,state,variant }) => {
    const pts = (points) => points.map(([a,b]) => [x+s*a,y+s*b]);
    if (variant === 'lantern') {
      shape(c, pts([[-.29,-.45],[.22,-.45],[.47,-.25],[.41,.29],[.21,.46],[-.29,.43],[-.49,.18],[-.42,-.29]]), beat(state), ink, 5);
      shape(c, pts([[.23,-.34],[.43,-.19],[.38,.25],[.16,.41],[.21,.10]]), live(state) ? '#409c91' : orange, ink, 3);
      shape(c, pts([[-.09,-.28],[.07,-.02],[-.015,-.035],[.065,.26],[-.22,.003],[-.11,.03]]), pale, ink, 2.3);
      line(c, pts([[-.29,-.37],[.24,-.39]]), pale, 4);
    } else {
      oval(c,x,y,s*.47,s*.43,beat(state),ink,4,-.36);
      oval(c,x,y,s*.33,s*.29,burgundy,ink,4,-.36);
      shape(c, pts([[-.23,-.15],[.12,-.24],[.23,.04],[-.11,.13]]), pale, ink, 2.2);
    }
  },
  'timing-operator': ({ ctx:c }, { at:{x,y},size:s,pose }) => {
    const pt = (p) => p.map(([u,v]) => [x+u*s,y+v*s]);
    shape(c, pt([[-.18,-.02],[-.20,-.39],[.13,-.43],[.22,0],[.07,0],[-.01,-.25],[-.05,0]]), ink);
    shape(c, pt([[-.28,-.63],[.09,-.76],[.23,-.55],[.18,-.36],[-.19,-.34]]), orange, ink, 4);
    const arm = pose === 'celebrate' ? -.94 : pose === 'work' ? -.59 : -.40;
    line(c, pt([[.08,-.61],[.22,-.49],[.37,arm]]), ink, s*.108);
    line(c, pt([[.08,-.61],[.22,-.49],[.37,arm]]), sun, s*.05);
    const head = y-s*(pose === 'fail' ? .75 : .83);
    oval(c,x,head,s*.13,s*.123,pale,ink,3,.15);
    shape(c, [[x-s*.18,head],[x-s*.16,head-s*.12],[x+s*.09,head-s*.17],[x+s*.23,head-s*.04]], aqua, ink, 3.5);
  },
  'timing-receipt': ({ ctx:c }, { at:{x,y},size:s,state }) => {
    shape(c, [[x,y-s*.56],[x+s*.45,y],[x,y+s*.56],[x-s*.45,y]], state === 'open' ? mauve : beat(state), ink, 1.3);
    if (state === 'hit') line(c, [[x-s*.19,y+1],[x,y+s*.16],[x+s*.26,y-s*.25]], ink, 1.4);
  },
  'timing-link': ({ ctx:c }, { points,state,width }) => {
    line(c, points, ink, width+3);
    line(c, points, {track:mauve,band:sun,ready:aqua,suspension:pale,receipt:mauve}[state], width);
  },
  'timing-meter': ({ ctx:c }, { box:b,target,samples,ticks,value,state }) => {
    face(c,b,bg(state));
    rect(c,target.x,target.y,target.width,target.height,beat(state));
    if (samples) line(c,samples,pale,3.5);
    else {
      for (const x of ticks) rect(c,x,b.y+b.height-8,2,4,pale);
      shape(c, [[value-7,b.y+3],[value+8,b.y+2],[value+3,b.y+b.height-6]], pale, ink, 1.8);
    }
  },
  'timing-marker': ({ ctx:c }, { at:{x,y},state }) => shape(c, [[x-10,y+6],[x-6,y-5],[x+10,y-7],[x+5,y+5]],beat(state),ink,2.4),
  'timing-tray': ({ ctx:c }, { box }) => face(c, box, burgundy),
  'timing-payoff': ({ ctx:c }, { at:{x,y},state,size,easedPhase }) => {
    const d = size*(.51 + easedPhase*.24);
    for (const [u,v] of [[1,1],[-1,1],[1,-1],[-1,-1]]) {
      shape(c, [[x+u*d,y+v*d*.68],[x+u*(d+26),y+v*(d*.68+11)],[x+u*(d+16),y+v*(d*.68-6)]],beat(state),ink,2.4);
    }
  },
};
const bg = (state) => state === 'ready' ? burgundy : '#46284c';
