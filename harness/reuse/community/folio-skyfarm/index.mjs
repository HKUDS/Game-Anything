import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const dark='#263553',yellow='#ffc24f',red='#bf3e40',cream='#fff2c7',green='#687d56'
 const vista=layer(()=>{
 rect(0,0,W,H,grad(0,585,'#588db5','#ffd197',cream))
 o(964,217,79,cream);glow(963,218,326,'#ffbe6a',.45)
 n(13,i=>{let x=R(W),y=R(231);n(21,j=>o(x+R(-173,157),y+R(21),R(51,103),'#ffe6bc60',R(8,27)))})
 ridge(333,84,'#bd8991');ridge(393,46,'#766986')
 ridge(462,45,'#6a7469',209)
 n(71,i=>{let x=i*21,y=501+sin(x/190)*43;o(x,y,R(14,27),green,R(42,107))})
 ridge(511,33,'#a9aa54',189)
 n(20,i=>line('#cbd570',7,596+i*19,544,-443+i*116,810))
 p('M723 467Q388 558 780 601Q1189 684 510 810H854Q1332 665 833 591Q473 544 723 467',cream)
 for(let x of [286,438,1232])group(x,539,.79,()=>{
 rect(-74,-85,148,85,cream);rect(-30,-65,54,65,dark)
 p('M-93 -84L-14 -158L88 -84Z',red)
 })
 })
 function balloon(x,y,r,c){
 group(x,y,r,()=>{
 line(dark,3,-75,75,-24,180,24,180,75,75)
 for(let i=0;i<5;i++)group(0,0,1-.199*i,()=>{
 p('M0 148C-221 16 -143 -145 0 -145C143 -145 221 16 0 148Z',i%2?cream:c,dark,3)
 },0,1)
 rect(-31,149,62,36,dark);rect(-26,162,52,17,'#c17446')
 },.09*sin(y*.07))
 }
 const flowers=layer(()=>n(711,i=>{let x=R(W),y=R(647,843)+93*sin(x*.003)
 line(dark,3,x,y,x-14,y+120);o(x,y,13,i%3?yellow:red,8);o(x,y,4,dark)}))
 return(t,q,x,y)=>{image(vista,0,0);balloon(898,261+19*sin(t),.45,green);balloon(1199,307+12*sin(t*.7),.29,dark);balloon(406+x*113,357+17*sin(t)-178*q,1,red);image(flowers,0,0);dust(t,'#fffbe0a3',58,51,-22)}
 })
}
