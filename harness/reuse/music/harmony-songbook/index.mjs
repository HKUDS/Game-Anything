const CHORDS = {
    I: { deg: 0, inv: 0, fn: 'T' },
    I6: { deg: 0, inv: 1, fn: 'T' },
    ii: { deg: 1, inv: 0, fn: 'PD' },
    ii6: { deg: 1, inv: 1, fn: 'PD' },
    iii: { deg: 2, inv: 0, fn: 'T' },
    IV: { deg: 3, inv: 0, fn: 'PD' },
    V: { deg: 4, inv: 0, fn: 'D' },
    V6: { deg: 4, inv: 1, fn: 'D' },
    V7: { deg: 4, inv: 0, fn: 'D', seventh: true },
    vi: { deg: 5, inv: 0, fn: 'T' },
    viio6: { deg: 6, inv: 1, fn: 'D' },
  };
const mod7 = (n) => ((n % 7) + 7) % 7;
const tones = (id) => {
    const c = CHORDS[id];
    const t = [c.deg, mod7(c.deg + 2), mod7(c.deg + 4)];
    if (c.seventh) t.push(mod7(c.deg + 6));
    return t;
  };
const bassDeg = (id) => mod7(CHORDS[id].deg + (CHORDS[id].inv ? 2 : 0));
function bassPitch(id, prev) {
    const d = bassDeg(id);
    let best = null;
    for (let p = -13; p <= -5; p++) {
      if (mod7(p) !== d) continue;
      if (best === null || Math.abs(p - prev) < Math.abs(best - prev)) best = p;
    }
    return best;
  }
function perfect(sop, bass) {
    const ic = mod7(sop - bass);
    if (ic === 0) return 'octave';
    if (ic === 4 && mod7(bass) !== 6) return 'fifth';
    return null;
  }
const PALETTES = {
    warmup: ['I', 'IV', 'V'],
    verse: ['I', 'ii', 'IV', 'V', 'V7', 'vi'],
    bridge: ['I', 'I6', 'ii', 'ii6', 'iii', 'IV', 'V', 'V6', 'V7', 'vi', 'viio6'],
    finale: ['I', 'I6', 'ii', 'ii6', 'iii', 'IV', 'V', 'V6', 'V7', 'vi', 'viio6'],
  };
const SECTION_PHRASES = {
    warmup: [['open', 'free', 'pre', 'end'], ['open', 'free', 'pre', 'end']],
    verse: [['open', 'free', 'pre', 'half'], ['open', 'free', 'pre', 'end']],
    bridge: [['open', 'free', 'pre', 'half'], ['open', 'free', 'pre', 'end']],
    finale: [['open', 'free', 'pre', 'half'], ['open', 'free', 'pre', 'end!']],
  };
const LOOKAHEAD = 3;
function judge(ctx, id) {
    const c = CHORDS[id], p = CHORDS[ctx.prev];
    const faults = [], follows = [];
    let cadence = null;
    const sopDeg = mod7(ctx.sop);
    // K1: the melody note on the downbeat must belong to the chord.
    if (!tones(id).includes(sopDeg)) faults.push('K1'); else follows.push('K1');
    // K2: functions flow tonic -> predominant -> dominant -> tonic; phrases start on tonic.
    let flow = true;
    if (ctx.role === 'open') {
      if (id !== 'I' && id !== 'I6') flow = false;
    } else if (p && ctx.prev !== id && CHORDS[ctx.prev].deg !== c.deg) {
      if (p.fn === 'D' && c.fn === 'PD') flow = false;                       // retrogression
      if (ctx.prev.startsWith('ii') && id === 'IV') flow = false;            // ii before IV
      if (p.fn === 'PD' && c.fn === 'T' && !(ctx.prev === 'IV' && id === 'I')) flow = false; // only IV–I (plagal)
      if (p.fn === 'D' && id === 'iii') flow = false;
      if (ctx.prev === 'viio6' && !(id === 'I' || id === 'I6')) flow = false;
      if (ctx.prev !== 'V' && ctx.prev !== 'V7' && p.fn === 'D' && id === 'vi') flow = false; // only V(7)–vi
    }
    if (!flow) faults.push('K2'); else if (ctx.role !== 'open' && p && p.fn !== c.fn) follows.push('K2');
    // K6: tendency tones. V7's seventh (fa) must fall to mi (I, I6 or vi); V6 puts ti in the bass,
    // which must rise to do (I in root position) unless the dominant continues.
    if (ctx.prev === 'V7') {
      if (['I', 'I6', 'vi'].includes(id)) follows.push('K6'); else faults.push('K6');
    } else if (ctx.prev === 'V6') {
      // ti in the bass rises to do, unless the dominant simply continues (V6–V, V6–V7).
      if (id === 'I') follows.push('K6'); else if (id !== 'V' && id !== 'V7') faults.push('K6');
    }
    // K5: no parallel perfect fifths/octaves between the outer voices (melody and bass).
    const bass = bassPitch(id, ctx.prevBass);
    if (ctx.prevSop !== null && ctx.prevSop !== undefined) {
      const a = perfect(ctx.prevSop, ctx.prevBass), b = perfect(ctx.sop, bass);
      const ds = Math.sign(ctx.sop - ctx.prevSop), db = Math.sign(bass - ctx.prevBass);
      if (a && a === b && ds !== 0 && ds === db) faults.push('K5');
      else if (a && ds !== 0 && db !== 0) follows.push('K5');
    }
    // Cadences.
    const base = ctx.role.replace('!', '');
    if (base === 'end') {
      const dom = ctx.prev === 'V' || ctx.prev === 'V7';
      // The crowd chants for more on an encore bar: the phrase must go on, so V–I there closes
      // the song too soon (K7). One extension per phrase: a second V–vi treats vi as an ending.
      if (dom && id === 'I' && ctx.role === 'end!' && !ctx.extUsed) faults.push('K7');
      else if (dom && id === 'I') { cadence = 'pac'; follows.push('K3'); }
      else if (dom && id === 'vi' && !ctx.extUsed) { cadence = 'deceptive'; follows.push('K7'); }
      else { faults.push('K3'); if (dom && id === 'vi') faults.push('K7'); }
    } else if (base === 'half') {
      if (id === 'V') { cadence = 'half'; follows.push('K4'); } else faults.push('K4');
    }
    return { faults: [...new Set(faults)], follows: [...new Set(follows)].filter((k) => !faults.includes(k)), cadence, bass };
  }
function refChoices(role, prev, palette) {
    const has = (id) => palette.includes(id);
    const base = role.replace('!', '');
    let pool;
    if (base === 'open') pool = ['I', 'I', has('I6') ? 'I6' : 'I'];
    else if (role === 'end!') pool = ['vi'];
    else if (base === 'end') pool = ['I'];
    else if (base === 'half') pool = ['V'];
    else if (base === 'pre') pool = ['V', 'V', 'V7'];
    else pool = ['IV', 'ii', 'ii6', 'vi', 'IV', 'iii', 'I6', 'V6'];
    return pool.filter((id) => has(id) || id === 'I' || id === 'V');
  }
function cleanEnds(starts, bars, palette) {
    const ends = new Map(), memo = new Map(), seen = new Map();
    const moves = (st, i) => palette.map((id) => {
      const r = judge({ ...st, sop: bars[i].sop, role: bars[i].role, extUsed: false }, id);
      return { id, r, next: { prev: id, prevSop: bars[i].sop, prevBass: r.bass } };
    }).filter(({ r }) => !r.faults.length);
    // A clean path exists from bar i up to (not including) bar `to`.
    const reach = (st, i, to) => {
      if (i >= to) return true;
      const key = `${st.prev}|${st.prevBass}|${i}|${to}`;
      if (!seen.has(key)) seen.set(key, moves(st, i).some(({ r, next }) => r.cadence === 'deceptive' || reach(next, i + 1, to)));
      return seen.get(key);
    };
    const safe = (st, i) => {
      if (i === bars.length) { ends.set(`${st.prev}|${st.prevBass}`, st); return true; }
      const key = `${st.prev}|${st.prevBass}|${i}`;
      if (memo.has(key)) return memo.get(key);
      const to = Math.min(bars.length, i + LOOKAHEAD);
      let ok = false;
      for (const { r, next } of moves(st, i)) {
        // A deceptive cadence inserts its own extension, built with a guaranteed clean path.
        if (r.cadence === 'deceptive') { ok = true; continue; }
        if (!reach(next, i + 1, to)) continue;
        if (!safe(next, i + 1)) { ok = false; break; }
        ok = true;
      }
      memo.set(key, ok);
      return ok;
    };
    return starts.every((st) => safe(st, 0)) ? [...ends.values()] : null;
  }
function genPhrase(rand, roles, palette, starts) {
    const start = starts[0];
    let fallback = null;
    for (let attempt = 0; attempt < 60; attempt++) {
      let prev = start.prev, prevSop = start.prevSop, prevBass = start.prevBass;
      const bars = [];
      let ok = true;
      for (let i = 0; i < roles.length; i++) {
        const role = roles[i];
        const next = roles[i + 1] && roles[i + 1].replace('!', '');
        let pool = refChoices(role, prev, palette);
        // A pre-cadence bar before a half cadence wants a predominant; before an end, a dominant.
        if (role === 'pre' && next === 'half') pool = ['IV', 'ii', 'ii6', 'I'].filter((id) => palette.includes(id));
        let placed = false;
        for (let tries = 0; tries < 12 && !placed; tries++) {
          const id = pool[Math.floor(rand() * pool.length)];
          const ts = tones(id).filter((d) => !(CHORDS[id].seventh && d === 3 && rand() < 0.5));
          // Melody range: do4 (0) .. mi5 (9); prefer steps, sometimes a leap.
          const cands = [];
          for (let p = 0; p <= 9; p++) if (ts.includes(mod7(p))) cands.push(p);
          let wanted = role.startsWith('end') ? cands.filter((p) => mod7(p) === 0) : cands;
          if (!wanted.length) continue;
          const ref = prevSop === null ? 4 : prevSop;
          wanted = [...wanted].sort((a, b) => Math.abs(a - ref) - Math.abs(b - ref) || a - b);
          const pick = wanted[Math.min(wanted.length - 1, rand() < 0.7 ? 0 : 1 + Math.floor(rand() * Math.min(2, wanted.length - 1)))];
          const res = judge({ prev, prevSop, prevBass, sop: pick, role, extUsed: false }, id);
          if (res.faults.length) continue;
          bars.push({ sop: pick, role });
          prev = id; prevSop = pick; prevBass = res.bass;
          placed = true;
        }
        if (!placed) { ok = false; break; }
      }
      if (!ok) continue;
      const end = { prev, prevSop, prevBass };
      const ends = cleanEnds(starts, bars, palette);
      if (ends) return { bars, ends: ends.length ? ends : [end] };
      fallback = fallback || { bars, ends: [end] };
    }
    if (fallback) return fallback;
    // Unreachable in practice: fall back to a plain I–IV–V–I.
    const sops = { open: 2, free: 3, pre: 1, end: 0, 'end!': 0, half: 1 };
    return { bars: roles.map((role) => ({ sop: sops[role] ?? 2, role })), ends: starts };
  }
function genSong(rand, sections) {
    const bars = [];
    let starts = [{ prev: 'I', prevSop: null, prevBass: -7 }];
    sections.forEach((sec) => {
      for (const roles of SECTION_PHRASES[sec]) {
        const res = genPhrase(rand, roles, PALETTES[sec], starts);
        res.bars.forEach((b) => bars.push({ sop: b.sop, role: b.role.replace('!', ''), encore: b.role === 'end!', sec }));
        starts = res.ends;
      }
    });
    return bars;
  }
const MAJ = [0, 2, 4, 5, 7, 9, 11];
function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}
// The original score keeps the melody and discards the demonstration harmony.
// Search its legal accompaniment with the original judge and section palettes.
// Afterwards expose the concrete playBar data used in game/main.js.
export function create(){
 let disposed=false;
 function compose({seed=1,tempo=112,key=0,sections=['verse','bridge','finale']}={}){
  if(disposed)throw Error('Score disposed');
  if(!Number.isSafeInteger(seed)||!Number.isInteger(key)||Math.abs(key)>11||
     !Number.isFinite(tempo)||tempo<50||tempo>200||!Array.isArray(sections)||
     sections.length<1||sections.length>4||!sections.every(s=>typeof s==='string'&&Object.hasOwn(PALETTES,s)))
   throw Error('Invalid score options');
  const melody=genSong(seededRandom(seed),sections),bars=[];
  const rejected=new Set();
  function visit(i,prev,prevBass){
   if(i===melody.length)return true;
   const state=i+':'+prev+':'+prevBass;
   if(rejected.has(state))return false;
   const {sop,role,encore,sec}=melody[i];
   for(const chord of PALETTES[sec]){
    const result=judge({prev,prevSop:i?melody[i-1].sop:null,prevBass,sop,
                        role:encore?'end!':role,extUsed:false},chord);
    if(result.faults.length)continue;
    bars[i]={chord,sec,role,sopStep:sop,bassStep:result.bass,
      chordPcs:tones(chord).map(d=>MAJ[d]),cadence:result.cadence,key,tempo,first:i===0};
    if(visit(i+1,chord,result.bass))return true;
   }
   rejected.add(state);return false;
  }
  if(!visit(0,'I',-7))throw Error('No valid accompaniment for this seed');
  return bars;
 }
 return {compose,dispose(){disposed=true}};
}
