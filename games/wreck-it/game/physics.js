import { furnish } from './interiors.js'
import { Vector3 } from './vendor/three.js'
import { plan } from './plans.js'
import R from './vendor/rapier.js'
export const ready = R.init()
export const H = 2.42,
  D = 0.42,
  pitch = H + D,
  W = 7.2,
  L = 4.85,
  dt = 1 / 90
export const sites = [
  { floors: 2, color: 0x147877, accent: 0xe35438, sign: 'CAFÉ', cargo: 0 },
  { floors: 2, color: 0x345478, accent: 0xf49731, sign: 'BOOKS', cargo: 1 },
  { floors: 3, color: 0x457060, accent: 0xec6456, sign: 'HOTEL', cargo: 2 },
  {
    floors: 1,
    goal: 1,
    color: 0x236785,
    accent: 0xe05835,
    sign: 'CLUB',
    cargo: 0,
    center: true,
  },
  {
    floors: 3,
    goal: 0,
    color: 0x864852,
    accent: 0xeb8630,
    sign: 'LAB',
    cargo: 1,
    sandbox: true,
  },
]
export const campaign = [0, 1, 5, 2, 6, 7, 8, 9]
sites.push(
  {
    floors: 2,
    color: 0x8c4833,
    accent: 0xea983a,
    sign: 'MILL',
    cargo: 1,
    roof: 'toolbox',
  },
  {
    floors: 3,
    color: 0x336480,
    accent: 0xffab28,
    sign: 'PORT',
    cargo: 2,
    roof: 'case',
  },
  { floors: 3, color: 0x995144, accent: 0x7fac95, sign: 'ART', cargo: 1, roof: 'stack' },
  {
    floors: 4,
    color: 0x47477e,
    accent: 0xf09255,
    sign: 'SKY',
    cargo: 2,
    roof: 'case',
  },
  {
    floors: 4,
    color: 0x205750,
    accent: 0xe84833,
    sign: 'APEX',
    cargo: 2,
    roof: 'trophy',
  },
)
export const missions = [
  [
    '街角咖啡馆',
    '拆柱子',
    2,
    (i) => i.kind === 'post',
    '拆墙面',
    3,
    (i) => i.wall,
    '任意楼层都可以，窗墙、隔墙和砖墙都算。',
  ],
  [
    '巷尾书店',
    '拆一楼窗墙',
    3,
    (i) => i.f === 0 && i.kind === 'window',
    '拆柱子',
    6,
    (i) => i.kind === 'post',
    '绕过 L 形转角，拆掉一楼三面窗墙。',
  ],
  [
    '旧厂房',
    '拆一楼砖墙',
    2,
    (i) => i.f === 0 && i.kind === 'brick',
    '拆二楼柱子',
    5,
    (i) => i.f === 1 && i.kind === 'post',
    '一楼正面的砖墙独自承重，留意后排的两面砖墙。',
  ],
  [
    '山顶旅馆',
    '拆一楼柱子',
    3,
    (i) => i.kind === 'post' && i.f === 0,
    '拆楼上柱子',
    9,
    (i) => i.kind === 'post' && i.f > 0,
    '二楼和三楼合计拆九根柱子。',
  ],
  [
    '西岸码头',
    '拆承重墙',
    4,
    (i) => i.kind === 'brick',
    '拆一楼柱子',
    5,
    (i) => i.f === 0 && i.kind === 'post',
    'T 形平台左后方有水箱，注意栈桥根部的支撑。',
  ],
  [
    '空中画廊',
    '拆柱子',
    6,
    (i) => i.kind === 'post',
    '拆承重墙',
    2,
    (i) => i.kind === 'brick',
    '三层任选六根柱子拆除。',
  ],
  [
    '云端公寓',
    '拆顶楼柱子',
    6,
    (i) => i.f === 3 && i.kind === 'post',
    '拆 1–3 楼柱子',
    13,
    (i) => i.f < 3 && i.kind === 'post',
    '双向悬挑托住屋顶花园，留意顶层水箱。',
  ],
  [
    '市立图书馆',
    '一楼留 1 根',
    9,
    (i) => i.f === 0 && i.kind === 'post',
    '楼上每层拆 5 根',
    15,
    (i) => i.f > 0 && i.kind === 'post',
    '二至四楼各拆五柱，一楼只留最后一根。',
  ],
]
// Name, hit count, material. Loose objects score separately from structural work.
const contents = {
  bar: ['吧台', 3, 'wood'],
  books: ['书柜', 3, 'wood'],
  table: ['圆桌', 2, 'wood'],
  stool: ['凳子', 1, 'wood'],
  pot: ['盆栽', 1, 'clay'],
  planter: ['花槽', 2, 'clay'],
  case: ['行李箱', 2, 'wood'],
  crate: ['空投箱', 2, 'wood'],
  toolbox: ['工具箱', 2, 'metal'],
  tank: ['水箱', 3, 'metal'],
  vent: ['通风机', 3, 'metal'],
  cup: ['咖啡杯招牌', 2, 'clay'],
  stack: ['书堆', 2, 'wood'],
  mug: ['杯子', 1, 'glass'],
  book: ['书本', 1, 'paper'],
  lamp: ['吊灯', 1, 'glass'],
}
export const strength = (i) =>
  i.toughness ||
  (i.disguised ? 3 : i.prop ? contents[i.kind][1] : i.kind === 'brick' ? 4 : i.wall ? 2 : 3)
export const bearing = (i) => i.kind === 'post' || i.kind === 'brick'
export const partName = (i) =>
  i?.disguised
    ? '墙体'
    : i?.label ||
      i?.decor?.name ||
      contents[i?.kind]?.[0] ||
      { post: '木柱', window: '窗墙', partition: '普通隔墙（非承重）', brick: '承重砖墙' }[i?.kind]
export const supportFloor = (i) => Math.max(0, i.f)
const sizes = {
  bar: [1.99, 1.18, 0.87, 3],
  books: [1.99, 1.18, 0.87, 10],
  case: [1.58, 1.32, 1.48, 3],
  table: [1, 1.08, 1, 1],
  stool: [0.6, 0.66, 0.6, 0.52],
  pot: [0.75, 1.08, 0.75, 0.85],
}
const sub = (o, a, b) => (a.x - o.x) * (b.z - o.z) - (a.z - o.z) * (b.x - o.x)
function hull(pts) {
  const half = (ps) => {
    let h = []
    for (let p of ps) {
      while (h.length > 1 && sub(h.at(-2), h.at(-1), p) <= 0) h.pop()
      h.push(p)
    }
    return h.slice(0, -1)
  }
  pts.sort((a, b) => a.x - b.x || a.z - b.z)
  return [...half(pts), ...half(pts.reverse())]
}
export class Model {
  constructor(site = 0, round = 1, survival = false, sandbox = !survival && (site === 4 || site === 3)) {
    this.sandbox = sandbox
    this.hiddenWalls = (survival || sandbox) && !sites[site].center
    this.index = site
    this.site = sites[site]
    this.mission = missions[campaign.indexOf(site)]
    const world = (this.world = new R.World({ x: 0, y: -14, z: 0 }))
    world.timestep = dt
    world.numSolverIterations = 9
    this.items = []
    const add = (kind, f, x, y, z, w, h, l, m, friction = 0.66) => {
      const body = world.createRigidBody(
        (m ? R.RigidBodyDesc.dynamic() : R.RigidBodyDesc.fixed())
          .setTranslation(x, y, z)
          .setAngularDamping(0.24)
          .setLinearDamping(0.1)
          .setCanSleep(false),
      )
      const deck = kind === 'deck' ? plan(site, f) : null
      const collider = (dx, dz, width, depth, mass) => {
        const shape = R.ColliderDesc.cuboid(width / 2, h / 2, depth / 2)
          .setTranslation(dx, 0, dz)
          .setFriction(friction)
          .setMass(mass)
          .setRestitution(0.045)
        if (kind === 'window') shape.setCollisionGroups((2 << 16) | (0xffff ^ (4 << f)))
        if (deck) shape.setCollisionGroups(((4 << f) << 16) | 0xffff)
        world.createCollider(shape, body)
      }
      // A continuous slab with several contact patches, mass distributed by area.
      if (deck) {
        for (const [l, b, r, t] of deck.rects)
          collider((l + r) / 2, (b + t) / 2, r - l, t - b, m * (((r - l) * (t - b)) / deck.area))
      } else collider(0, 0, w, l, m)
      const i = { id: this.items.length, kind, f, x, y, z, w, h, l, m, handle: body.handle, deck }
      if (contents[kind]) {
        i.prop = true
        i.material = contents[kind][2]
        i.room = f + 1
      } else i.room = f
      this.items.push(i)
      return i
    }
    add('base', -1, 0, -0.42, 0.34, 10.4, 0.84, 8.7, 0)
    add('ground', -1, 0, -1.06, 0, 100, 0.4, 100, 0)
    const s = this.site
    for (let f = 0; f < s.floors; f++) {
      const b = f * pitch,
        layout = plan(site, f)
      for (const [x, z] of layout.posts) {
        add('post', f, x, b + H / 2, z, 0.52, H, 0.52, 1.5, 0.78)
      }
      for (const { x, z, side, solid, length, partition } of layout.walls) {
        if (partition) continue
        const h = solid ? H : H - 0.23,
          d = solid ? 0.34 : 0.2
        const i = add(
          solid ? 'brick' : 'window',
          f,
          x,
          b + h / 2,
          z,
          side ? d : length,
          h,
          side ? length : d,
          solid ? 4.5 : 1.18,
          0.85,
        )
        i.wall = true
        i.side = side
      }
      add('deck', f, 0, b + H + D / 2, 0, W, D, L, (15 * layout.area) / (W * L))
      const prop = (kind, x, z, w, h, l, m) => add(kind, f, x, b + pitch + h / 2, z, w, h, l, m)
      if (f === s.floors - 1) {
        if (s.center) {
          const a = round * 2.4,
            r = Math.min(0.92, (round - 1) * 0.27)
          prop('trophy', r * Math.sin(a), r * Math.cos(a), 1.64, 1.3, 1.45, 4)
        } else {
          const [left, right, plants] = layout.cargo
          prop(s.roof || ['cup', 'stack', 'case', null, 'toolbox'][site], ...left, 1.58, 1.32, 1.48, 3)
          prop(s.cargo === 2 ? 'tank' : 'vent', ...right, 1.54, 1.14, 1.4, s.cargo === 2 ? 17 : 4)
          prop('planter', ...plants, 1.65, 0.76, 0.7, 1.58)
        }
      }
    }
    if (!s.center)
      for (let room = 0; room < s.floors; room++) {
        const layout = plan(site, Math.max(0, room - 1))
        // Allow a direct walk through the first café window to the rear wall.
        const items =
          room === 0 && site === 0
            ? [
                ['bar', 1.48, -0.93],
                ['stool', 1.08, 0.23],
                ['stool', 1.98, 0.23],
                ['pot', 2.28, 1.38],
              ]
            : layout.furniture
        const base = room * pitch
        for (const [kind, x, z] of items) {
          const [w, h, l, m] = sizes[kind]
          add(kind, room - 1, x, base + h / 2, z, w, h, l, m)
          if (kind === 'bar' || kind === 'table') {
            for (const dx of kind === 'bar' ? [-0.61, 0.23, 0.62] : [0.12])
              add('mug', room - 1, x + dx, base + h + 0.11, z + 0.11, 0.19, 0.205, 0.19, 0.038)
          }
          if (kind === 'books')
            add('book', room - 1, x + 0.3, base + h + 0.084, z, 0.5, 0.14, 0.37, 0.085)
        }
        {
          for (const [x, z] of plan(site, room).lights) {
            const lamp = add('lamp', room - 1, x, base + H - 0.23, z, 0.52, 0.36, 0.52, 0)
            this.body(lamp).collider(0).setSensor(true)
          }
        }
      }
    this.posts = this.items.filter((i) => i.kind === 'post')
    this.decks = this.items.filter((i) => i.kind === 'deck')
    if (survival) {
      const roof = this.decks.at(-1)
      this.settlement = 0
      const cargo = this.items.filter((i) => i.f === roof.f && !i.deck)
      // Pick an empty patch of roof without intersecting equipment.
      search: for (const [l, b, r, t] of roof.deck.rects) {
        for (let z = t - 0.6; z >= b + 0.5; z -= 0.2)
          for (let x = l + 0.62; x <= r - 0.5; x += 0.2) {
            if (
              cargo.some((i) => Math.abs(x - i.x) < i.w / 2 + 0.52 && Math.abs(z - i.z) < i.l / 2 + 0.52)
            )
              continue
            this.delivery = add('crate', roof.f, x, s.floors * pitch + 2.42, z, 0.94, 0.94, 0.94, 6)
            this.body(this.delivery).setEnabled(false)
            break search
          }
      }
    }
    this.chips = []
    if (!s.center || sandbox)
      for (let k = 0; k < 15; k++) {
        const chip = add('chip', -2, 0, -6, 0, 0.33, 0.29, 0.15, 0.082)
        this.body(chip).setEnabled(false)
        this.chips.push(chip)
      }
    this.splinters = []
    for (let k = 0; k < 12; k++) {
      const chip = add('splinter', -2, 0, -6, 0, 0.19, 0.62, 0.19, 0.073)
      this.body(chip).setEnabled(false)
      this.splinters.push(chip)
    }
    this.scraps = []
    if (!s.center || sandbox)
      for (let k = 0; k < 10; k++) {
        const scrap = add('scrap', -2, 0, -6, 0, 0.144, 0.085, 0.114, 0.014)
        this.body(scrap).setEnabled(false)
        this.scraps.push(scrap)
      }
    this.fragments = [...this.chips, ...this.splinters, ...this.scraps]
    // Sensors block the walker through Walker.objects, but add no mass or
    // structural contacts. Append them after all original bodies so their
    // handles and the solver ordering stay unchanged.
    this.partitions = []
    for (const { f, deck } of this.decks) {
      for (const { x, z, side, length, partition } of deck.walls) {
        if (!partition) continue
        const i = add(
          'partition',
          f,
          x,
          f * pitch + H / 2,
          z,
          side ? 0.16 : length,
          H,
          side ? length : 0.16,
          0,
        )
        i.wall = true
        i.side = side
        this.body(i).collider(0).setSensor(true)
        this.partitions.push(i)
      }
    }
    // The finish affects aiming and walking only. Keep the actual collider,
    // mass and support footprint intact for the solver and balance checks.
    if (this.hiddenWalls)
      for (const i of this.items) {
        if (!i.wall || i.kind === 'window') continue
        i.disguised = true
        i.material = 'partition'
        i.surface = { w: i.side ? 0.28 : i.w, l: i.side ? i.l : 0.28 }
      }
    if (this.hiddenWalls) furnish(this.items, site, s.floors)
    this.chipLife = 0
    this.out = []
    this.allowUndo = true
    this.history = []
    this.damage = new Map()
    this.advance(38)
    if (sandbox) {
      this.addScenery(add)
      this.syncAttached(new Vector3())
    }
    this.parts = this.items.filter((i) => partName(i))
  }
  // A tile is a selectable face of one rigid slab. Keep its original
  // contacts intact until the first hole, then rebuild only that slab.
  addScenery(add) {
    this.attached = []
    this.tiles = []
    const target = (kind, label, material, toughness, f, x, y, z, w, h, l) => {
      const i = add(kind, f, x, y, z, w, h, l, 0)
      Object.assign(i, { prop: true, label, material, toughness, room: f + 1 })
      this.body(i).collider(0).setSensor(true)
      this.body(i).collider(0).setCollisionGroups(0)
      return i
    }
    const attach = (i, parent) => {
      i.parentId = parent.id
      this.attached.push(i)
    }
    for (const slab of [this.items[0], ...this.decks]) {
      const { f, x, y, z, h } = slab
      const rects = slab.deck?.rects || [[-5.2, -4.35, 5.2, 4.35]]
      slab.tiles = []
      for (const [l, b, r, t] of rects) {
        const cols = Math.max(1, Math.round((r - l) / 1.85)),
          rows = Math.max(1, Math.round((t - b) / 1.8))
        const w = (r - l) / cols,
          d = (t - b) / rows
        for (let j = 0; j < rows; j++)
          for (let k = 0; k < cols; k++) {
            const tile = target(
              'tile',
              f < 0 ? '地板' : f === this.site.floors - 1 ? '屋顶' : '楼板',
              'stone',
              2,
              f,
              x + l + w * (k + 0.5),
              y,
              z + b + d * (j + 0.5),
              w,
              h,
              d,
            )
            tile.tile = true
            slab.tiles.push(tile)
            this.tiles.push(tile)
            attach(tile, slab)
          }
      }
      if (slab.deck)
        attach(
          target(
            'trim',
            f === this.site.floors - 1 ? '招牌与围栏' : '栏杆与雨棚',
            'metal',
            1,
            f,
            0,
            y + 0.27,
            2.4,
            1,
            0.5,
            0.25,
          ),
          slab,
        )
    }
    for (const i of this.items) {
      if (i.kind === 'lamp') attach(i, this.decks[i.room])
      if (i.kind === 'trophy')
        Object.assign(i, { prop: true, label: '奖杯', material: 'metal', toughness: 2, room: i.f + 1 })
    }
    const street = (label, mat, x, z, w, h, l) => {
      const i = target('street', label, mat, 1, -1, x, h / 2, z, w, h, l)
      attach(i, this.items[0])
    }
    street('行道树', 'wood', -4.25, -1.45, 1.1, 3.25, 1.1)
    street('行道树', 'wood', 4.18, -2.43, 1.1, 3.95, 1.1)
    for (const x of [-4.26, 4.36]) street('花坛', 'clay', x, 0.56, 0.9, 0.96, 2.03)
    street('立牌', 'wood', -3.91, 3.34, 0.94, 1.29, 0.61)
    street('路灯', 'metal', 4.56, 2.43, 0.48, 3.93, 0.48)
    for (const [x, z] of [
      [3.93, 3.97],
      [3.04, 4.07],
      [-4.86, 2.1],
    ])
      street('路锥', 'paper', x, z, 0.45, 0.6, 0.45)
    for (const i of [...this.attached, ...this.partitions]) {
      if (i.tile || i.kind === 'trim') continue
      const slab = i.wall ? this.decks[i.f - 1] || this.items[0] : this.items[i.parentId]
      i.anchor = slab.tiles.find(
        (t) => Math.abs(i.x - t.x) <= t.w / 2 + 0.001 && Math.abs(i.z - t.z) <= t.l / 2 + 0.001,
      )?.id
    }
  }
  openTile(tile) {
    const slab = this.items[tile.parentId],
      body = this.body(slab)
    while (body.numColliders()) this.world.removeCollider(body.collider(0), true)
    for (const t of slab.tiles) {
      if (!this.body(t).isEnabled()) continue
      const c = R.ColliderDesc.cuboid(t.w / 2, t.h / 2, t.l / 2)
        .setTranslation(t.x - slab.x, 0, t.z - slab.z)
        .setFriction(0.66)
        .setRestitution(0.045)
        .setMass(slab.deck ? (slab.m * t.w * t.l) / slab.deck.area : 0)
      if (slab.deck) c.setCollisionGroups(((4 << slab.f) << 16) | 0xffff)
      this.world.createCollider(c, body)
    }
    body.recomputeMassPropertiesFromColliders()
    if (!body.numColliders()) body.setEnabled(false)
    for (const i of [...this.attached, ...this.partitions]) {
      if (i.anchor === tile.id || (i.parentId === slab.id && !body.isEnabled()))
        this.body(i).setEnabled(false)
    }
  }
  body(i) {
    return this.world.getRigidBody(i.handle)
  }
  syncAttached(point) {
    for (const i of this.attached) {
      const parent = this.items[i.parentId]
      if (!parent.deck) continue
      const b = this.body(i)
      if (!b.isEnabled()) continue
      const slab = this.body(parent),
        q = slab.rotation()
      point
        .set(i.x, i.y - parent.y, i.z)
        .applyQuaternion(q)
        .add(slab.translation())
      b.setTranslation(point, false)
      b.setRotation(q, false)
    }
  }
  advance(n = 1) {
    const point = new Vector3()
    for (let j = 0; j < n; j++) {
      this.world.step()
      if (this.attached) this.syncAttached(point)
      for (const wall of this.partitions) {
        const body = this.body(wall)
        if (!body.isEnabled()) continue
        if (wall.f > 0) {
          const slab = this.body(this.decks[wall.f - 1])
          point
            .set(wall.x, pitch / 2, wall.z)
            .applyQuaternion(slab.rotation())
            .add(slab.translation())
          body.setTranslation(point, false)
          body.setRotation(slab.rotation(), false)
        }
        // A falling ceiling crushes the infill without awarding a demolition.
        const roof = this.body(this.decks[wall.f])
        const underside = point
          .set(wall.x, -D / 2, wall.z)
          .applyQuaternion(roof.rotation())
          .add(roof.translation())
        if (underside.y < body.translation().y + H / 2 - 0.36) body.setEnabled(false)
      }
      if (this.chipLife > 0 && --this.chipLife === 0)
        for (const i of this.fragments) this.body(i).setEnabled(false)
    }
  }
  snapshot() {
    return {
      data: this.world.takeSnapshot(),
      out: this.out.slice(),
      damage: new Map(this.damage),
      chipLife: this.chipLife,
    }
  }
  restore(snap) {
    this.world.free()
    this.world = R.World.restoreSnapshot(snap.data)
    this.out = snap.out.slice()
    this.damage = new Map(snap.damage)
    this.chipLife = snap.chipLife
    this.demolition = null
  }
  undo() {
    if (this.history.length) this.restore(this.history.pop())
  }
  remember(snap) {
    if (this.sandbox && this.history.length >= 40) this.history.shift()
    this.history.push(snap)
  }
  begin(i, record = true) {
    if (
      this.demolition ||
      this.out.includes(i.id) ||
      !this.parts.includes(i) ||
      !this.body(i).isEnabled()
    )
      return
    const pos = this.body(i).translation(),
      before = record && this.allowUndo ? this.snapshot() : null
    const hits = this.hits(i)
    this.demolition = { i, pos, before, hits, initial: hits, needed: strength(i) }
  }
  hits(i) {
    return this.damage.get(i.id)?.length || 0
  }
  pause() {
    const job = this.demolition
    if (job?.before && job.hits > job.initial) this.remember(job.before)
    this.demolition = null
  }
  strike(power = false) {
    const job = this.demolition
    if (!job) return false
    const { i, before, pos, motion } = job
    job.hits = power ? job.needed : job.hits + 1
    if (job.hits < job.needed) {
      // Immutable local hit records can be shared by undo snapshots and replay frames.
      const dx = motion ? motion.contact.x - pos.x : 0
      const dz = motion ? motion.contact.z - pos.z : i.l / 2
      const side = i.wall ? i.side : Math.abs(dx / i.w) > Math.abs(dz / i.l)
      const face = Math.sign(side ? dx : dz) || 1
      const offset = side ? dz : dx
      const mark = { side, face, offset }
      this.damage.set(i.id, [...(this.damage.get(i.id) || []), mark])
      return false
    }
    if (before) this.remember(before)
    this.damage.delete(i.id)
    const center = this.body(i).translation()
    // Remove cached contact pairs immediately. Undo restores the collider from the pre-hit snapshot.
    this.world.removeCollider(this.body(i).collider(0), true)
    this.body(i).setEnabled(false)
    if (i.tile) this.openTile(i)
    if (i.prop && !i.tile) {
      this.chipLife = 74
      const small = strength(i) === 1
      for (const [k, piece] of this.scraps.entries()) {
        if (small && k >= 6) break
        const b = this.body(piece),
          a = k * 2.399,
          dx = Math.cos(a),
          dz = Math.sin(a)
        b.setEnabled(true)
        b.setTranslation(
          {
            x: center.x + dx * i.w * 0.34,
            y: center.y + i.h * ((k % 3) - 1) * 0.28,
            z: center.z + dz * i.l * 0.34,
          },
          true,
        )
        b.setLinvel({ x: dx * 1.62, y: 0.84 + (k % 4) * 0.43, z: dz * 1.62 }, true)
        b.setAngvel({ x: dz * 7, y: 4 - k, z: dx * 9 }, true)
      }
    } else if (i.wall || i.tile) {
      this.chipLife = 119
      for (const [k, chip] of this.chips.entries()) {
        const b = this.body(chip),
          u = (k % 3) - 1,
          v = Math.floor(k / 3) - 2
        const gap = (i.side ? i.l : i.w) / 3,
          dir = (k % 2 ? 1 : -1) * (1.3 + Math.random() * 1.4)
        b.setEnabled(true)
        b.setTranslation(
          {
            x: center.x + (i.side ? 0 : u * gap),
            y: center.y + (i.tile ? 0 : v * 0.43),
            z: center.z + (i.tile ? (v * i.l) / 5 : i.side ? u * gap : 0),
          },
          true,
        )
        b.setRotation({ x: 0, y: i.side ? Math.SQRT1_2 : 0, z: 0, w: i.side ? Math.SQRT1_2 : 1 }, true)
        b.setLinvel(
          { x: i.side ? dir : u * 0.52, y: Math.random() * 1.23, z: i.side ? u * 0.52 : dir },
          true,
        )
        b.setAngvel({ x: dir * 3, y: v * 2, z: dir }, true)
      }
    } else {
      // The timber splits in place. Give each section its own spin and outward velocity.
      this.chipLife = 119
      for (const [k, chip] of this.splinters.entries()) {
        const b = this.body(chip),
          x = (k % 2) * 2 - 1,
          z = (Math.floor(k / 2) % 2) * 2 - 1,
          row = Math.floor(k / 4) - 1
        b.setEnabled(true)
        b.setTranslation(
          { x: center.x + 0.115 * x, y: center.y + 0.74 * row, z: center.z + 0.115 * z },
          true,
        )
        b.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true)
        b.setLinvel(
          { x: x * (1.1 + 0.43 * (k % 3)), y: 1.1 - row * 0.81, z: z * (1.7 - 0.49 * row) },
          true,
        )
        b.setAngvel({ x: z * (5 + row), y: x * 3, z: -x * (6 + z) }, true)
      }
    }
    this.out.push(i.id)
    this.demolition = null
    return true
  }
  get upperCounts() {
    return [1, 2, 3].map((f) => this.posts.filter((i) => i.f === f && this.out.includes(i.id)).length)
  }
  get goals() {
    if (!this.mission) return []
    return [1, 4].map((k) => ({
      label: this.mission[k],
      need: this.mission[k + 1],
      n:
        this.index === 9 && k === 4
          ? this.upperCounts.reduce((n, c) => n + Math.min(5, c), 0)
          : this.out.filter((id) => this.mission[k + 2](this.items[id])).length,
    }))
  }
  get eligible() {
    if (this.mission)
      return (
        this.goals.every((g) => g.n >= g.need) &&
        (this.index !== 9 || this.goals[0].n === this.goals[0].need)
      )
    return this.out.length >= this.site.goal
  }
  get score() {
    const n = this.structureCount
    return n * 100 + n * (n - 1) * 25 + (this.out.length - n) * 25
  }
  get structureCount() {
    return this.out.filter((id) => !this.items[id].prop).length
  }
  // The chosen strip separates only after demolition is locked.
  settleGround(drop) {
    const side = this.sinkSide
    const base = this.items[0]
    if (!this.movingGround) {
      const fixed = this.body(base)
      this.world.removeCollider(fixed.collider(0), true)
      const section = (depth) =>
        R.ColliderDesc.cuboid(base.w / 2, base.h / 2, depth / 2)
          .setMass(0)
          .setFriction(0.66)
          .setRestitution(0.045)
      const depth = (base.l * 3) / 8
      this.world.createCollider(section(base.l - depth).setTranslation(0, 0, (-side * depth) / 2), fixed)
      this.movingGround = this.world.createRigidBody(
        R.RigidBodyDesc.kinematicPositionBased().setTranslation(
          0,
          base.y,
          base.z + (side * (base.l - depth)) / 2,
        ),
      )
      this.world.createCollider(section(depth), this.movingGround)
    }
    this.settlement = drop
    this.movingGround.setNextKinematicTranslation({
      x: 0,
      y: base.y - drop,
      z: this.movingGround.translation().z,
    })
  }
  failed() {
    return this.decks.find((i) => {
      const b = this.body(i),
        q = b.rotation()
      return b.isEnabled() && (b.translation().y < i.y - 0.32 || q.x * q.x + q.z * q.z > 0.008)
    })
  }
  // Horizontal projection of mass above a storey and the convex hull of its bearing patches.
  balance(f, omit = -1) {
    let x = 0,
      z = 0,
      m = 0,
      pts = []
    for (const i of this.items) {
      if (
        i.f < f ||
        i.parentId != null ||
        this.out.includes(i.id) ||
        i.id === omit ||
        (i === this.delivery && !this.body(i).isEnabled())
      )
        continue
      const p = i.deck ? this.body(i).worldCom() : this.body(i).translation()
      if (i.f === f && bearing(i)) {
        for (let dx of [-i.w / 2, i.w / 2])
          for (let dz of [-i.l / 2, i.l / 2]) pts.push({ x: p.x + dx, z: p.z + dz })
      } else if (i.f > f || i.kind === 'deck' || p.y > f * pitch + H - 0.15) {
        const mass = i.tiles && i.tiles.some((t) => this.out.includes(t.id)) ? this.body(i).mass() : i.m
        x += p.x * mass
        z += p.z * mass
        m += mass
      }
    }
    const center = { x: x / (m || 1), z: z / (m || 1) },
      polygon = hull(pts)
    const margin = polygon.length
      ? Math.min(
          ...polygon.map((a, k) => {
            const b = polygon[(k + 1) % polygon.length]
            return sub(a, b, center) / Math.hypot(a.x - b.x, a.z - b.z)
          }),
        )
      : -3
    return { center, polygon, margin }
  }
  free() {
    this.world.free()
  }
}
