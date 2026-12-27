import {traverse} from '../folio-paint/traverse.mjs'
export function create(canvas){
 return traverse(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const night='#131125',blue='#242143',mint='#7affd6',ore='#168d97',fire='#ffab50',oak='#824144'
 const spans=[[0,538,591],[683,878,493],[1005,1237,377],[1379,1838,510],[2005,2310,610],[2450,2625,509],[2764,3146,421],[3320,3633,535],[3802,4410,437]]
 function gem(u,v,s,a,col){
 group(u,v,s,()=>{
 p('M0 -142L27 -85L20 0L-31 0L-27 -84Z',col,mint,2)
 p('M0 -142L1 -76L-27 -84Z',mint)
 p('M1 -76L27 -85L20 0L-5 0Z','#05173388')
 line(mint,2,0,-142,1,-76,-5,0)
 },a)
 }
 const cave=layer(()=>{
 rect(0,0,2690,H,grad(0,810,night,'#124b65','#226385',night))
 n(370,i=>{
 const u=R(2650),v=R(7,403),w=R(14,83)
 p('M'+(u-w)+' 0l'+w+' '+v+' '+w+' -'+v+'Z',R()<.44?blue:night)
 })
 n(32,i=>{
 const u=R(2600)
 rect(u,133,R(15,38),780,'#10203688')
 gem(u,R(576,896),R(.4,2.5),R(-.5,.5),ore)
 })
 n(7,i=>{
 const x=112+i*411
 glow(x,318,230,ore,.6)
 o(x,382,128,'#0000',128,night,15)
 n(13,(j,a)=>line(night,10,x,382,x+sin(a)*129,382+cos(a)*129))
 })
 n(40,i=>{const x=i*68;line(blue,8,x,602,x+68,525,x+136,602);rect(x,525,69,12,blue);rect(x,602,69,11,night)})
 },2690,H)
 const mine=layer(()=>{
 spans.forEach(([a,b,h],i)=>{
 for(const u of [a+24,b-45]){
 if(i%2===1)n(24,j=>o(u,j*27,8,'#0000',18,night,5))
 else rect(u,h,25,481,oak)
 }
 rect(a,h,b-a,53,night)
 n((b-a)/39,j=>{
 const u=a+j*39;rect(u,h,37,36,oak);rect(u,h,37,5,fire);o(u+17,h+14,4,night)
 if(i%2===0)gem(u,h+R(187,282),R(.3,1),R(-.52,.48),ore)
 })
 line(blue,18,a+12,h+43,b-13,h+106,b-12,h+43,a+12,h+106)
 if(i%2===0){
 line(night,9,a+61,h,a+61,h-186,a+133,h-186)
 rect(a+102,h-161,46,59,night);rect(a+111,h-151,28,37,fire);glow(a+125,h-135,130,fire,.76)
 }
 })
 p('M4080 438V263A104 104 0 0 1 4288 263V438Z',night,oak,19)
 n(5,i=>rect(4101+i*41,254,21,183,blue))
 label('EXIT',4136,227,43,fire)
 },4480,H)
 return {spans,items:[[1121,302],[1577,430],[2535,423],[2974,338],[3496,464]],checkpoints:[3,4,6],tint:mint,
 far(t,c){image(cave,-c*.39,0)},middle(){image(mine,0,0)},
 prize(t){gem(0,29,.48,sin(t)*.23,ore)},
 hero(t,s,j){
 o(0,-36,28,oak,30,night,5);rect(-35,-55,16,39,fire)
 n(2,i=>rect(i*25-23+sin(s+i*PI)*7,-19,18,19,night))
 o(7,-67,29,night,24);rect(15,-73,17,11,mint)
 o(6,-84,30,fire,15);rect(-29,-84,77,9,fire);o(30,-87,9,'#fff8cc')
 p('M30 -93L282 -132V-25L30 -81Z','#ffe8a633');glow(31,-87,67,fire,.67)
 },front(t,c){dust(t,'#8bffedd9',158,-11,-25);n(17,i=>gem(((i*317-c*1.2)%1610+1610)%1610-60,909,.75+.65*sin(i*187),.43*sin(i),night))}}
 })
}
