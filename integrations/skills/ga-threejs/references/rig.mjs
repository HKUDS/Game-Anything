// Standalone, dependency-injected Three.js forms and two-link mechanisms.
export function rig(T, kit, options = {}) {
  if (!kit?.scene?.isObject3D) throw new TypeError('rig requires kit.scene');
  if (options.groundY !== undefined && !Number.isFinite(options.groundY)) throw new TypeError('groundY must be finite');
  const scene = kit.scene, issues = [], objects = new Map(), chains = [], forms = [];
  const geometries = new Set(), materials = new Set();
  let disposed = false, serial = 0, clock = 0;
  const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
  const triple = a => Array.isArray(a) && a.length === 3 && a.every(Number.isFinite);
  function fail(id, path, message) {
    issues.push({ code: 'invalid-input', object: id, path, message, time: clock });
    throw new TypeError(`${id}.${path}: ${message}`);
  }
  function checkColor(id, color) {
    if (color !== undefined && !(Number.isInteger(color) && color >= 0 && color <= 0xffffff) &&
      !(typeof color === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(color))) fail(id, 'color', 'Use a numeric RGB hex or #RGB/#RRGGBB');
  }
  function checkId(id) {
    if (disposed) throw new Error('rig is disposed');
    if (typeof id !== 'string' || !id.trim() || objects.has(id)) fail(id, 'id', 'Use a unique nonempty ID');
  }
  function attached(node) {
    const seen = new Set();
    for (let p = node; p; p = p.parent) {
      if (seen.has(p)) return false;
      if (p === scene) return true;
      seen.add(p);
    }
    return false;
  }
  function material(color, surface) {
    const m = new T.MeshStandardMaterial({ color, roughness: surface === 'soft' ? .94 : surface === 'wood' ? .78 : .38,
      metalness: surface === 'painted-metal' ? .32 : 0 });
    materials.add(m); return m;
  }
  function mesh(parent, geometry, mat, at = [0, 0, 0], size) {
    geometries.add(geometry);
    const m = new T.Mesh(geometry, mat); m.position.set(...at);
    if (size) m.scale.set(...size);
    m.castShadow = m.receiveShadow = true; parent.add(m); return m;
  }
  function ball(parent, mat, at, size) { return mesh(parent, new T.SphereGeometry(.5, 24, 16), mat, at, size); }
  function casing(w, h, d, radius = .12) {
    const r = Math.min(w, h, d) * radius, b = r * .5;
    const x = w / 2 - b, y = h / 2 - b, k = r - b, s = new T.Shape();
    s.moveTo(-x + k, -y); s.lineTo(x - k, -y); s.quadraticCurveTo(x, -y, x, -y + k);
    s.lineTo(x, y - k); s.quadraticCurveTo(x, y, x - k, y);
    s.lineTo(-x + k, y); s.quadraticCurveTo(-x, y, -x, y - k);
    s.lineTo(-x, -y + k); s.quadraticCurveTo(-x, -y, -x + k, -y);
    return new T.ExtrudeGeometry(s, { depth: d - 2 * b, bevelEnabled: true, bevelSize: b,
      bevelThickness: b, bevelSegments: 3, curveSegments: 6 }).center();
  }
  function form(id, opts = {}) {
    checkId(id); checkColor(id, opts.color);
    const profile = opts.profile ?? 'round', surface = opts.surface ?? 'painted-metal';
    if (!['wide', 'faceted', 'round', 'tall', 'shell'].includes(profile)) fail(id, 'profile', 'Unknown profile');
    if (!['painted-metal', 'wood', 'soft'].includes(surface)) fail(id, 'surface', 'Unknown surface');
    const defaults = { wide: [2.4, .9, 1.6], faceted: [.9, 1.1, .9], round: [1.3, 1.3, 1.3], tall: [1, 2.4, 1], shell: [1.8, 1.2, 1.5] };
    const size = opts.size ?? defaults[profile];
    if (!triple(size) || size.some(n => n <= 0)) fail(id, 'size', 'Use positive full dimensions');
    if (opts.at !== undefined && !triple(opts.at)) fail(id, 'at', 'Use a finite [x,y,z] centre');
    const support = opts.support === undefined ? 'ground' : opts.support;
    if (support !== 'ground' && support !== null && (!support?.isObject3D || !attached(support)))
      fail(id, 'support', 'Support must belong to this scene; use null for explicit suspension');
    const [w, h, d] = size, g = new T.Group(); g.name = id;
    const main = material(opts.color ?? 0xb76e47, surface), dark = material(new T.Color(opts.color ?? 0xb76e47).multiplyScalar(.43), surface);
    const trim = material(0xd8bc86, surface);
    if (profile === 'wide') {
      mesh(g, casing(w, h * .72, d), main, [0, h * .04, 0]);
      mesh(g, casing(w * .87, h * .2, d * .86), dark, [0, -h * .4, 0]);
      mesh(g, casing(w * .76, h * .12, d * .72), trim, [0, h * .44, 0]);
      if(opts.detail!==false){
        mesh(g,casing(w*.68,h*.33,d*.052),dark,[0,h*.04,d*.5]);
        for(let i=-2;i<=2;i++)mesh(g,casing(w*.06,h*.23,d*.035),trim,[i*w*.106,h*.04,d*.53]);
        for(const side of [-1,1])for(const y of [-.19,.27])ball(g,trim,[w*.413*side,h*y,d*.498],[w*.054,w*.054,w*.036]);
      }
      for (const x of [-1, 1]) mesh(g, casing(w * .09, h * .24, d * .62), dark, [x * w * .43, h * .12, 0]);
    } else if (profile === 'tall') {
      mesh(g, casing(w, h * .14, d), dark, [0, -h * .43, 0]);
      mesh(g, new T.CylinderGeometry(.33, .46, .72, 8), main, [0, 0, 0], [w, h, d]);
      mesh(g, casing(w * .8, h * .16, d * .8), main, [0, h * .42, 0]);
      for (const x of [-1, 1]) mesh(g, casing(w * .08, h * .59, d * .08), trim, [x * w * .3, 0, d * .33]);
    } else if (profile === 'faceted') {
      const geo = new T.IcosahedronGeometry(1, 0); geo.computeBoundingBox();
      const span = geo.boundingBox.getSize(V()); geo.scale(w / span.x, h / span.y, d / span.z);
      mesh(g, geo, main);
      mesh(g, casing(w * .5, h * .08, d * .5), dark, [0, -h * .46, 0]);
    } else if (profile === 'shell') {
      // An open arch, rather than another closed ellipsoid: real negative space.
      const points = [];
      for (let i = 0; i <= 24; i++) { const a = Math.PI * i / 24; points.push(new T.Vector2(Math.cos(a) * w * .5, Math.sin(a) * h - h * .5)); }
      const s = new T.Shape(); s.moveTo(points[0].x, points[0].y);
      for (const p of points.slice(1)) s.lineTo(p.x, p.y);
      for (let i = 24; i >= 0; i--) { const a = Math.PI * i / 24; s.lineTo(Math.cos(a) * w * .37, Math.sin(a) * h * .72 - h * .5); }
      s.closePath();
      mesh(g, new T.ExtrudeGeometry(s, { depth: d * .96, bevelEnabled: false, curveSegments: 24 }).translate(0, 0, -d * .48), main);
      for (const x of [-1, 1]) mesh(g, casing(w * .2, h * .1, d), dark, [x * w * .4, -h * .45, 0]);
    } else {
      ball(g, main, [0, 0, 0], [w, h, d]);
      mesh(g, new T.TorusGeometry(1, .045, 8, 48), trim, [0, 0, 0], [w * .47, h * .47, Math.min(w, d) * .47]);
    }
    g.top = new T.Object3D(); g.top.name = `${id}.top`; g.top.position.y = h / 2; g.add(g.top);
    g.userData.rig = { id, profile, size: [...size], surface, coordinateSpace: 'scene', support: support === 'ground' ? 'ground' : support?.name ?? null };
    scene.add(g);
    const entry = { g, support, automatic: opts.at === undefined, h };
    if (opts.at) g.position.set(...opts.at);
    else if (support === 'ground') g.position.y = (options.groundY ?? -1.64) + h / 2;
    else if (support) placeSupport(entry);
    objects.set(id, g); forms.push(entry); return g;
  }
  function placeSupport({ g, support, h }) {
    const p = support.getWorldPosition(V()); scene.worldToLocal(p); g.position.copy(p); g.position.y += h / 2;
  }
  // Scene and root transforms must be similarities: shear/nonuniform scaling would
  // invalidate locked world bone lengths. Reject them rather than distort the rig.
  function similarity(node) {
    node.updateWorldMatrix(true, false);
    const e = node.matrixWorld.elements, a = V(e[0], e[1], e[2]), b = V(e[4], e[5], e[6]), c = V(e[8], e[9], e[10]);
    const n = a.length();
    return n > 1e-8 && Math.abs(b.length() / n - 1) < 1e-5 && Math.abs(c.length() / n - 1) < 1e-5 &&
      Math.abs(a.dot(b) / n ** 2) < 1e-5 && Math.abs(a.dot(c) / n ** 2) < 1e-5 && Math.abs(b.dot(c) / n ** 2) < 1e-5 && node.matrixWorld.determinant() > 0;
  }
  function chain(id, opts = {}) {
    checkId(id); checkColor(id, opts.color);
    const root = opts.root, weights = opts.segments ?? [3, 2], length = opts.length ?? 3, end = opts.end ?? 'pinch';
    if (!root?.isObject3D || !attached(root)) fail(id, 'root', 'Root must belong to this scene');
    if (!similarity(root) || !similarity(scene)) fail(id, 'root.scale', 'Use positive uniform scale without shear');
    if (!Array.isArray(weights) || weights.length !== 2 || weights.some(n => !Number.isFinite(n) || n <= 0) || !Number.isFinite(length) || length <= 0)
      fail(id, 'segments', 'Use two positive weights and a positive total length');
    if (!['pinch', 'hammer', 'pad'].includes(end)) fail(id, 'end', 'Unknown end effector');
    if (opts.pole !== undefined && !triple(opts.pole)) fail(id, 'pole', 'Use a finite world bend direction');
    const limits = opts.elbow ?? [0, Math.PI];
    if (!Array.isArray(limits) || limits.length !== 2 || !limits.every(Number.isFinite) || limits[0] < 0 || limits[1] > Math.PI || limits[0] > limits[1])
      fail(id, 'elbow', 'Use [minimum, maximum] bend radians in [0, PI]; zero is straight');
    const a = length * weights[0] / (weights[0] + weights[1]), b = length - a;
    const reach = angle => Math.sqrt(Math.max(0, a * a + b * b + 2 * a * b * Math.cos(angle)));
    const minReach = Math.max(1e-8, reach(limits[1])), maxReach = reach(limits[0]);
    if (maxReach < 1e-8) fail(id, 'elbow', 'A fully folded zero-length reach is singular');
    const g = new T.Group(); g.name = id; scene.add(g);
    const main = material(opts.color ?? 0x819e91, 'painted-metal'), dark = material(0x343c3e, 'painted-metal'), accent = material(0xe2bd78, 'painted-metal');
    const rods = [a, b].map(l => mesh(g, casing(length * .105, l, length * .13), main));
    const joints = [0, 1, 2].map(() => ball(g, dark, [0, 0, 0], [length * .19, length * .19, length * .19]));
    // Detail belongs to the moving part's local frame. Bearing faces stay concentric
    // with the hinge even if a link's parent is rotated or scaled.
    if(opts.detail!==false){
      const steel=material(0xc8dadd,'painted-metal'), inlay=material(0x163744,'painted-metal');
      const disc=(parent,mat,z,r,d,n=24)=>{
        const part=mesh(parent,new T.CylinderGeometry(r,r,d,n),mat,[0,0,z]);
        part.rotation.x=Math.PI/2;
      };
      for(const j of joints)for(const side of [-1,1]){
        disc(j,main,side*.28,.433,.2);
        disc(j,accent,side*.39,.31,.13);
        disc(j,inlay,side*.47,.218,.09);
        disc(j,steel,side*.52,.142,.07,6);
        mesh(j,casing(.154,.035,.018),dark,[0,0,side*.56]).rotation.z=-.56;
      }
      rods.forEach((part,i)=>{
        const span=[a,b][i],d=length;
        if(span<.25*d)return;
        for(const side of [-1,1]){
          mesh(part,casing(.108*d,.034*d,.135*d),accent,[0,side*(span*.5-d*.115),0]);
          mesh(part,casing(.064*d,span*.39,d*.008),inlay,[0,0,side*d*.065]);
          mesh(part,casing(.026*d,span*.29,d*.008),steel,[0,0,side*d*.07]);
        }
        const hose=mesh(part,new T.CylinderGeometry(d*.016,d*.016,span*.8,12),dark,[d*.068,0,0]);
        for(const side of [-1,1])mesh(hose,new T.CylinderGeometry(d*.023,d*.023,span*.19,16),accent,[0,side*span*.28,0]);
      });
    }
    const tool = new T.Group(); g.add(tool);
    const tip = new T.Object3D(); tip.name = `${id}.tip`; tool.add(tip);
    mesh(tool, casing(length * .16, length * .1, length * .14), dark, [0, length * .17, 0]);
    const jaws = [];
    if (end === 'pinch') {
      for (const sign of [-1, 1]) {
        const jaw = new T.Group(); tool.add(jaw); jaw.userData.sign = sign;
        mesh(jaw, casing(length * .065, length * .18, length * .08), main, [0, length * .09, 0]);
        mesh(jaw, casing(length * .09, length * .04, length * .09), accent, [-sign * length * .025, length * .015, 0]); jaws.push(jaw);
      }
    } else if (end === 'hammer') mesh(tool, casing(length * .34, length * .17, length * .17), main, [0, length * .085, 0]);
    else mesh(tool, new T.CylinderGeometry(length * .15, length * .15, length * .06, 32), accent, [0, length * .03, 0]);
    if(end==='hammer'&&opts.detail!==false){
      for(const side of [-1,1]){
        mesh(tool,casing(length*.045,length*.176,length*.176),accent,[side*length*.143,length*.09,0]);
        mesh(tool,casing(length*.055,length*.148,length*.146),dark,[side*length*.181,length*.084,0]);
      }
      mesh(tool,casing(length*.26,length*.023,length*.165),dark,[0,length*.012,0]);
    }
    let job = null;
    const toolOffset = V(0, length * .22, 0);
    const home = () => root.getWorldPosition(V()).add(V(length * .55, length * .3, 0).applyQuaternion(root.getWorldQuaternion(new T.Quaternion())));
    function pose(target, closure = 0) {
      if (!attached(root) || !similarity(root) || !similarity(scene)) { fail(id, 'root.scale', 'Root detached, mirrored, sheared or nonuniformly scaled'); }
      const origin = root.getWorldPosition(V()), direction = target.clone().add(toolOffset).sub(origin), requested = direction.length();
      if (requested < 1e-9) direction.set(1, 0, 0); else direction.divideScalar(requested);
      const distance = Math.max(minReach, Math.min(maxReach, requested));
      const pole = V(...(opts.pole ?? [0, 1, 0])); pole.addScaledVector(direction, -pole.dot(direction));
      if (pole.lengthSq() < 1e-10) { pole.set(0, 0, 1); pole.addScaledVector(direction, -pole.dot(direction)); }
      pole.normalize();
      const along = (a * a - b * b + distance * distance) / (2 * distance);
      const elbow = origin.clone().addScaledVector(direction, along).addScaledVector(pole, Math.sqrt(Math.max(0, a * a - along * along)));
      const wrist = origin.clone().addScaledVector(direction, distance);
      const actual = wrist.clone().sub(toolOffset);
      const points = [origin, elbow, wrist].map(p => g.worldToLocal(p.clone()));
      for (let i = 0; i < 2; i++) {
        rods[i].position.copy(points[i]).lerp(points[i + 1], .5);
        rods[i].quaternion.setFromUnitVectors(V(0, 1, 0), points[i + 1].clone().sub(points[i]).normalize());
        // Compensate scene's uniform scale; lengths are locked in world units.
        rods[i].scale.setScalar(1 / scene.getWorldScale(V()).x);
      }
      joints.forEach((j, i) => { j.position.copy(points[i]); j.scale.setScalar(length * .19 / scene.getWorldScale(V()).x); });
      tool.position.copy(g.worldToLocal(actual.clone())); tool.scale.setScalar(1 / scene.getWorldScale(V()).x);
      tool.quaternion.copy(scene.getWorldQuaternion(new T.Quaternion()).invert());
      for (const jaw of jaws) jaw.position.x = jaw.userData.sign * length * (.095 - closure * .055);
      g.updateWorldMatrix(true, true); return actual;
    }
    function cancel() { const old = job; job = null; if (old) old.event.cancelled = true; return !!old; }
    const api = { tip, group: g, lengths: [a, b], get busy() { return !!job; }, cancel,
      act(request = {}) {
        if (disposed) throw new Error('rig is disposed');
        if (!request.target?.isVector3 || ![request.target.x, request.target.y, request.target.z].every(Number.isFinite)) fail(id, 'target', 'Use a finite world Vector3');
        if (request.contact !== undefined && typeof request.contact !== 'function') fail(id, 'contact', 'Use a function');
        if (request.weight !== undefined && !['heavy', 'light'].includes(request.weight)) fail(id, 'weight', 'Use heavy or light');
        if (job) return false;
        const target = request.target.clone(), start = tip.getWorldPosition(V()), heavy = request.weight === 'heavy';
        const event = { id: `${id}:${++serial}`, object: id, requested: target.clone(), startedAt: clock, contactAt: null, cancelled: false, coordinateSpace: 'world' };
        job = { target, start, event, elapsed: 0, impact: heavy ? .58 : .24, duration: heavy ? 1.18 : .57, callback: request.contact, fired: false };
        pose(start.clone().add(V(0, length * .025, 0))); return event;
      },
      reset() { cancel(); pose(home()); },
      update(dt) {
        if (!job) { pose(home()); return; }
        const current = job; current.elapsed += dt;
        const { elapsed, impact, duration, start, target } = current;
        if (!current.fired && elapsed >= impact) {
          const actual = pose(target, 1); current.fired = true;
          current.event.contactAt = current.event.startedAt + impact; current.event.actual = actual.clone();
          const gap = actual.distanceTo(target); current.event.gap = gap;
          if (gap > 1e-5) issues.push({ code: 'unreachable', object: id, path: `${id}.tip`, action: current.event.id, time: current.event.contactAt,
            coordinateSpace: 'world', expected: target.toArray(), actual: actual.toArray(), gap, message: 'Target outside locked bone reach or elbow limits; use actual contact position' });
          current.callback?.(actual.clone(), current.event);
          if (job !== current) return;
        }
        if (elapsed >= duration) { job = null; pose(home()); return; }
        if (elapsed < impact) {
          const p = elapsed / impact, anticipation = .25;
          const lift = start.clone().add(V(0, length * .12, 0));
          const u = p < anticipation ? p / anticipation : (p - anticipation) / (1 - anticipation);
          pose((p < anticipation ? start.clone().lerp(lift, u * u * (3 - 2 * u)) : lift.lerp(target, u * u)), p * .45);
        } else {
          const u = (elapsed - impact) / (duration - impact), smooth = u * u * (3 - 2 * u);
          pose(target.clone().lerp(home(), smooth), 1 - smooth);
        }
      }
    };
    objects.set(id, api); chains.push(api); pose(home()); return api;
  }
  function tick(t, dt) {
    if (disposed) return;
    if (!Number.isFinite(t) || !Number.isFinite(dt) || dt < 0) fail('rig', 'tick', 'Use finite time and nonnegative delta seconds');
    clock = t;
    for (const f of forms) if (f.automatic && f.support?.isObject3D) {
      if (!attached(f.support)) fail(f.g.name, 'support', 'Support detached from scene');
      placeSupport(f);
    }
    for (const c of chains) c.update(dt);
  }
  function reset() { if (!disposed) for (const c of chains) c.reset(); }
  function dispose() {
    if (disposed) return;
    for (const c of chains) { c.cancel(); c.group.removeFromParent(); }
    for (const f of forms) f.g.removeFromParent();
    for (const g of geometries) g.dispose(); for (const m of materials) m.dispose();
    objects.clear(); disposed = true;
  }
  return { form, chain, tick, reset, issues, dispose };
}
