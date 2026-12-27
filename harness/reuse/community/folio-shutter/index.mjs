import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#211c28',wood='#6c3932',red='#912530',paper='#ffe4af',brass='#dc944c'
 const studio=layer(()=>{
 rect(0,0,W,H,grad(0,H,'#534443','#b3734b',ink))
 n(49,i=>rect(i*31,0,6,H,'#22152742'))
 rect(0,569,W,241,grad(569,H,'#976044',ink))
 n(18,i=>line(ink,4,240+i*56,569,-324+i*118,810))
 rect(412,46,635,537,ink);rect(427,63,605,499,grad(63,563,'#a1c5c0','#fddaa2','#5c968d'))
 clip('M427 63H1031V562H427Z',()=>{
 o(814,189,78,paper)
 ridge(317,76,'#9c8673');ridge(398,61,'#55534f')
 n(53,i=>{let x=R(417,1100),y=R(369,547);p('M'+x+' '+y+'l-31 124h62Z','#343740')})
 })
 o(758,687,328,wood,85,paper,6);o(758,687,282,null,68,brass,5)
 rect(698,347,146,217,red);o(771,366,74,red,67,brass,8);o(770,535,116,red,32,brass,8)
 for(let x of [687,854])line(wood,22,x,541,x,655)
 for(let s of [-1,1])group(720,0,s,()=>{
 n(3,i=>{let x=499+i%2*62,y=103+i*167;rect(x-84,y-86,168,171,ink);rect(x-77,y-79,154,157,brass);rect(x-69,y-70,138,139,paper)
 o(x,y-17,35,ink,39);o(x,y+44,58,ink,24)})
 },0,1)
 })
 const camera=layer(()=>{
 for(let x of [157,397,582])line(wood,23,364,529,x,810)
 rect(198,288,313,247,ink);rect(192,275,325,232,wood)
 n(22,i=>rect(205+13*i,284,7,204,ink))
 rect(251,297,287,222,brass);rect(263,309,263,197,wood)
 for(let r of [104,87,73,57,46])o(393,404,r,r===87?brass:r===46?'#385062':ink,r,brass,3)
 o(375,383,15,paper);rect(271,259,92,22,ink)
 rect(1186,238,12,455,ink);o(1192,708,81,ink,19)
 p('M1092 299L1146 113H1243L1302 299Z',paper,brass,6)
 n(13,i=>line(brass,3,1097+i*16,297,1147+i*8,118))
 glow(1190,257,214,'#ffaf56',.58)
 })
 return(t,q,x,y)=>{
 image(studio,0,0)
 for(let s of [-1,1])group(720,0,s,()=>{
 group(173+94*q,0,1,()=>{n(8,i=>{let u=i*29;rect(u,0,34,614,i%2?red:'#5e2030');o(u+16,614,17,i%2?red:'#5e2030',23)});rect(0,334,231,23,brass)})
 },0,1)
 image(camera,0,0);glow(393,403,461,'#fff9df',Math.exp(-((q-.69)**2)*176))
 dust(t,'#ffedbc78',161,21,-14)
 }
 })
}
