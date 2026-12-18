// Each slab is a union of non-overlapping rectangles. The exact same outline
// supplies the collision boxes, edge rails, walking limits and plan previews.
const full = [-3.6, -2.425, 3.6, 2.425]
export const planNames = [
  '矩形柱网',
  'L 形转角',
  '错层退台',
  '独柱平衡',
  '自由实验',
  '临街大开间',
  '栈桥与挑台',
  '庭院与连桥',
  '交错悬挑',
  '中庭与空中回廊',
]
const floors = [
  ['临街铺面', '露台座席'],
  ['L 形书廊', '退台阅览室'],
  ['大堂', '转角露台', '山景阁'],
  ['独柱大厅'],
  ['实验区', '试验平台', '屋顶工坊'],
  ['临街大开间', '密柱车间'],
  ['T 形栈桥', '侧挑平台', '瞭望台'],
  ['双翼庭院', '跨庭连桥', '错层展廊'],
  ['左挑厅', '右挑厅', '双向挑台', '屋顶花园'],
  ['中庭门廊', '双翼书廊', '空中连桥', '退台冠厅'],
]
// Infill only. Each entry is [centre x, centre z, runs along z, clear length].
// Keep the original openings at the café entrance and both gallery wings.
const partitions = {
  0: [[[0, 0, true, 3.26]], [[-1.5, 1.92, false, 2.42]]],
  1: [[[-3, 0.96, true, 1.34]], [[0, 0, true, 3.26]]],
  2: [
    [[3, 0.96, true, 1.34]],
    [
      [-1.6, -0.96, true, 1.34],
      [1.85, -1.92, false, 1.72],
    ],
  ],
  4: [[[0, 0, true, 3.26]], [[1.5, 1.92, false, 2.42]], [[-3, 0.96, true, 1.34]]],
  5: [
    [],
    [
      [0.94, 1.92, false, 1.3],
      [-3, -0.96, true, 1.34],
    ],
  ],
  6: [[[-0.665, 1.92, false, 0.75]], [[1.5, -1.92, false, 2.42]], [[0, -0.98, false, 2.08]]],
  7: [
    [
      [-3, 1.295, true, 0.67],
      [3, 1.295, true, 0.67],
    ],
    [[3, -1.125, true, 1.01]],
  ],
  8: [
    [[0, 0, false, 2.48]],
    [[0.765, 1.92, false, 0.95]],
    [[-1.53, 0.935, true, 1.39]],
    [[-0.765, -1.92, false, 0.95]],
  ],
  9: [
    [],
    [
      [-2.22, -1.92, false, 0.98],
      [2.22, -1.92, false, 0.98],
    ],
    [
      [-1.46, 0.71, true, 0.84],
      [1.46, 0.71, true, 0.84],
    ],
  ],
}
const plans = new Map()
export function plan(site, f = 0) {
  const key = site + '/' + f
  if (plans.has(key)) return plans.get(key)
  let rects = [full],
    front = [-3, 0, 3],
    middle = [-3, 3],
    rear = [-3, 0, 3],
    midZ = 0,
    landing = [-0.32, -0.065]
  let walls = [],
    furniture = [],
    cargo = [
      [-1.95, 0.34],
      [1.14, -0.69],
      [0.35, 1.14],
    ]
  const wall = (x, z, side, solid, length) => walls.push({ x, z, side, solid, length })
  const back = (a, b, solid) => wall((a + b) / 2, -1.92, false, solid, b - a - 0.65)
  const side = (x, z, solid, length = 1.28) => wall(x, z, true, solid, length)
  const item = (kind, x, z) => furniture.push([kind, x, z])
  switch (site) {
    case 1:
      rects = [
        [-3.6, -2.425, 3.6, 0.42],
        [-3.6, 0.42, 0.56, 2.425],
      ]
      front = [-3, 0]
      back(-3, 0, false)
      back(0, 3, true)
      side(-3, -0.96, false)
      side(3, -0.96, true)
      side(0, 0.96, false)
      wall(-1.5, 1.92, false, false, 2.35)
      item('books', -1.48, -0.95)
      item('pot', 0.84, -0.95)
      item('pot', -2.15, 1.07)
      cargo = [
        [-1.95, 0.34],
        [1.48, -1.15],
        [-1.13, 1.75],
      ]
      landing = [-1.28, 0.47]
      break
    case 2: {
      const left = -3 + 1.4 * f,
        c = left / 2 + 1.5
      rects = [[left - 0.6, -2.425, 3.6, 2.425]]
      front = rear = [left, c, 3]
      middle = [left, 3]
      back(left, c, false)
      back(c, 3, true)
      side(left, -0.96, false)
      side(3, -0.96, f > 0)
      item('table', c + 0.43, -0.38)
      item('stool', c + 0.43, 0.65)
      item('pot', left + 0.87, -1.04)
      cargo = [
        [0.73, 0.05],
        [2.6, -0.78],
        [1.52, 1.43],
      ]
      landing = [c - 0.53, 0.31]
      break
    }
    case 5:
      if (!f) {
        front = []
        middle = []
        back(-3, 0, true)
        back(0, 3, true)
        side(-3, -0.96, false)
        side(3, -0.96, false)
        side(3, 0.96, false)
        wall(1.5, 1.92, false, true, 2.35)
        wall(-1.5, 1.92, false, false, 2.35)
      } else {
        back(-3, 0, false)
        back(0, 3, true)
        side(3, -0.96, true)
      }
      item('case', -1.87, -0.73)
      item('case', 1.64, 0.56)
      break
    case 6:
      rects = [
        [-3.6, -2.425, 3.6, 0.35],
        [-1.77, 0.35, 1.77, 2.425],
      ]
      front = [-1.33, 0, 1.33]
      midZ = -0.11
      back(-3, 0, true)
      back(0, 3, true)
      side(3, -1.02, true)
      side(-3, -1.02, false)
      side(-1.33, 0.99, true, 1.19)
      side(1.33, 0.99, false, 1.19)
      item('case', 1.6, -0.88)
      item('stool', -2.1, -0.81)
      cargo = [
        [2.07, -0.88],
        [-1.54, -0.98],
        [0, 1.36],
      ]
      landing = [0, 0.32]
      break
    case 7:
      rects = [
        [-3.6, -2.425, 3.6, -0.6],
        [-3.6, -0.6, -1.08, 2.425],
        [1.08, -0.6, 3.6, 2.425],
      ]
      front = rear = [-3, 3]
      midZ = 0.67
      back(0, 3, true)
      side(3, -0.66, true, 1.8)
      side(-3, -0.66, false, 1.8)
      side(-1.39, 1.24, false, 1.38)
      side(1.39, 1.24, false, 1.38)
      item('pot', -2.33, 1.23)
      item('pot', 2.07, -0.77)
      cargo = [
        [-2.28, 0.17],
        [2.36, -0.6],
        [0, -1.5],
      ]
      landing = [-2.18, 0.02]
      break
    case 8: {
      const d = f % 2 ? 1 : -1
      rects = [[-2.78 + d * 0.82, -2.425, 2.78 + d * 0.82, 2.425]]
      front = rear = [-1.53, 0, 1.53]
      middle = [-1.53, 1.53]
      back(-1.53, 0, false)
      back(0, 1.53, true)
      side(d * 1.53, -0.96, true)
      side(-d * 1.53, 0.96, false)
      item('table', d * 2.54, 0.5)
      item('stool', d * 2.54, -0.49)
      cargo = [
        [-0.91, 0.22],
        [2.54, -0.69],
        [1.01, 1.36],
      ]
      break
    }
    case 9: {
      // A perimeter arcade around a void, then twin wings, a connecting
      // gallery and a recessed crown. Each support meets both adjacent slabs.
      if (f === 0) {
        rects = [
          [-3.6, -2.425, 3.6, -0.84],
          [-3.6, -0.84, -0.96, 0.84],
          [0.96, -0.84, 3.6, 0.84],
          [-3.6, 0.84, 3.6, 2.425],
        ]
        middle = [-3, -1.34, 1.34, 3]
        back(-3, 0, true)
        back(0, 3, false)
        for (const dir of [-1, 1]) {
          side(dir * 3, -0.96, true)
          side(dir * 3, 0.96, false)
        }
        wall(-1.5, 1.92, false, false, 2.35)
        item('pot', -2.26, 1.16)
        item('pot', 2.26, 1.16)
        item('table', -2.13, -0.89)
        item('stool', 2.12, -0.97)
        landing = [0, 1.47]
      } else if (f === 1) {
        rects = [
          [-3.6, -2.425, 3.6, -0.85],
          [-3.6, -0.85, -1.02, 2.425],
          [1.02, -0.85, 3.6, 2.425],
          [-1.02, 0.9, 1.02, 1.96],
        ]
        front = [-3, -1.44, 1.44, 3]
        middle = [-3, 3]
        rear = [-3, -1.44, 1.44, 3]
        back(-1.44, 1.44, true)
        for (const dir of [-1, 1]) {
          side(dir * 3, 0.96, false)
          side(dir * 3, -0.96, dir === 1)
          wall(2.22 * dir, 1.92, false, false, 0.94)
        }
        item('books', -1.31, -1.2)
        item('pot', 2.05, 0.7)
        item('pot', -2.05, 0.7)
        landing = [0, 1.4]
      } else if (f === 2) {
        rects = [
          [-3.42, -2.425, 3.42, -1.06],
          [-3.06, -1.06, -0.65, 0.58],
          [0.65, -1.06, 3.06, 0.58],
          [-3.42, 0.58, 3.42, 1.72],
          [-1.89, 1.72, 1.89, 2.425],
        ]
        front = []
        middle = [-2.63, -1.46, 1.46, 2.63]
        rear = [-2.76, 0, 2.76]
        back(-2.76, 0, false)
        back(0, 2.76, true)
        for (const dir of [-1, 1]) {
          side(dir * 2.63, -0.93, dir === -1, 1.21)
          side(dir * 2.63, 0.71, false, 0.72)
          wall(2.05 * dir, 1.42, false, false, 0.58)
        }
        item('table', -1.78, 0.02)
        item('stool', -1.8, -0.91)
        item('pot', 1.8, 0.15)
        item('pot', 1.4, -0.94)
        landing = [0, 1.15]
      } else {
        rects = [
          [-2.65, -2.425, 2.65, -1.1],
          [-2.97, -1.1, 2.97, 1.34],
          [-1.73, 1.34, 1.73, 2.425],
        ]
        front = []
        middle = [-2.55, 2.55]
        rear = [-2.19, 0, 2.19]
        back(-2.19, 0, true)
        back(0, 2.19, false)
        side(-2.55, -0.84, false, 1.04)
        side(2.55, -0.84, true, 1.04)
        side(-2.55, 0.69, false, 0.71)
        side(2.55, 0.69, false, 0.71)
        wall(0, 1.31, false, false, 2.28)
        cargo = [
          [0, 0.97],
          [-1.63, -0.91],
          [1.76, 0.17],
        ]
      }
      break
    }
    default:
      if (site === 3) middle = [-3, 0, 3]
      else {
        back(-3, 0, false)
        back(0, 3, true)
        side(-3, -0.96, false)
        side(3, -0.96, f > 0)
        side(3, 0.96, false)
        if (!f) wall(-1.5, 1.92, false, false, 2.35)
        item('bar', -1.46, -0.76)
        item('table', 1.6, 0.35)
        item('stool', 1.6, -0.62)
        item('stool', 1.6, 1.32)
        item('pot', -1.8, 1.03)
      }
  }
  // A storey's supports sit on the previous slab. Its ceiling can bridge
  // openings or project beyond it. Furniture and landing belong on this slab.
  if (site === 1 && f === 1) {
    rects = [
      [-3.6, -2.425, 2.08, 0.44],
      [-3.6, 0.44, 0.56, 2.425],
    ]
    rear = [-3, 0, 1.68]
    middle = [-3, 1.68]
    walls = []
    back(-3, 0, true)
    back(0, 1.68, false)
    side(-3, 0.96, false)
    side(1.68, -0.96, true)
    cargo = [
      [0.18, -1.15],
      [-2.55, -0.94],
      [-1.13, 1.75],
    ]
  }
  if (site === 5 && f === 1) {
    rects = [full]
    front = [-1.88, 0, 1.88]
    wall(-0.94, 1.92, false, false, 1.2)
    cargo = [
      [-1.63, -0.61],
      [1.48, -0.78],
      [0, 1.49],
    ]
  }
  if (site === 2 && f === 1) {
    rects = [
      [-2.2, -2.425, 3.6, 0.64],
      [-2.2, 0.64, 2.06, 2.425],
    ]
    front = [-1.6, 0, 1.63]
    walls = []
    back(-1.6, 0.7, true)
    side(3, -0.96, true)
    wall(-0.8, 1.92, false, false, 0.93)
    furniture = [
      ['books', -0.76, -0.96],
      ['pot', 2.35, -0.7],
      ['stool', -0.86, 1.43],
    ]
  }
  if (site === 2 && f === 2) {
    front = [-0.2, 0.74, 1.63]
    middle = [-0.2, 3]
    walls = []
    side(3, -0.96, false)
    back(-0.2, 1.4, true)
    back(1.4, 3, false)
    side(1.63, 0.96, true, 1.18)
    cargo = [
      [0.64, -0.04],
      [2.6, -0.78],
      [1.52, 1.43],
    ]
  }
  if (site === 6 && f === 1) {
    rects = [
      [-3.6, -2.425, 3.6, 0.54],
      [-1.77, 0.54, 3.6, 2.425],
    ]
    front = [-1.33, 1.33]
    middle = [-3, 0, 3]
    walls = []
    back(-3, 0, false)
    side(-3, -1, true, 1.12)
    side(1.33, 1, true, 1.15)
    wall(0, 1.92, false, false, 2)
    furniture = [
      ['table', 2.45, 1.13],
      ['stool', 2.45, 0.18],
      ['pot', -2.48, -0.88],
    ]
    landing = [0.32, 0.86]
  }
  if (site === 6 && f === 2) {
    rects = [
      [-3.6, -2.425, 3.6, -0.58],
      [-1.77, -0.58, 1.77, 2.425],
    ]
    front = [-1.33, 0, 1.33]
    middle = [-1.33, 1.33]
    midZ = -0.98
    walls = []
    back(-3, 0, true)
    back(0, 3, false)
    side(-1.33, 0.51, false, 2.2)
    side(1.33, 0.51, true, 2.2)
    cargo = [
      [2.07, -1.47],
      [-1.54, -1.48],
      [0, 1.36],
    ]
  }
  if (site === 7 && f === 1) {
    rects = [
      [-3.6, -2.425, 3.6, -0.6],
      [-3.6, -0.6, -1.08, 0.75],
      [1.08, -0.6, 3.6, 0.75],
      [-3.6, 0.75, 3.6, 2.425],
    ]
    front = [-1.52, 1.52]
    middle = [-3, 3]
    midZ = -0.33
    walls = []
    back(-3, 0, true)
    side(3, 0.8, false, 1.57)
    side(-3, 0.8, true, 1.57)
    wall(-2.36, 1.92, false, false, 1.04)
    furniture = [
      ['books', 0.08, -1.29],
      ['pot', -2.35, 0.06],
      ['stool', 2.32, 1.46],
    ]
    landing = [-0.16, 1.44]
  }
  if (site === 7 && f === 2) {
    rects = [
      [-3.6, -2.425, 3.6, -0.61],
      [-3.6, -0.61, -1.08, 2.425],
      [1.08, -0.61, 3.6, 1.92],
    ]
    front = [-3, 2.95]
    middle = [-1.48, 1.48]
    midZ = -0.84
    walls = []
    back(0, 3, false)
    side(-3, -0.5, true, 2.03)
    side(3, -0.7, true, 1.74)
    wall(-2.18, 1.92, false, false, 0.92)
    cargo = [
      [-2.28, 0.17],
      [2.36, -0.6],
      [0, -1.5],
    ]
  }
  if (site === 8) {
    if (!f) {
      rects = [
        [-3.6, -2.425, 1.96, 0.44],
        [-1.96, 0.44, 1.96, 2.425],
      ]
      furniture = [
        ['pot', -2.55, -0.91],
        ['stool', 0.79, 1.16],
      ]
    } else if (f === 1) {
      rects = [
        [-1.96, -2.425, 1.96, -0.5],
        [-1.96, -0.5, 3.6, 2.425],
      ]
      middle = [-1.53, 1.53]
      midZ = 0.04
      walls = []
      back(-1.53, 0, true)
      side(1.53, -0.96, false)
      side(-1.53, 0.96, true)
      furniture = [
        ['bar', 2.23, 0.7],
        ['stool', 3.04, -0.14],
      ]
    } else if (f === 2) {
      rects = [
        [-3.6, -2.425, 1.96, -0.49],
        [-2.22, -0.49, 2.22, 0.58],
        [-3.6, 0.58, 3.6, 2.425],
      ]
      front = [-1.53, 0.36, 3.07]
      middle = [-1.53, 0.54]
      midZ = -0.05
      walls = []
      back(-1.53, 0, false)
      back(0, 1.53, true)
      side(-1.53, -0.96, true)
      wall(1.72, 1.92, false, false, 2.03)
      furniture = [
        ['pot', -2.73, 1.49],
        ['table', -2.7, -1.51],
        ['stool', -1.83, -0.89],
      ]
      landing = [0.25, 0.46]
    } else {
      rects = [
        [-1.98, -2.425, 1.96, 0.56],
        [-1.98, 0.56, 3.6, 2.425],
      ]
      front = [-1.53, 0, 3.07]
      middle = [-1.53, 1.53]
      midZ = -0.22
      walls = []
      side(-1.53, 0.81, true, 1.51)
      side(1.53, 0.81, true, 1.51)
      back(0, 1.53, true)
      wall(1.54, 1.92, false, false, 2.36)
      cargo = [
        [-0.98, 0.14],
        [2.61, 1.49],
        [0.62, -1.59],
      ]
    }
  }
  const posts = [
    ...front.map((x) => [x, 1.92]),
    ...middle.map((x) => [x, midZ]),
    ...rear.map((x) => [x, -1.92]),
  ]
  if (site === 9 && f === 2) for (const x of [-2.63, -1.46, 1.46, 2.63]) posts.push([x, 1.42])
  if (site === 9 && f === 3) for (const x of [-2.55, -1.45, 1.45, 2.55]) posts.push([x, 1.31])
  for (const [x, z, side, length] of partitions[site]?.[f] ?? [])
    walls.push({ x, z, side, length, solid: false, partition: true })
  const area = rects.reduce((a, [l, b, r, t]) => a + (r - l) * (t - b), 0)
  const lights = [0, 3, 4, 5].includes(site)
    ? [
        [-1.55, -0.18],
        [1.55, -0.18],
      ]
    : rects.map(([l, b, r, t]) => [(l + r) / 2, (b + t) / 2])
  const p = {
    name: floors[site][f],
    rects,
    posts,
    walls,
    furniture,
    cargo,
    landing,
    area,
    lights,
    edges: edges(rects),
  }
  plans.set(key, p)
  return p
}
export function contains(rects, x, z) {
  return rects.some(([l, b, r, t]) => x >= l && x <= r && z >= b && z <= t)
}
// Keep only edges facing open space, including the recesses of concave slabs.
function edges(rects) {
  const out = []
  for (const vertical of [false, true]) {
    const axis = vertical ? 1 : 0
    const coords = [...new Set(rects.flatMap((r) => [r[axis], r[axis + 2]]))].sort((a, b) => a - b)
    for (const r of rects)
      for (const sign of [-1, 1]) {
        const k = r[1 - axis + (sign === 1 ? 2 : 0)]
        for (let i = 1; i < coords.length; i++) {
          const lo = coords[i - 1],
            hi = coords[i],
            mid = (lo + hi) / 2
          if (mid < r[axis] || mid > r[axis + 2]) continue
          const p = k + sign * 0.001
          if (contains(rects, vertical ? p : mid, vertical ? mid : p)) continue
          out.push({ vertical, k, lo, hi, sign })
        }
      }
  }
  return out
}
