import {buildGarden} from '../garden/garden.js';
import {threshold} from './threshold.js';
const moves=[
 [[.59,2.39,13.62],[-.34,2.49,10.78],[.135,2.292,12.6],[-1.12,2.63,0],29,41],
 [[-2.03,.69,9.42],[-.83,.53,9.54],[-1.44,.391,8.32],[-1.58,.405,8.31],24,23],
 [[4.18,1.94,4.88],[4.92,2.18,1.22],[5.31,2.39,-2.43],[5.02,1.8,-2.68],47,51],
 [[-2.78,2.02,1.53],[-1.71,1.85,.93],[-2.28,1.735,-.22],[-2.07,1.685,-.19],28,22],
 [[7.11,2.19,6.71],[2.07,3.26,11.27],[-1.38,2.36,0],[-.64,2.72,0],36,39]
];
export function movie(w,h){
 let move;
 const g=buildGarden(w,h,173,false,scene=>{move=threshold(scene)});
 return {frame(t,i,u){
  const [a,b,c,d,f,v]=moves[i];
  const s=u*u*(3-2*u),p=.52*s+.48*u,dt=t-[0,6,10,14,18][i];
  const mix=(a,b,t)=>a.map((e,k)=>e+(b[k]-e)*t);
  const smooth=(a,b)=>{const k=Math.max(0,Math.min(1,(u-a)/(b-a)));return k*k*(3-2*k)};
  const pos=mix(a,b,p),aim=mix(c,d,i===0?smooth(.22,.97):p);
  if(!i){pos[2]=13.62-2.84*(.25*u+.75*smooth(.29,1.12));pos[0]=.59-.93*p;aim[0]=.135-.34*p-1.01*smooth(.38,1); }
  if(i===1)pos[1]+=.09*Math.sin(Math.PI*u);
  if(i===4)pos[1]+=.22*Math.sin(Math.PI*u);
  move(i,dt);
  const focus=i===0?(pos[2]-12.61+.075)*(1-smooth(.32,.68))+10*smooth(.32,.68):Math.hypot(...pos.map((x,k)=>x-aim[k]));
  return g.take(t,pos,aim,f+(v-f)*s,focus,i===4,i===1?.56:0);
 }};
}
