import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#102d49',water='#3097a0',cream='#fff0c4',red='#d9392f',lemon='#ffbd42'
 const stamp=layer(()=>{
 rect(0,0,W,H,ink);rect(57,54,1326,702,cream)
 for(let x of [57,1383])n(23,i=>o(x,54+i*32,9,ink))
 for(let y of [54,756])n(42,i=>o(57+i*32,y,9,ink))
 rect(93,89,1254,632,water);o(980,301,184,lemon)
 n(66,i=>rect(R(94,1142),R(117,651),R(201),4,'#fff3c890'))
 p('M186 706Q142 524 459 512C648 503 445 164 676 139Q839 122 839 297Q607 325 828 499Q939 584 908 717H186Z',cream,ink,8)
 p('M751 266Q998 248 1245 365Q999 480 788 396L702 331Z',lemon,ink,9)
 p('M723 300L1240 362Q1196 392 1102 371Z',red,ink,4)
 o(726,231,34,ink);o(733,222,8,cream)
 p('M504 229L525 126L747 102L801 166Z',ink);line(red,17,519,187,752,136)
 p('M486 472Q703 499 798 444L814 514Q697 579 476 531Z',red,ink,6)
 n(6,i=>p('M192 '+(698-i*14)+'Q447 '+(743-i*22)+' 543 582',null,water,9))
 label('25',146,244,133,cream);label('AIR POST',146,298,41,cream)
 })
 return(t,q,x,y)=>{
 image(stamp,0,0)
 group(1014+112*q,521+58*q+9*sin(t),1,()=>{
 rect(-129,-86,258,172,ink);rect(-119,-77,238,154,cream)
 n(8,i=>line(i%2?red:ink,10,-108+i*29,74,-97+i*29,60))
 line(ink,5,-116,-72,0,14,116,-72);o(0,13,24,red)
 },.18-q*.42)
 }
 })
}
