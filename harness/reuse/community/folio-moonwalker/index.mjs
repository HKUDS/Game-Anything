import {traverse} from '../folio-paint/traverse.mjs'
export function create(canvas){
 return traverse(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const spans=[[0,520,448],[703,997,550],[1145,1540,460],[1707,2019,366],[2183,2467,498],[2631,2904,582],[3065,3496,494],[3649,3912,398],[4085,4524,515]]
 const ink='#111630',ice='#cad6ef',orange='#f07332',cyan='#64efea'
 const sky=layer(()=>{
 rect(0,0,2592,H,grad(0,H,'#060920','#292958','#cc778b'))
 n(1659,i=>o(R(2592),R(690),R(.2,1.7),ice))
 group(795,279,1,()=>{
 glow(0,0,391,'#398fea',.55)
 o(0,0,212,grad(-213,211,'#8cd7ed','#2963b0','#10193b'),212,cyan,3)
 clip('M-211 0a211 211 0 1 0 422 0a211 211 0 1 0 -422 0',()=>{
 n(29,i=>group(R(-189,181),R(-203,201),1,()=>{
 n(23,j=>o(R(-61,71),R(-18,23),R(11,52),'#bfe6d329',R(3,21)))},-.4))
 o(-96,98,245,'#111530bb')
 })
 })
 n(37,i=>{let x=76*i,y=R(414,657)
 p('M'+x+' 810l113 -'+(810-y)+' 164 '+(810-y)+'Z','#514877')
 line('#83739b',9,x,810,x+113,y,x+143,y+48)})
 },2592,H)
 const rocks=layer(()=>{
 spans.forEach(([a,b,h],i)=>{
 let d='M'+a+' '+h+'H'+b+'l-18 85 -77 94 -88 36 -80 -98Z'
 p(d,grad(h,h+213,'#8a879e','#484664',ink),ink,5)
 clip(d,()=>n(51,j=>{let x=R(a,b),y=h+R(191),r=R(4,33);o(x,y,r,'#c5b9cd50',r*.54);o(x,y-4,r,'#171a3959',r*.56)}))
 rect(a,h,b-a,9,ice)
 if(i%3===0){
 let x=a+51
 rect(x,h-174,7,174,ice);rect(x-8,h-189,23,31,orange)
 for(let s of [-1,1])group(x,h-137,1,()=>{
 rect(-76,-27,152,54,'#344281');n(9,j=>rect(-76+j*19,-27,2,54,ice));rect(-76,-1,152,2,ice)},-.35)
 }
 })
 o(4399,510,96,ice,87);rect(4367,464,63,48,ink);o(4398,446,12,cyan)
 },4580,H)
 return {spans,items:[1,3,4,6,7].map(i=>{let [a,b,h]=spans[i];return [(a+b)/2,h-78]}),checkpoints:[2,4,6],tint:cyan,
 far(t,c){image(sky,-c*.31,0)},middle(){image(rocks,0,0)},
 prize(){rect(-14,-19,28,41,cyan);rect(-18,-23,36,8,ice);rect(-18,19,36,8,ice);o(0,0,8,ink)},
 hero(t,s,j){
 for(let i of [-1,1])line(ice,14,i*9,-32,i*(12+sin(s)*13),-7)
 if(j)glow(-31,-12,51,orange,.88)
 rect(-36,-62,25,47,orange);rect(-22,-57,43,39,ice);rect(-21,-34,46,8,orange)
 o(2,-73,33,ice,33,ink,4);o(12,-74,25,ink,22);o(17,-84,11,cyan,4);o(-23,-71,8,orange)
 },front(t){dust(t,'#a6ceff96',64,-38,19,2)}}
 })
}
