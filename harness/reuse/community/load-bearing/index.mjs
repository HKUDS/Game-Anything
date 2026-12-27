// MIT · Wreck It · support polygon and static balance test. See provenance.json.
const H=2.42, pitch=2.84, bearing=(i) => i.kind === 'post' || i.kind === 'brick'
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
class Preview {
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
}

// World units, Y up. Support footprints are axis aligned. Broken timbers
// move independently after separation, without collisions between fragments.
export function createSupports({posts,loads,height=1.6,gravity=12}){
  if(!posts?.length||!loads?.length||![height,gravity].every(n=>Number.isFinite(n)&&n>0))throw RangeError('Missing supports or payload')
  const model=new Preview()
  model.out=[]
  model.items=[
    ...posts.map(([x,z,w=.42,l=.42],id)=>({id,f:0,kind:'post',x,z,w,l})),
    ...loads.map(([x,z,m],i)=>({id:posts.length+i,f:1,kind:'load',x,z,m}))
  ]
  if(!model.items.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.z)&&
    (p.f?Number.isFinite(p.m)&&p.m>0:Number.isFinite(p.w)&&Number.isFinite(p.l)&&p.w>0&&p.l>0)))throw RangeError('Invalid support or mass')
  model.body=p=>({translation:()=>p})
  const fragments=[]
  const snapshot=()=>({...model.balance(0),removed:[...model.out]})
  function breakPost(id){
    if(!Number.isInteger(id)||id<0||id>=posts.length||model.out.includes(id))throw RangeError('Missing post')
    const {x,z,w,l}=model.items[id]
    model.out.push(id)
    for(let i=0;i<8;i++){
      const a=i*2.4+id
      fragments.push({x,z,y:height*(i+.5)/8,w,l,h:height/8,vx:Math.sin(a)*1.7,
        vy:1+i*.22,vz:Math.cos(a)*1.7,spin:Math.sin(a)*9,angle:0,life:1.6})
    }
    return snapshot()
  }
  function advance(dt){
    if(!Number.isFinite(dt)||dt<0||dt>1)throw RangeError('Expected seconds up to one')
    for(let left=dt;left>0;left-=1/90){
      const h=Math.min(left,1/90)
      for(let i=fragments.length-1;i>=0;i--){
        const b=fragments[i]
        b.vy-=gravity*h;b.x+=b.vx*h;b.y+=b.vy*h;b.z+=b.vz*h
        b.angle+=b.spin*h
        if(b.y<b.h/2){
          b.y=b.h/2;b.vy*=-.38;b.vx*=.73;b.vz*=.73;b.spin*=.61
        }
        if((b.life-=h)<=0)fragments.splice(i,1)
      }
    }
    return fragments
  }
  return {breakPost,advance,snapshot,marginAfter:id=>model.balance(0,id).margin}
}
