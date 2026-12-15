import {swatches} from './swatches.js'
import {profile,route} from './scenery.js'
import {works as archive} from './assets/works.js'
export {route}
export const works=route.map(({source})=>archive[source])
export const span=150
export const current=d=>Math.floor(d/span+.5)%works.length

// Each sheet holds sixteen paintings. Keep only nearby sheets decoded.
const sheets=new Map()
async function sheet(i){
 const n=i>>4
 if(!sheets.has(n)){
  const img=new Image()
  img.src='./assets/atlas/'+n+'.webp'
  sheets.set(n,img.decode().then(()=>img).catch(e=>{sheets.delete(n);throw e}))
 }
 const promise=sheets.get(n)
 sheets.delete(n);sheets.set(n,promise)
 if(sheets.size>4)sheets.delete(sheets.keys().next().value)
 return promise
}
export async function paintWork(canvas,i){
 const cell=route[i].source
 const source=await sheet(cell)
 const [,,w,h]=works[i]
 canvas.width=w;canvas.height=h
 canvas.getContext('2d').drawImage(source,cell%4*512+2,(cell%16>>2)*512+2,w,h,0,0,w,h)
}

// Flight consumes only numerical colours and scene weights. Image decoding
// is reserved for the gallery, so transitions never wait for downloads.
export function panorama(T){
 const styles=works.map(profile)
 const palette=route.map(({source})=>swatches[source].map(rgb=>new T.Color('#'+rgb)))
 const haze=styles.map(p=>new T.Color(p.haze))
 // Evaluate the route at the position of each plant or building, not the
 // position of the viewer. A patch never changes while it is in sight.
 function sample(d,key){
  const u=d/span,base=Math.floor(u)
  const i=(base%works.length+works.length)%works.length,j=(i+1)%works.length
  return T.MathUtils.lerp(styles[i][key],styles[j][key],T.MathUtils.smootherstep(u-base,.18,.82))
 }
 const state={sample,haze:new T.Color(),palette:palette[0].map(c=>c.clone())}
 return d=>{
  const u=d/span,i=Math.floor(u)%works.length,j=(i+1)%works.length
  const f=T.MathUtils.smootherstep(u%1,.10,.90)
  for(const k in styles[i])if(k!=='haze')state[k]=T.MathUtils.lerp(styles[i][k],styles[j][k],f)
  state.haze.copy(haze[i]).lerp(haze[j],f)
  state.palette.forEach((color,n)=>color.copy(palette[i][n]).lerp(palette[j][n],f))
  return state
 }
}
