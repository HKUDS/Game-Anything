import {traverse} from '../folio-paint/traverse.mjs'
export function create(canvas){
 return traverse(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const spans=[[0,528,603],[684,954,509],[1102,1382,401],[1554,1834,496],[2006,2419,389],[2589,2907,531],[3067,3424,451],[3583,3922,371],[4101,4560,522]]
 const ink='#1d1434',purple='#4d2857',orange='#fc812f',gold='#fff09b'
 const sky=layer(()=>{
 rect(0,0,2670,H,grad(0,691,ink,'#803665','#ff9e4f'))
 o(772,255,164,gold);glow(772,255,366,orange,.4)
 n(385,i=>o(R(2670),R(511),R(2),gold))
 n(34,i=>group(i*86,676,R(.52,1.36),()=>{
 rect(-66,-203,132,278,purple)
 p('M-94 -198L34 -354L91 -193Z',ink)
 rect(19,-298,22,94,ink)
 n(4,j=>{let x=-46+j%2*57,y=-174+floor(j/2)*93
 rect(x,y,32,59,ink);rect(x+4,y+6,23,38,orange);rect(x+14,y,5,47,ink)})
 },R(-.18,.18)))
 n(16,i=>group(i*187,751,R(.5,1.29),()=>{
 p('M-29 32Q80 -221 -38 -311L-77 -441L-22 -346L21 -316L34 -529L55 -402L143 -491L66 -375L42 25Z',ink)
 }))
 },2670,H)
 const pumpkins=layer(()=>spans.forEach(([a,b,h],i)=>{
 group((a+b)/2,h,(b-a)/306,()=>{
 o(0,114,153,ink,109)
 n(5,j=>o(j*46-92,119,62,orange,109,ink,4))
 p('M-112 107L-67 67L-32 121ZM112 107L67 67L32 121ZM-114 135L-52 155L-33 139L0 176L39 145L59 158L114 135Q0 278 -114 135',ink)
 rect(-153,0,306,14,ink);rect(-153,0,306,5,gold)
 },0,1)
 }),4580,H)
 return {spans,items:[1,2,4,6,7].map(i=>{let [a,b,h]=spans[i];return [(a+b)/2,h-77]}),checkpoints:[2,4,6],tint:gold,
 far(t,c){image(sky,-c*.378,0);n(17,i=>group((i*159+t*45)%1520-35,156+108*sin(i*19+t),1,()=>{o(0,0,6,ink,9);line(ink,5,-26,13*sin(i+t*8),-11,-7,0,1,12,-8,27,13*sin(i+t*8))}))},
 middle(){image(pumpkins,0,0)},prize(){n(5,(i,a)=>group(0,0,1,()=>p('M-12 0L0 -30L12 0',gold),a))},
 hero(t,s,j){
 line('#bd784d',6,-64,-24,67,-24);p('M-39 -25L-85 -47L-88 -12Z',gold)
 p('M-42 -12L-4 -63L32 -18Z',ink);o(5,-65,23,'#ffb883')
 p('M-47 -72L-19 -81L-5 -129L29 -121L7 -111L24 -83L57 -74Z',ink)
 line(orange,7,-15,-85,19,-85);o(16,-62,4,ink);o(24,-16+6*sin(s),10,ink,6)
 },front(t){dust(t,'#ffbf57c7',143,-54,-38,4)}}
 })
}
