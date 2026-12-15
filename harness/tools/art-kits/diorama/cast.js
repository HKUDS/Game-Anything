// Cast for the diorama kit: chibi people with hair, outfits, faces, poses, emotes, talking and walking.
import * as THREE from 'three';

export const FACES = {
  neutral: { brows: 0, mouth: 'flat' },
  happy: { brows: 0.15, mouth: 'smile', eyes: 'closed' },
  smile: { brows: 0.1, mouth: 'smile' },
  angry: { brows: 0.45, mouth: 'frown' },
  worried: { brows: -0.4, mouth: 'frown' },
  shocked: { brows: -0.25, lift: 0.07, mouth: 'open', eyes: 'wide' },
  sad: { brows: -0.5, mouth: 'frown', eyes: 'down' },
  thinking: { brows: 0.25, mouth: 'o' },
};

const ARMS = {
  idle: [[0, 0, 0.3], [0, 0, -0.3]],
  point: [[0, 0, -0.3], [-1.5, 0, -0.1]],
  cheer: [[0, 0, -2.6], [0, 0, 2.6]],
  slump: [[0.3, 0, -0.1], [0.3, 0, 0.1]],
  think: [[0, 0, -0.3], [-2.2, 0, 0.75]],
  carry: [[-1.25, 0, -0.15], [-1.25, 0, 0.15]],
  shrug: [[0, 0, -1.1], [0, 0, 1.1]],
  wave: [[0, 0, -0.3], [0, 0, 2.5]],
  work: [[-1.1, 0, -0.2], [-1.1, 0, 0.2]],
};

const EMOTES = { '!': '#e8483a', '?': '#2f3f73', '♥': '#e8483a', '…': '#1d2747', '♪': '#2a8c86', '💢': '#e8483a', '✓': '#3f9b5a', '✗': '#c0392b' };

export function addCast(kit, L) {
  const { scene, part, geo, C } = kit;
  const people = {}, all = [];
  const ink = (g) => new THREE.Mesh(g, kit.material(C.ink));

  function emoteSprite(symbol) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 128;
    const g = cv.getContext('2d');
    g.fillStyle = '#ffffff'; g.strokeStyle = C.ink; g.lineWidth = 8;
    g.beginPath(); g.arc(64, 58, 46, 0, Math.PI * 2); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(52, 100); g.lineTo(64, 122); g.lineTo(76, 100); g.fill(); g.stroke();
    g.fillStyle = EMOTES[symbol] ?? C.ink; g.font = 'bold 64px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(symbol, 64, 60);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
    s.scale.setScalar(0.85); s.renderOrder = 10; s.userData.live = true;
    return s;
  }

  /**
   * Adds a person and returns its handle.
   *
   * Options: x, z, ry, scale, seated (seat height), skin, outfit, pants, hair, hairStyle (short | bun | bob | bald |
   * cap | curls | long | spiky | ponytail | none), hat (chef | straw | beanie | helmet | crown), glasses, tie, apron,
   * accessory (scarf | radio | badge | bag), face (a FACES name or { brows, mouth, eyes }), id for pick().
   */
  function person(id, o = {}) {
    const { x = 0, z = 0, ry = 0, scale = 1, seated = 0, skin = C.skinA, outfit = C.navy, pants = C.ink, hair = '#3b2a20',
      hairStyle = 'short', hat = null, glasses = false, tie = null, apron = null, accessory = null, face = 'neutral', robe = false } = o;
    const g = new THREE.Group();
    const body = part(geo.capsule(0.42, robe ? 0.75 : 0.55), outfit); body.position.y = 0.95; g.add(body);
    if (apron) { const a = part(geo.box(0.62, 0.72, 0.06), apron, { outline: L.outline ? 0.05 : 0 }); a.position.set(0, 0.86, 0.39); g.add(a);
      const strap = part(geo.box(0.5, 0.06, 0.05), apron, { outline: 0 }); strap.position.set(0, 1.32, 0.35); g.add(strap); }
    if (tie) { const t = part(geo.box(0.12, 0.42, 0.05), tie, { outline: L.outline ? 0.06 : 0 }); t.position.set(0, 1.12, 0.41); g.add(t);
      const col = part(geo.box(0.42, 0.12, 0.08), '#ffffff', { outline: L.outline ? 0.05 : 0 }); col.position.set(0, 1.38, 0.33); g.add(col); }
    const legs = [];
    if (!seated) for (const sx of [-0.18, 0.18]) {
      const leg = new THREE.Group(); leg.position.set(sx, 0.52, 0);
      const l = part(geo.capsule(0.13, 0.28, 4, 8), pants, { outline: 0 }); l.position.y = -0.24; leg.add(l);
      const shoe = part(geo.box(0.22, 0.12, 0.32), C.ink, { outline: 0 }); shoe.position.set(0, -0.48, 0.06); leg.add(shoe);
      g.add(leg); legs.push(leg);
    }
    const head = part(geo.sphere(0.62, 28, 22), skin, { outline: L.outline }); head.position.y = 2.0; g.add(head);
    const hg = new THREE.Group(); hg.position.y = 2.0; g.add(hg);
    const cap = (th, rx, col = hair, r = 0.66) => { const h = part(geo.sphere(r, 24, 16, 0, Math.PI * 2, 0, Math.PI * th), col, { outline: L.outline ? 0.04 : 0 }); h.rotation.x = rx; hg.add(h); return h; };
    if (hairStyle === 'short') cap(0.45, -0.25);
    if (hairStyle === 'bun') { cap(0.42, -0.12); const b = part(geo.sphere(0.27, 14, 12), hair); b.position.set(0, 0.55, -0.35); hg.add(b); }
    if (hairStyle === 'bob') cap(0.55, -0.4, hair, 0.7);
    if (hairStyle === 'long') { cap(0.5, -0.3, hair, 0.69); const back = part(geo.capsule(0.5, 0.55), hair, { outline: L.outline ? 0.03 : 0 }); back.position.set(0, -0.35, -0.22); back.scale.z = 0.6; hg.add(back); }
    if (hairStyle === 'ponytail') { cap(0.45, -0.2); const tail = part(geo.capsule(0.16, 0.45, 4, 10), hair); tail.position.set(0, 0.15, -0.72); tail.rotation.x = 0.6; hg.add(tail); }
    if (hairStyle === 'spiky') { cap(0.4, -0.2); for (let i = 0; i < 6; i++) { const s = part(geo.cone(0.16, 0.42, 8), hair, { outline: 0 }); const a = i / 6 * Math.PI * 2; s.position.set(Math.cos(a) * 0.32, 0.52, Math.sin(a) * 0.3 - 0.05); s.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5); hg.add(s); } }
    if (hairStyle === 'bald') { const h = part(geo.torus(0.5, 0.13, 8, 20, Math.PI * 1.3), '#e8e8e8', { outline: L.outline ? 0.05 : 0 }); h.rotation.set(Math.PI / 2, 0, Math.PI * 0.85); h.position.y = 0.05; hg.add(h); }
    if (hairStyle === 'cap') { cap(0.45, -0.2, o.capColor ?? C.accent); const v = part(geo.cylinder(0.38, 0.38, 0.06, 18, 1, false, 0, Math.PI), o.capColor ?? C.accent); v.position.set(0, 0.2, 0.42); v.rotation.y = Math.PI / 2; hg.add(v); }
    if (hairStyle === 'curls') { cap(0.53, -0.15); for (let i = 0; i < 7; i++) { const c = part(geo.sphere(0.25, 12, 10), hair); c.position.set(Math.cos(i * Math.PI * 2 / 7) * 0.41, 0.43 + (i % 2) * 0.11, Math.sin(i * Math.PI * 2 / 7) * 0.39); hg.add(c); } }
    if (hat === 'chef') { const band = part(geo.cylinder(0.5, 0.5, 0.22, 20), '#ffffff'); band.position.y = 0.5; hg.add(band);
      for (let i = 0; i < 4; i++) { const puff = part(geo.sphere(0.3, 14, 12), '#ffffff', { outline: L.outline ? 0.04 : 0 }); puff.position.set(Math.cos(i * 1.57) * 0.22, 0.85, Math.sin(i * 1.57) * 0.22); hg.add(puff); } }
    if (hat === 'straw') { const brim = part(geo.cylinder(0.95, 0.95, 0.05, 24), '#e7c46a'); brim.position.y = 0.42; hg.add(brim);
      const crown = part(geo.cylinder(0.5, 0.56, 0.32, 20), '#e7c46a'); crown.position.y = 0.6; hg.add(crown);
      const band = part(geo.cylinder(0.565, 0.565, 0.08, 20), C.accent, { outline: 0 }); band.position.y = 0.5; hg.add(band); }
    if (hat === 'beanie') { const b = part(geo.sphere(0.69, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.45), o.hatColor ?? C.accent); b.rotation.x = -0.15; hg.add(b);
      const pom = part(geo.sphere(0.16, 10, 8), '#ffffff'); pom.position.set(0, 0.72, -0.1); hg.add(pom); }
    if (hat === 'helmet') { const b = part(geo.sphere(0.72, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.42), o.hatColor ?? C.accent2); b.rotation.x = -0.12; hg.add(b);
      const ridge = part(geo.box(0.12, 0.12, 1.2), o.hatColor ?? C.accent2, { outline: 0 }); ridge.position.y = 0.62; hg.add(ridge); }
    if (hat === 'crown') { const c = part(geo.cylinder(0.42, 0.42, 0.28, 10, 1, true), C.brass); c.position.y = 0.72; hg.add(c); }
    if (accessory === 'scarf') { const s = part(geo.torus(0.35, 0.11, 8, 18), o.scarfColor ?? '#df9862'); s.rotation.x = Math.PI / 2; s.position.y = 1.46; g.add(s); }
    if (accessory === 'radio') { const r = part(geo.box(0.14, 0.21, 0.08), C.ink, { outline: 0 }); r.position.set(-0.29, 1.37, 0.37); g.add(r); }
    if (accessory === 'badge') { const b = part(geo.box(0.19, 0.24, 0.06), C.glass, { outline: 0 }); b.position.set(0.19, 1.22, 0.38); g.add(b); }
    if (accessory === 'bag') { const b = part(geo.box(0.36, 0.42, 0.2), '#8a5a3a'); b.position.set(0.5, 0.85, 0.05); g.add(b);
      const strap = part(geo.box(0.06, 0.9, 0.06), '#6a4228', { outline: 0 }); strap.position.set(0.1, 1.2, 0.3); strap.rotation.z = 0.55; g.add(strap); }

    const fg = new THREE.Group(); fg.position.set(0, 2.0, 0.56); g.add(fg);
    const eyes = [], closed = [], brows = [];
    for (const sx of [-0.2, 0.2]) {
      const e = ink(geo.sphere(0.075, 10, 8)); e.position.set(sx, 0.05, 0.03); e.scale.y = 1.35; fg.add(e); eyes.push(e);
      const shine = new THREE.Mesh(geo.sphere(0.025, 6, 6), kit.material('#ffffff')); shine.position.set(0.025, 0.04, 0.06); e.add(shine);
      const c = ink(geo.torus(0.07, 0.022, 6, 12, Math.PI)); c.position.set(sx, 0.02, 0.03); c.visible = false; fg.add(c); closed.push(c);
      const br = ink(geo.box(0.2, 0.05, 0.04)); br.position.set(sx, 0.25, 0); br.userData.side = Math.sign(sx); fg.add(br); brows.push(br);
    }
    const mouths = {
      flat: ink(geo.box(0.16, 0.04, 0.04)),
      smile: ink(geo.torus(0.09, 0.025, 6, 12, Math.PI)),
      frown: ink(geo.torus(0.08, 0.025, 6, 12, Math.PI)),
      open: new THREE.Mesh(geo.sphere(0.1, 10, 8), kit.material('#8c2f2a')),
      o: new THREE.Mesh(geo.sphere(0.055, 8, 8), kit.material('#8c2f2a')),
    };
    mouths.smile.rotation.z = Math.PI; mouths.open.scale.set(1.3, 0.9, 0.5);
    for (const [k, m] of Object.entries(mouths)) { m.position.set(0, k === 'frown' ? -0.25 : -0.2, 0); fg.add(m); }
    for (const sx of [-0.33, 0.33]) {
      const ch = new THREE.Mesh(new THREE.CircleGeometry(0.08, 12), new THREE.MeshBasicMaterial({ color: '#f59a8a', transparent: true, opacity: 0.6 }));
      ch.position.set(sx, -0.08, 0.02); fg.add(ch);
    }
    if (glasses) for (const sx of [-0.2, 0.2]) { const r = ink(geo.torus(0.13, 0.025, 6, 18)); r.position.set(sx, 0.05, 0.06); fg.add(r); }
    const drop = part(geo.sphere(0.1, 10, 8), '#9fd8f2', { outline: L.outline ? 0.1 : 0 }); drop.scale.y = 1.5; drop.position.set(0.55, 2.35, 0.3); drop.visible = false; g.add(drop);
    const arms = [];
    for (const side of [-1, 1]) {
      const arm = new THREE.Group(); arm.position.set(side * 0.48, 1.42, 0.05);
      const a = part(geo.capsule(0.12, 0.42, 4, 8), outfit, { outline: L.outline ? 0.06 : 0 }); a.position.y = -0.3; arm.add(a);
      const hand = part(geo.sphere(0.12, 10, 8), skin, { outline: L.outline ? 0.06 : 0 }); hand.position.y = -0.6; arm.add(hand);
      const held = new THREE.Group(); held.position.y = -0.72; arm.add(held); arm.userData.held = held;
      arm.rotation.z = side * 0.3; g.add(arm); arms.push(arm);
    }
    for (const limb of [...arms, ...legs]) kit.bake(limb, new Set([limb.userData.held].filter(Boolean)));
    kit.bake(g, new Set([...arms, ...legs, ...eyes, ...closed, ...brows, ...Object.values(mouths), drop]));
    g.position.set(x, seated, z); g.rotation.y = ry; g.scale.setScalar(scale);
    scene.add(g); kit.pickable(id, g);
    g.userData.height = 2.8; g.userData.ring = 0.9 * scale;
    const p = {
      id, g, base: seated, phase: (all.length * 2.399) % (Math.PI * 2), brows, eyes, closed, mouths, arms, legs, drop, fg,
      tagY: 2.95 * scale + seated, top: 2.66 * scale, pose: 'idle', bounce: 0, talk: 0, mouth: 'flat', eyeMode: 'normal',
      emote: null, emoteT: 0, walk: null, crowd: Boolean(o.crowd),
    };
    p.setFace = (f = 'neutral') => {
      const { brows: b = 0, lift = 0, mouth = 'flat', eyes: mode = 'normal' } = typeof f === 'string' ? FACES[f] ?? FACES.neutral : f;
      p.mouth = mouth; p.eyeMode = mode;
      for (const br of brows) { br.rotation.z = -br.userData.side * b; br.position.y = 0.25 + lift; }
      for (const [k, m] of Object.entries(mouths)) m.visible = k === mouth;
    };
    p.setPose = (pose) => { p.pose = ARMS[pose] ? pose : 'idle'; };
    p.hold = (object) => { const h = arms[1].userData.held; h.clear(); if (object) { object.position.set(0, 0, 0); h.add(object); } };
    p.setFace(face);
    people[id] = p; all.push(p);
    return p;
  }

  const handle = (p) => typeof p === 'string' ? people[p] : p;
  return {
    people, FACES,
    person,
    crowd: () => all.filter((p) => p.crowd),
    /** Makes p speak for `sec` seconds: mouth flaps and the free hand gestures. Others fall quiet. */
    talk(p, sec = 1.4) { for (const other of all) other.talk = 0; handle(p).talk = sec; },
    /** Face, a hop and an optional emote bubble ('!', '?', '♥', '…', '♪', '💢', '✓', '✗') for a beat. */
    react(p, face, { emote, hop = true, sweat } = {}) {
      p = handle(p); p.setFace(face); if (hop) p.bounce = 1; if (sweat !== undefined) p.drop.visible = sweat;
      if (p.emote) { p.emote.removeFromParent(); p.emote = null; }
      if (emote) { p.emote = emoteSprite(emote); scene.add(p.emote); p.emoteT = 1.6; }
    },
    /** Walks p to (x, z) at `speed` units per second, facing the way it goes; resolves on arrival. */
    walkTo(p, x, z, speed = 2.4) {
      p = handle(p);
      return new Promise((resolve) => { p.walk = { from: p.g.position.clone(), to: new THREE.Vector3(x, p.base, z), t: 0, speed, resolve }; });
    },
    /** Rotates p to face a point or another person. */
    face(p, target) {
      p = handle(p); const w = kit.positionOf(target); p.g.rotation.y = Math.atan2(w.x - p.g.position.x, w.z - p.g.position.z);
    },
    figure(p) {
      p = handle(p); const w = kit.positionOf(p), y = p.g.position.y;
      const [hx, top] = kit.project(w.x, y + p.top, w.z); const [, feet] = kit.project(w.x, y, w.z);
      return { x: hx, top, feet };
    },
    stance(p) {
      p = handle(p); const w = kit.positionOf(p), y = p.g.position.y, s = p.g.scale.y;
      return { head: kit.project(w.x, y + p.top, w.z), feet: kit.project(w.x, y + 0.03 * s, w.z), floor: kit.project(w.x, 0, w.z), standing: p.base === 0 };
    },
    animate(time, dt, reduced) {
      const t = L.boil && !reduced ? Math.floor(time * L.boil) / L.boil : time;
      for (const p of all) {
        p.bounce = Math.max(0, p.bounce - dt * 3);
        let stride = 0;
        if (p.walk) {
          const w = p.walk, dist = w.from.distanceTo(w.to);
          w.t = reduced || !dist ? 1 : Math.min(1, w.t + dt * w.speed / dist);
          p.g.position.x = THREE.MathUtils.lerp(w.from.x, w.to.x, w.t); p.g.position.z = THREE.MathUtils.lerp(w.from.z, w.to.z, w.t);
          if (dist) p.g.rotation.y = Math.atan2(w.to.x - w.from.x, w.to.z - w.from.z);
          stride = reduced ? 0 : Math.sin(t * 11);
          if (w.t >= 1) { p.walk = null; w.resolve(); }
        }
        p.g.position.y = p.base + (reduced ? 0 : Math.abs(Math.sin(t * 2.2 + p.phase)) * 0.04 + Math.sin(p.bounce * Math.PI) * 0.35
          + Math.abs(stride) * 0.08);
        p.legs.forEach((leg, i) => { leg.rotation.x = stride * 0.6 * (i ? 1 : -1); });
        const [[lx, ly, lz], [rx, ry, rz]] = ARMS[p.pose];
        const [l, r] = p.arms;
        const wave = reduced ? 0 : Math.sin(t * 12) * 0.2;
        l.rotation.set(lx + (stride ? -stride * 0.5 : 0), ly, lz); r.rotation.set(rx + (stride ? stride * 0.5 : 0), ry, rz);
        if (p.pose === 'cheer') { r.rotation.z += wave; l.rotation.z -= wave; }
        if (p.pose === 'wave' && !reduced) r.rotation.z = 2.5 + Math.sin(t * 9) * 0.35;
        if (p.pose === 'work' && !reduced) { l.rotation.x = -1.1 - Math.max(0, Math.sin(t * 8)) * 0.7; r.rotation.x = -1.1 - Math.max(0, -Math.sin(t * 8)) * 0.7; }
        if (p.talk > 0) {
          if (!reduced) p.talk = Math.max(0, p.talk - dt);
          const open = reduced || Math.floor(t * 9) % 2 === 0;
          for (const [k, m] of Object.entries(p.mouths)) m.visible = k === (open ? 'open' : 'flat');
          if (p.pose === 'idle') r.rotation.set(-0.9 - (reduced ? 0.3 : Math.abs(Math.sin(t * 7)) * 0.6), 0, -0.2);
          if (!reduced) p.g.position.y += Math.abs(Math.sin(t * 9)) * 0.06;
        } else if (p.talked) {
          for (const [k, m] of Object.entries(p.mouths)) m.visible = k === p.mouth;
        }
        p.talked = p.talk > 0;
        const blink = !reduced && p.eyeMode === 'normal' && (t + p.phase * 1.7) % 3.6 < 0.12;
        p.eyes.forEach((e) => { e.visible = p.eyeMode !== 'closed'; e.scale.set(p.eyeMode === 'wide' ? 1.35 : 1, blink ? 0.15 : p.eyeMode === 'wide' ? 1.8 : 1.35, 1); e.position.y = p.eyeMode === 'down' ? 0.0 : 0.05; });
        p.closed.forEach((c) => { c.visible = p.eyeMode === 'closed'; });
        if (p.drop.visible) p.drop.position.y = 2.35 - (reduced ? 0.2 : (t * 0.6 % 1) * 0.4);
        if (p.emote) {
          p.emoteT -= reduced ? 0 : dt;
          const w = kit.positionOf(p);
          p.emote.position.set(w.x + 0.5 * p.g.scale.x, p.g.position.y + p.top + 0.7 + (reduced ? 0 : Math.sin(t * 6) * 0.05), w.z);
          if (p.emoteT <= 0) { p.emote.removeFromParent(); p.emote = null; }
        }
      }
    },
  };
}
