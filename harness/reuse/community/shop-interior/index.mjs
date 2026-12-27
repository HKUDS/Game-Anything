// MIT · games/wreck-it/game/art.js · see LICENSE and provenance.json
import {workshop} from '../model-tools/index.mjs'
export function createInterior({THREE,style='pastry',color=0x27867f,accent=0xffb844}){
  const {T,V,pi,cream,white,dark,brass,timber,red,green,rand,group,box,ball,cyl,tor,stick,bake,ao,dispose}=workshop(THREE)
  function leaves(g, x, y, z, s = 1) {
    for (let k = 0; k < 10; k++) {
      const a = k * 2.4,
        v = 0.14 + rand() * 0.17
      const leaf = ball(
        g,
        [0x287055, 0x529e59, 0x93ba46, 0x7bab36][k % 4],
        0.105 * s,
        v * s,
        0.09 * s,
        x + Math.cos(a) * 0.17 * s,
        y + v * 0.61 * s,
        z + Math.sin(a) * 0.17 * s,
        true,
      )
      leaf.rotation.z = -Math.cos(a) * 0.99
      leaf.rotation.x = Math.sin(a) * 0.99
    }
  }
  function furnishing(g, i, s) {
    const {
      w,
      h,
      l,
      decor: { style },
    } = i
    const brown = 0x844931,
      aqua = 0x2fa89d,
      blue = 0x305888,
      gold = 0xffac21,
      jade = 0x28805a
    const accent = [s.accent, aqua, 0xdd583b, blue][(i.id + i.room) % 4]
    const base = -h / 2
    if (i.kind === 'mug') {
      if (style === 'pencils') {
        cyl(g, blue, 0.076, 0.114, 0, -0.043, 0, 0.064)
        for (let j = -2; j <= 2; j++) {
          const pencil = group(g, j * 0.023, 0.049, 0)
          pencil.rotation.z = -j * 0.11
          cyl(pencil, [gold, red, green, white, aqua][j + 2], 0.01, 0.091, 0, 0, 0, 0.01, 6)
          cyl(pencil, 0xe0b67f, 0.001, 0.023, 0, 0.057, 0, 0.01, 6)
        }
      } else if (style === 'succulent') {
        cyl(g, 0xc75b42, 0.081, 0.091, 0, -0.057, 0, 0.056)
        cyl(g, cream, 0.087, 0.022, 0, -0.012, 0)
        leaves(g, 0, 0, 0, 0.32)
      } else if (style === 'tea') {
        cyl(g, 0xf6a229, 0.081, 0.182, 0, -0.011, 0, 0.067)
        cyl(g, white, 0.085, 0.019, 0, 0.073, 0)
        cyl(g, 0xffef52, 0.044, 0.021, 0.043, 0.074, 0.043).rotation.x = 1.57
      } else {
        ball(g, 0x67c5ba, 0.081, 0.075, 0.081, 0, -0.027, 0)
        cyl(g, 0x348f94, 0.037, 0.083, 0, 0.06, 0)
        cyl(g, cream, 0.046, 0.019, 0, 0.096, 0)
      }
      return
    }
    if (i.kind === 'lamp') {
      cyl(g, dark, 0.017, 0.22, 0, 0.128, 0)
      if (style === 'lantern') {
        ball(g, 0xffae58, 0.198, 0.159, 0.198, 0, -0.016, 0)
        for (const y of [-0.124, -0.07, -0.016, 0.038, 0.092])
          cyl(g, 0xffde88, Math.sqrt(0.04 - (y + 0.016) ** 2 * 1.54), 0.013, 0, y, 0)
        for (const y of [-0.175, 0.142]) cyl(g, brown, 0.082, 0.04, 0, y, 0)
      } else if (style === 'orb') {
        ball(g, 0xffefac, 0.132, 0.132, 0.132, 0, 0, 0)
        tor(g, brass, 0.213, 0.02, 0, 0, 0).rotation.set(1.17, 0, 0.3)
        tor(g, brass, 0.19, 0.014, 0, 0, 0).rotation.y = 0.65
      } else {
        cyl(g, dark, 0.069, 0.116, 0, 0.071, 0)
        cyl(g, s.color, 0.096, 0.134, 0, -0.027, 0, 0.247)
        cyl(g, brass, 0.254, 0.021, 0, -0.096, 0)
        ball(g, cream, 0.121, 0.084, 0.121, 0, -0.102, 0)
      }
      return
    }
    ao(g, 0, base + 0.014, 0, w * 1.7, l * 1.7)
    if (style === 'flowerbox') {
      box(g, s.color, 1.63, 0.33, 0.65, 0, base + 0.165, 0, 0.05)
      box(g, cream, 1.66, 0.08, 0.692, 0, base + 0.31, 0, 0.02)
      for (let j = -2; j <= 2; j++) {
        const x = j * 0.304
        ball(g, green, 0.216, 0.142, 0.239, x, 0.018, 0, true)
        for (const dir of [-1, 1]) {
          const y = 0.175 + 0.053 * Math.cos(j * 7 + dir)
          const flower = group(g, x + 0.069 * dir, y, dir * 0.138)
          const color = [0xf34d30, white, gold, 0xff86a4][(j + 4 + i.room + dir) % 4]
          for (let k = 0; k < 5; k++)
            ball(
              flower,
              color,
              0.057,
              0.05,
              0.055,
              0.073 * Math.cos(k * 1.257),
              0.073 * Math.sin(k * 1.257),
              0,
              true,
            )
          ball(flower, gold, 0.047, 0.047, 0.058, 0, 0, 0.025 * dir, true)
        }
      }
      return
    }
    if (style === 'globe' || style === 'sculpture') {
      cyl(g, brown, 0.288, 0.085, 0, base + 0.044, 0)
      cyl(g, brass, 0.054, 0.318, 0, -0.317, 0, 0.079)
      if (style === 'globe') {
        const globe = group(g, 0, 0.156, 0)
        globe.rotation.z = -0.35
        tor(globe, brass, 0.342, 0.019, 0, 0, 0)
        ball(globe, 0x398ec1, 0.291, 0.291, 0.291, 0, 0, 0)
        for (let j = 0; j < 8; j++) {
          const a = j * 2.4,
            lat = 0.93 * Math.sin(j * 1.55)
          const island = group(globe)
          island.rotation.set(-lat, a, 0, 'YXZ')
          ball(island, 0x96c95d, 0.108, 0.122, 0.045, 0, 0, 0.27, true)
          ball(island, 0xbdde83, 0.086, 0.068, 0.038, 0.061, 0.082, 0.259, true)
        }
      } else {
        box(g, s.color, 0.5, 0.289, 0.45, 0, -0.323, 0, 0.018)
        tor(g, brass, 0.277, 0.059, 0, 0.144, 0).rotation.y = 0.39
        ball(g, red, 0.165, 0.165, 0.165, -0.089, 0.088, 0.061, true)
        ball(g, blue, 0.075, 0.075, 0.075, 0.12, 0.288, 0.056, true)
      }
      return
    }
    if (i.kind === 'pot') {
      const glaze = style === 'orange' ? 0xefe2b0 : style === 'sunflower' ? blue : 0xd65e45
      cyl(g, glaze, 0.286, 0.341, 0, base + 0.17, 0, 0.198)
      cyl(g, cream, 0.301, 0.068, 0, -0.223, 0)
      cyl(g, brown, 0.267, 0.024, 0, -0.18, 0)
      if (style === 'orange') {
        cyl(g, brown, 0.045, 0.43, 0, 0.027, 0, 0.072)
        for (let j = 0; j < 6; j++) {
          const a = j * 2.4
          ball(
            g,
            j % 2 ? jade : 0x67a63c,
            0.22,
            0.197,
            0.22,
            0.134 * Math.cos(a),
            0.224 + 0.108 * Math.sin(j * 1.59),
            0.127 * Math.sin(a),
            true,
          )
        }
        for (let j = 0; j < 10; j++) {
          const a = j * 2.4
          ball(
            g,
            0xff8318,
            0.073,
            0.078,
            0.073,
            Math.cos(a) * 0.293,
            0.219 + 0.156 * Math.sin(j * 1.43),
            Math.sin(a) * 0.293,
          )
        }
      } else if (style === 'cactus') {
        for (const dir of [-1, 0, 1]) {
          const x = dir * 0.218,
            y = dir === 0 ? 0.121 : dir === 1 ? 0.038 : -0.004
          if (dir) stick(g, jade, 0.084, [0, -0.1, 0], [x, y - 0.064, 0])
          const r = dir ? 0.092 : 0.138
          ball(g, jade, r, dir ? 0.172 : 0.34, r, x, y, 0)
          for (const d of [-1, 1])
            ball(g, 0x8dbb55, 0.023, dir ? 0.125 : 0.262, 0.025, x + d * r * 0.5, y, r * 0.83, true)
        }
        for (let j = 0; j < 6; j++)
          ball(g, 0xff567d, 0.047, 0.064, 0.043, 0.059 * Math.cos(j), 0.45, 0.059 * Math.sin(j), true)
        ball(g, gold, 0.04, 0.043, 0.038, 0, 0.495, 0)
      } else {
        for (let j = -1; j <= 1; j++) {
          const x = j * 0.214,
            y = j === 0 ? 0.346 : 0.152 + 0.043 * j
          stick(g, jade, 0.019, [0, -0.211, 0], [x, y, 0])
          ball(g, green, 0.063, 0.131, 0.045, x - 0.066, y - 0.185, 0, true).rotation.z = 0.82
          const flower = group(g, x, y, 0)
          flower.rotation.y = 0.32 + j * 0.36
          for (let k = 0; k < 9; k++) {
            const a = (k * 2 * pi) / 9
            ball(
              flower,
              k % 2 ? gold : 0xffd532,
              0.048,
              0.085,
              0.032,
              0.088 * Math.sin(a),
              0.088 * Math.cos(a),
              0,
              true,
            ).rotation.z = -a
          }
          ball(flower, brown, 0.077, 0.077, 0.045, 0, 0, 0)
        }
      }
      return
    }
    if (i.kind === 'stool') {
      if (style === 'pouf') {
        box(g, brown, 0.475, 0.137, 0.475, 0, -0.26, 0)
        box(g, accent, 0.566, 0.386, 0.566, 0, -0.035, 0, 0.082)
        box(g, cream, 0.586, 0.049, 0.586, 0, 0.134, 0, 0.018)
        box(g, accent, 0.6, 0.182, 0.6, 0, 0.238, 0, 0.075)
        for (const d of [-1, 1])
          for (const k of [-1, 1]) ball(g, cream, 0.024, 0.011, 0.024, d * 0.115, 0.328, k * 0.115, true)
      } else {
        const spool = style === 'spool'
        cyl(g, brown, 0.297, 0.064, 0, -0.292, 0)
        cyl(g, spool ? dark : timber, 0.211, 0.527, 0, 0, 0, spool ? 0.211 : 0.262)
        for (let j = 0; j < 7; j++)
          cyl(
            g,
            spool ? 0x347978 : 0xf1ba6c,
            spool ? 0.228 : 0.267 - 0.007 * j,
            0.048,
            0,
            -0.225 + j * 0.072,
            0,
          )
        cyl(g, spool ? timber : cream, 0.299, 0.082, 0, 0.284, 0)
        if (spool) cyl(g, brown, 0.065, 0.018, 0, 0.323, 0)
      }
      return
    }
    if (i.kind === 'table') {
      if (style === 'bistro') {
        cyl(g, s.color, 0.331, 0.056, 0, base + 0.04, 0, 0.389)
        cyl(g, brass, 0.06, 0.92, 0, -0.02, 0, 0.105)
        cyl(g, s.color, 0.246, 0.109, 0, 0.391, 0, 0.152)
        for (let j = 0; j < 16; j++)
          cyl(g, brass, 0.093, 0.081, 0.405 * Math.sin((j * pi) / 8), 0.46, 0.405 * Math.cos((j * pi) / 8))
        cyl(g, cream, 0.445, 0.079, 0, 0.5, 0)
      } else {
        for (const x of [-0.38, 0.38])
          for (const z of [-0.38, 0.38]) stick(g, brown, 0.044, [x, base, z], [x * 0.84, 0.448, z * 0.84])
        box(g, timber, 0.985, 0.119, 0.984, 0, 0.468, 0)
        if (style === 'chess') {
          for (let j = 0; j < 8; j++)
            for (let k = 0; k < 8; k++)
              box(
                g,
                (j + k) % 2 ? dark : cream,
                0.111,
                0.019,
                0.111,
                (k - 3.5) * 0.11,
                0.53,
                (j - 3.5) * 0.11,
                0,
              )
          for (const dir of [-1, 1])
            for (let j = 0; j < 5; j++) {
              const x = (j - 2.5) * 0.11,
                z = (j % 2 ? 2.5 : 3.5) * 0.11 * dir,
                c = dir > 0 ? white : 0x673326
              cyl(g, c, 0.019, 0.068, x, 0.574, z, 0.042, 8)
              ball(g, c, 0.032, 0.032, 0.032, x, 0.618, z, true)
            }
        } else {
          box(g, blue, 0.846, 0.013, 0.694, 0, 0.533, 0, 0)
          for (let j = -1; j < 2; j++) {
            box(g, cream, 0.665, 0.004, 0.012, 0, 0.541, j * 0.212, 0)
            box(g, cream, 0.013, 0.004, 0.428, j * 0.327, 0.541, 0, 0)
          }
          cyl(g, cream, 0.061, 0.875, 0, 0.584, -0.377).rotation.z = pi / 2
        }
      }
      return
    }
    if (style === 'crate') {
      box(g, 0xb7753c, 1.48, 1.22, 1.38)
      for (const d of [-1, 1]) {
        box(g, 0xe4a05b, 0.152, 1.31, 1.475, d * 0.668, 0, 0)
        box(g, 0xf3b867, 1.57, 0.132, 1.468, 0, d * 0.578, 0)
        box(g, 0xedac64, 1.48, 0.16, 0.052, 0, 0, d * 0.709).rotation.z = d * 0.659
        box(g, 0x856142, 0.056, 1.29, 1.479, d * 0.444, 0, 0, 0.009)
      }
      return
    }
    const big = i.kind === 'case'
    const depth = big ? 1.39 : 0.831
    const inset = style === 'aquarium' ? 0.19 : style === 'pastry' ? 0.13 : 0
    const front = depth / 2 - inset
    const casing =
      style === 'radio' || style === 'television' ? brown : style === 'drawers' ? red : s.color
    box(g, casing, w - 0.05, h - 0.07, depth - inset, 0, -0.025, -inset / 2, 0.052)
    if (inset) {
      box(g, casing, w - 0.05, 0.113, depth, 0, -h / 2 + 0.061, 0, 0.019)
      for (const d of [-1, 1])
        box(g, casing, 0.068, h - 0.103, depth, d * (w / 2 - 0.062), -0.015, 0, 0.018)
    }
    box(g, 0xffcf83, w, 0.069, depth + 0.038, 0, h / 2 - 0.034, 0, 0.014)
    if (style === 'catalog' || style === 'drawers') {
      const cols = big ? 1 : 4,
        rows = big ? 4 : 3
      for (let x = 0; x < cols; x++)
        for (let y = 0; y < rows; y++) {
          const a = (w - 0.19) / cols,
            b = (h - 0.229) / rows,
            dx = a * (x - (cols - 1) / 2),
            dy = b * (y - (rows - 1) / 2)
          box(g, big ? 0xc63927 : timber, a - 0.026, b - 0.026, 0.034, dx, dy, front, 0.007)
          box(g, big ? dark : brass, big ? 1.11 : 0.158, 0.057, 0.061, dx, dy, front + 0.019, 0.009)
          if (!big) box(g, cream, 0.117, 0.039, 0.013, dx, dy, front + 0.052, 0.002)
        }
    } else if (style === 'television' || style === 'radio') {
      if (big) {
        box(g, dark, 1.05, 0.93, 0.111, -0.147, 0, front, 0.047)
        box(g, 0x93cec6, 0.92, 0.803, 0.142, -0.147, 0, front, 0.065)
        for (let j = 0; j < 5; j++)
          box(
            g,
            [cream, gold, aqua, red, blue][j],
            0.142,
            0.462,
            0.012,
            (j - 2) * 0.142 - 0.147,
            0.03,
            front + 0.073,
            0.004,
          )
        for (const d of [-1, 1])
          cyl(g, brass, 0.083, 0.1, 0.518, d * 0.165 + 0.082, front).rotation.x = pi / 2
      } else {
        for (const d of [-1, 1]) {
          cyl(g, dark, 0.396, 0.075, d * 0.51, -0.04, front).rotation.x = pi / 2
          cyl(g, 0x42525b, 0.283, 0.085, d * 0.51, -0.04, front).rotation.x = pi / 2
          cyl(g, brass, 0.11, 0.091, d * 0.51, -0.04, front).rotation.x = pi / 2
        }
        box(g, cream, 0.42, 0.093, 0.048, 0, 0.426, front, 0.012)
      }
    } else if (style === 'aquarium') {
      box(g, 0x42c3ca, w - 0.18, h - 0.261, 0.052, 0, 0, front)
      for (let j = 0; j < 14; j++)
        ball(g, j % 2 ? cream : brass, 0.079, 0.058, 0.053, (j - 6.5) * 0.124, -0.399, front + 0.025, true)
      for (let j = -1; j <= 1; j++) {
        const dx = 0.475 * j,
          dy = 0.122 * Math.cos(3 * j) + 0.066
        ball(g, j ? 0xff7541 : gold, 0.164, 0.093, 0.041, dx, dy, front + 0.055, true)
        ball(g, 0xffbf56, 0.081, 0.107, 0.035, dx - 0.159, dy, front + 0.049, true)
        ball(g, dark, 0.022, 0.022, 0.012, dx + 0.094, dy + 0.02, front + 0.09)
        for (let k = 1; k <= 3; k++)
          ball(
            g,
            white,
            0.019,
            0.019,
            0.013,
            dx + 0.169 + 0.022 * (k % 2),
            dy + k * 0.061,
            front + 0.037,
            true,
          )
      }
      for (const x of [-0.72, 0.68]) leaves(g, x, -0.388, front, 0.61)
    } else if (style === 'pastry') {
      box(g, brown, w - 0.191, h - 0.245, 0.033, 0, 0, front)
      for (const y of [-0.36, 0.04]) {
        box(g, cream, w - 0.145, 0.052, 0.153, 0, y, front)
        for (let j = -2; j <= 2; j++) {
          const x = j * 0.327
          cyl(g, 0xe99446, 0.128, 0.128, x, y + 0.09, front, 0.096)
          ball(g, j % 2 ? white : 0xffc1ba, 0.122, 0.081, 0.108, x, y + 0.164, front)
          ball(g, red, 0.044, 0.047, 0.041, x, y + 0.235, front, true)
        }
      }
    }
  }

  const object=group()
  function place(kind,style,x,z,w,h,l,y=0){
    const node=group(object,x,y,z)
    furnishing(node,{id:object.children.length,room:1,kind,decor:{style},w,h,l},{color,accent})
    const bounds=new T.Box3().setFromObject(node)
    node.position.y+=y-bounds.min.y
  }
  place('bar',style,0,-.86,3.3,1.5,.84)
  place('table',style==='pastry'?'bistro':'chess',-.33,.72,1.45,1.04,1.2)
  place('stool','pouf',.88,.78,.62,.56,.62)
  place('pot','sunflower',-1.55,.55,.62,1,.62)
  place('pot','cactus',1.62,.06,.6,1,.6)
  bake(object)
  return {object,dispose:()=>dispose(object)}
}
