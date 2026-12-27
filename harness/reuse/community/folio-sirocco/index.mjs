import {traverse} from '../folio-paint/traverse.mjs'
export function create(canvas){
 return traverse(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const spans=[[0,433,478],[595,907,574],[1066,1424,482],[1597,1914,391],[2089,2404,517],[2586,2880,562],[3026,3312,458],[3464,3860,361],[4017,4483,435]]
 const ink='#211435',sand='#cc7a3b',gold='#ffc445',jade='#0eb6b0'
 const temple=layer(()=>{
 rect(0,0,2680,H,grad(0,H,'#30183d','#d66234','#ffaf32'))
 n(12,i=>{let x=i*244
 p('M'+(x-158)+' 810L'+x+' '+(140+83*sin(i))+'L'+(x+206)+' 810Z','#562444')
 rect(x-34,0,69,810,'#552342');rect(x-15,0,11,810,'#a0443b')
 n(18,j=>{o(x,j*54,23,null,21,sand,3);line(gold,2,x-19,j*54,x+19,j*54)})})
 for(let x of [735,1620,2146])group(x,245,1,()=>{
 o(0,0,157,'#9b4838',157,gold,8);o(0,0,133,ink,133,sand,7)
 n(40,(i,a)=>group(0,0,1,()=>rect(-4,108,8,32,gold),a))
 p('M-105 0Q0 -128 105 0Q0 110 -105 0',gold);o(0,0,51,jade,51,ink,8);o(0,0,14,ink,47);glow(0,0,134,gold,.47)
 })
 },2680,H)
 const road=layer(()=>{
 spans.forEach(([a,b,h],i)=>{
 let w=b-a;rect(a+27,h,w-54,530,ink)
 n(6,j=>rect(a+43+j*(w-103)/5,h+76,11,432,'#682343'))
 rect(a,h,w,74,ink);rect(a,h,w,14,gold);rect(a,h+58,w,9,sand)
 n(10,j=>line(j%2?sand:jade,7,a+j*w/10,h+46,a+(j+.5)*w/10,h+24,a+(j+1)*w/10,h+46))
 if(i%2===0){rect(b-61,h-156,11,157,ink);o(b-55,h-163,22,gold,45);glow(b-55,h-170,129,'#ff8923',.61)}
 })
 },4518,H)
 return {spans,items:[1,2,3,5,7].map(i=>{let [a,b,h]=spans[i];return [(a+b)/2,h-76]}),checkpoints:[2,4,6],tint:gold,
 far(t,c){image(temple,-c*.38,0);rect(0,678,W,135,grad(678,H,'#fff072','#ee431d',ink))},middle(){image(road,0,0)},
 prize(){o(0,0,21,jade,28,gold,5);line(ink,4,0,-23,0,25);line(ink,5,-20,-9,21,-9)},
 hero(t,s,j){
 for(let i of [-1,1])line(ink,13,i*12,-33,i*13+13*i*sin(s),-5)
 rect(-22,-57,44,38,jade);rect(-23,-28,46,7,gold)
 o(0,-69,33,ink,29,gold,4);o(14,-66,13,gold,6);rect(-39,-92,74,18,'#ffc497')
 p('M-23 -87Q-51 '+(-106+sin(t*8)*13)+' -76 -74L-21 -67Z','#e94521')
 },front(t){dust(t,'#ffb340ba',188,45,-78)}}
 })
}
