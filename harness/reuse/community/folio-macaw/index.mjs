import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#0c2739',blue='#2377ac',aqua='#43bdba',gold='#feb83b',orange='#e94c36',cream='#ffe7b0'
 const jungle=layer(()=>{
 rect(0,0,W,H,'#00836c')
 o(745,415,386,gold)
 for(let s of [-1,1])group(720,0,s,()=>{
 n(9,i=>group(695,166+i*84,1,()=>{
 line(ink,9,0,0,-394,0)
 n(14,j=>{let u=-18-j*26,h=107*sin(j*.221)
 for(let b of [-1,1])group(u,0,b,()=>p('M0 0q-32 '+h+' -125 '+h+'Q-65 3 0 0',i%2?ink:'#07584e'),0,b===1?1:-1)})
 },R(-.76,.86)))
 },0,1)
 })
 return(t,q,x,y)=>{
 image(jungle,0,0)
 group(699,358,1,()=>{
 n(8,i=>group(-37,114,1,()=>o(0,214,47,i%2?blue:ink,353,ink,6),.27+i*.056))
 o(0,156,221,orange,259,ink,7)
 n(9,i=>group(-175+i*19,38,1,()=>o(0,166,31,i<4?blue:aqua,191,ink,4),.61-i*.034))
 group(4,-42,1,()=>{
 n(8,i=>group(-87,-86,1,()=>o(-124,0,161,i%2?orange:gold,34,ink,4),i*(.07+.097*q)-.18))
 o(0,0,204,orange,187,ink,8)
 o(69,-18,127,cream,114)
 n(7,i=>p('M30 '+(-9+i*11)+'q44 47 112 17',null,ink,2))
 p('M156 -91Q373 -106 293 152Q263 65 131 63Z',gold,ink,8)
 p('M139 55L235 84Q224 185 133 135Z',ink)
 o(83,-42,49,ink);o(83,-42,38,aqua);o(83+13*(x-.5),-42,29,ink);o(95,-55,9,cream)
 },.074*sin(t*2))
 })
 dust(t,'#ffdc8799',77,-86,36)
 }
 })
}
