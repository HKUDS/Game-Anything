import {traverse} from '../folio-paint/traverse.mjs'
export function create(canvas){
 return traverse(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const spans=[[0,497,581],[652,975,472],[1132,1421,381],[1598,1933,526],[2095,2415,435],[2584,2927,357],[3107,3468,528],[3632,3922,463],[4079,4490,395]]
 const ink='#0d2832',green='#408147',lime='#c5dc54',cream='#fff39e',cyan='#9af9f8'
 const forest=layer(()=>{
 rect(0,0,2670,H,grad(0,H,'#c5dc7d','#57ae85','#103c3e'))
 n(296,i=>o(R(2670),R(650),R(13,76),'#efffbb26'))
 n(31,i=>{let x=i*92
 group(x,852,1,()=>{o(0,-293,99,'#13504580',R(263,552));line('#cdf65837',4,0,0,0,-679)},R(-.737,.67))})
 for(let x of [460,1254,1876,2424])group(x,192,1,()=>{
 n(16,(i,a)=>{line('#faffdc7a',2,0,0,621*cos(a),621*sin(a))
 n(9,j=>{let r=31+28*j;o(r*cos(a),r*sin(a),3,cream)
 line('#ffffef82',2,r*cos(a),r*sin(a),r*cos(a+PI/8),r*sin(a+PI/8))})})
 })
 },2670,H)
 const leaves=layer(()=>{
 spans.forEach(([a,b,h],i)=>{
 let x=(a+b)/2,w=(b-a)/2
 p('M'+x+' '+h+'q-137 287 95 569',null,green,21)
 group(x,h,w/201,()=>{
 p('M-202 2Q-25 -34 202 2Q14 158 -202 2Z',green,ink,5)
 n(13,j=>line('#8ccd53',3,-169+27*j,4,-125+19*j,25+44*sin(j*.261)))
 line(lime,9,-194,1,198,1)
 },0,1)
 if(i%3===0)group(b-56,h,1,()=>{
 line(ink,9,0,0,17,-147)
 n(10,(j,r)=>group(19,-134,1,()=>o(0,-42,17,'#ffdda6',39),r))
 o(19,-134,31,'#e9952a')})
 })
 },4510,H)
 return {spans,items:[1,2,4,5,7].map(i=>{const [a,b,h]=spans[i];return [(a+b)/2,h-76]}),checkpoints:[2,4,6],tint:cyan,
 far(t,c){image(forest,-c*.36,0)},middle(){image(leaves,0,0)},
 prize(){p('M0 -36C-74 36 68 38 0 -36','#2cacc9',cyan,4);o(-6,-6,6,'#ffffff',11)},
 hero(t,s,j){
 n(3,i=>line(ink,6,-19+21*i,-26,-22+21*i+8*sin(s+i),-3))
 o(0,-33,43,ink,26);o(31,-44,23,ink);o(38,-51,6,cream)
 line(ink,3,37,-62,42,-83,53,-86)
 group(7,-41,1,()=>{o(-21,-7,38,'#eb3931',26,ink,4);o(-34,-17,9,ink);o(-11,-2,9,ink)},j?1.068:.1)
 },front(t){dust(t,'#fffca5c4',131,29,-28,4)}}
 })
}
