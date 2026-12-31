import {sculpt} from '../atelier/sculpt.mjs'
export function craft(T,view,build){
 const kit=sculpt(T),{root,group,mat,box,rod,ball,cyl,ring}=kit
 const {sin,cos,PI,abs}=Math
 const wood=mat(0x814127,.08,.48),oak=mat(0xc77e42,.07,.54),red=mat(0xb62524,.2,.33),jade=mat(0x137273,.28,.29),steel=mat(0x7f92a0,.76,.28),blue=mat(0x143454,.38,.3)
 const lamp=mat(0xffce7b,.05,.32,{emissive:0xff8131,emissiveIntensity:1.1})
 let seed=4563
 const R=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 function n(count,f){for(let i=0;i<count;i++){const a=i*PI*2/count;f(i,a,sin(a),cos(a))}}
 function pivot(p,x,y,z,a=0,s=1){const q=group(p,x,y,z);q.rotation.y=a;q.scale.setScalar(s);return q}
 function light(p,x,y,z,power=4,c=0xff863d){const l=new T.PointLight(c,power,4);l.position.set(x,y,z);p.add(l);return l}
 function plank(p,c,x,y,z,w,h,d){return box(p,c,x,y,z,w,h,d,0)}
 function rivets(p,x,y,z,r,count=12){n(count,(i,a,u,v)=>ball(p,kit.gold,x+u*r,y+v*r,z,.038,.038,.024,10))}
 function wheel(p,x,y,z,r,spokes=12){
 const q=pivot(p,x,y,z,0,r)
 ring(q,kit.ink,0,0,0,1,.083,true);ring(q,kit.gold,0,0,0,.92,.028,true)
 n(spokes,(i,a,u,v)=>rod(q,wood,[0,0,0],[u*.94,v*.94,0],.055,.032,8))
 cyl(q,kit.brass,0,0,0,.2,.29,.2,16).rotation.x=PI/2
 cyl(q,kit.gold,0,0,.16,.1,.07,.1,6).rotation.x=PI/2
 return q
 }
 const run=build({...kit,T,n,pivot,light,plank,rivets,wheel,wood,oak,red,jade,steel,blue,lamp,sin,cos,PI,abs,R})
 let active=false,t=0,q=0
 return {...kit.finish(dt=>{t+=dt;q+=(+active-q)*(1-Math.exp(-4*dt));run(t,q,dt)}),view,action(){return active=!active},get state(){return {active,q,t}}}
}
