import {truckLoads} from '../../../community/hub-truck-loads/behavior.mjs'
const BAY = 4;
const DEAD = 4;
const STEP = 1;
const PI2 = Math.PI * Math.PI;
const MATERIALS = {
    timber: { cost: 3, tension: 70, crush: 70, ei: 120, ea: 120000 },
    steel: { cost: 8, tension: 170, crush: 170, ei: 700, ea: 400000 },
    cable: { cost: 2, tension: 140, crush: 0, ei: 0, ea: 150000 },
  };
const MAT_IDS = ['timber', 'steel', 'cable'];
const TRUCKS = {
    pickup: { axles: [0.4, 0.6], spacing: 2, weight: 34 },
    van: { axles: [0.4, 0.6], spacing: 3, weight: 52 },
    dump: { axles: [0.35, 0.65], spacing: 4, weight: 74 },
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
function factor(K) {
    const n = K.length;
    const A = K.map((row) => row.slice());
    const piv = [];
    let scale = 0;
    for (let i = 0; i < n; i++) scale = Math.max(scale, Math.abs(A[i][i]));
    const tol = (scale || 1) * 1e-9;
    for (let c = 0; c < n; c++) {
      let p = c;
      for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
      if (Math.abs(A[p][c]) < tol) return null;
      piv.push(p);
      if (p !== c) { const t = A[p]; A[p] = A[c]; A[c] = t; }
      for (let r = c + 1; r < n; r++) {
        const f = A[r][c] / A[c][c];
        A[r][c] = f;
        if (f === 0) continue;
        for (let k = c + 1; k < n; k++) A[r][k] -= f * A[c][k];
      }
    }
    return { A, piv };
  }
function lusolve({ A, piv }, P) {
    const n = P.length, b = P.slice();
    for (let c = 0; c < n; c++) {
      const p = piv[c];
      if (p !== c) { const t = b[p]; b[p] = b[c]; b[c] = t; }
      for (let r = c + 1; r < n; r++) b[r] -= A[r][c] * b[c];
    }
    for (let r = n - 1; r >= 0; r--) {
      let v = b[r];
      for (let k = r + 1; k < n; k++) v -= A[r][k] * b[k];
      b[r] = v / A[r][r];
    }
    return b;
  }
function prepare(nodes, members) {
    const live = members.map((m) => !!m);
    let pruned = true;
    while (pruned) {
      pruned = false;
      const degree = nodes.map(() => 0);
      members.forEach((m, k) => { if (live[k]) { degree[m.a]++; degree[m.b]++; } });
      members.forEach((m, k) => {
        if (!live[k]) return;
        for (const j of [m.a, m.b]) {
          // A dangling joint that carries no load just swings; it is not a collapse.
          if (degree[j] === 1 && !nodes[j].fix && !nodes[j].deck) { live[k] = false; pruned = true; return; }
        }
      });
    }
    const used = nodes.map(() => false);
    members.forEach((m, k) => { if (live[k]) { used[m.a] = true; used[m.b] = true; } });
    const dof = [];
    nodes.forEach((n, j) => {
      if (!used[j]) return;
      if (n.fix !== 'pin') dof.push(j * 2);
      if (n.fix !== 'pin' && n.fix !== 'roller') dof.push(j * 2 + 1);
    });
    const index = new Map(dof.map((d, i) => [d, i]));
    const geo = members.map((m) => {
      if (!m) return null;
      const A = nodes[m.a], B = nodes[m.b];
      const L = Math.hypot(B.x - A.x, B.y - A.y);
      return { L, c: (B.x - A.x) / L, s: (B.y - A.y) / L, k0: MATERIALS[m.mat].ea / L,
        ids: [m.a * 2, m.a * 2 + 1, m.b * 2, m.b * 2 + 1].map((d) => index.get(d)) };
    });
    const orphan = nodes.some((n, j) => n.deck && !used[j] && !n.fix);
    return { nodes, members, live, used, index, geo, orphan, lu: new Map() };
  }
function factorFor(P, active) {
    const key = active.map((v) => (v ? 1 : 0)).join('');
    if (P.lu.has(key)) return P.lu.get(key);
    const n = P.index.size;
    const K = Array.from({ length: n }, () => new Array(n).fill(0));
    P.members.forEach((m, k) => {
      if (!active[k]) return;
      const { c, s, k0, ids } = P.geo[k];
      const t = [-c, -s, c, s];
      for (let p = 0; p < 4; p++) for (let q = 0; q < 4; q++) {
        if (ids[p] === undefined || ids[q] === undefined) continue;
        K[ids[p]][ids[q]] += k0 * t[p] * t[q];
      }
    });
    const f = n ? factor(K) : { A: [], piv: [] };
    P.lu.set(key, f);
    return f;
  }
function solveLoads(P, loads) {
    const none = () => ({ stable: false, force: P.members.map(() => 0), slack: P.members.map(() => false) });
    if (P.orphan) return none();
    const active = P.live.slice();
    const rhs = new Array(P.index.size).fill(0);
    loads.forEach((w, j) => { const i = P.index.get(j * 2 + 1); if (i !== undefined) rhs[i] -= w; });
    for (let iter = 0; iter < 12; iter++) {
      const f = factorFor(P, active);
      if (!f) return { ...none(), slack: P.members.map((m, k) => P.live[k] && !active[k]) };
      const u = P.index.size ? lusolve(f, rhs) : [];
      const force = P.members.map((m, k) => {
        if (!m || !P.live[k]) return 0;
        const { c, s, k0, ids } = P.geo[k];
        const d = ids.map((i) => (i === undefined ? 0 : u[i]));
        const stretch = (d[2] - d[0]) * c + (d[3] - d[1]) * s;
        return active[k] ? k0 * stretch : (stretch > 1e-12 ? Infinity : 0);
      });
      // K3: a cable pushed into compression goes slack and drops out; re-solve.
      let changed = false;
      P.members.forEach((m, k) => {
        if (!m || !P.live[k] || m.mat !== 'cable') return;
        if (active[k] && force[k] < -1e-6) { active[k] = false; changed = true; }
        else if (!active[k] && force[k] === Infinity) { active[k] = true; changed = true; }
      });
      if (!changed) {
        return { stable: true, force: force.map((x) => (Number.isFinite(x) ? x : 0)),
          slack: P.members.map((m, k) => !!m && P.live[k] && !active[k]) };
      }
    }
    return none();
  }
function influence(P) {
    if (P.orphan) return null;
    const f = factorFor(P, P.live);
    if (!f) return null;
    return P.nodes.map((n, j) => {
      const i = P.index.get(j * 2 + 1);
      if (i === undefined || !n.deck) return null;
      const rhs = new Array(P.index.size).fill(0);
      rhs[i] = -1;
      const u = lusolve(f, rhs);
      return P.members.map((m, k) => {
        if (!m || !P.live[k]) return 0;
        const { c, s, k0, ids } = P.geo[k];
        const d = ids.map((q) => (q === undefined ? 0 : u[q]));
        return k0 * ((d[2] - d[0]) * c + (d[3] - d[1]) * s);
      });
    });
  }
function superpose(P, rows, loads) {
    if (!rows) return null;
    const n = P.members.length, force = new Array(n).fill(0);
    for (let j = 0; j < rows.length; j++) {
      const row = rows[j], w = loads[j];
      if (row && w) for (let k = 0; k < n; k++) force[k] += w * row[k];
    }
    if (!P.cables) P.cables = P.members.map((m, k) => (m && P.live[k] && m.mat === 'cable' ? k : -1)).filter((k) => k >= 0);
    for (const k of P.cables) if (force[k] < -1e-6) return null;
    return { stable: true, force, slack: new Array(n).fill(false) };
  }
function positions(bays, truck) {
    const out = [];
    for (let x = 0; x <= bays * BAY + truck.spacing + 1e-9; x += STEP) out.push(Math.round(x * 1000) / 1000);
    return out;
  }
function truckTest(site, mats, uniform=false, startX=0) {
    const { nodes, slots } = site;
    const members = slots.map((s, k) => (mats[k] ? { a: s.a, b: s.b, mat: mats[k] } : null));
    const maxT = slots.map(() => 0), maxC = slots.map(() => 0);
    const xs = positions(site.bays, site.truck);
    const prep = prepare(nodes, members);
    const infl = influence(prep);
    for (let p = Math.max(0,Math.ceil(startX)); p < xs.length; p++) {
      const loads = uniform ? nodes.map(n=>n.deck ? DEAD + site.truck.weight/(site.bays+1) : 0) : truckLoads(nodes, site.bays, site.truck, xs[p]);
      const res = superpose(prep, infl, loads) || solveLoads(prep, loads);
      if (!res.stable) {
        const slack = res.slack.map((v, k) => (v ? k : -1)).filter((k) => k >= 0);
        return { pass: false, at: p, x: xs[p], positions: xs.length, cause: slack.length ? 'slack' : 'unstable', broken: slack, maxT, maxC };
      }
      const broken = [];
      let cause = '';
      res.force.forEach((f, k) => {
        if (!members[k]) return;
        if (f > 0) maxT[k] = Math.max(maxT[k], f); else maxC[k] = Math.max(maxC[k], -f);
        const cap = capacity(members[k].mat, slots[k].len);
        if (f > cap.tension + 1e-9) { broken.push(k); cause ||= 'snap'; }
        if (-f > cap.compression + 1e-9) {
          broken.push(k);
          cause ||= cap.compression < MATERIALS[members[k].mat].crush ? 'buckle' : 'crush';
        }
      });
      if (broken.length) return { pass: false, at: p, x: xs[p], positions: xs.length, cause, broken, maxT, maxC };
    }
    return { pass: true, at: xs.length - 1, x: xs[xs.length - 1], positions: xs.length, cause: '', broken: [], maxT, maxC };
  }

export {layout,truckTest,TRUCKS,capacity}
