// Moon tailor. Original vector contours, cut-paper layers and gilt linework.
export function create(canvas){
 const W=1500,H=960,ink='#141828',wine='#6e2335',ruby='#bf342b',red='#ea5032',gold='#e4a950',pearl='#f9e7bf',bone='#dfb996'
 canvas.width=W;canvas.height=H
 let g,seed=138
 const rnd=()=>((seed=Math.imul(seed,16807)>>>0)/4294967296)
 function at(x,y,a,s,h,draw){g.save();g.translate(x,y);g.rotate(a);g.scale(s,h);draw();g.restore()}
 function path(d,c,l=ink,w=3){
 const p=new Path2D(d)
 if(c){g.fillStyle=c;g.fill(p)}
 if(l){g.strokeStyle=l;g.lineWidth=w;g.stroke(p)}
 }
 function oval(x,y,r,h,c,l,w){
 g.beginPath();g.ellipse(x,y,r,h,0,0,Math.PI*2);g.fillStyle=c;g.fill()
 if(l){g.lineWidth=w;g.strokeStyle=l;g.stroke()}
 }
 function layer(w,h,f){
 const p=document.createElement('canvas');p.width=w;p.height=h
 const old=g;g=p.getContext('2d');g.lineJoin='round';f();g=old;return p
 }
 const repeat=(n,f)=>{for(let i=0;i<n;i++)f(i,i*2*Math.PI/n)}
 function flower(x,y,r,col){
 at(x,y,x*.91,r,r,()=>{
 repeat(9,(i,a)=>at(0,0,a,1,1,()=>{
 path('M0 1C-5 -2 -24 -16 -13 -27Q-7 -37 0 -32Q11 -41 16 -25Q19 -18 0 1',col,ink,2)
 path('M-8 -23L0 -4L3 -25M8 -21L0 -4',null,gold,1.2)
 }))
 repeat(6,(i,a)=>at(0,0,a,1,1,()=>path('M0 0Q-16 -11 -3 -22L0 -18L5 -22Q15 -11 0 0',ruby,ink,1.6)))
 oval(0,0,8,8,gold,ink,2)
 repeat(10,(i,a)=>oval(12*Math.cos(a),12*Math.sin(a),1.8,1.8,pearl))
 })
 }
 function seal(x,y,r){
 at(x,y,0,r,r,()=>{
 oval(0,0,31,31,ink,gold,3);oval(0,0,25,25,ruby,pearl,1.4)
 repeat(8,(i,a)=>at(0,0,a,1,1,()=>path('M0 -3L-4 -10L0 -23L4 -10Z',gold,null)))
 oval(0,0,6,6,pearl)
 })
 }
 const back=layer(W,H,()=>{
 g.fillStyle=ink;g.fillRect(0,0,W,H)
 oval(750,469,423,423,wine,gold,3)
 repeat(150,(i,a)=>at(750,469,a,1,1,()=>{
 path('M0 -469V-430',null,gold,i%5===0?4:1)
 if(i%5===0)path('M0 -434L-7 -453L0 -471L7 -453Z',gold,null)
 }))
 for(let y=10;y<970;y+=25)for(let x=0;x<1510;x+=56){
 if(Math.hypot(x-750,y-470)<454)continue
 const u=x+(y%2?28:0)
 for(let k=1;k<5;k++){
 g.beginPath();g.arc(u,y,6*k,Math.PI,2*Math.PI);g.strokeStyle='#394253';g.lineWidth=1;g.stroke()
 }}
 oval(750,469,386,386,red,ink,8);oval(750,469,364,364,ruby,gold,2)
 repeat(52,(i,a)=>at(750,469,a,1,1,()=>path('M0 -364L25 -192L-16 -191Z',red,null)))
 repeat(5500,()=>{let x=rnd()*1500,y=rnd()*960;oval(x,y,rnd()*2.4,rnd()*1.2,rnd()<.5?'#fbd17880':'#0c141d77')})
 })
 const tail=layer(475,590,()=>{
 g.translate(212,561)
 path('M0 0C-104 -58 -193 -192 -116 -305C-54 -401 96 -407 38 -550C187 -472 177 -371 93 -246C50 -172 135 -94 0 0',pearl,ink,9)
 path('M0 0C-92 -72 -184 -186 -116 -305Q-121 -191 -42 -161Q-72 -184 -51 -245C-51 -186 66 -149 0 0',bone,null)
 path('M-108 -316C-41 -407 96 -403 38 -550Q151 -489 151 -393Q149 -332 96 -254Q96 -319 112 -350L62 -291L74 -341Q50 -299 -39 -265Q19 -304 26 -338Q-62 -295 -75 -247Q-82 -281 -67 -299Z',ruby,ink,4)
 path('M46 -537C157 -442 103 -372 49 -346Q97 -401 59 -439Q111 -440 46 -537',red,null)
 for(let i=0;i<14;i++){
 path('M'+(-116+i*5)+' '+(-307+i*4)+'Q'+(-158+7*i)+' '+(-183+i*5)+' '+(-34+4*i)+' '+(-96+i*4),null,ink,1.25)
 path('M'+(68+i*4)+' '+(-506+i*6)+'Q'+(148+i*2)+' -406 '+(74+i*2)+' '+(-309-i*3),null,gold,1.4)
 }
 path('M-39 -388Q58 -410 70 -466Q79 -401 -39 -388',gold,null)
 path('M11 -49C87 -134 -34 -203 79 -267C11 -209 119 -127 11 -49',ink,null)
 seal(-5,-213,.8)
 })
 const head=layer(720,680,()=>{
 g.translate(360,367)
 for(const s of [-1,1])at(0,0,0,s,1,()=>{
 path('M-8 -178Q58 -178 103 -157Q161 -260 284 -333Q275 -295 291 -268Q327 -166 243 -65L292 -89Q283 -40 242 5L313 4Q252 84 152 106L190 124Q106 162 24 213L-2 225',pearl,ink,10)
 path('M116 -146Q160 -210 264 -290Q269 -194 209 -105L171 -62Z',ink)
 path('M137 -148Q202 -226 250 -250Q235 -158 193 -125L207 -170L166 -117Z',ruby,null)
 path('M257 -292L190 -191L241 -240Q243 -190 217 -159Q267 -195 257 -292',gold,null)
 path('M113 -76Q162 -43 223 -74L210 -42L246 -58Q216 21 106 45Q151 47 185 35L118 77Q64 87 47 130Q100 28 113 -76',bone,null)
 path('M61 -72Q105 -172 203 -137L160 -129Q125 -71 61 -72',red,null)
 path('M41 21C128 8 125 -67 229 -35Q195 -26 191 -7Q93 58 41 21Z',ink,null)
 path('M66 18Q132 -45 180 -23Q144 29 66 18',gold,null)
 path('M41 21Q76 7 96 -43L82 -14Q123 -88 209 -58Q149 -65 127 -28',ink,null)
 path('M88 58L204 17Q195 40 158 58L199 57L129 93L146 78L78 101L129 64Z',ruby,null)
 path('M18 187Q32 172 69 165L133 121L99 158Q61 167 18 187',ink,null)
 repeat(8,i=>path('M94 '+(119+i*4)+'Q151 '+(88+i*3)+' '+(271+i*8)+' '+(83+i*14),null,i%2?ink:gold,1.6))
 path('M0 176Q63 146 78 139Q51 181 0 196',wine,null)
 })
 path('M-33 150Q0 133 33 150Q28 164 0 179Q-28 164 -33 150',ink,null)
 path('M-20 150Q-6 145 12 149',null,pearl,2)
 path('M0 -190Q-51 -160 -28 -126L0 -50L28 -126Q51 -160 0 -190',ruby,ink,3)
 path('M0 -169L16 -134L0 -86L-16 -134Z',gold,null)
 seal(0,-143,.6)
 })
 const garland=layer(W,H,()=>{
 for(const s of [-1,1])at(750,0,0,s,1,()=>{
 for(let i=0;i<5;i++)path('M285 '+(410+i*9)+'Q570 '+(553+i*15)+' 686 '+(248+i*6),null,i%2?gold:ruby,5)
 for(const [x,y,k] of [[480,504,1],[622,363,.74],[315,470,.64]]){
 at(x,y,0,k,k,()=>{
 path('M0 0V161',null,gold,4);seal(0,45,1.13);oval(0,89,8,10,pearl)
 for(let i=-7;i<=7;i++)path('M0 103Q'+(i*3)+' 210 '+(i*5)+' '+(242-abs(i)*4),null,i%3?ruby:gold,4)
 seal(0,120,.55)
 })
 }
 repeat(24,i=>{const x=54+i*29,y=842+67*Math.sin(i*.24)
 at(x,y,i*.76,1,1,()=>path('M0 0Q-60 -85 0 -156Q68 -42 0 0','#246461',ink,6))
 })
 for(const [x,y,k] of [[39,841,1.8],[123,813,1.24],[193,771,1.92],[242,885,2.28],[332,839,1.75],[425,779,1.98],[489,891,2.82],[595,817,1.7],[683,748,2.23],[715,905,2.36]])flower(x,y,k,x%2?red:pearl)
 })
 })
 g=canvas.getContext("2d")
 const fibres=layer(W,H,()=>{
 repeat(145000,()=>{g.fillStyle=rnd()<.5?'#ffdfac32':'#1b100f44';g.fillRect(rnd()*W,rnd()*H,rnd()*4,rnd()*2)})
 })
 let x=0,y=0,t=0,open=true,k=1
 return {walk(u,v=.5){x=(u-.5)*2;y=(v-.5)*2},action(){return open=!open},draw(dt){
 t+=dt;k+=(Number(open)-k)*(1-Math.exp(-4*dt))
 g.drawImage(back,0,0)
 for(let i=0;i<9;i++){
 const j=(i%2?1:-1)*Math.ceil(i/2)
 at(750+j*38,647-abs(j)*14,j*(.18+.21*k)+.035*Math.sin(t+j),j<0?-1:1,.96+.12*sin(t+j*.31),()=>g.drawImage(tail,-212,-561))
 }
 at(750+14*x,445+6*y,.032*x,.87,.87,()=>{
 g.drawImage(head,-360,-367)
 for(const s of [-1,1]){
 oval(s*126+10*x,-2+5*y,7,18,ink)
 oval(s*121+10*x,-9+5*y,4,4,pearl)
 }
 })
 g.drawImage(garland,0,0);g.drawImage(fibres,0,0)
 },get state(){return {open,x,y}}}
}
const {abs,sin}=Math
