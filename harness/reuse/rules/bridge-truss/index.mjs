const BAY = 4;
const PI2 = Math.PI * Math.PI;
const MATERIALS = {
    timber: { cost: 3, tension: 70, crush: 70, ei: 120, ea: 120000 },
    steel: { cost: 8, tension: 170, crush: 170, ei: 700, ea: 400000 },
    cable: { cost: 2, tension: 140, crush: 0, ei: 0, ea: 150000 },
  };
function layout(bays, h, pier) {
    const nodes = [];
    for (let i = 0; i <= bays; i++) nodes.push({ id: `d${i}`, x: i * BAY, y: 0, deck: true, fix: i === 0 ? 'pin' : i === bays || i === pier ? 'roller' : '' });
    for (let i = 1; i < bays; i++) nodes.push({ id: `t${i}`, x: i * BAY, y: h, deck: false, fix: '' });
    const ix = (id) => nodes.findIndex((n) => n.id === id);
    const slots = [];
    const add = (a, b, kind) => slots.push({ a: ix(a), b: ix(b), kind });
    for (let i = 0; i < bays; i++) add(`d${i}`, `d${i + 1}`, 'bottom');
    add('d0', 't1', 'end'); add(`d${bays}`, `t${bays - 1}`, 'end');
    for (let i = 1; i < bays; i++) add(`d${i}`, `t${i}`, 'vertical');
    for (let i = 1; i < bays - 1; i++) add(`t${i}`, `t${i + 1}`, 'top');
    for (let i = 1; i < bays - 1; i++) { add(`t${i}`, `d${i + 1}`, 'diag'); add(`d${i}`, `t${i + 1}`, 'diag'); }
    slots.forEach((s, k) => {
      const A = nodes[s.a], B = nodes[s.b];
      s.id = `slot-${k}`;
      s.len = Math.hypot(B.x - A.x, B.y - A.y);
    });
    return { nodes, slots };
  }
function capacity(mat, len) {
    const m = MATERIALS[mat];
    const euler = m.ei ? PI2 * m.ei / (len * len) : 0;           // K4
    return { tension: m.tension, compression: Math.min(m.crush, euler) };
  }
export function create(){return {layout,capacity,dispose(){}}}
