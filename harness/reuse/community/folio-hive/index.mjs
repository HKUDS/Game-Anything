import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#331631',gold='#ffaf21',cream='#fff3a7'
 const cells=layer(()=>{
 rect(0,0,W,H,ink)
 n(11,i=>n(7,j=>{
 let x=i*148,y=j*169+i%2*84,v=R()
 group(x,y,.96,()=>{
 const d='M98 0L49 85H-49L-98 0L-49 -85H49Z'
 p(d,grad(-85,85,ink,v<.4?'#913226':'#dc5720'),gold,8)
 if(v<.57){clip(d,()=>{rect(-98,-25,196,128,grad(-25,85,'#e46913',gold,cream));o(0,-26,91,gold,26);o(-38,-31,28,cream,8)})
 n(19,k=>o(R(-53,49),R(-25,71),R(6),'#fff2a553'))}
 })
 }))
 })
 return(t,q,x,y)=>{
 image(cells,0,0)
 n(9,i=>{let u=i*177,v=(t*112+i*311)%1017-72;o(u,v,16*q,gold,41*q);o(u-4,v-13,4*q,cream,12*q)})
 n(5,i=>group(712+452*sin(i*17+t*.32)+131*(x-.5),381+217*cos(t*.76+i*67),i===0?1.34:.58,()=>{
 for(let s of [-1,1])group(-34,-41,1,()=>{o(0,-74,49,'#fffef0a9',94,ink,4);line(ink,2,0,0,0,-154)},-.69+s*.46*sin(t*29+i))
 o(0,0,114,ink,69)
 clip('M-106 0a106 62 0 1 0 212 0a106 62 0 1 0 -212 0',()=>n(3,j=>rect(j*56-94,-75,29,150,gold)))
 o(95,-16,54,ink);o(111,-29,15,cream);o(115,-32,9,ink)
 line(ink,6,114,-52,146,-101,163,-98)
 },sin(t+i)*.28))
 dust(t,'#ffeba493',143,31,21,4)
 }
 })
}
