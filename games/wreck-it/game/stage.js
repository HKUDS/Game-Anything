import { endingShot } from './shorts.js'
import { weather } from './weather.js'
import * as T from './vendor/three.js'
import { swingPose } from './strike.js'
import { V, makeItem, worker, escapeShot, easeAt, dispose, particle, setDamage, platform } from './art.js'
import { pitch, partName, H } from './physics.js'
import { Walker } from './walk.js'
const clamp = (v, low, high) => Math.min(high, Math.max(low, v))
function smootherstep(value, start, end) {
  const u = clamp((value - start) / (end - start), 0, 1)
  return u * u * u * (u * (u * 6 - 15) + 10)
}

export function stage(canvas) {
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'high-performance',
  })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  const scene = new T.Scene(),
    overview = new T.OrthographicCamera(-8, 8, 6, -6, 0.1, 120),
    follow = new T.PerspectiveCamera(52, 1, 0.065, 110),
    walk = new Walker()
  const sky = weather(scene)
  let camera = overview
  const light = new T.DirectionalLight(0xffefd7, 2.27)
  light.position.set(-5, 13, 7)
  light.castShadow = true
  light.shadow.mapSize.set(2048, 2048)
  Object.assign(light.shadow.camera, { left: -10, right: 10, top: 11, bottom: -9, near: 0.1, far: 38 })
  light.shadow.normalBias = 0.017
  light.shadow.bias = -0.00021
  light.shadow.radius = 4
  const rim = new T.DirectionalLight(0xfff2de, 1.09)
  rim.position.set(2, 6, -7)
  const floor = new T.Mesh(
    new T.PlaneGeometry(150, 150),
    new T.ShadowMaterial({ opacity: 0.19, color: 0x4b341a }),
  )
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -0.85
  floor.receiveShadow = true
  const crew = worker(),
    lift = platform()
  scene.add(lift)
  let recovery = null,
    kick = 0,
    shoulder = 0,
    framing = null
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let closeScene, closeCamera, animateEscape, animateEnding, escapeGroup, endingGroup
  function drawShort(time, ending, equipped, giant) {
    const escaping = !ending
    if (!closeScene) {
      closeScene = new T.Scene()
      closeCamera = overview.clone()
      const ground = floor.clone()
      ground.position.y = 0
      closeScene.add(ground, light.clone(), rim.clone(), new T.HemisphereLight(0xfffaff, 0xffdfc6, 1.7))
      escapeGroup = new T.Group()
      endingGroup = new T.Group()
      closeScene.add(escapeGroup, endingGroup)
    }
    escapeGroup.visible = escaping
    endingGroup.visible = !escaping
    const reaction = escaping || reduced.matches ? 0 : smootherstep(time, .97, 1.21)
    const zoom = reduced.matches ? 1 : 1.13 - 0.13 * smootherstep(time, 0, 0.24) - 0.135 * reaction
    // Open up the frame for the arc, leaving space on the left before release.
    const toss = reduced.matches ? 1 : smootherstep(time, 0.44, 1.07)
    const span = escaping
      ? reduced.matches ? 8.8 : equipped ? 3.55 + 3.58 * toss : 3.08 + 3.14 * toss
      : (ending === 'tumble' || ending === 'gust' ? 3.95 : 2.85)
    const height = Math.max(escaping ? 3.45 + 0.95 * toss : 3.1, span * innerHeight / innerWidth) * zoom
    const width = height * innerWidth / innerHeight
    const pan = escaping && !reduced.matches ? smootherstep(time, 0.76, 1.66) : 0
    let x = 0
    if (escaping) {
      // Track the high arc after the sprint starts, then catch the first bounce.
      const lead = 0.12 + 0.58 * easeAt(time, 0.2, 0.57)
      const follow = easeAt(time, 0.79, 1.81)
      x = reduced.matches ? -2.65 : -lead - (equipped ? 4.12 : 3.75) * follow
    } else if (ending === 'gust') x = 0.45 * reaction
    else if (ending === 'tumble') x = -0.32 * reaction
    closeCamera.position.set(x, 2.54, 10)
    closeCamera.lookAt(x, 1.02 - 0.09 * reaction + (escaping ? 0.54 * toss - 0.77 * pan : 0), 0)
    Object.assign(closeCamera, { left: -width / 2, right: width / 2, top: height / 2, bottom: -height / 2 })
    closeCamera.updateProjectionMatrix()
    if (escaping) {
      animateEscape ??= escapeShot(escapeGroup)
      animateEscape(time, width, equipped, giant, reduced.matches)
    } else {
      animateEnding ??= endingShot(endingGroup)
      animateEnding(ending, time)
    }
    renderer.render(closeScene, closeCamera)
  }
  function impact(swing, broken, critical, power, combo) {
    const rapid = swing.tempo.rapid
    if (broken || rapid) recovery = { ...swing, age: 0 }
    if (swing.mega) {
      // A single contact, with material chips and a short downward camera kick.
      kick = reduced.matches ? 0 : 1.05
      if (swing.giant) burst(swing.contact, 52, false, swing.i, 2.2)
      else burst(swing.contact, 38, false, swing.i, 1.85)
      return
    }
    kick = power ? 1.6 : broken ? 1 : rapid ? 0.86 : 0.52
    burst(
      swing.contact,
      power ? 40 : broken ? (combo ? 32 : 23) : 9,
      power,
      swing.i,
      broken ? (combo ? 1.2 : 1) : 0.58,
    )
    shake = critical || power ? 0.22 : rapid ? (broken ? 0.15 : 0.068) : broken ? 0.099 : 0.034
    if (critical) burst({ ...swing.contact, y: swing.end.y + H }, 15, true, swing.i)
  }
  scene.add(floor, crew.root, light, rim, new T.HemisphereLight(0xfffaff, 0xffdfc6, 1.7))
  const surfaces = [],
    ray = new T.Raycaster(),
    motion = { yaw: 0.55, pitch: 0.372, zoom: 1 }
  const debrisColors = {
    glass: [0x84bbc1, 0xc9e5de, 0x509698],
    brick: [0xb95534, 0xd8754f, 0xf29b63],
    partition: [0xc3895b, 0xdab588, 0xedd6ab],
    stone: [0xc08e6c, 0xe8c697, 0xcab499],
    clay: [0xc56039, 0x72a042, 0xf2a162],
    metal: [0x344657, 0x8da4ac, 0x88bbd3],
    wood: [0xa85b32, 0xffba6c, 0xb87942],
    paper: [0xfff5cc, 0xe45c37, 0xfbe7be],
  }
  const pieces = [],
    dust = [],
    pointer = new T.Vector2()
  const hitGeo = new T.BoxGeometry(0.72, 2.36, 0.72),
    hitMat = new T.MeshBasicMaterial({ visible: false })
  let model,
    g,
    origin = V(),
    unit,
    posts = [],
    shake = 0,
    wide = 0
  function load(m) {
    if (g) dispose(g)
    g = new T.Group()
    scene.add(g)
    model = m
    recovery = framing = null
    kick = shoulder = 0
    walk.reset()
    posts = []
    surfaces.length = 0
    pieces.length = 0
    wide = 0
    const design = { ...m.site, survival: !!m.delivery, ground: m.decks[0].deck, parents: m.decks }
    for (const i of m.items) {
      if (i.kind === 'ground' || i.tiles) continue
      const part = makeItem(i, design)
      g.add(part)
      pieces[i.id] = part
      if (partName(i)) {
        part.userData.skin.userData.item = i
        surfaces.push(part.userData.skin)
        if (i.kind === 'trim' || i.kind === 'street') {
          posts.push(part.userData.skin)
          continue
        }
        const { w, l } = i.surface ?? i
        const hit = new T.Mesh(
          i.wall || i.prop ? new T.BoxGeometry(w, i.wall ? H : i.h, l) : hitGeo,
          hitMat,
        )
        if (i.wall || i.prop) hit.geometry.userData.baked = true
        if (i.wall) hit.position.y = (H - i.h) / 2
        hit.userData.item = i
        part.add(hit)
        posts.push(hit)
      }
    }
    crew.root.position.set(-1.55, 0.013, 3.65)
    reset()
  }
  function reset() {
    recovery = null
    Object.assign(motion, { yaw: 0.55, pitch: 0.372, zoom: 1, focus: null })
    shake = 0
    dust.forEach((p) => (p.visible = false))
    resize()
  }
  function resize() {
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.setSize(innerWidth, innerHeight, false)
    cameraMove()
  }
  function cameraMove(cheerTime = 0) {
    camera = walk.active ? follow : overview
    if (walk.active) {
      const { x, y, z } = walk
      const yaw = walk.yaw + (framing?.delta || 0) * shoulder
      // Keep the orbit below the slab whenever the sightline crosses the room.
      const edge = Math.max(Math.abs(x) - 3.58, Math.abs(z) - 2.42)
      const inside = Math.min(1, Math.max(0, (0.85 - edge) / 1.24))
      const outsideDist = innerWidth < 670 ? 5.7 : 4.5
      const dist = (outsideDist + (3.22 - outsideDist) * inside) / walk.zoom
      const tilt = walk.tilt + (0.36 - walk.tilt) * shoulder
      const toward = Math.min(1, Math.max(0, -(x * Math.sin(yaw) + z * Math.cos(yaw)) / dist))
      const camEdge = Math.max(
        Math.abs(x + dist * toward * Math.sin(yaw)) - 3.58,
        Math.abs(z + dist * toward * Math.cos(yaw)) - 2.42,
      )
      const cap = Math.max(0, Math.min(1, (0.94 - camEdge) / 0.94))
      follow.aspect = innerWidth / innerHeight
      follow.fov = (follow.aspect < 0.8 ? 63 : 52) + 8 * inside
      const aim = V(x, y + 1.27 - 0.19 * inside, z)
      if (framing) aim.lerp(V(framing.x, framing.y, framing.z), shoulder)
      aim.y += 0.027 * kick
      const limited = Math.min(tilt, Math.asin(Math.min(1, (walk.f * pitch + 1.82 - aim.y) / dist)))
      const elevation = tilt + cap * (limited - tilt)
      follow.position
        .set(
          Math.sin(yaw) * Math.cos(elevation),
          Math.sin(elevation),
          Math.cos(yaw) * Math.cos(elevation),
        )
        .multiplyScalar(dist)
        .add(aim)
      follow.position.y += shake * (Math.random() - 0.5) * 0.45
      follow.lookAt(aim)
      follow.updateProjectionMatrix()
      follow.updateMatrixWorld()
      return
    }
    const closeup = reduced.matches ? Number(cheerTime > 0.22) : smootherstep(cheerTime, 0.16, 0.64)
    const w = innerWidth,
      h = innerHeight,
      yaw = motion.yaw,
      e = motion.pitch + (0.18 - motion.pitch) * closeup,
      zoom = motion.zoom
    const F = model.site.floors,
      compact = w < 760,
      mid = h < 580
    const height = (F * pitch + 2.08) * Math.cos(e) + 9.5 * Math.sin(e)
    const usable = Math.max(0.56 * h, h - (mid ? 100 : compact ? 274 : 179))
    unit =
      Math.min(usable / height, w / (compact ? 14.6 : w < 1060 ? 16.2 : 18.5)) * zoom * (1 - 0.26 * wide)
    const offset = mid ? 0 : compact ? 28 : 1
    const cy = ((F * pitch + 0.3) * 0.5 - 0.48) * (1 - 0.74 * wide)
    origin.set(0, cy, 0)
    if (model.sandbox && motion.focus && model.body(motion.focus).isEnabled()) {
      origin.copy(model.body(motion.focus).translation())
    }
    if (closeup) {
      const { x, z } = crew.root.position
      origin.lerp(V(x, 0.21, z), closeup)
      unit += (Math.min(w / 2.95, h / 4.25) - unit) * closeup
    }
    camera.position
      .set(Math.sin(yaw) * Math.cos(e), Math.sin(e), Math.cos(yaw))
      .multiplyScalar(43)
      .add(origin)
    camera.lookAt(origin)
    const bump = shake * (Math.random() - 0.5)
    const hit = recovery?.mega ? recovery.age : 0
    const kickY = reduced.matches ? 0 : -0.45 * Math.sin(35 * hit) * Math.exp(-10 * hit)
    Object.assign(camera, {
      left: -w / 2 / unit + bump,
      right: w / 2 / unit + bump,
      top: (h / 2 + offset) / unit + bump + kickY,
      bottom: (-h / 2 + offset) / unit + bump + kickY,
    })
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }
  function project(p) {
    const q = V(p.x, p.y, p.z).project(camera)
    return { x: ((q.x + 1) * innerWidth) / 2, y: ((1 - q.y) * innerHeight) / 2 }
  }
  let seeThrough = false
  function pick(x, y, precise = false) {
    pointer.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2)
    ray.setFromCamera(pointer, camera)
    const hits = ray.intersectObjects(
      (precise ? surfaces : posts).filter(
        (o) => o.parent.visible && (!walk.active || model.sandbox || o.userData.item.room === walk.f),
      ),
      false,
    )
    // In the optional single-column round the rear posts can project
    // behind the near edge of the newly selectable roof.
    if (
      model.site.center &&
      !walk.active &&
      !model.wrecked &&
      model.out.every((id) => model.items[id].kind === 'post')
    ) {
      const post = hits.find((h) => h.object.userData.item.kind === 'post')
      if (post) return post.object.userData.item
    }
    if (model.sandbox && seeThrough) {
      const solid = hits.find(
        (h) => !h.object.userData.item.tile && h.object.userData.item.kind !== 'trim',
      )
      if (solid) return solid.object.userData.item
    }
    return hits[0]?.object.userData.item
  }
  function onWorker(x, y) {
    pointer.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2)
    ray.setFromCamera(pointer, camera)
    const hit = ray.intersectObject(crew.root, true).find((h) => {
      for (let obj = h.object; obj; obj = obj.parent) if (!obj.visible) return false
      return h.object.material.vertexColors
    })
    if (!hit) return false
    return !ray
      .intersectObjects(
        posts.filter(
          (o) => o.parent.visible && (!walk.active || model.sandbox || o.userData.item.room === walk.f),
        ),
        false,
      )
      .some((h) => h.distance < hit.distance)
  }
  function burst(p, n, heavy = false, item, strength = 1) {
    if (heavy && !reduced.matches) shake = 0.21
    const material = item?.material || (item?.kind === 'window' ? 'glass' : item?.kind)
    const palette = strength > 1.5 && item?.tile && item.f >= 0
      ? [0xe4ac62, 0xffdc99, 0x965332]
      : debrisColors[material] || debrisColors.wood
    const glass = material === 'glass'
    const wood = material === 'wood' || material === 'post'
    const force = (heavy ? 1.55 : strength) * (reduced.matches ? 0.58 : 1)
    if (reduced.matches) n = Math.ceil(n / 3)
    const start = Math.random() * Math.PI * 2
    for (let j = 0; j < n; j++) {
      let d = dust.find((d) => !d.visible)
      if (!d) {
        if (dust.length >= (strength > 1.5 ? 180 : 90)) break
        d = particle(scene, dust.length)
        dust.push(d)
      }
      const data = d.userData
      const powder = data.powder
      const smash = strength > 1.5
      data.plume = smash && powder ? 1.6 + 1.5 * Math.random() : 1
      d.position.copy(p)
      d.visible = true
      d.material.color.setHex(powder ? (glass ? 0xcde4de : 0xead2b0) : palette[j % 3])
      const angle = start + j * 2.4
      const speed = (powder ? 1.2 : 1.25 + Math.random() * 1.9) * force
      if (smash) {
        const edge = 0.15 + Math.random() * 0.57
        d.position.x += Math.cos(angle) * edge
        d.position.z += Math.sin(angle) * edge
      }
      data.v = V(
        Math.cos(angle) * speed,
        (powder ? 0.35 : 0.6 + Math.random() * 2.8) * force,
        Math.sin(angle) * speed,
      )
      data.life = data.duration = (powder ? 0.35 : 0.46) + Math.random() * 0.26
      data.spin = (Math.random() - 0.5) * 25
      d.rotation.set(angle, angle * 0.6, 0)
      const size = (0.5 + Math.random() * 0.8) * Math.sqrt(force) * (strength > 1.5 ? 1.45 : 1)
      data.size = powder
        ? V(1, 1, 1)
        : V(wood ? 0.68 : 1, wood ? 1.78 : 1, glass ? 0.22 : wood ? 0.57 : 1).multiplyScalar(size)
      if (smash && !powder) {
        if (item?.tile) data.size.multiply(V(2.15, 0.66, 1.3))
        else if (item?.wall) data.size.multiply(V(1.85, 0.72, 1))
      }
    }
  }
  // Bind the chosen surface point to its body so a falling roof cannot slip out from under the hit.
  function planMega(swing, pointer, giant) {
    const part = pieces[swing.i.id]
    const skin = part.userData.skin
    const body = model.body(swing.i)
    part.position.copy(body.translation())
    part.quaternion.copy(body.rotation())
    part.updateWorldMatrix(true, true)
    const aim = new T.Raycaster()
    if (pointer) {
      aim.setFromCamera(new T.Vector2(pointer.x / innerWidth * 2 - 1, 1 - pointer.y / innerHeight * 2), camera)
    } else {
      const eye = walk.active ? V(walk.x, walk.y + 1, walk.z) : camera.position
      aim.set(eye, part.position.clone().sub(eye).normalize())
    }
    const hit = aim.intersectObject(skin, false)[0]
    const local = hit ? part.worldToLocal(hit.point) : V().fromBufferAttribute(skin.geometry.attributes.position, 0)
    const right = (pointer?.x ?? project(part.position).x) > innerWidth * 0.33
    const side = right ? 1 : -1
    const face = walk.active ? swing.face : motion.yaw + Math.PI + side * -1.14
    const size = (walk.active ? 0.64 : 0.88) * (giant ? 1.4 : 1)
    const saved = crew.root.position.clone()
    crew.root.position.set(0, 0, 0)
    crew.move(0, 0, 0, 0, face, 'work', true, { lift: 0, recoil: 0, adjust: 0, mega: true, size, giant })
    const offset = crew.hammerFace.getWorldPosition(V())
    crew.root.position.copy(saved)
    Object.assign(swing, {
      mega: true, local, offset, face, size, giant, approach: 18,
      tempo: { cycle: 32, contact: 19, peak: 10, rapid: true },
      contact: V(), end: V(),
    })
    trackMega(swing)
  }
  function trackMega(swing) {
    const body = model.body(swing.i)
    swing.contact.copy(swing.local).applyQuaternion(body.rotation()).add(body.translation())
    swing.end.copy(swing.contact).sub(swing.offset)
  }
  function record() {
    const frame = new Float32Array(model.items.length * 8)
    for (const i of model.items)
      if (i.m || i.prop || i.wall) {
        const b = model.body(i),
          p = b.translation(),
          q = b.rotation()
        frame.set([p.x, p.y, p.z, q.x, q.y, q.z, q.w, b.isEnabled() ? 1 : 0], i.id * 8)
      }
    frame.wave = model.wave
    frame.settlement = model.settlement || 0
    frame.damage = new Map(model.damage)
    return frame
  }
  function draw(dt, t, { chosen, hover, phase, xray, frame, warning, megaEquipped, megaUpgraded, cheerTime = 0 }) {
    seeThrough = xray
    sky.draw(model, frame)
    const strips = pieces[0]?.userData.strips
    if (strips && model.sinkSide) strips[model.sinkSide].position.y = -(frame || model).settlement
    const quake = (frame || model).wave
    if (phase === 'quake' || phase === 'replay') document.body.dataset.weather = quake?.round || ''
    else if (document.body.dataset.weather) document.body.dataset.weather = ''
    const ruined = ['fall', 'lost', 'replay'].includes(phase)
    wide += ((ruined ? 1 : model.wrecked ? 0.6 : 0) - wide) * (1 - Math.exp(-dt * 2.45))
    shake = Math.max(0, shake - dt * 0.58)
    const job = model.demolition
    if (recovery) {
      const rapid = recovery.tempo.rapid
      if (
        job ||
        ruined ||
        (!rapid && phase !== 'settle') ||
        (recovery.age += dt) > (recovery.mega ? 0.22 : rapid ? 0.125 : 0.185)
      )
        recovery = null
    }
    const swing = job?.motion || recovery
    const pose = swing && swingPose(swing)
    if (!job && recovery)
      pose.recoil = Math.sin((Math.PI * recovery.age) / (recovery.tempo.rapid ? 0.125 : 0.185))
    if (walk.active && swing) {
      const { end, contact, face } = swing
      const diff = face - Math.PI - walk.yaw
      const sep = Math.atan2(Math.sin(diff), Math.cos(diff))
      framing = {
        target: swing.i,
        playerX: walk.x,
        playerZ: walk.z,
        yaw: walk.yaw,
        delta: sep + (sep < -0.4 ? 0.9 : -0.9),
        x: (end.x + contact.x) / 2,
        y: end.y + 1.11,
        z: (end.z + contact.z) / 2,
      }
    }
    // Keep the crack in view after releasing. Walking or turning frees the orbit.
    const inspecting =
      walk.active &&
      framing &&
      walk.target === framing.target &&
      model.hits(framing.target) > 0 &&
      walk.yaw === framing.yaw &&
      Math.hypot(walk.x - framing.playerX, walk.z - framing.playerZ) < 0.025
    shoulder += ((swing && walk.active ? 1 : inspecting ? 0.78 : 0) - shoulder) * (1 - Math.exp(-dt * 9))
    kick = Math.max(0, kick - dt * 6.6)
    cameraMove(cheerTime)
    if (quake) {
      const x = quake.x * 0.023,
        z = quake.z * 0.023
      camera.left += x
      camera.right += x
      camera.top += z
      camera.bottom += z
      camera.updateProjectionMatrix()
    }
    const followAim = V(walk.x, walk.y + 0.92, walk.z)
    if (walk.active && swing) followAim.set(swing.end.x, swing.end.y + 0.94, swing.end.z)
    const sight = followAim.clone().sub(camera.position)
    // Fade only the pieces between the orbit camera and the high part of a swing.
    const arc = swing?.mega && !walk.active
      ? swing.contact.clone().lerp(swing.end, 0.53).add(V(0, 1.32, 0))
      : null
    const towardEye = arc && camera.getWorldDirection(V()).negate()
    const viewYaw = walk.yaw + (framing?.delta || 0) * shoulder
    for (const i of model.items) {
      const part = pieces[i.id]
      if (!part) continue
      if (frame && (i.m || i.prop || i.wall)) {
        part.position.fromArray(frame, i.id * 8)
        part.quaternion.fromArray(frame, i.id * 8 + 3)
        part.visible = !!frame[i.id * 8 + 7]
      } else {
        const body = model.body(i)
        part.visible = body.isEnabled()
        part.position.copy(body.translation())
        part.quaternion.copy(body.rotation())
      }
      const skin = part.userData.skin
      if (i.kind === 'lamp' && !model.sandbox) {
        const deck = pieces[model.decks[i.room].id]
        part.position.set(i.x, -0.44, i.z).applyQuaternion(deck.quaternion).add(deck.position)
        part.quaternion.copy(deck.quaternion)
      }
      if (i.kind === 'scrap' && part.visible) {
        const palette = debrisColors[model.items[model.out.at(-1)]?.material] || debrisColors.wood
        skin.material.color.setHex(palette[i.id % 3])
      }
      if (
        walk.active &&
        part.visible &&
        partName(i) &&
        i.room === walk.f &&
        !i.tile &&
        i.kind !== 'lamp' &&
        i.kind !== 'trim'
      ) {
        const dx = part.position.x - walk.x,
          dz = part.position.z - walk.z
        const along = dx * Math.sin(viewYaw) + dz * Math.cos(viewYaw)
        const side = Math.abs(dx * Math.cos(viewYaw) - dz * Math.sin(viewYaw))
        const { w, l } = i.surface ?? i
        const extent = (Math.abs(Math.cos(viewYaw)) * w) / 2 + (Math.abs(Math.sin(viewYaw)) * l) / 2
        const depth = (Math.abs(Math.sin(viewYaw)) * w) / 2 + (Math.abs(Math.cos(viewYaw)) * l) / 2
        const distance = Math.hypot(camera.position.x - walk.x, camera.position.z - walk.z)
        if (along > 0.24 && along - depth < distance && side < extent + 0.35 && i !== chosen)
          part.visible = false
      }
      for (const o of part.children) if (o.userData.shade) o.visible = !ruined && !xray
      if (partName(i)) {
        setDamage(part, i, (frame?.damage || model.damage).get(i.id))
        const mat = skin.material
        mat.emissive.setHex(
          i === chosen
            ? warning
              ? 0xfd2b0a
              : 0xee8509
            : i === hover
              ? walk.active
                ? 0x388d6a
                : 0xc47e1b
              : 0,
        )
        if (i.wall || model.sandbox) {
          let occluded = false
          if (arc && part.visible && i !== swing.i && part.position.y > swing.contact.y + 0.5) {
            const delta = part.position.clone().sub(arc)
            const depth = delta.dot(towardEye)
            occluded = depth > -0.3 && delta.addScaledVector(towardEye, -depth).length() < 2.65
          }
          if (model.wrecked && walk.active && part.visible && i !== chosen) {
            const rel = part.position.clone().sub(camera.position)
            const u = Math.max(0, Math.min(1, rel.dot(sight) / sight.lengthSq()))
            const size = i.kind === 'trim' ? 3.3 : Math.hypot(i.w, i.h, i.l) / 2
            occluded = rel.addScaledVector(sight, -u).length() < size + 0.32 && !(i.tile && i.f === -1)
            if (occluded && (u < 0.52 || i.kind === 'trim')) part.visible = false
          }
          const transparent =
            occluded ||
            (xray && (i.tile || i.kind === 'trim' || (i.wall && (i.disguised || i.kind !== 'brick'))))
          if (mat.transparent !== transparent) {
            mat.transparent = transparent
            mat.needsUpdate = true
          }
          mat.opacity = occluded ? 0.085 : mat.transparent ? 0.14 : 1
          mat.depthWrite = !mat.transparent
        }
        mat.emissiveIntensity = job?.i === i ? 0.18 : 0.48 + 0.12 * Math.sin(t * 7)
        if (job?.i === i) part.rotation.z += 0.023 * kick * Math.sin(90 * t)
      }
      if (i.m && !partName(i)) {
        if (!skin.userData.original) skin.userData.original = skin.material
        if (xray && !skin.userData.faint) {
          const mat = (skin.userData.faint = skin.material.clone())
          mat.transparent = true
          mat.opacity = i.kind === 'deck' ? 0.23 : 0.12
          mat.depthWrite = false
        }
        skin.material = xray ? skin.userData.faint : skin.userData.original
      }
    }
    lift.visible = false
    const carry = megaEquipped && !ruined && { giant: megaUpgraded }
    if (swing?.mega) {
      const { face, start, end } = swing
      const after = recovery?.age || 0
      const u = 1 - (1 - pose.u) ** 2
      const tuck = Math.sin(Math.PI * pose.u)
      const pos = V(start.x, start.y, start.z).lerp(end, u)
      pos.y += 0.61 * tuck
      // Brief stop at the exact impact position, followed by compression and recovery.
      const compress = Math.sin(Math.PI * clamp((after - 0.035) / 0.12, 0, 1))
      const rebound = smootherstep(after, 0.09, 0.22)
      crew.root.position.y = pos.y - 0.17 * compress
      crew.move(dt, t, pos.x, pos.z, face, 'work', true, {
        lift: after ? 0.59 * rebound :
          pose.beat > swing.tempo.peak ? pose.lift : 0.63 + 0.37 * pose.lift,
        compress, tuck, adjust: 0, mega: true, recoil: 0, giant: swing.giant,
        size: swing.size - 0.27 * (1 - u) - 0.24 * rebound,
      })
    } else if (swing) {
      const { start, end, face } = swing
      const { u } = pose
      const x = start.x + (end.x - start.x) * u,
        z = start.z + (end.z - start.z) * u
      const y = start.y + (end.y - start.y) * u
      crew.root.position.y = y
      crew.move(dt, t, x, z, face, 'work', true, u === 1 || swing.tempo.rapid ? pose : null)
      if (!walk.active && y > 0.1) {
        lift.visible = true
        lift.position.set(x, y - 0.075, z)
      }
    } else if (cheerTime) {
      // Finish the swing first, then land where the last piece broke.
      const pos = crew.root.position
      pos.y += (-0.85 - pos.y) * Math.min(1, dt * 16)
      crew.celebrate(dt, cheerTime, motion.yaw, reduced.matches)
    } else if (walk.active) {
      crew.root.position.y = walk.y
      // Step back from the contact point as the camera returns to the player.
      const retreat = shoulder > 0.005 ? Math.exp(-dt * 17) : 0
      const x = walk.x + (crew.root.position.x - walk.x) * retreat
      const z = walk.z + (crew.root.position.z - walk.z) * retreat
      crew.move(dt, t, x, z, walk.face, phase === 'good' ? 'win' : retreat ? 'return' : 'idle', true, null, carry)
    } else {
      const panic = ruined
      let x = -1.55,
        z = 3.65,
        face = motion.yaw,
        action = 'idle'
      if (panic) {
        x = -4.24
        z = 5.25
        action = 'panic'
        if (phase === 'lost') action = 'idle'
      } else if (carry && model.wrecked) {
        // Keep the equipped tool in view on the near side of fallen slabs.
        const dx = Math.sin(motion.yaw), dz = Math.cos(motion.yaw)
        let depth = 5.2
        for (const skin of surfaces) {
          if (!skin.parent.visible) continue
          const p = skin.parent.position
          if (Math.abs(p.x * dz - p.z * dx + 2.55) < 2) {
            depth = Math.max(depth, Math.min(8.5, p.x * dx + p.z * dz + 1.3))
          }
        }
        x = depth * dx - 2.55 * dz
        z = depth * dz + 2.55 * dx
      } else if (chosen && phase !== 'settle') {
        x = chosen.x * 0.71
        z = chosen.z < 0 ? -3.26 : 3.53
        if (chosen.z === 0 && chosen.x) {
          x = Math.sign(chosen.x) * 3.71
          z = 1.99
        }
        face = Math.atan2(chosen.x - x, chosen.z - z)
        action = 'idle'
      } else if (phase === 'won' || phase === 'good' || phase === 'next' || crew.waveUntil > t)
        action = 'win'
      // Run around the perimeter to reach the back of the model.
      const a = crew.root.position
      if (carry && model.wrecked) {
        a.x += (x - a.x) * Math.min(1, dt * 11)
        a.z += (z - a.z) * Math.min(1, dt * 11)
      } else if (a.z * z < 0 && Math.abs(a.x) < 3.78) {
        x = a.x > 0 ? 3.92 : -3.92
        z = Math.sign(a.z) * 3.55
      } else if (a.z * z < 0) {
        x = Math.sign(a.x) * 3.92
        z = Math.sign(z) * 3.55
      } else if (Math.abs(a.z) < 2.91 && Math.abs(a.x) > 3.76) {
        x = a.x
        z = Math.sign(z) * 3.55
      }
      const overHole =
        model.sandbox &&
        model.items[0].tiles.some(
          (tile) =>
            !model.body(tile).isEnabled() &&
            Math.abs(tile.x - a.x) <= tile.w / 2 &&
            Math.abs(tile.z - a.z) <= tile.l / 2,
        )
      a.y += (((ruined && a.z > 4.64) || (carry && model.wrecked) || overHole ? -0.85 : 0.013) - a.y) * Math.min(1, dt * 16)
      crew.move(dt, t, x, z, face, action, false, null, carry)
    }
    for (const d of dust)
      if (d.visible) {
        const p = d.userData
        p.life -= dt
        const u = Math.max(0, p.life / p.duration)
        if (p.life <= 0) d.visible = false
        if (p.powder) {
          d.position.addScaledVector(p.v, dt * u)
          d.scale.setScalar((0.6 + 1.95 * (1 - u)) * p.plume)
          d.material.opacity = 0.42 * u
          continue
        }
        p.v.y -= dt * 12
        d.position.addScaledVector(p.v, dt)
        d.rotation.z += dt * p.spin
        d.rotation.x += dt * 9
        const ground = model.sandbox && model.wrecked ? -0.82 : 0
        if (d.position.y < ground && p.v.y < 0) {
          p.v.y *= -0.37
          d.position.y = ground
        }
        d.scale.copy(p.size).multiplyScalar(Math.min(1, u * 3))
      }
    renderer.render(scene, camera)
  }
  return {
    walk,
    load,
    resize,
    reset,
    motion,
    project,
    pick,
    onWorker,
    planMega,
    trackMega,
    stopImpact() {
      recovery = null
      shake = kick = 0
      dust.forEach((p) => (p.visible = false))
    },
    burst,
    impact,
    record,
    draw,
    drawShort,
    pieces,
    crew,
  }
}
