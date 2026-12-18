import {
  V,
  worker,
  paperBurst,
  group,
  box,
  ball,
  cyl,
  tor,
  stick,
  bake,
  easeAt,
  progressAt,
} from './art.js'

const gold = 0xffbe15,
  light = 0xffed83,
  amber = 0xdf7516,
  teal = 0x146963
const pi = Math.PI

function coin(parent) {
  const c = group(parent)
  cyl(c, amber, 0.23, 0.072, 0, 0, 0)
  for (const side of [-1, 1]) {
    cyl(c, gold, 0.218, 0.018, 0, side * 0.037, 0)
    tor(c, light, 0.19, 0.014, 0, side * 0.045, 0).rotation.x = pi / 2
    const path = [-0.115, -0.058, 0, 0.058, 0.115]
    for (let j = 0; j < 4; j++) {
      const a = j % 2 ? 0.076 : -0.068
      stick(c, light, 0.022, [path[j], side * 0.055, a], [path[j + 1], side * 0.055, -a])
    }
  }
  bake(c)
  return c
}
function cup(parent) {
  const g = group(parent)
  cyl(g, teal, 0.17, 0.09, 0, 0.045, 0)
  cyl(g, amber, 0.07, 0.21, 0, 0.18, 0)
  cyl(g, gold, 0.22, 0.29, 0, 0.365, 0, 0.09)
  cyl(g, light, 0.233, 0.032, 0, 0.51, 0)
  for (const k of [-1, 1]) tor(g, gold, 0.111, 0.03, k * 0.21, 0.389, 0)
  ball(g, amber, 0.061, 0.062, 0.028, 0, 0.4, 0.17)
  bake(g)
  return g
}
function clock(parent) {
  const c = group(parent)
  cyl(c, teal, 0.24, 0.12, 0, 0, 0).rotation.x = pi / 2
  cyl(c, 0xfff3c8, 0.201, 0.03, 0, 0, 0.06).rotation.x = pi / 2
  for (const k of [-1, 1]) ball(c, 0xef6127, 0.09, 0.066, 0.071, k * 0.143, 0.19, 0)
  stick(c, teal, 0.019, [0, 0, 0.08], [0.094, 0.046, 0.08])
  bake(c)
  const hand = group(c)
  stick(hand, 0xf34420, 0.016, [0, 0, 0.105], [0, 0.158, 0.105])
  return { c, hand }
}
export const endings = {
  jobWin: ['catch', 'balance'],
  jobLoss: ['brick', 'tumble'],
  trialWin: ['cup', 'spin'],
  trialLoss: ['gust', 'alarm'],
}

export function endingShot(scene) {
  const actor = worker()
  const {
    root,
    joints: { head, body, arms, legs },
  } = actor
  scene.add(root)
  const props = group(scene)
  const coins = Array.from({ length: 10 }, () => coin(props))
  const blocks = Array.from({ length: 4 }, () => {
    const block = group(props)
    box(block, 0xd5522b, 0.4, 0.163, 0.21, 0, 0.0815, 0, 0.017)
    for (const x of [-0.11, 0, 0.11]) cyl(block, 0x943916, 0.033, 0.003, x, 0.162, 0)
    bake(block)
    block.scale.x = 0.8
    return block
  })
  const trophy = cup(props)
  const { c: alarm, hand } = clock(props)
  // Give the prop hand enough reach to clear the helmet brim during a turn.
  for (const arm of arms) arm.scale.y = 1.18
  trophy.scale.setScalar(0.66)
  alarm.scale.setScalar(0.82)
  for (const c of coins) c.scale.setScalar(0.85)
  const leaves = Array.from({ length: 15 }, (_, i) => {
    const leaf = group(props)
    ball(leaf, [0xa0b431, 0xde7629, 0x569759][i % 3], 0.115, 0.041, 0.025, 0, 0, 0)
    return leaf
  })

  const spray = paperBurst(scene)
  const encore = paperBurst(scene)

  return (name, t) => {
    props.children.forEach((p) => (p.visible = false))
    spray(-1)
    encore(-1)
    const ease = (a, b) => easeAt(t, a, b)
    const u = (a, b) => progressAt(t, a, b)
    const arc = (a, b) => 4 * u(a, b) * (1 - u(a, b))
    const pulse = (a, b, c) => ease(a, b) - ease(b, c)
    const drop = (end, d = 0.29) => 2.45 * (1 - u(end - d, end) ** 2)
    let jump = 0,
      mood = 'calm'
    const pose = (left, right) => {
      arms[0].rotation.z = -left
      arms[1].rotation.z = right
    }
    root.position.set(0, 0, 0)
    root.rotation.y = 0
    body.rotation.set(0, 0, 0)
    head.rotation.set(-0.14, 0, 0)
    for (const [i, k] of [-1, 1].entries()) {
      arms[i].rotation.set(0, 0, k * 0.22)
      legs[i].rotation.set(0, 0, k * 0.16)
    }

    if (name === 'catch') {
      // Flip the payment across the brim and catch it in the other glove.
      const first = arc(0.24, 0.39),
        second = arc(0.89, 1.05)
      const track = ease(0.39, 0.89),
        finish = ease(0.99, 1.16)
      pose(
        0.34 + 1.23 * ease(0.53, 0.78) - 0.28 * second + 0.19 * finish,
        1.57 - 0.3 * first + 0.56 * pulse(0.39, 0.49, 0.75) - 1.13 * track + 1.93 * finish,
      )
      head.rotation.set(
        -0.32 + 0.32 * ease(0.06, 0.24) - 0.62 * arc(0.37, 0.9) - 0.2 * finish,
        0.47 - 0.94 * track + 0.47 * finish,
        0,
      )
      jump = 0.28 * arc(0.996, 1.26)
      legs[1].rotation.z += jump * 2.6
      mood =
        t < 0.24
          ? 'right'
          : t < 0.36
            ? 'blink'
            : t < 0.65
              ? 'surprise'
              : t < 0.89
                ? 'left'
                : t < 1
                  ? 'blink'
                  : 'smile'
    } else if (name === 'balance') {
      // Every coin tips the scales a little further. Save both piles on one boot.
      const lean = Math.sin(((t - 0.17) * pi) / 0.172) * ease(0.16, 0.62) * (1 - ease(0.88, 1.13))
      const last = pulse(0.93, 1.08, 1.24)
      body.rotation.z = 0.14 * lean - 0.155 * last
      head.rotation.y = -0.55 * lean
      head.rotation.z = -body.rotation.z
      root.position.x = 0.12 * lean
      legs[1].rotation.z += 0.9 * ease(0.66, 0.94) * (1 - ease(1.2, 1.32))
      pose(1.57 - 0.24 * lean, 1.57 + 0.24 * lean)
      mood =
        t < 0.29 ? 'calm' : t < 0.92 ? 'surprise' : t < 1.12 ? 'blink' : 'wink'
    } else if (name === 'brick') {
      // He expects a coin. The brick is heavy enough to wrench his arm down.
      const jerk = pulse(0.38, 0.52, 0.73),
        fall = ease(0.72, 0.91),
        shrug = ease(1.13, 1.32)
      pose(0.4 + 1.7 * jerk + 1.04 * shrug, 1.57 - 0.53 * jerk - 0.91 * fall + 0.8 * shrug)
      body.rotation.z = -0.26 * jerk + 0.22 * arc(0.86, 1.14)
      head.rotation.set(
        -0.46 + 0.84 * ease(0.34, 0.52) - 0.51 * shrug,
        0.41 * (1 - shrug),
        -0.21 * shrug,
      )
      legs[1].rotation.z += 0.84 * arc(0.82, 1.17)
      root.position.x = -0.3 * ease(0.82, 1.08)
      jump = 0.18 * arc(0.84, 1.12)
      mood =
        t < 0.33 ? 'smile' : t < 0.54 ? 'blink' : t < 0.81 ? 'right' : t < 1.13 ? 'surprise' : 'regret'
    } else if (name === 'tumble') {
      const sneeze = arc(0.66, 0.89)
      pose(
        1.57 + 0.53 * sneeze - 0.77 * ease(0.87, 1.12),
        0.36 + 1.05 * ease(0.3, 0.68) + 0.91 * sneeze,
      )
      head.rotation.set(
        -0.12 - 0.32 * ease(0.32, 0.65) + 0.96 * sneeze + 0.74 * ease(0.91, 1.15),
        -0.31,
        0,
      )
      body.rotation.x = -0.08 * ease(0.36, 0.64) + 0.35 * sneeze
      root.position.x = 0.34 * ease(0.67, 0.93)
      jump = 0.16 * arc(0.68, 0.94)
      mood =
        t < 0.36 ? 'left' : t < 0.54 ? 'surprise' : t < 0.85 ? 'blink' : t < 1.08 ? 'surprise' : 'regret'
    } else if (name === 'cup') {
      // A second, smaller cork pop interrupts his confident pose.
      const bang = arc(0.55, 0.86) + 0.74 * arc(1.08, 1.34)
      pose(
        0.34 + 1.15 * ease(0.25, 0.49) + 0.85 * bang,
        1.57 - 0.21 * arc(0.268, 0.43) - 0.22 * bang,
      )
      body.rotation.z = 0.19 * bang
      head.rotation.set(
        -0.02 - 0.32 * bang,
        0.44 * (1 - ease(0.47, 0.66)) + 0.42 * pulse(0.82, 1.05, 1.18),
        -0.16 * bang,
      )
      legs[0].rotation.z -= 0.58 * bang
      jump = 0.31 * bang
      mood =
        t < 0.29
          ? 'right'
          : t < 0.55
            ? 'laugh'
            : t < 0.67
              ? 'blink'
              : t < 0.93
                ? 'surprise'
                : t < 1.08
                  ? 'wink'
                  : t < 1.22
                    ? 'surprise'
                    : 'laugh'
    } else if (name === 'spin') {
      const dizzy = ease(0.84, 0.94)
      const wobble = dizzy * Math.sin(18 * (t - 0.85)) * (1 - 0.65 * ease(0.95, 1.46))
      root.rotation.y = 4 * pi * ease(0.045, 0.895) + 0.25 * wobble
      root.position.x = 0.24 * wobble
      pose(1.43 + 0.81 * arc(0.28, 0.83) + 0.54 * wobble, 1.56)
      jump = 0.41 * arc(0.12, 0.88)
      legs[0].rotation.x = 1.24 * arc(0.15, 0.88)
      body.rotation.z = -0.18 * wobble
      head.rotation.z = 0.31 * wobble
      mood = t < 0.82 ? 'laugh' : t < 0.95 ? 'blink' : 'smile'
    } else if (name === 'gust') {
      // Run against the wind, disappear, then peek back in from the edge.
      const gust = ease(0.04, 0.4) * (1 - ease(0.89, 1.08))
      const step = gust * Math.sin(34 * t)
      root.position.x =
        -0.46 - 0.21 * ease(0, 0.19) + 4.6 * ease(0.29, 0.883) - 2.87 * ease(0.958, 1.23)
      root.position.z = 0
      root.rotation.y = -0.86 * gust
      body.rotation.z = 0.49 * gust + 0.41 * ease(0.99, 1.16)
      head.rotation.y = -0.44
      head.rotation.x = -0.14 + 0.32 * step
      arms[0].rotation.x = step
      arms[1].rotation.x = -step
      pose(0.32 + 1.07 * gust, 0.32 + 0.67 * gust + 1.12 * ease(1.09, 1.3))
      legs[0].rotation.x = 1.13 * step
      legs[1].rotation.x = -1.13 * step
      jump = 0.11 * Math.abs(step) + 0.35 * arc(0.42, 0.88)
      mood =
        t < 0.23 ? 'left' : t < 0.43 ? 'blink' : t < 0.92 ? 'surprise' : t < 1.31 ? 'left' : 'regret'
    } else {
      // Nod off between two alarm calls.
      const nod = pulse(0.01, 0.4, 0.48) + 0.78 * pulse(0.8, 1.04, 1.12)
      const jolt = arc(0.444, 0.863) + 0.68 * arc(1.057, 1.34)
      pose(1.57 - 0.25 * nod, 0.32 + 2.02 * jolt)
      jump = 0.39 * jolt
      legs[0].rotation.z -= 0.72 * jolt
      legs[1].rotation.z += 0.68 * jolt
      head.rotation.set(-0.12 + 0.43 * nod - 0.26 * jolt, -0.32 * nod, 0)
      body.rotation.z = -0.14 * jolt
      mood = t < 0.54 ? 'blink' : t < 0.875 ? 'surprise' : t < 1.057 ? 'blink' : t < 1.31 ? 'surprise' : 'regret'
    }
    actor.expression(mood)
    actor.plantFeet(jump)
    const palm = (side) => arms[side].localToWorld(V(0, -0.338, 0)).add(V(0, 0.133, 0))
    if (name === 'catch') {
      const c = coins[0],
        flight = u(0.39, 0.89)
      c.visible = true
      if (t < 0.39 || t >= 0.89) {
        c.position.copy(palm(t < 0.39 ? 1 : 0))
        c.position.y += 0.196 + drop(0.24, 0.24)
      } else c.position.set(0.716 * Math.cos(pi * flight), 1.096 + 1.17 * arc(0.39, 0.89), 0)
      c.rotation.set(pi / 2, 4 * pi * flight, 0, 'YXZ')
    } else if (name === 'balance') {
      coins.forEach((c, i) => {
        c.visible = true
        c.position.copy(palm(i % 2))
        c.position.y += 0.049 + 0.098 * Math.floor(i / 2) + drop(0.17 + 0.086 * i, 0.17)
        c.position.x += (i % 2 ? 1 : -1) * (0.054 + 0.016 * Math.sin(15 * t + i * 0.17))
        c.rotation.set(0, 0, 0)
      })
    } else if (name === 'brick') {
      const b = blocks[0],
        p = u(0.72, 1.005)
      b.visible = true
      b.position.copy(palm(1))
      if (t < 0.72) {
        b.position.y += drop(0.38)
        b.position.x += 0.04
      } else {
        b.position.set(
          0.756 + 0.37 * p + 0.08 * ease(1.005, 1.16),
          0.9 * (1 - p * p) + 0.4 * p * (1 - p) + 0.107 * arc(1.005, 1.16),
          0,
        )
      }
      b.rotation.y = p * 0.37
    } else if (name === 'tumble') {
      blocks.forEach((b, i) => {
        b.visible = true
        b.position.copy(palm(0))
        b.position.y += i * 0.163 + drop(0.19 + 0.105 * i, 0.19)
        const f = u(0.663, 1.03 + 0.062 * i)
        if (f > 0) {
          b.position.set(
            -0.716 - (0.5 + 0.43 * (i % 2)) * f,
            (0.9 + i * 0.163) * (1 - f * f) +
              0.72 * f * (1 - f) +
              0.07 * arc(1.03 + i * 0.062, 1.155 + i * 0.062),
            0.04 + (i < 2 ? -0.32 : 0.31) * f,
          )
        }
        b.rotation.y = f * (i % 2 ? 0.24 : -0.12)
      })
    } else if (name === 'cup' || name === 'spin') {
      trophy.visible = true
      trophy.position.copy(palm(1))
      trophy.position.x += 0.06 * Math.cos(root.rotation.y)
      trophy.position.z -= 0.06 * Math.sin(root.rotation.y)
      trophy.rotation.y = root.rotation.y
      if (name === 'cup') {
        trophy.position.y += drop(0.268, 0.26)
        spray(t - 0.55, 0.77, 1.3, -0.52, 1.05)
        encore(t - 1.08, 0.77, 1.3, -0.52, 0.65)
      }
    } else if (name === 'gust') {
      leaves.forEach((leaf, i) => {
        leaf.visible = true
        leaf.position.set(
          -4.3 + t * 12 - i * 0.45,
          0.21 + ((i * 0.37) % 1.63) + 0.15 * Math.sin(i + t * 7),
          i % 2 ? -1.31 : 1.31,
        )
        leaf.rotation.set(t * 8 + i, 0, i + t * 5)
      })
    } else {
      alarm.visible = true
      alarm.position.copy(palm(0))
      alarm.position.y += 0.198 + 0.31 * arc(0.444, 0.81) + 0.18 * arc(1.057, 1.31)
      alarm.rotation.z = 0.34 * Math.sin(77 * t) * (arc(0.42, 0.81) + arc(1.04, 1.31))
      hand.rotation.z = -pi * 2 * (ease(0.038, 0.246) + ease(0.44, 0.79) + ease(1.05, 1.27))
    }
  }
}
