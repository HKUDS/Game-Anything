import {seek} from '../folio-paint/seek.mjs'
export const targets=[[187,619],[1247,326],[797,133],[459,413],[970,686]]
export function create(canvas){
return seek(canvas,targets,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#102939',oak='#995437',red='#c64031',gold='#da9854',cream='#f8ddb1'
 const room=layer(()=>{
 rect(0,0,W,H,grad(0,H,'#2a696e',ink))
 n(41,i=>rect(i*36,0,3,H,'#0d3041'))
 n(4,i=>{let x=i*377+151;o(x,192,118,ink,118,gold,13);o(x,192,92,'#538e99');o(x,192,71,ink,71,cream,18)
 n(4,j=>group(x,192,1,()=>rect(-14,-102,28,49,red),j*PI/2))})
 rect(0,579,W,231,grad(579,H,oak,ink))
 for(let x of [308,1112]){
 rect(x-268,269,536,324,oak)
 rect(x-249,288,498,279,ink)
 group(x,481,1,()=>{
 p('M-214 -16L-144 64H137L213 -16Z',oak,gold,6)
 n(12,j=>o(-141+j*26,13,8,gold))
 n(3,j=>{let u=j*107-119;rect(u,-249,8,244,gold)
 n(3,k=>group(u+4,-219+k*67,1,()=>p('M-42 0H42Q68 32 42 58H-42Q-25 32 -42 0',cream)))
 rect(u,-241,47,13,red)})
 })
 n(4,i=>{rect(x-249+i*126,607,118,117,oak);rect(x-246+i*126,614,111,101,ink);o(x-191+i*126,648,9,gold)})
 }
 group(720,423,1,()=>{
 n(12,(i,a)=>group(0,0,1,()=>{rect(-7,-194,14,192,oak);o(0,-197,11,gold,23)},a))
 o(0,0,152,null,152,oak,36);o(0,0,160,null,160,gold,4);o(0,0,55,oak,55,gold,8)
 })
 })
 return {view(t,x,y,done){image(room,0,0);glow(712,121,424,gold,done?.82:.23);dust(t,'#ffdf9893',52,23,15)},object(i,t){
 o(0,0,26,cream,26,ink,5);group(0,0,1,()=>{p('M0 -25L9 0H-9Z',red);p('M0 23L9 0H-9Z',ink)},i+.17*sin(t))}}
})
}
