import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const deep='#050f25',teal='#10405a',aqua='#75fff6',gold='#ffc481'
 const sea=layer(()=>{
 rect(0,0,W,H,grad(0,800,'#88eadc','#05849d','#105075','#101d41',deep))
 n(2500,()=>{const y=R()**3*111;rect(R(W),y,R(72),R(4),'#ddffff2a')})
 n(42,()=>{const x=R(W);p('M'+x+' 0l'+R(4,80)+' 0 -409 719 -120 0Z',grad(0,719,'#b0ffef22','#56dcff00'))})
 ridge(579,62,'#115070');ridge(666,77,'#153052',86)
 for(let i=-4;i<=4;i++)group(694+i*143,702,1-abs(i)*.085,()=>{
 const h=260+R(127)
 rect(-46,-h,92,h,teal);rect(-54,-h-9,108,23,deep)
 p('M-54 '+(-h-9)+'l54 -98 54 98Z',teal)
 n(5,k=>{rect(-44,-h+24+k*43,89,7,deep);n(4,j=>{rect(-33+j*18,-h+33+k*43,8,21,'#13798a')})})
 })
 for(const x of [130,289,1160,1310]){
 const h=R(310,487)
 group(x,738,1,()=>{
 rect(-48,-h,96,h,deep)
 n(7,i=>rect(-45+i*13,-h,6,h,'#112f46'))
 for(const y of [-h,-h+31,-63]){rect(-68,y,136,23,deep);rect(-68,y,136,4,'#27868b')}
 n(23,i=>{const b=R(-61,61);p('M'+b+' '+(-h)+'q-40 -67 0 -'+R(20,140)+'Q'+(b+18)+' '+(-h-31)+' '+b+' '+(-h)+'Z','#113e55')})
 },R(-.16,.16))
 }
 n(350,()=>{const x=R(W),y=R(700,860);o(x,y,R(18,114),deep,R(17,70))})
 })
 const ray=layer(()=>{
 group(399,199,1,()=>{
 const d='M-11 -17Q-182 -156 -378 -121Q-277 -21 -191 52Q-75 142 0 68Q125 127 184 53Q234 -15 377 -164Q143 -140 -11 -17'
 p(d,grad(-172,105,'#82faf0','#14597c','#092143',deep),aqua,3)
 clip(d,()=>{
 n(3000,()=>{const x=R(-383,383);o(x,36-abs(x)*.49+R(-41,44),R(.3,2.7),'#97fff988')})
 for(let i=-16;i<=16;i++)p('M0 50Q'+i*17+' 34 '+i*29+' -162',null,'#8ad8fe42',2)
 })
 p('M-56 36Q-13 -71 -62 -90Q-4 -79 0 -40Q17 -76 65 -86Q12 -49 59 45L0 99Z',teal,aqua,2)
 for(const s of [-1,1]){o(s*38,11,7,gold);glow(s*38,11,24,gold);n(6,i=>line(aqua,2,s*13,17+i*8,s*(36-i*2),12+i*8))}
 p('M0 96Q-19 176 -138 175T-326 255',null,deep,7)
 })
 },800,460)
 const reef=layer(()=>{
 function coral(x,y,l,a,d){
 const u=x+cos(a)*l,v=y+sin(a)*l
 line(d<3?'#ee7869':'#873b6c',d*2,x,y,u,v)
 if(d>1){coral(u,v,l*.78,a+R(-.18,.54),d-1);coral(u,v,l*.71,a-R(.24,.72),d-1)}
 else o(u,v,R(2,5),gold)
 }
 for(const s of [1,-1])group(s===1?0:1440,0,s,()=>{
 n(8,i=>coral(i*55,837,R(36,95),-1.42,7))
 n(75,i=>group(R(450),848,R(.5,1.6),()=>p('M0 0Q-43 -191 19 -196Q-10 -156 0 0',R()<.5?deep:'#126366'),R(-.91,.86)))
 },0,1)
 })
 return(t,q,x,y)=>{
 image(sea,0,0)
 n(86,i=>group(679+cos(i*17+t*.25)*467,382+sin(i*153+t*.48)*153,1+sin(i)*.63,()=>p('M-15 0Q0 -9 11 0Q0 8 -15 0L-20 -5V5Z','#103250'),sin(i+t)*.4))
 image(ray,305+(x-.5)*278,110+(y-.5)*175+29*sin(t*.72)-q*79)
 glow(714,566,286,aqua,q*.56)
 n(13,i=>group(147+i*97+29*sin(i+t*.6),637-q*(194+116*cos(i))+34*cos(i*131+t),.6+.37*sin(i*77),()=>{
 for(let j=-3;j<=3;j++)p('M'+j*7+' 0q'+sin(t*2+j)*18+' 26 4 46t-2 42',null,'#a7f9ffba',2)
 p('M-39 0C-38 -63 36 -62 39 0Q0 17 -39 0','#4cbed2ac',aqua,2);glow(0,-11,67,aqua,.51+q*.34)
 }))
 image(reef,0,0);dust(t,'#caffffa8',220,13,-31,3)
 }
 })
}
