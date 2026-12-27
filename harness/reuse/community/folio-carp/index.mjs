import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const paper='#f3d59e',ink='#141e35',deep='#254974',blue='#4e87ac',red='#ce3822',gold='#ec9c38',foam='#fff6d4'
 const sky=layer(()=>{
 rect(0,0,W,H,paper);o(734,329,279,red)
 n(60,i=>rect(R(W),R(442),R(37,461),R(2,8),'#fcde9a8f'))
 p('M0 553L356 243L781 553Z',blue)
 p('M222 352L356 243L484 339L400 309L429 350L332 307L271 347L282 315Z',foam)
 })
 function wave(u,v,s){
 group(u,v,s,()=>{
 p('M-120 503Q-96 307 8 142Q195 -98 363 27Q444 77 402 160Q328 87 221 184Q164 289 489 334L507 566Z',deep,ink,6)
 n(14,j=>p('M'+(-92+j*18)+' 506Q'+(7+j*11)+' '+(45+j*7)+' '+(308+j*4)+' 58',null,j%2?paper:blue,3))
 p('M52 89Q205 -103 357 20Q487 121 399 187L390 142L355 164L345 127L303 141L298 95L248 122L257 79L204 105L192 49L119 108L124 69Z',foam,ink,4)
 n(37,i=>o(175+151*cos(i*16),32+111*sin(i*39),2+i%8,foam))
 })
 }
 const fish=layer(()=>{
 const d='M124 442Q199 347 168 237Q134 79 294 32Q436 45 427 226Q404 355 215 458L185 605L126 511L13 528Z'
 p(d,foam,ink,8)
 clip(d,()=>{
 o(313,113,108,red);o(222,279,75,red);o(367,347,86,red)
 n(12,j=>n(9,i=>{const x=95+i*43+j%2*22,y=161+j*23
 p('M'+x+' '+y+'q22 39 44 0',null,ink,2.5)}))
 n(17,i=>line(ink,2,162+i*3,401,9+i*13,595))
 })
 p('M170 201Q76 197 19 308L64 310L32 381Q169 342 170 201',red,ink,5)
 n(10,i=>line(ink,2,157,215,56+i*8,289+i*4))
 p('M403 208Q523 227 479 369L393 309Z',gold,ink,6)
 for(const x of [221,381]){o(x,107,26,foam,26,ink,5);o(x,106,16,ink);o(x+6,99,5,foam)}
 p('M255 59Q294 2 338 55Q306 88 255 59',red,ink,5)
 p('M251 65Q190 18 119 119M342 64Q420 11 463 121',null,ink,3)
 },530,635)
 return(t,q,x,y)=>{
 image(sky,0,0);wave(41,269,1.31)
 group(1417,287,-1.17,()=>wave(0,0,1),0,1.17)
 group(695+(x-.5)*278,482-q*103+36*sin(t*1.4),1,()=>image(fish,-251,-312),.48-q*.93)
 n(6,i=>wave(i*299-73+sin(t+i)*39,620+34*cos(t+i),.77))
 dust(t,'#fff7d8c7',143,42,-91,6)
 }
 })
}
