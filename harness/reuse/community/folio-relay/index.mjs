import {traverse} from '../folio-paint/traverse.mjs'
export function create(canvas){
 return traverse(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const dark='#090e24',blue='#172346',cyan='#4dffff',pink='#ff277f',purple='#792e79',white='#e4ffff'
 const spans=[[0,540,561],[736,1110,484],[1250,1486,381],[1666,1900,495],[2076,2410,588],[2563,2814,473],[2974,3384,582],[3520,3918,473],[4084,4545,398]]
 const skyline=layer(()=>{
 rect(0,0,2620,H,grad(0,H,dark,'#6a3181','#fd579a','#3d2c65'))
 o(808,237,134,'#ff9461')
 n(16,i=>rect(660,201+i*11,300,i*.54,'#8d306f'))
 n(83,i=>{
 const x=R(2620),y=R(99,518),w=R(38,132)
 rect(x,y,w,H,[blue,'#1b1a38','#33215a'][i%3])
 rect(x+6,y-22,w*.7,24,blue);line(blue,2,x+10,y,x+10,y-110)
 o(x+10,y-110,3,pink)
 n(87,j=>{if(R()<.43)rect(x+5+j%4*w*.22,y+9+floor(j/4)*16,w*.147,6,R()<.48?'#30a3c3':'#b42e78')})
 if(i%5===0)rect(x,y,4,179,cyan)
 })
 n(7,i=>{
 const x=i*404+221,y=R(209,380)
 rect(x,y,81,231,dark);rect(x+6,y+5,69,222,purple)
 n(3,j=>label('電光街無線局'[i%2*3+j],x+13,y+71+j*66,53,white));glow(x+39,y+111,141,pink,.37)
 })
 },2620,H)
 const roof=layer(()=>{
 spans.forEach(([a,b,h],i)=>{
 rect(a,h,b-a,480,dark);rect(a,h,b-a,6,cyan)
 rect(a,h+18,b-a,12,blue)
 n(4,j=>{const x=a+21+j*39;rect(x,h+56,29,63,blue);rect(x,h+64,29,6,pink)})
 if(i%2===0){
 rect(a+73,h-239,14,240,dark);rect(a+17,h-213,156,8,dark)
 n(5,j=>p('M'+(a+83)+' '+(h-196-j*8)+'q244 142 757 -88',null,dark,3))
 o(a+82,h-250,10,pink);glow(a+82,h-250,58,pink)
 }
 n(3,j=>{const x=b-46-44*j;rect(x,h+96,37,146,blue);rect(x,h+104,7,132,'#077585')})
 n(12,j=>line(i%2?cyan:pink,6,a+14+j*15,h+42,a+27+j*15,h+32))
 })
 rect(4260,235,186,162,dark);rect(4275,255,154,142,cyan);rect(4286,268,131,129,blue)
 label('09',4321,331,53,pink)
 },4620,H)
 return {spans,items:[[918,418],[1373,312],[2251,501],[3111,513],[3732,401]],checkpoints:[1,4,6],tint:cyan,
 far(t,c){image(skyline,-c*.34,0)
 n(8,i=>{const x=(440*i+t*(236+i*15))%1840-175,y=111+i*41;rect(x,y,47,8,white);line('#ff518677',4,x-140,y+4,x,y+4);glow(x,y,38,pink)})},
 middle(){image(roof,0,0)},prize(t){group(0,0,1,()=>{rect(-22,-22,44,44,cyan);rect(-17,-17,34,34,dark);rect(-10,-10,20,20,pink);n(4,i=>line(cyan,3,-30,-15+i*10,-20,-15+i*10))},t)},
 hero(t,s,j){
 for(const i of [-1,1]){
 const a=sin(s)*i*21
 line(dark,14,1,-46,10+a,-25,-5+a,-5);line(cyan,5,a-6,-3,a+11,-3)
 }
 p('M-16 -77L28 -65L11 -28L-24 -37Z',dark,pink,3);o(14,-83,19,dark,21,cyan,3);rect(13,-91,23,9,pink)
 p('M1 -65L-90 -52L-45 -70L-116 -77L2 -82Z',pink)
 },front(t){n(400,i=>{const x=(i*371+t*182)%1501,y=(i*107+t*877)%842;line('#91cafa60',1,x,y,x+10,y+48)})}}
 })
}
