import {traverse} from '../folio-paint/traverse.mjs'
export function create(canvas){
 return traverse(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const cocoa='#612d42',berry='#d9254f',cake='#e7a45c',vanilla='#fff3c9',leaf='#347969',rose='#fd99ad'
 const spans=[[0,460,569],[635,960,461],[1092,1458,569],[1594,1868,458],[2010,2382,342],[2524,2844,430],[3027,3255,575],[3420,3630,510],[3759,4252,403]]
 function cherries(){
 for(const s of [-1,1]){
 line(leaf,4,0,-39,s*18,5)
 o(s*18,14,19,berry,21,cocoa,3);o(s*18-5,8,5,vanilla)
 }
 p('M0 -39Q13 -75 33 -43Z',leaf,cocoa,2)
 }
 const sky=layer(()=>{
 rect(0,0,2490,H,grad(0,H,'#57a9bd','#ffe7bf','#fa8c86'))
 n(44,()=>{const x=R(2490),y=R(320);o(x,y,72,'#fff0db99',18);o(x+15,y-13,27,'#fff0db99')})
 n(27,i=>{const x=i*112; o(x,681,159,[rose,'#fcbe9c','#e7a8c1'][i%3],R(170,450));n(30,j=>o(x+R(-81,81),R(482,654),6,vanilla))})
 n(11,i=>group(i*247+153,126+R(160),R(.55,1.03),()=>{
 rect(-8,0,16,690,vanilla)
 o(0,0,84,rose,84,vanilla,8)
 n(7,(j,a)=>group(0,0,1,()=>p('M0 0Q-60 -10 0 -85L27 -81Q-48 -13 0 0',vanilla),a))
 },R(-.15,.15)))
 },2500,H)
 const cakes=layer(()=>{
 spans.forEach(([a,b,h],i)=>{
 const w=b-a
 rect(a,h+7,w,H-h,cocoa)
 for(let j=0;j<7;j++){
 rect(a+5,h+26+j*67,w-10,45,cake);rect(a+6,h+74+j*67,w-12,14,vanilla)
 n(74,()=>o(R(a+10,b-9),h+R(32,68)+j*67,R(1,4),'#b06145'))
 }
 for(let j=0;j<w-20;j+=29)o(a+17+j,h+21,21,vanilla,R(31,71))
 rect(a,h-4,w,21,vanilla)
 n(44,()=>{const x=R(a+5,b-22),y=R(h,h+21);line([berry,leaf,rose,cocoa][floor(R(4))],5,x,y,x+12,y-7+R(14))})
 if(i%2===0)group(a+64,h-61,1.4,cherries)
 })
 p('M3931 399V246Q4025 116 4140 246V400Z',cake,cocoa,8)
 p('M3978 399V311Q4035 239 4094 311V399Z',berry,cocoa,7)
 n(8,i=>o(3928+i*31,245+cos(i)*11,24,vanilla))
 group(4039,157,1.33,cherries)
 },4320,H)
 return {spans,items:[[785,380],[1742,377],[2194,262],[3090,500],[3520,428]],checkpoints:[2,4,6],tint:'#fffbd1',
 far(t,c){image(sky,-c*.33,0)},middle(){image(cakes,0,0)},prize(t){group(0,0,.83,cherries,sin(t)*.33)},
 hero(t,s,j){
 for(const i of [-1,1])o(i*15+7*sin(s+i*2),-8,13,cocoa,9)
 o(0,-39,37,vanilla,33,cocoa,4)
 o(21,-91,10,vanilla,26,cocoa,3);o(-8,-91,10,vanilla,27,cocoa,3)
 o(4,-62,33,vanilla,26,cocoa,4)
 for(const i of [-1,1]){o(10+i*14,-63,4,cocoa,6);o(10+i*19,-55,5,rose,3)}
 o(10,-56,3,cocoa);line(berry,8,-22,-32,25,-32);o(-17,-29,9,berry)
 },front(t,c){n(42,i=>group((i*318+t*11)%1477,(i*843+62*t)%852,1,()=>rect(-2,-7,4,14,[vanilla,berry,leaf][i%3]),i+t*2))}}
 })
}
