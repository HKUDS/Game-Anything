// Each row is a storey. Swap models within the original footprints, so
// walkable space, mass, loose tabletop objects and scoring stay unchanged.
const rooms = {
  0: [
    { bar: 'pastry', stool: 'pouf', pot: 'sunflower' },
    {
      bar: 'radio',
      mug: ['succulent', 'flask', 'succulent', 'tea'],
      table: 'bistro',
      stool: 'cane',
      pot: 'orange',
    },
  ],
  1: [{ books: 'catalog', pot: ['globe', 'sunflower'] }, { pot: ['cactus', 'orange'] }],
  2: [
    { table: 'bistro', stool: 'pouf', pot: 'orange' },
    { table: 'chess', stool: 'cane', pot: 'globe' },
    { books: 'radio', stool: 'pouf', pot: 'sunflower' },
  ],
  4: [
    {
      bar: 'aquarium',
      mug: ['succulent', 'flask', 'succulent'],
      table: 'chess',
      stool: 'pouf',
      pot: 'sunflower',
    },
    {
      bar: 'catalog',
      mug: ['pencils', 'flask', 'pencils', 'pencils'],
      table: 'draft',
      stool: 'spool',
      pot: 'globe',
    },
    {
      bar: 'radio',
      mug: ['succulent', 'flask', 'succulent', 'tea'],
      table: 'bistro',
      stool: 'cane',
      pot: 'cactus',
    },
  ],
  5: [{ case: ['crate', 'drawers'] }, { case: ['drawers', 'television'] }],
  6: [
    { case: 'crate', stool: 'spool' },
    { case: 'television', stool: 'cane' },
    { table: 'draft', stool: 'pouf', pot: 'globe' },
  ],
  7: [
    { pot: ['sculpture', 'cactus'] },
    { pot: ['sunflower', 'globe'] },
    { books: 'aquarium', pot: 'orange', stool: 'pouf' },
  ],
  8: [
    { pot: 'orange', stool: 'cane' },
    { pot: 'sunflower', stool: 'pouf' },
    { bar: 'aquarium', mug: ['succulent', 'flask', 'succulent'], stool: 'spool' },
    { pot: 'cactus', table: 'bistro', stool: 'cane' },
  ],
  9: [
    { pot: ['orange', 'sunflower'], table: 'bistro', stool: 'pouf' },
    { pot: ['globe', 'cactus'], table: 'draft', stool: 'cane' },
    { pot: ['sculpture', 'sunflower'], books: 'catalog' },
    { pot: ['sculpture', 'orange'], table: 'chess', stool: 'pouf' },
  ],
}
const names = {
  succulent: '多肉小盆栽',
  flask: '玻璃花瓶',
  pencils: '彩铅筒',
  tea: '柠檬茶',
  pastry: '甜点展示柜',
  radio: '复古音响柜',
  catalog: '索引抽屉柜',
  aquarium: '热带鱼缸',
  sunflower: '向日葵',
  orange: '金桔树',
  globe: '地球仪',
  cactus: '开花仙人掌',
  sculpture: '环形雕塑',
  pouf: '软垫方凳',
  cane: '藤编凳',
  spool: '线轴凳',
  bistro: '花边小圆桌',
  chess: '棋盘桌',
  draft: '制图桌',
  crate: '货运木箱',
  drawers: '工具柜',
  television: '复古电视机',
  lantern: '纸灯笼',
  orb: '星环吊灯',
  shade: '工坊吊灯',
  flowerbox: '屋顶花箱',
}
const materials = {
  succulent: 'clay',
  pencils: 'wood',
  globe: 'metal',
  sculpture: 'metal',
  aquarium: 'glass',
  pastry: 'glass',
  television: 'glass',
  crate: 'wood',
  drawers: 'metal',
  lantern: 'paper',
}
export function furnish(items, site, stories) {
  const counts = new Map()
  for (const i of items) {
    if (!i.prop) continue
    let style = rooms[site]?.[i.room]?.[i.kind]
    if (i.kind === 'mug' && !style) {
      const table = rooms[site]?.[i.room]?.table
      if (table === 'draft') style = 'pencils'
      if (table === 'chess') style = 'tea'
    }
    if (i.kind === 'lamp') style = ['lantern', 'orb', 'shade'][(site + i.room) % 3]
    if (i.kind === 'planter' && i.room === stories) style = 'flowerbox'
    if (Array.isArray(style)) {
      const key = i.room + '/' + i.kind
      const n = counts.get(key) ?? 0
      counts.set(key, n + 1)
      style = style[n % style.length]
    }
    if (!names[style]) continue
    i.decor = { style, name: names[style] }
    if (materials[style]) i.material = materials[style]
  }
}
