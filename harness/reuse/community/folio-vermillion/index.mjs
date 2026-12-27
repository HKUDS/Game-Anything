// Ink plates with individual dry-brush ridges, paper fibres and reflected scanlines.
export function create(canvas){
 const W=1440,H=810,shore=569,{cos,sin,PI,abs}=Math
 canvas.width=W;canvas.height=H
 let g,seed=25
 const R=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const many=(n,f)=>{for(let i=0;i<n;i++)f(i)}
 const dark='#13282d',jade='#294747',paper='#f1ddae',red='#b43324',gold='#fac06c'
 function stroke(points,c,w=1){
 g.beginPath();for(const [x,y] of points)g.lineTo(x,y)
 g.strokeStyle=c;g.lineWidth=w;g.stroke()
 }
 function fill(d,c){g.fillStyle=c;g.fill(new Path2D(d))}
 function dot(x,y,r,c,h=r){g.fillStyle=c;g.beginPath();g.ellipse(x,y,r,h,0,0,2*PI);g.fill()}
 function at(x,y,k,f){g.save();g.translate(x,y);g.scale(k,k);f();g.restore()}
 function plate(f){
 const p=document.createElement('canvas');p.width=W;p.height=H
 const old=g;g=p.getContext('2d');f();g=old;return p
 }
 function gradient(y,h,a,b){const l=g.createLinearGradient(0,y,0,y+h);l.addColorStop(0,a);l.addColorStop(1,b);return l}
 function pine(x,y,h){
 at(x,y,h/100,()=>{
 stroke([[0,0],[7,-31],[-5,-62],[11,-97]],dark,4)
 many(15,i=>{
 const s=i%2?1:-1,w=(15-i)*s*2.9,b=-32-i*4.6
 stroke([[2,b+7],[w*.45,b-4],[w,b]],dark,2)
 many(39,()=>dot(w*(.43+R()*.78),b-7*R(),R()*5,dark,R()*3))
 })
 })
 }
 function rock(x,y,w,h,c,fade){
 let v=0
 const edge=[]
 for(let j=0;j<=w;j++){
 v=.974*v+(R()-.5)*h*.038
 const a=j/w,b=y-h*(sin(a*PI)**.49*(.85+.1*sin(a*9)+.08*sin(a*26)))+v
 edge.push([x+j,b])
 }
 g.beginPath();for(const pt of edge)g.lineTo(...pt);g.lineTo(x+w,y+300);g.lineTo(x,y+300);g.closePath()
 g.fillStyle=gradient(y-h,h,c,fade);g.fill()
 g.save();g.clip()
 for(let j=0;j<w;j+=2){
 const [u,b]=edge[j],a=j/w,k=R()
 stroke([[u,b],[u+18*(a-.5),b+35],[u+30*(a-.5)-14,b+h*k*.62],[u+43*(a-.5),y]],R()<.34?'#ffeac014':'#0d293412',1+R()*6)
 many(13,()=>{const d=R()**2;dot(u-8+d*14,b+h*d,R()*2.5,'#10293220',1+R()*6)})
 }
 g.restore()
 stroke(edge,c,1.4)
 }
 function temple(x,y,k,tiers){
 at(x,y,k,()=>{
 stroke([[0,0],[0,-tiers*38-50]],dark,4)
 for(let i=0;i<tiers;i++)at(0,-i*38,1-i*.063,()=>{
 fill('M-48 0V-35H48V0Z',red)
 many(8,j=>{const x=-46+12*j;stroke([[x,0],[x,-31]],dark,5);stroke([[x+5,-13],[x+5,-26]],gold,4)})
 fill('M-83 -47Q-64 -28 -16 -54L0 -68L16 -54Q57 -28 83 -47L65 -28H-65Z',dark)
 stroke([[-82,-47],[-57,-37],[0,-41],[58,-37],[82,-47]],gold,1.6)
 stroke([[-63,-4],[63,-4]],dark,7)
 for(const s of [-1,1]){stroke([[s*67,-33],[s*67,-12]],dark,1);dot(s*67,-13,4,red,6)}
 })
 })
 }
 const distant=plate(()=>{
 g.fillStyle=gradient(0,540,'#c7bea1','#ffedbf');g.fillRect(0,0,W,H)
 dot(853,246,147,'#c54125')
 many(1800,()=>dot(R()*W,R()*510,R()*36,'#ffeab30b',R()*3))
 for(const [x,h,w] of [[-156,526,560],[219,380,250],[360,294,350],[933,361,350],[1072,608,540]])rock(x,515,w,h,'#69817a','#ecdab7')
 for(const [x,h,w] of [[60,341,314],[300,259,310],[997,245,227],[1170,407,366]])rock(x,553,w,h,'#39585b','#d8cfae')
 many(38,()=>dot(R()*W,319+R()*221,R()*280,'#fff0c045',R()*7))
 rock(-46,573,490,187,jade,'#8e9881');rock(960,577,530,124,jade,'#7c846c')
 rock(192,503,201,146,jade,'#59716a');rock(1017,536,127,82,jade,'#66746c')
 temple(287,404,.89,5);temple(1071,495,.51,3)
 for(const x of [149,205,358,397,973,1147,1199]){rock(x-61,549,123,x<500?137:55,jade,jade);temple(x,x<500?443:520,.44,1);pine(x-22,x<500?446:522,64)}
 // A long humpback crossing between the two monasteries.
 const arch=x=>548-113*sin((x-260)/868*PI)
 for(let i=0;i<11;i++){
 const x=260+i*79,y=arch(x),v=arch(x+79)
 fill('M'+x+' '+(y-2)+'L'+(x+79)+' '+(v-2)+'V580H'+(x+74)+'V'+(v+52)+'Q'+(x+40)+' '+(Math.min(y,v)-18)+' '+(x+5)+' '+(y+52)+'V580H'+x+'Z',jade)
 }
 for(let i=260;i<1129;i+=9){
 const y=arch(i)
 stroke([[i,y],[i,y-17]],red,3);stroke([[i,y-16],[i+10,arch(i+10)-16]],dark,2)
 stroke([[i,y],[i+10,arch(i+10)]],dark,5)
 }
 for(const x of [426,955])temple(x,arch(x),.49,2)
 many(9,i=>{const x=610+i*18,y=arch(x);stroke([[x,y],[x,y-14]],dark,4);dot(x,y-16,3,dark);dot(x,y-18,7,i%2?red:dark,2)})
 many(180000,()=>dot(R()*W,R()*H,R()*1.6,R()<.56?'#342c2212':'#fff8cd21',.56))
 })
 const frame=plate(()=>{
 rock(-170,706,403,381,dark,jade);rock(1210,721,448,312,dark,jade)
 pine(122,404,186);pine(194,504,120);pine(1321,516,263);pine(1254,582,152)
 for(const sign of [-1,1]){
 g.save();if(sign===1){g.translate(W,0);g.scale(-.79,1.3)}
 fill('M-10 376Q48 257 88 138L244 76L428 53L259 46L117 75L182 -12H66L-8 189Z',dark)
 stroke([[78,131],[183,99],[263,146],[364,141]],dark,7)
 for(let i=0;i<32;i++){
 const x=R()*460,y=R()*135-22
 stroke([[98,98],[x,y]],jade,1.8)
 many(92,()=>{const a=R()*6.28,r=R()**.6*71;dot(x+cos(a)*r,y+sin(a)*r*.56,1+R()*7,[red,'#611f1a','#df5931','#ef8a49',dark][Math.floor(R()*5)],R()*4)})
 }
 many(88,()=>{const x=R()*410;stroke([[x,814],[x+15,731+R()*76]],dark,2);dot(x+13,750+R()*61,R()*28,jade,R()*9)})
 g.restore()
 }
 })
 let x=588,target=588,time=0,wake=0,landed=0
 const stops=[326,801,1130]
 function draw(dt){
 time+=Math.min(dt,.1)
 const dx=Math.sign(target-x)*Math.min(abs(target-x),dt*146)
 x+=dx;wake+=abs(dx)
 if(landed<3&&abs(x-stops[landed])<16)landed++
 g=canvas.getContext('2d')
 g.drawImage(distant,0,0)
 for(let j=0;j<241;j+=2){
 const d=(sin(j*1.85+time*3)+cos(j*.48-time))*j*.068
 g.drawImage(distant,24,shore-j,1392,2,24+d,shore+j,1392,2)
 }
 g.fillStyle=gradient(569,240,'#2d54573d','#123744df');g.fillRect(0,569,W,241)
 many(250,i=>{const u=720+538*cos(i*127+sin(time+i)*.009),v=570+i*.96;dot(u,v,2+12*abs(sin(i*81)),paper,.58)})
 many(16,i=>at(667+cos(i*38)*132+sin(time*.24)*130,225+sin(i*31)*57+i*2,.6+i*.045,()=>{
 const b=8*sin(time*4+i)
 stroke([[-16,b],[-7,-2],[0,4],[7,-4],[18,b]],dark,2)
 }))
 stops.forEach((a,i)=>{
 if(i<landed)return
 const v=622+sin(time*2+i)*5
 dot(a,v,14,red,18);dot(a,v,8,gold,15);stroke([[a-9,v-15],[a+9,v-15]],dark,4)
 stroke([[a,v+15],[a,v+29]],red,2)
 if(i===landed){g.strokeStyle=red;g.beginPath();g.ellipse(a,665,30+sin(time*3)*7,6,0,0,PI*2);g.stroke()}
 })
 at(x,662+sin(time*2)*3,1,()=>{
 fill('M-115 -24Q-24 2 117 -19L81 5H-85Z',dark)
 fill('M-65 -14Q-51 -84 12 -57Q40 -51 44 -13Z',jade)
 for(let j=0;j<7;j++)stroke([[-58+j*14,-12],[-44+j*12,-48]],paper,1)
 stroke([[64,-12],[60,-50]],dark,9);dot(60,-56,7,dark)
 fill('M33 -57L58 -74L83 -57Z',red)
 stroke([[28,-61],[101+sin(wake*.058)*20,18]],dark,3)
 for(let i=0;i<landed;i++)dot(-42+i*22,-27,7,gold,11)
 })
 for(let j=0;j<6;j++){
 const a=x+sin(time+j)*8
 stroke([[a-108-j*11,670+j*5],[a+89+j*9,670+j*5]],'#f7ebc077',.85)
 }
 g.drawImage(frame,0,0)
 many(63,i=>at((i*173+time*42)%W,(i*81+time*31+31*sin(time+i))%H,1,()=>{g.rotate(time+i);dot(0,0,6,red,2)}))
 }
 return {draw,walk(u){target=Math.max(240,Math.min(1200,u*W))},action(){if(landed===3)landed=0;target=stops[landed]},get state(){return {landed,x}}}
}
