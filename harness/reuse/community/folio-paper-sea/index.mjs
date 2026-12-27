import {waterReflection} from '../folio-paint/water.mjs'
import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,label})=>{
 const reflect=waterReflection(canvas)
 const ink='#31283a',chalk='#ffedd1',shadow='#be8165',sea='#3c7d81',sun='#fb985e'
 const beach=layer(()=>{
 rect(0,0,W,H,grad(0,620,'#675578','#cf6f80','#ffb67c',chalk))
 o(1023,286,141,chalk)
 n(64,i=>o(R(W),R(112,421),R(30,172),'#ffb67977',R(4,13)))
 ridge(397,64,'#9d6061');ridge(435,39,'#544050')
 rect(0,455,W,356,grad(455,H,sea,'#85c4ad',shadow))
 n(920,i=>rect(R(W),R(449,680),R(51),2,'#ffde9591'))
 p('M-30 560Q615 420 1151 601Q1432 615 1471 709V881H-30Z',shadow)
 n(1700,()=>{const x=R(W),y=R(632,805);o(x,y,R(9),'#76405256',2)})
 // A stranded spine flanked by tapering ribs.
 for(let i=0;i<16;i++){
 const x=354+i*57,y=413+(i-7)**2*2.2
 const h=304-i*9
 group(x,y,1,()=>{
 p('M-14 0Q-102 -'+h+' 69 -'+(h+26)+'Q-63 -'+(h-10)+' 14 0Z',chalk,shadow,3)
 p('M-18 -12Q-146 114 25 218Q-99 101 12 19Z',chalk,shadow,4)
 p('M-19 -14L34 -21L50 9L17 38L-33 23Z',chalk,ink,3)
 o(8,7,12,shadow,9)
 },.11*i-.77)
 }
 p('M339 437L246 361Q83 411 41 646L228 596L300 618L385 495Z',chalk,ink,6)
 p('M208 465L262 431L304 483L269 525L202 511Z',ink)
 n(14,i=>line(chalk,5,65+i*14,615-i*3,69+i*14,654-i*3))
 n(12,i=>{const x=R(W);o(x,R(686,797),R(18,81),ink,R(7,26))})
 })
 return(t,q,x,y)=>{
 image(beach,0,0)
 const tide=703-157*q+9*sin(t)
 rect(0,tide,W,H-tide,sea)
 reflect(floor(tide),t,.43)
 n(156,i=>{const u=14*i+28*sin(t+i),v=tide+16*cos(i*.29);o(u,v,R(5,14),'#ffede0a1',4)})
 n(17,i=>group((i*157+31*t)%W,120+sin(i*35+t*.46)*58+117*y,1,()=>p('M-28 0Q-14 -12 0 0Q19 -15 29 -2Q16 -8 0 6Z',ink),sin(t+i)*.19))
 group(631+(x-.5)*317,544,1,()=>{
 o(0,-51,12,ink);p('M0 -48L16 0H-21Z',ink);p('M0 -43L-85 -64L-53 -38Z','#b42923')
 line(ink,3,21,-61,17,2)
 })
 }
 })
}
