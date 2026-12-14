import { line, oval, paperGrain, rect, shape } from '../../_shared/draw.mjs';
import { backdrop, dial, lamp, miss, parcel, prop, tally, worker } from '../../_shared/conveyor-art.mjs';

const ink = '#473b38', cream = '#fff2d7', clay = '#b16b50', wash = '#b4a090', sage = '#647f73';
const bands = ['#9db2a0', '#d6b471', '#c48779'];

export const painters = {
  'conveyor-floor'({ ctx: g }, d) {
    const { width: w, height: h } = d.bounds, y = d.horizon;
    if (backdrop(g, d, '#dbc4a0')) return;
    rect(g, 0, 0, w, y, '#e3d3b8');
    const span = Math.min(w * .42, 320);
    for (let x = -span / 2; x < w + span; x += span) {
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x, y - span * .27);
      g.quadraticCurveTo(x + span * .5, y - span * .86, x + span, y - span * .27);
      g.lineTo(x + span, y);
      g.fillStyle = '#c4c6a9';
      g.fill();
      g.lineWidth = 3;
      g.strokeStyle = '#847c66';
      g.stroke();
      line(g, [[x + span / 2, y - span * .56], [x + span / 2, y]], '#847c6677', 2);
      line(g, [[x, y - span * .17], [x + span, y - span * .17]], '#847c6677', 2);
      oval(g, x + span * .5, y - span * .08, span * .48, span * .065, '#87937e');
    }
    rect(g, 0, y, w, h - y, '#d1b497');
    shape(g, [[0,y],[w*.26,y],[w*.89,h],[0,h]], '#e0c5a2');
    for (let p = .2; p < 1; p += .17) {
      const row = y + p * p * (h - y);
      line(g, [[0,row],[w,row]], '#92736335', 1);
    }
    paperGrain(g, d.bounds, 118, Math.round(w * h / 105));
  },
  'conveyor-belt'({ ctx: g }, { box: { x, y, width: w, height: h }, phase }) {
    oval(g, x + w * .53, y + h * 1.4, w * .5, h * .27, '#62443738');
    shape(g, [[x,y],[x+w,y],[x+w-8,y+h],[x,y+h]], wash, ink, 2);
    shape(g, [[x,y],[x+w,y],[x+w-4,y+h*.58],[x,y+h*.58]], '#c1a28d', ink, 2);
    for (let t = phase % 17; t < w - 8; t += 17) line(g, [[x+t,y+2],[x+t-8,y+h*.54]], '#634d4055', 1.6);
    line(g, [[x,y+h*.76],[x+w-9,y+h*.76]], cream, 2);
  },
  'conveyor-cutoff'({ ctx: g }, { box: { x, y, width: w, height: h }, state }) {
    shape(g, [[x,y-2],[x+w,y],[x+w-4,y+h+2],[x-4,y+h]], state === 'warning' ? '#ae554d' : '#e8c57b', ink, 2);
    line(g, [[x+w*.76,y+2],[x+w*.21,y+h-2]], ink, 3);
  },
  'conveyor-chute'({ ctx: g }, { points: [[x, y], [u, v]], width, state }) {
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(u, y + (v-y)*.45, u, v);
    g.lineCap = 'round';
    g.lineWidth = width + 3;
    g.strokeStyle = ink;
    g.stroke();
    g.lineWidth = width;
    g.strokeStyle = state === 'active' ? '#9fbca7' : wash;
    g.stroke();
    g.lineWidth = 2;
    g.strokeStyle = cream;
    if (state === 'queued') g.setLineDash([6, 5]);
    g.stroke();
  },
  'conveyor-bin'({ ctx: g }, { box, variant, state, value }) {
    const { x, y, width: w, height: h } = box;
    if (state === 'back') {
      oval(g, x+w/2, y+h*.84, w*.57, h*.16, '#62443745');
      oval(g, x+w/2, y, w*.49, h*.26, '#756055', ink, 2);
      return;
    }
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x+w/2, y+h*.35, x+w, y);
    g.quadraticCurveTo(x+w*.93, y+h*1.1, x+w/2, y+h*.9);
    g.quadraticCurveTo(x+w*.07, y+h*1.07, x, y);
    g.fillStyle = bands[variant];
    g.fill();
    g.strokeStyle = ink;
    g.lineWidth = 2.5;
    g.stroke();
    for (let t = .15; t < .92; t += .09) {
      const y0 = y + h * (.05 + Math.sin(t*Math.PI)*.115);
      line(g, [[x+w*t,y0],[x+w*(.2+t*.6),y0+h*.68]], '#60493f50', 1.3);
    }
    tally(g, box, value, ink, cream);
  },
  'conveyor-hopper'({ ctx: g }, d) {
    prop(g, d);
    shape(g, [[-1.48,-1.12],[.72,-1.03],[.19,.07],[-1.48,.07]], '#b58d6f', ink, .055);
    for (let x = -1.45; x < .42; x += .14) line(g, [[x,-.83],[x-.19,-.13]], '#4e3c3850', .022);
    line(g, [[-1.48,-1.06],[.62,-.98]], cream, .06);
  },
  'conveyor-gate'({ ctx: g }, d) {
    prop(g, d);
    oval(g, 0, -.12, .39, .68, wash, ink, .045);
    oval(g, 0, -.52, .14, .115, lamp(d.state, [wash, sage, '#e8c57b', clay]), ink, .028);
    g.translate(0, .28);
    g.rotate(d.angle);
    shape(g, [[-.12,-.14],[.13,-.07],[.075,.78],[-.12,.71]], cream, ink, .041);
    oval(g, 0, 0, .075, .075, ink);
  },
  'conveyor-dial'({ ctx: g }, d) {
    dial(g, d, [ink, cream, clay, ...bands], 2.5);
  },
  'conveyor-payload'({ ctx: g }, d) {
    prop(g, d);
    const symbol = d.content.visual.symbol;
    if (symbol === 'apple') {
      g.beginPath();
      g.moveTo(0, -.29);
      g.bezierCurveTo(-.57,-.65,-.67,.19,-.21,.46);
      g.quadraticCurveTo(0,.51,.12,.44);
      g.bezierCurveTo(.58,.51,.65,-.62,0,-.29);
      g.fillStyle = '#c16a53';
      g.fill();
      g.lineWidth = .03;
      g.strokeStyle = ink;
      g.stroke();
      oval(g, -.16, -.11, .17, .08, '#ebaa7c', undefined, 0, -.4);
      line(g, [[0,-.3],[.07,-.6]], ink, .04);
      oval(g, .18, -.51, .16, .065, sage, ink, .018, -.44);
    } else parcel(g, symbol, [ink, '#d0a57b', cream]);
    miss(g, d.state, cream);
  },
  'conveyor-worker'({ ctx: g }, d) {
    worker(g, d);
    const coat = [sage, clay, '#727d8a'][d.variant];
    const hand = d.pose === 'celebrate' ? -.76 : d.pose === 'react' ? -.59 : -.33;
    oval(g, 0,.003,.27,.033,'#5b403535');
    line(g, [[-.14,-.37],[-.16,-.075],[-.23,-.043]], ink, .11);
    line(g, [[.11,-.38],[.13,-.075],[.21,-.043]], ink, .11);
    shape(g, [[-.14,-.67],[.14,-.67],[.24,-.25],[-.22,-.24]], coat, ink, .023);
    line(g, [[-.08,-.58],[-.1,-.31],[.08,-.3],[.08,-.57]], cream, .042);
    line(g, [[.12,-.62],[.2,-.46],[.33,hand]], coat, .11);
    oval(g, .34, hand, .049, .045, '#d6a27e', ink, .013);
    oval(g, .016,-.773,.126,.132,'#deb18b',ink,.02);
    oval(g, .012,-.88,.165,.092,coat,ink,.022);
    line(g, [[-.16,-.827],[.22,-.827]], ink, .027);
    oval(g, .078,-.766,.012,.016,ink);
    line(g, [[.073,-.712],[.117,-.708]], ink, .013);
  },
  'conveyor-feedback'({ ctx: g }, { at: { x, y }, state, size, easedPhase, reducedMotion }) {
    const good = ['sorted', 'won'].includes(state), color = good ? '#536f54' : '#a34843';
    const r = size * (reducedMotion ? .46 : .42 + .22 * easedPhase);
    oval(g, x, y, r, r, cream, color, 2.8, -.1);
    oval(g, x, y, r+4, r+3, null, color, 1, .16);
    line(g, good ? [[x-r*.5,y],[x-r*.1,y+r*.35],[x+r*.53,y-r*.43]]
      : [[x-r*.45,y-r*.45],[x+r*.45,y+r*.45],[x,y],[x-r*.45,y+r*.45],[x+r*.45,y-r*.45]], color, 3.6);
  },
};
