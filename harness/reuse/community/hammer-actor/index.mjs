// MIT · games/wreck-it/game/art.js · see LICENSE and provenance.json
import {workshop} from '../model-tools/index.mjs'
export function createBuilder({THREE,shirt=0xf05530,helmet=0xffb309}){
  const {T,V,pi,cream,white,dark,brass,timber,green,rand,group,box,ball,cyl,tor,stick,bake,ao,dispose}=workshop(THREE)
  const red=shirt
  function buildHammer(hammer) {
    cyl(hammer, 0xbb6931, 0.046, 0.93, 0, 0.236, 0, 0.051)
    cyl(hammer, dark, 0.058, 0.411, 0, -0.03, 0)
    for (const y of [-0.21, -0.14, -0.07, 0, 0.07, 0.14]) cyl(hammer, 0x596064, 0.06, 0.018, 0, y, 0)
    cyl(hammer, brass, 0.068, 0.067, 0, 0.396, 0)
    box(hammer, 0x34434c, 0.305, 0.274, 0.571, 0, 0.59, 0, 0.044)
    box(hammer, 0xe89a21, 0.33, 0.303, 0.148, 0, 0.59, 0, 0.025)
    for (const k of [-1, 1]) {
      box(hammer, 0x8c9ea2, 0.319, 0.298, 0.116, 0, 0.59, k * 0.287, 0.027)
      box(hammer, 0xd9e4df, 0.27, 0.242, 0.014, 0, 0.59, k * 0.345, 0.006)
      cyl(hammer, dark, 0.038, 0.018, 0.165 * k, 0.59, 0, 0.038, 10).rotation.z = pi / 2
    }
    bake(hammer)
    const standard = hammer.children.slice()
    const mega = group(hammer)
    cyl(mega, 0xc56721, 0.094, 2.46, 0, 1.16, 0)
    cyl(mega, 0x14504c, 0.104, 0.88, 0, 0.14, 0)
    for (const y of [-0.3, 0.54, 1.59]) cyl(mega, brass, 0.135, 0.09, 0, y, 0)
    cyl(mega, 0x0b554e, 0.22, 0.28, 0, 1.74, 0, 0.14)
    box(mega, 0x147b70, 1.12, 1.2, 2.22, 0, 2.38, 0, 0.16)
    for (const k of [-1, 1]) {
      box(mega, dark, 1.21, 1.25, 0.34, 0, 2.38, k * 0.94, 0.07)
      box(mega, 0xcde2db, 1.26, 1.33, 0.21, 0, 2.38, k * 1.12, 0.07)
      box(mega, 0x63797d, 1.06, 1.1, 0.09, 0, 2.38, k * 1.23, 0.04)
      box(mega, 0xffb11b, 1.24, 1.34, 0.23, 0, 2.38, k * 0.8, 0.05)
      box(mega, 0xffe481, 1.26, 1.36, 0.05, 0, 2.38, k * 0.88, 0.02)
      for (const [x, r, c] of [[0.64, 0.31, 0xb45b1d], [0.69, 0.24, 0xffed94], [0.74, 0.13, brass]]) {
        cyl(mega, c, r, 0.08, k * x, 2.38, 0, r, 8).rotation.z = pi / 2
      }
    }
    box(mega, 0xffb826, 1.21, 1.32, 0.42, 0, 2.38, 0, 0.08)
    bake(mega)
    // Reinforced collars leave the original striking plane and grip in place.
    const armor = group(mega)
    for (const k of [-1, 1]) {
      box(armor, 0xdb4920, 1.29, 1.39, 0.42, 0, 2.38, k * 0.52, 0.07)
      box(armor, 0xffb422, 1.34, 1.44, 0.13, 0, 2.38, k * 0.39, 0.035)
      box(armor, 0xffca39, 1.36, 1.46, 0.16, 0, 2.38, k * 1.1, 0.04)
      for (const [x, r, c] of [[0.7, 0.39, 0x105652], [0.76, 0.31, 0xffca39], [0.81, 0.2, 0xfff2ae]]) {
        cyl(armor, c, r, 0.08, k * x, 2.38, 0, r, 8).rotation.z = pi / 2
      }
    }
    bake(armor)
    return { standard, mega, armor }
  }
  // Both gloves follow grip points on the shaft. The shoulders stay on the torso.
  function hammerRig(body, skinTone, hammerFace) {
    const rig = group(body),
      hammer = group(rig)
    const { standard, mega, armor } = buildHammer(hammer)
    // The centre of the lower striking face, including the steel end plate.
    mega.add(hammerFace)
    hammerFace.position.set(0, 2.38, 1.275)
    const limbs = [-1, 1].map((k) => {
      const upper = cyl(rig, red, 0.106, 1, 0, 0, 0, 0.12)
      const elbow = ball(rig, skinTone, 0.097, 0.097, 0.097, 0, 0, 0)
      const forearm = cyl(rig, skinTone, 0.085, 1, 0, 0, 0, 0.095)
      const grip = group(hammer, 0, k * 0.119 + 0.012, 0)
      ball(grip, cream, 0.127, 0.112, 0.118, 0, 0, 0)
      ball(grip, white, 0.071, 0.067, 0.078, -k * 0.066, 0.044, -0.046)
      return { k, upper, elbow, forearm, grip }
    })
    const up = V(0, 1, 0)
    function link(mesh, a, b) {
      const line = b.clone().sub(a)
      mesh.position.copy(a).lerp(b, 0.5)
      mesh.scale.y = line.length()
      mesh.quaternion.setFromUnitVectors(up, line.normalize())
    }
    return (pose) => {
      rig.visible = !!pose
      if (!pose) return
      const { lift: l, recoil: r } = pose
      hammer.position.set(
        0.072 + 0.37 * l + 0.075 * r,
        0.624 + 0.68 * l + 0.078 * r + pose.adjust * 0.58,
        0.486 - 0.34 * l - 0.124 * r,
      )
      hammer.rotation.set(0.514 - 0.89 * l - 0.27 * r - pose.adjust * 0.49, 0.1 * l, -0.01 - 0.31 * l)
      mega.visible = !!pose.mega
      for (const mesh of standard) mesh.visible = !pose.mega
      if (pose.mega) {
        armor.visible = !!pose.giant
        mega.scale.setScalar(pose.size ?? 1)
        hammer.rotation.set(pi / 2 - 0.27 - 2.2 * l - 0.14 * r, 0, -0.15 * l)
        hammer.position.x = 0.1 - 0.25 * l
        hammer.position.y += 0.24 * l
        hammer.position.z += 0.3 * l
        if (pose.carry) {
          hammer.position.set(-0.21, 0.61, 0.38)
          hammer.rotation.set(0.35, 0, 0.69 + 0.05 * l)
        }
      }
      for (const { k, grip, elbow, upper, forearm } of limbs) {
        const shoulder = V(k * 0.304, 0.767, 0)
        const hand = grip.position.clone().applyQuaternion(hammer.quaternion).add(hammer.position)
        const mid = elbow.position.copy(shoulder).lerp(hand, 0.48)
        mid.x += k * (0.116 + 0.078 * l)
        mid.y -= 0.12 - 0.15 * l
        mid.z -= 0.12 * l
        link(upper, shoulder, mid)
        link(forearm, mid, hand)
      }
    }
  }
  // Check baked geometry after posing, including the rounded corners of boots and tools.
  function floorGap(node) {
    node.updateWorldMatrix(true, true)
    let gap = Infinity
    node.traverseVisible((part) => {
      if (!part.isMesh) return
      const m = part.matrixWorld.elements
      const p = part.geometry.attributes.position.array
      for (let i = 0; i < p.length; i += 3)
        gap = Math.min(gap, m[1] * p[i] + m[5] * p[i + 1] + m[9] * p[i + 2] + m[13])
    })
    return gap
  }
  const progressAt = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)))
  function easeAt(t, a, b) {
    const u = progressAt(t, a, b)
    return u * u * (3 - 2 * u)
  }
  // Expressions are swapped only for the short performances. The usual face stays the default.
  function facialActing(head) {
    const faces = new Map()
    const ink = 0x42282a
    function create(name) {
      const g = group(head)
      const happy = ['laugh', 'wink', 'smile'].includes(name)
      const sad = name === 'regret'
      // Keep the same tiny oval eyes as the playing model. Short rounded arcs
      // replace them just for a blink, a wink or a closed-eye smile.
      function curve(x, y, width, bend, r) {
        for (let i = 0; i <= 8; i++) {
          const u = i / 4 - 1
          ball(g, ink, r, r, r, x + width * u, y + bend * (1 - u * u), 0.341)
        }
      }
      for (const side of [-1, 1]) {
        const x = 0.122 * side
        if (name === 'calm') {
          ball(g, dark, 0.036, 0.061, 0.029, x, 0.036, 0.338)
        } else if (name === 'laugh' || (name === 'wink' && side === 1)) {
          curve(x, 0.02, 0.043, 0.033, 0.014)
        } else if (name === 'blink') {
          curve(x, 0.039, 0.04, -0.014, 0.013)
        } else {
          const px = x + (name === 'left' ? -0.019 : name === 'right' ? 0.019 : 0)
          const py = sad ? 0.018 : 0.038
          ball(g, ink, 0.035, sad ? 0.045 : 0.056, 0.019, px, py, 0.338)
          ball(g, white, 0.01, 0.011, 0.005, px - 0.009, py + 0.018, 0.356)
          if (sad) stick(g, ink, 0.01, [x - side * 0.027, 0.113, 0.338], [x + side * 0.022, 0.09, 0.338])
        }
      }
      if (name === 'calm') box(g, 0x653425, 0.089, 0.024, 0.018, 0, -0.079, 0.338, 0.008)
      else if (happy) curve(0, -0.054, 0.061, -0.037, 0.014)
      else if (name === 'surprise') ball(g, ink, 0.026, 0.029, 0.012, 0, -0.078, 0.338)
      else curve(0, -0.083, 0.039, sad ? 0.018 : -0.006, 0.012)
      bake(g)
      return g
    }
    let current
    return (name='calm') => {
      if (current===name) return
      if (current) faces.get(current).visible=false
      if (!faces.has(name)) faces.set(name,create(name))
      faces.get(name).visible=true
      current=name
    }
  }

  // Flecks of coloured paper with a quick initial kick, air drag and a tumbling descent.
  function paperBurst(parent) {
    const papers = group(parent)
    const colors=[0xffae0e,0xeb562e,0x1fa892,0xffdf68,0x55accf]
    const bits = Array.from({length:34},(_,i)=>{
      const bit=box(papers,colors[i%5],.068,.131,.012,0,0,0,0)
      bit.castShadow=false
      return bit
    })
    papers.visible=false
    return (age,x=0,y=0,z=0,amount=1) => {
      papers.visible = age>=0 && age<1.24
      if(!papers.visible) return
      papers.position.set(x,y,z)
      for (const [i,bit] of bits.entries()){
        const t=age-(i%6)*.009
        const side=i%2?1:-1
        const u=(1-Math.exp(-3.5*t))/3.5
        const spread=(1.5+(i*17%21)/4)*side*amount
        bit.position.set(u*spread+.05*Math.sin(t*22+i),u*(3.4+(i*13%23)/5)*amount-2.65*t*t,-.16+Math.sin(2.4*i)*u*1.2)
        bit.rotation.set(12*t+i,17*t+2*i,side*(5*t+i))
        bit.visible=t>0 && y+bit.position.y>.085
        bit.scale.setScalar(Math.min(1,Math.max(0,(1.19-t)*4)))
      }
    }
  }

  function worker() {
    const root = group(),
      body = group(root),
      head = group(body, 0, 0.99, 0),
      arms = [],
      legs = []
    const navy = 0x233959,
      skin = 0xffba7c,
      yellow = helmet
    const shadow = ao(root, 0, 0, 0, 1.3, 0.76)
    box(body, navy, 0.53, 0.51, 0.39, 0, 0.56, 0, 0.13)
    box(body, red, 0.58, 0.29, 0.42, 0, 0.706, 0, 0.09)
    box(body, yellow, 0.6, 0.076, 0.432, 0, 0.64, 0)
    box(body, navy, 0.365, 0.289, 0.085, 0, 0.619, 0.21, 0.038)
    box(body, 0x965339, 0.46, 0.419, 0.22, 0, 0.6, -0.269, 0.044)
    box(body, 0xff9626, 0.51, 0.13, 0.25, 0, 0.75, -0.286)
    box(head, 0x51312a, 0.637, 0.57, 0.56, 0, 0.085, 0, 0.18)
    box(head, skin, 0.606, 0.476, 0.526, 0, 0.041, 0.074, 0.156)
    for (const k of [-1, 1]) {
      ball(head, skin, 0.079, 0.112, 0.09, k * 0.307, 0.026, 0.048)
      ball(head, 0xf28b60, 0.052, 0.024, 0.014, k * 0.193, -0.044, 0.312)
    }
    ball(head, yellow, 0.411, 0.345, 0.375, 0, 0.234, 0.02)
    cyl(head, yellow, 0.426, 0.092, 0, 0.237, 0.061, 0.46)
    box(head, 0xffca18, 0.106, 0.209, 0.694, 0, 0.434, 0.027, 0.062)
    box(head, white, 0.17, 0.158, 0.036, 0, 0.369, 0.362)
    box(head, green, 0.12, 0.039, 0.02, 0, 0.369, 0.388)
    box(head, green, 0.039, 0.12, 0.02, 0, 0.369, 0.388)
    bake(head)
    const expression = facialActing(head)
    expression()
    for (const k of [-1, 1]) {
      const leg = group(body, k * 0.15, 0.367, 0)
      box(leg, navy, 0.206, 0.238, 0.23, 0, -0.091, 0, 0.048)
      box(leg, 0x452e28, 0.24, 0.156, 0.346, 0, -0.279, 0.034, 0.053)
      bake(leg)
      legs.push(leg)
      const arm = group(body, k * 0.317, 0.767, 0)
      cyl(arm, red, 0.124, 0.234, 0, -0.075, 0)
      cyl(arm, skin, 0.088, 0.17, 0, -0.217, 0)
      ball(arm, cream, 0.128, 0.134, 0.126, 0, -0.338, 0)
      bake(arm)
      arms.push(arm)
    }
    const hammerFace = new T.Object3D()
    const swing = hammerRig(body, skin, hammerFace)
    swing(null)
    root.position.set(-1.55, 0.013, 3.65)
    let yaw = 0.38,
      dist = 0
    function move(dt, t, x, z, face, action, manual = false, pose = null, carry = false) {
      if (celebrating && action !== 'celebrate') {
        expression()
        ribbons?.(-1)
        celebrating=false
      }
      body.rotation.z = 0
      const dx = x - root.position.x,
        dz = z - root.position.z,
        d = Math.hypot(dx, dz),
        run = d > (manual ? 0.0001 : 0.047)
      const speed = action === 'panic' ? 6.9 : 4.75
      if (run) {
        const step = manual ? d : Math.min(d, speed * dt)
        root.position.x += (dx / d) * step
        root.position.z += (dz / d) * step
        dist += step * 4.45
      }
      const aim = run && !pose && action !== 'return' ? Math.atan2(dx, dz) : face
      if (pose) yaw = face
      yaw += Math.atan2(Math.sin(aim - yaw), Math.cos(aim - yaw)) * Math.min(1, dt * 15)
      root.rotation.y = yaw
      const stride = run ? Math.sin(dist) : 0,
        win = action === 'win',
        panic = action === 'panic',
        work = action === 'work'
      body.position.y = run
        ? Math.abs(stride) * 0.109
        : win
          ? Math.abs(Math.sin(t * 8)) * 0.28
          : 0.016 * Math.sin(t * 4)
      shadow.visible = !pose?.mega
      head.rotation.x = panic
        ? -0.35
        : work
          ? -0.38 + 0.09 * Math.sin(t * 11)
          : -0.094 + 0.057 * Math.sin(t * 3)
      head.rotation.y = run ? 0 : 0.22 * Math.sin(t * 2)
      body.rotation.x = run ? 0.185 : work ? -0.155 : 0
      swing(carry ? {
        mega: true, giant: carry.giant, size: carry.giant ? 0.69 : 0.49, lift: 0.62 + 0.014 * Math.sin(4 * t),
        adjust: 0, recoil: 0, carry: true,
      } : pose)
      if (pose) {
        const { lift: l, recoil: r } = pose
        body.position.y = -0.036 + 0.075 * l + 0.032 * r
        body.rotation.x = 0.1 - 0.225 * l - 0.07 * r - pose.adjust * 0.37
        body.rotation.y = -0.08 + 0.38 * l
        head.rotation.x = 0.08 - 0.32 * l
        if (pose.mega) {
          const compression = pose.compress || 0
          body.rotation.x = 0.27 - 0.51 * l - 0.13 * r + 0.19 * compression
          body.rotation.y = -0.08 + 0.61 * l
          body.position.y -= 0.14 * compression
          head.rotation.x = -0.11 + 0.35 * l + 0.16 * compression
        }
        head.rotation.y = -body.rotation.y
      } else body.rotation.y = 0
      for (let j = 0; j < 2; j++) {
        const k = j * 2 - 1
        arms[j].visible = !pose && !carry
        legs[j].rotation.z = pose ? k * 0.21 : 0
        legs[j].rotation.x = pose ? -body.rotation.x + k * 0.23 : stride * k * 0.91
        if (pose?.mega) {
          legs[j].rotation.x += (pose.tuck || 0) * (0.45 + 0.75 * k) + k * (pose.compress || 0) * 0.58
        }
        arms[j].rotation.x = -stride * k * 0.82
        arms[j].rotation.z =
          k *
          (panic || win
            ? 2.46 + 0.28 * Math.sin(t * 18)
            : 0.18 + (!run && j && Math.sin(t * 1.54) > 0.84 ? 1.9 + 0.31 * Math.cos(t * 19) : 0))
      }
    }
    function plantFeet(height = 0) {
      body.position.y += root.position.y + height - Math.min(...legs.map(floorGap))
    }
    let ribbons, celebrating = false
    function celebrate(dt, time, face, reduced) {
      move(dt, time, root.position.x, root.position.z, face, 'celebrate')
      celebrating = true
      // Wind up, punch the air with one fist, then land in a two-arm victory pose.
      const ease = (a, b) => easeAt(time, a, b)
      const flight = reduced ? 0 : progressAt(time, 0.56, 1.04)
      const jump = 4 * flight * (1 - flight)
      const load = reduced ? 0 : ease(0.37, 0.5) - ease(0.5, 0.56)
      const landing = reduced ? 0 : ease(1.02, 1.09) - ease(1.09, 1.23)
      const crouch = load + landing
      const punch = reduced ? 1 : ease(0.5, 0.66)
      const salute = reduced ? 1 : ease(0.93, 1.22)
      if (!reduced) {
        ribbons ??= paperBurst(root)
        ribbons(time-.73,0,1.27,-.67,1.32)
      }
      expression(reduced ? 'laugh' : time<.39?'surprise':time<.56?'blink':time<1.04?'laugh':time<1.13?'blink':'wink')
      body.position.y = 0.65 * jump - 0.105 * crouch
      body.rotation.x = 0.33 * crouch - 0.09 * jump
      const kick = ease(.57,.72) - ease(.88,1.03)
      const flourish = reduced?0:ease(1.13,1.26)
      body.rotation.z = 0.27 * jump - 0.16*flourish
      body.rotation.y = -0.33*kick + 0.24*flourish
      head.rotation.x = -0.14 - 0.21 * jump - 0.15 * crouch
      head.rotation.y = -0.13 * jump
      arms[0].rotation.z = -0.2 - 1.03 * punch - 1.1 * salute + 1.57*flourish
      arms[1].rotation.z = 0.2 + 2.28 * punch - 0.15 * salute
      for (let j = 0; j < 2; j++) {
        const side = j * 2 - 1
        arms[j].rotation.x = 0.58 * load + 0.25 * jump
        legs[j].rotation.x = -0.86 * crouch + side * 0.84 * jump
        legs[j].rotation.z = side * (0.89 * kick + 0.18 * salute)
      }
      plantFeet(0.78 * jump)
    }
    function runAway(time, distance) {
      const ease = (a, b) => easeAt(time, a, b)
      const startle = ease(0, 0.14) - ease(0.19, 0.32)
      const load = ease(0.19, 0.435) - ease(0.435, 0.61)
      const flick = ease(0.45, 0.685) - ease(0.68, 0.85)
      const turn = ease(0.625, 0.785)
      const run = Math.max(0, time - 0.7)
      const step = Math.sin(48 * run)
      const lean = ease(0.66, 0.78) - 0.51 * ease(0.8, 0.95)
      const travel = dash(time, distance)
      expression(time < 0.23 ? 'surprise' : time < 0.47 ? 'left' : time < 0.56 ? 'blink' : time < 0.87 ? 'left' : 'smile')
      root.position.set(0.46 + 0.19 * load - 0.13 * flick + travel, 0, 0)
      root.rotation.y = 0.1 + 0.29 * load - 0.27 * flick + 1.47 * turn
      body.rotation.set(-0.12 * startle + 0.32 * turn + 0.49 * lean + 0.27 * load, 0, 0.21 * flick - 0.12 * load)
      head.rotation.set(
        -0.14 - 0.21 * startle - 0.21 * turn - 0.28 * lean + 0.16 * load - 0.2 * flick,
        0.28 * startle - 0.63 * load - 0.36 * flick - 0.39 * lean,
        -0.13 * flick,
      )
      arms[0].rotation.set(-0.4 * (1 - turn) - step - 0.66 * load, 0, -0.98 + 0.35 * load - 1.13 * flick + 0.69 * turn)
      arms[1].rotation.set(step, 0, 0.31 + 1.25 * startle + 0.96 * load + 0.6 * flick)
      for (let j = 0; j < 2; j++)
        legs[j].rotation.set((j ? -1 : 1) * 1.04 * step - 0.35 * turn - 0.46 * load - 0.32 * lean, 0, (j ? 1 : -1) * (0.13 + 0.25 * load))
      plantFeet(0.17 * startle + 0.31 * flick + 0.086 * Math.abs(step) + 0.12 * (ease(0.77, 0.85) - ease(0.85, 0.96)))
      return arms[0].localToWorld(V(0, -0.338, 0))
    }
    return { root, move, hammerFace, celebrate, runAway, plantFeet, expression, joints: { head, body, arms, legs } }
  }

  // Accelerate out of the throw, then keep a fast, even sprint.
  function dash(time, distance) {
    const run = Math.max(0, time - 0.74)
    return distance * (run < 0.12 ? run * run / 0.24 : run - 0.06) / 0.275
  }

  const actor=worker()
  let time=0,age=0,mode='idle',x=0,z=0
  function cue(action){mode=action;age=0}
  function update(dt){
    time+=dt;age+=dt
    if(mode==='celebrate'&&age<2)actor.celebrate(dt,age,0,false)
    else {
      const u=Math.min(1,age/.72)
      const swing=mode==='strike'&&u<1?{adjust:0,lift:Math.sin(Math.PI*Math.min(1,u/.72)),recoil:Math.max(0,Math.sin((u-.72)*Math.PI/.28))}:null
      actor.move(dt,time,x,z,0,mode==='panic'?'panic':'idle',false,swing)
    }
  }
  return {object:actor.root,cue,update,move(a,b){x=a;z=b;cue('walk')},dispose:()=>dispose(actor.root)}
}
