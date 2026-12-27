import {seek} from '../folio-paint/seek.mjs'
export const targets=[[115,424],[463,218],[732,696],[1101,308],[1279,520]]
export function create(canvas){
return seek(canvas,targets,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#47273a',cream='#fff1c7',choco='#844632',pink='#e26a66',bread='#e39a48'
 const bakery=layer(()=>{
 rect(0,0,W,H,grad(0,H,'#f8b376','#c56847'))
 n(13,i=>rect(0,i*51,W,3,'#ab5539'))
 n(19,i=>{let x=i*77,c=i%2?cream:pink;rect(x,0,77,121,c);o(x+38,116,38,c,32)})
 o(723,407,214,ink,222,cream,9);o(723,407,192,'#6b3444')
 for(let s of [-1,1])group(720,0,s,()=>{
 rect(216,168,505,374,choco)
 n(3,j=>{
 let y=274+j*109;rect(231,y-93,489,91,ink);rect(214,y,521,14,bread)
 n(4,i=>group(289+121*i,y-28,1,()=>{
 if((i+j)%3===0){o(0,-6,49,bread,35,choco,3);o(0,-7,21,ink,16);n(13,k=>o(R(-43,44),R(-33,-19),3,cream))}
 else if((i+j)%3===1){rect(-42,-38,84,62,bread);o(0,-36,48,bread,26);n(3,k=>line(cream,6,-26+k*22,-38,-12+k*22,-52))}
 else {rect(-43,-31,86,56,cream);rect(-42,-13,84,8,pink);o(0,-37,41,cream,17);o(0,-54,14,pink)}
 }))
 })
 o(80,325,45,cream,127,ink,5);o(80,325,28,pink,103)
 },0,1)
 o(720,455,156,cream,130,ink,7)
 for(let x of [659,781]){o(x,446,11,ink,21);o(x,440,4,cream)}
 o(720,468,12,pink,8);p('M686 482Q708 508 720 475Q741 507 754 482',null,ink,4)
 rect(0,557,W,253,grad(557,803,'#ffdf97',choco))
 n(16,i=>rect(i*93,556,4,247,'#a8513b'))
 for(let x of [343,1014]){
 o(x,669,227,cream,79,ink,6)
 n(7,i=>group(x-148+i*47,657+24*sin(i),1,()=>{
 o(0,0,37,bread,64,choco,4);n(4,j=>line(cream,6,-17,-35+j*21,14,-45+j*21))
 },.51))
 }
 })
 return {view(t,x,y,done){image(bakery,0,0);dust(t,'#fff4bc99',96,19,-27);if(done)for(let u of [621,819])o(u,486,21,pink,11)},object(i){group(0,0,1,()=>{
 p('M-17 -12Q0 -29 17 -12L-2 35Z','#ff741d',ink,3)
 n(3,j=>group(0,-14,1,()=>o(0,-11,6,'#4a9954',15,ink,2),j*.79-.79))
 },.39+i*.634)}}
})
}
