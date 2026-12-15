// Layout for the diorama kit: named slots instead of coordinates, and an audit that names what is wrong
// with a composed scene (overlaps, cut-off or tiny subjects, hidden faces, bare floor) and how to fix it.
//
//   d.room({ w: 16, d: 12 });
//   d.prop('counter', { slot: 'floor', id: 'counter' });
//   d.prop('shelf', { slot: 'back-wall' });
//   d.person('baker', { slot: 'behind:counter' });
//   d.person('customer', { slot: 'front:counter' });
//   d.prop('bread', { slot: 'on:counter' });
//   console.table(d.audit().issues);
import * as THREE from 'three';

export const SLOTS = ['back-wall', 'left-wall', 'corner', 'floor', 'front', 'left', 'right', 'back',
  'behind:<id>', 'front:<id>', 'beside:<id>', 'on:<id>', 'around:<id>'];

// Audit limits. Calibrated in gallery/audit.html: the healthy gallery scenes stay under them, the broken cases trip them.
export const AUDIT = { overlap: 0.15, edge: 0.015, band: 0.075, minHeight: 0.07, bareFloor: 0.45, bareReach: 2.2 };

export function addLayout(kit) {
  const { camera } = kit;
  const items = [];
  let stage = { x0: -8, x1: 8, z0: -6, z1: 6, kind: 'open' };
  const GAP = 0.12;

  const boxOf = (o) => new THREE.Box3().setFromObject(o, true);
  /** Ground footprint: the vertices below `reach` (trunks, legs, walls), not canopies or roofs that overhang. */
  function baseOf(o, reach = 1.25) {
    o.updateMatrixWorld(true);
    const b = new THREE.Box3(), v = new THREE.Vector3(), y0 = boxOf(o).min.y;
    o.traverse((m) => {
      if (!m.isMesh || m.material.side === THREE.BackSide) return;
      const pos = m.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld); if (v.y - y0 < reach) b.expandByPoint(v); }
    });
    return b.isEmpty() ? boxOf(o) : b;
  }
  const hits = (a, b, pad = 0) => a.min.x < b.max.x + pad && a.max.x > b.min.x - pad && a.min.z < b.max.z + pad && a.max.z > b.min.z - pad;
  const solid = () => items.filter((i) => !i.flat && !i.stacked);
  const find = (id) => {
    const it = items.find((i) => i.id === id);
    if (!it) throw new Error(`slot target "${id}" is not placed yet; give that prop or person id "${id}" first`);
    return it;
  };
  const footprint = (it) => it.person ? personBox(it.person) : it.base;
  function personBox(p) {
    const w = p.g.getWorldPosition(new THREE.Vector3()), r = 0.42 * p.g.scale.x;
    return new THREE.Box3(new THREE.Vector3(w.x - r, p.g.position.y, w.z - r), new THREE.Vector3(w.x + r, p.g.position.y + p.top, w.z + r));
  }

  /** Free (x, z) for a half-size (hx, hz) box along candidate points; null when every point collides. */
  function free(points, hx, hz, ignore) {
    for (const [x, z] of points) {
      const b = new THREE.Box3(new THREE.Vector3(x - hx, 0, z - hz), new THREE.Vector3(x + hx, 1, z + hz));
      if (x - hx < stage.x0 - 0.01 || x + hx > stage.x1 + 0.01 || z - hz < stage.z0 - 0.01 || z + hz > stage.z1 + 0.01) continue;
      if (!solid().some((i) => i !== ignore && hits(b, footprint(i), GAP))) return [x, z];
    }
    return null;
  }
  const line = (from, to, step = 0.25) => { const out = []; const n = Math.max(1, Math.round(Math.abs(to - from) / step)); for (let i = 0; i <= n; i++) out.push(from + (to - from) * i / n); return out; };
  const outward = (centre, lo, hi, step = 0.25) => { const out = [centre]; for (let k = step; centre - k >= lo || centre + k <= hi; k += step) { if (centre + k <= hi) out.push(centre + k); if (centre - k >= lo) out.push(centre - k); } return out; };

  /**
   * Resolves a slot for `object` (a built prop group or a person group): turns it to the slot's facing unless
   * `ry` is given, measures it, and returns { x, y, z, ry } for a spot that overlaps nothing already placed.
   * Throws an Error that names the slot and what to try instead when there is no room.
   */
  function spot(slot, object, { ry } = {}) {
    const [name, target] = slot.split(':');
    const t = target ? find(target) : null;
    const tb = t ? footprint(t) : null;
    let facing = ry;
    const turn = (r) => { if (facing === undefined) facing = r; };
    const tc = tb ? tb.getCenter(new THREE.Vector3()) : null;
    if (name === 'left-wall') turn(Math.PI / 2);
    else if (name === 'behind') turn(0);
    else if (name === 'front' && t) turn(Math.PI);
    else turn(0);
    object.position.set(0, 0, 0); object.rotation.y = facing; object.updateMatrixWorld(true);
    const own = baseOf(object);
    const hx = (own.max.x - own.min.x) / 2, hz = (own.max.z - own.min.z) / 2, ox = (own.max.x + own.min.x) / 2, oz = (own.max.z + own.min.z) / 2;
    const { x0, x1, z0, z1 } = stage;
    let pts = [], y = 0;
    const midX = (x0 + x1) / 2;
    switch (name) {
      case 'back-wall': case 'back': pts = outward(midX, x0 + hx, x1 - hx).map((x) => [x, z0 + hz + 0.05]); break;
      case 'left-wall': case 'left': pts = line(z0 + hz + 0.05, z1 - hz).map((z) => [x0 + hx + 0.05, z]); break;
      case 'right': pts = line(z0 + hz + 0.05, z1 - hz).map((z) => [x1 - hx - 0.05, z]); break;
      case 'corner': pts = [[x0 + hx + 0.1, z0 + hz + 0.1], [x1 - hx - 0.1, z0 + hz + 0.1], [x0 + hx + 0.1, z1 - hz - 1.5]]; break;
      case 'front':
        if (t) { pts = outward(tc.x, tb.min.x, tb.max.x).map((x) => [x, tb.max.z + hz + 0.25]);
          if (object.userData.person) facing = Math.PI; break; }
        pts = outward(midX, x0 + hx, x1 - hx).map((x) => [x, z1 - hz - 1.2]); break;
      case 'behind': pts = outward(tc.x, tb.min.x - hx, tb.max.x + hx).map((x) => [x, tb.min.z - hz - 0.15]); break;
      case 'beside': pts = [...line(tc.z, tc.z).map((z) => [tb.max.x + hx + 0.2, z]), [tb.min.x - hx - 0.2, tc.z],
        [tb.max.x + hx + 0.2, tc.z + 1], [tb.min.x - hx - 0.2, tc.z + 1]]; break;
      case 'around': {
        const sides = [[tc.x, tb.max.z + hz + GAP + 0.06, Math.PI], [tc.x, tb.min.z - hz - GAP - 0.06, 0], [tb.min.x - hx - GAP - 0.06, tc.z, Math.PI / 2], [tb.max.x + hx + GAP + 0.06, tc.z, -Math.PI / 2]];
        for (const [x, z, r] of sides) { if (free([[x, z]], hx, hz)) { facing = ry ?? r; if (facing !== object.rotation.y) { object.rotation.y = facing; } return { x: x - ox, y: 0, z: z - oz, ry: facing }; } }
        break;
      }
      case 'on': {
        y = tb.max.y;
        const span = Math.max(0, (tb.max.x - tb.min.x) / 2 - hx - 0.05);
        const taken = items.filter((i) => i.stacked === target).map((i) => i.base);
        for (const x of outward(tc.x, tc.x - span, tc.x + span, 0.15)) {
          const b = new THREE.Box3(new THREE.Vector3(x - hx, 0, tc.z - hz), new THREE.Vector3(x + hx, 1, tc.z + hz));
          if (!taken.some((o) => hits(b, o, 0.04))) return { x: x - ox, y, z: tc.z - oz, ry: facing };
        }
        throw new Error(`no room left on top of "${target}" for this ${hx * 2 < 0.4 ? 'small' : 'wide'} item; put it on another surface or use a smaller prop`);
      }
      case 'floor': case 'center': default: {
        const cz = (z0 + z1) / 2;
        for (const r of line(0, Math.max(x1 - x0, z1 - z0) / 2, 0.5)) {
          for (let a = 0; a < 16; a++) { const ang = a / 16 * Math.PI * 2; pts.push([midX + Math.cos(ang) * r, cz + Math.sin(ang) * r * 0.7]); }
        }
      }
    }
    if (name === 'around') throw new Error(`no free side around "${target}"; use beside:${target} or a bigger table`);
    if (name === 'front' && t && object.userData.person) {
      // People in front of something turn three quarters toward the camera so their faces still show.
      facing = ry ?? Math.PI * 0.8; object.rotation.y = facing;
    }
    const got = free(pts, hx, hz);
    if (!got) throw new Error(`no free spot at "${slot}" for something ${(hx * 2).toFixed(1)} wide; try ${name === 'back-wall' ? 'left-wall' : 'floor'}, a smaller size, or a bigger room`);
    return { x: got[0] - ox, y, z: got[1] - oz, ry: facing };
  }


  // ---------- audit ----------
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const label = (it) => it.id ? `"${it.id}"` : `a ${it.kind}`;
  function screenBox(b) {
    let x0 = 1, x1 = 0, y0 = 1, y1 = 0;
    for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) {
      const [u, v] = kit.project(x, y, z); x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v);
    }
    return { x0, x1, y0, y1 };
  }
  const blocks = (o) => o.isMesh && o.visible && !o.userData.live && !(o.material.transparent && o.material.opacity < 1) && !o.isSprite;
  function owner(o) { for (; o; o = o.parent) { const it = items.find((i) => (i.person?.g ?? i.obj) === o); if (it) return it; } return null; }

  /**
   * Checks the composed scene from the current camera. Returns { ok, issues: [{ severity, code, message }] };
   * ok is false when any issue has severity 'fail'. Run it after bake() and view().
   */
  function audit({ bands = AUDIT.band } = {}) {
    kit.scene.updateMatrixWorld(true); camera.updateMatrixWorld(true);
    const issues = [];
    const add = (severity, code, message) => issues.push({ severity, code, message });
    const solids = items.filter((i) => !i.flat && !i.stacked);
    for (let a = 0; a < solids.length; a++) for (let b = a + 1; b < solids.length; b++) {
      const A = solids[a], B = solids[b];
      if ((A.person?.base > 0 && B.seat) || (B.person?.base > 0 && A.seat)) continue;
      const pa = footprint(A), pb = footprint(B);
      const dx = Math.min(pa.max.x, pb.max.x) - Math.max(pa.min.x, pb.min.x), dz = Math.min(pa.max.z, pb.max.z) - Math.max(pa.min.z, pb.min.z);
      if (dx > AUDIT.overlap && dz > AUDIT.overlap) add('fail', 'overlap', `${label(A)} and ${label(B)} pass through each other near x ${((pa.min.x + pa.max.x) / 2).toFixed(1)}, z ${((pa.min.z + pa.max.z) / 2).toFixed(1)}; place one with a slot so they keep apart`);
    }
    for (const it of items.filter((i) => i.id || i.person)) {
      const s = screenBox(it.person ? personBox(it.person) : it.box);
      const cut = s.x0 < AUDIT.edge ? 'left' : s.x1 > 1 - AUDIT.edge ? 'right' : s.y1 > 1 - AUDIT.edge ? 'bottom' : null;
      const shown = (Math.min(1, s.x1) - Math.max(0, s.x0)) / Math.max(1e-6, s.x1 - s.x0) * (Math.min(1, s.y1) - Math.max(0, s.y0)) / Math.max(1e-6, s.y1 - s.y0);
      // A person cut by the frame always fails; a big prop may crop at the edge as long as most of it shows.
      if (cut && (it.person || shown < 0.5)) add('fail', 'offscreen', `${label(it)} is cut off by the ${cut} edge of the screen; move it toward the middle of the stage`);
      else if (s.y0 < bands) add('fail', 'under-hud', `the top of ${label(it)} sits under the top HUD band; move it forward (larger z) or lower the shot`);
      const size = it.person ? s.y1 - s.y0 : Math.max(s.y1 - s.y0, (s.x1 - s.x0) * innerWidth / innerHeight);
      if (size < AUDIT.minHeight) add('fail', 'tiny', `${label(it)} is only ${Math.round(size * 100)}% of the screen tall; bring it forward or scale it up`);
    }
    const occluders = []; kit.scene.traverse((o) => { if (blocks(o)) occluders.push(o); });
    for (const it of items.filter((i) => i.person)) {
      const p = it.person, w = p.g.getWorldPosition(new THREE.Vector3());
      const head = new THREE.Vector3(w.x, p.g.position.y + p.top - 0.55 * p.g.scale.y, w.z);
      const dir = head.clone().sub(camera.position); const dist = dir.length(); dir.normalize();
      ray.set(camera.position, dir); ray.far = dist - 0.7 * p.g.scale.y;
      const hit = ray.intersectObjects(occluders, false).find((h) => owner(h.object) !== it);
      if (hit) { const by = owner(hit.object); add('fail', 'hidden-face', `the face of ${label(it)} is hidden behind ${by ? label(by) : 'the scenery'}; move ${label(it)} or the thing in front`); }
      const toCam = camera.position.clone().sub(w).setY(0).normalize();
      const fwd = new THREE.Vector3(Math.sin(p.g.rotation.y), 0, Math.cos(p.g.rotation.y));
      if (fwd.dot(toCam) < -0.5 && it.id) add('warn', 'back-turned', `only the back of ${label(it)}'s head shows; turn them partly toward the camera if they speak or react`);
    }
    let seen = 0, bare = 0; const bareAt = { left: 0, middle: 0, right: 0 };
    const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), at = new THREE.Vector3();
    const reach = solids.map(footprint).concat(items.filter((i) => i.flat).map((i) => i.base));
    for (let gx = 0; gx < 16; gx++) for (let gy = 0; gy < 10; gy++) {
      const u = (gx + 0.5) / 16, v = bands + (gy + 0.5) / 10 * (1 - 2 * bands);
      ndc.set(u * 2 - 1, -(v * 2 - 1)); ray.setFromCamera(ndc, camera); ray.far = Infinity;
      if (!ray.ray.intersectPlane(floor, at)) continue;
      if (at.x < stage.x0 || at.x > stage.x1 || at.z < stage.z0 || at.z > stage.z1) continue;
      seen++;
      const near = reach.some((b) => at.x > b.min.x - AUDIT.bareReach && at.x < b.max.x + AUDIT.bareReach && at.z > b.min.z - AUDIT.bareReach && at.z < b.max.z + AUDIT.bareReach);
      if (!near) { bare++; bareAt[u < 0.34 ? 'left' : u < 0.67 ? 'middle' : 'right']++; }
    }
    const share = seen ? bare / seen : 0;
    if (share > AUDIT.bareFloor) {
      const where = Object.entries(bareAt).sort((a, b) => b[1] - a[1])[0][0];
      add('fail', 'bare-floor', `${Math.round(share * 100)}% of the visible floor is empty, mostly on the ${where}; add props there (slot "floor", "front" or a wall) or make the room smaller`);
    }
    return { ok: !issues.some((i) => i.severity === 'fail'), bareFloor: Number(share.toFixed(2)), issues };
  }

  return {
    SLOTS, spot, audit, layoutItems: items,
    /** Records a placed prop or person so later slots avoid it and audit() checks it. */
    register(entry) { if (entry.obj) { entry.box = boxOf(entry.obj); entry.base = baseOf(entry.obj); } items.push(entry); return entry; },
    setStage(s) { stage = { ...stage, ...s }; },
    get stage() { return stage; },
  };
}
