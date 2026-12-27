// Whalefall Halt | 640 × 360. Fixed set dressing, independently clocked action.
export function create(canvas){
 const W=640,H=360,pi=Math.PI,{sin,cos,floor,abs}=Math
 canvas.width=W;canvas.height=H
 let g,seed=6981
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const n=(count,f)=>{for(let i=0;i<count;i++)f(i)}
 const ink='#100e28',plum='#312044',slate='#454571',coral='#f06c54',sun='#ffd879',white='#fffbd0',ice='#86f8ff'
 const r=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(floor(x),floor(y),Math.ceil(w),Math.ceil(h))}
 const dot=(x,y,c)=>r(x,y,1,1,c)
 function oval(x,y,w,h,c){
 for(let j=-h;j<=h;j++){
 const a=Math.round(Math.sqrt(1-j*j/h/h)*w);r(x-a,y+j,2*a+1,1,c)
 }}
 function line(x,y,X,Y,c,b=1){
 const l=Math.ceil(Math.max(abs(X-x),abs(Y-y)))||1
 n(l+1,i=>r(x+(X-x)*i/l,y+(Y-y)*i/l,b,b,c))
 }
 function path(d,c,b=0){g.fillStyle=g.strokeStyle=c;g.lineWidth=b||1;const p=new Path2D(d);if(b)g.stroke(p);else g.fill(p)}
 function gradient(y,h,...colors){
 const l=g.createLinearGradient(0,y,0,y+h)
 colors.forEach((c,i)=>l.addColorStop(i/(colors.length-1),c));return l
 }
 function light(x,y,s,c,p=.7){
 const l=g.createRadialGradient(x,y,0,x,y,s);l.addColorStop(0,c);l.addColorStop(1,c+'00')
 g.save();g.globalCompositeOperation='lighter';g.globalAlpha*=p;r(x-s,y-s,2*s,2*s,l);g.restore()
 }
 function layer(f,w=W,h=H){
 const img=document.createElement('canvas');img.width=w;img.height=h
 const prev=g;g=img.getContext('2d');f();g=prev;return img
 }
 function star(x,y,s,c){r(x-s,y,2*s+1,1,c);r(x,y-s,1,2*s+1,c);dot(x,y,white)}
 function cloud(x,y,w,h){
 // Carve scalloped cloud rims from a shared density profile.
 const lumps=Array.from({length:34},()=>[rand(),rand()*.15+.026,rand()*.78+.22])
 for(let i=0;i<w;i++){
 const u=i/w
 let a=0
 for(const [v,s,k] of lumps)a=Math.max(a,k*Math.sqrt(Math.max(0,1-((u-v)/s)**2)))
 const dh=Math.round(h*a*sin(u*pi)**.55+rand()*1.8)
 r(x+i,y-dh,1,dh,gradient(y-h,h,'#ffd4a0','#ee8895','#895594','#505098'))
 if(dh>9){r(x+i,y-dh+3,1,dh*.27,'#ffb58a50');r(x+i,y-dh*.58,1,dh*.42,'#4a479835')}
 r(x+i,y-dh,1,1+rand()*1.3,'#ffb58a')
 }
 n(w/4,()=>r(x+rand()*w,y-rand()*h*.23,1+rand()*13,1,rand()<.42?'#ffc29766':'#39266355'))
 }
 const sky=layer(()=>{
 r(0,0,W,H,gradient(0,226,'#080e36','#19367d','#6257a8','#e77e98','#ffcd86'))
 for(let i=0;i<130;i++)light(rand()*700,140-i*1.2,10+rand()*65,'#4148af',.077)
 n(6800,()=>{
 const x=rand()*640,y=198-.39*x+(rand()+rand()+rand()-1.5)*84
 dot(x,y,rand()<.72?'#52a6ee36':'#ebc5fd63')
 })
 n(740,()=>{const x=rand()*640,y=rand()*179;dot(x,y,'#faf9fbbb');if(rand()<.054){light(x,y,7,ice,.33);star(x,y,1+floor(rand()*2),white)}})
 light(452,99,150,'#ffaaa1',.65)
 oval(452,99,61,61,gradient(38,122,'#fffde2','#ffe2a2','#f58e72'))
 n(370,()=>{const a=rand()*pi*2,s=rand()**.5*54;oval(452+s*cos(a),99+s*sin(a),1+floor(rand()*5),1+floor(rand()*3),'#de79731b')})
 for(const [x,y,w,h] of [[-32,98,213,52],[62,136,238,36],[477,141,280,73],[342,182,209,39],[134,193,183,62],[-34,193,196,62],[454,197,232,49]])cloud(x,y,w,h)
 n(105,()=>r(rand()*640,143+rand()*65,2+rand()*48,1,'#f9b18588'))
 for(let j=0;j<3;j++){
 let q=0
 for(let x=0;x<640;x++){
 q=q*.89+rand()*3-1.5
 const y=191+j*8+q+sin(x*.022+j)*9+sin(x*.061)*4
 r(x,y,1,220-y,['#9b6287','#635384','#373963'][j])
 }}
 n(210,()=>{
 const x=rand()*640,h=rand()**2*19+3
 r(x,218-h,3+rand()*8,h,slate);n(3,i=>r(x+i*3,219-h+rand()*h,1,1,sun))
 })
 r(0,217,W,143,gradient(217,143,'#cb7a91','#504987','#18325f','#0d112e'))
 n(4200,()=>{
 const y=rand()*143,x=rand()*640,s=rand()*(y/11+3)
 r(x,y+217,s,1,abs(x-447)<rand()*(24+y*.78)?(rand()<.5?'#ffba6e':'#fff7af'):(rand()<.5?'#ffb2b446':'#24316ca6'))
 })
 })
 const whale=layer(()=>{
 // Tail and far flipper
 path('M247 70Q277 37 319 61Q281 56 260 86Z','#20396e')
 path('M64 72Q24 64 4 14Q53 21 66 56Q78 21 123 7Q101 54 64 72','#7efafa')
 path('M64 69Q32 60 9 17Q48 27 66 60Q81 29 116 12Q94 53 64 69',gradient(14,55,'#2883aa','#132050'))
 for(let i=0;i<6;i++)path('M64 67Q'+(41+i*3)+' 49 '+(12+i*6)+' '+(20+i*4),'#7de5de88',.8)
 const body='M61 58C106 124 158 47 221 38C276 29 333 50 341 76C344 103 291 121 228 114C155 104 94 145 61 58Z'
 path(body,gradient(35,83,'#6ffff5','#128eb3','#103771','#0c1c49','#523767'))
 g.save();g.clip(new Path2D(body))
 for(let i=0;i<19;i++)path('M74 85Q134 '+(126-i*.8)+' 197 '+(65+i)+'T349 '+(73+i*.8),'#4eb4e51f',1.6)
 n(2400,()=>{
 const x=rand()*346,y=rand()*120
 oval(x,y,rand()<.05?1:0,1,rand()<.5?'#78e4ed38':'#081c4d44')
 })
 path('M131 109Q179 91 245 94Q311 97 342 74L340 129H141Z',gradient(78,42,'#fff0aa','#b1dae2','#6284ba'))
 for(let i=0;i<12;i++)path('M'+(193+i*7)+' 94Q'+(284+i*3)+' '+(109+i*1.2)+' 342 '+(73+i*.7),'#254278aa',1)
 path('M250 93Q321 94 343 73',ink,2)
 n(110,()=>{
 const x=80+rand()*254,y=56+16*sin(x*.046)+rand()*16
 dot(x,y,ice);if(rand()<.18){star(x,y,1,white);light(x,y,6,ice,.41)}
 })
 g.restore()
 path('M62 60C106 124 158 47 221 38C276 29 333 50 341 76',ice,1.4)
 path('M166 60Q168 38 141 29Q175 22 199 47','#2098ba')
 path('M141 29Q175 22 199 47',ice,1)
 path('M238 87Q206 144 128 147Q172 122 184 86',gradient(87,60,'#132655','#125487','#7affff'))
 for(let i=0;i<7;i++)path('M'+(185+i*7)+' 91Q187 123 132 146','#8fd9ff69',.85)
 path('M238 87Q206 144 128 147',ice,1.3)
 oval(270,80,7,4,ink);oval(270,80,4,3,sun);oval(271,79,2,2,ink);dot(273,78,white);light(269,80,13,'#ff9056',.5)
 for(const x of [220,231,242]){
 line(x,39,x+10,91,sun);r(x+8,75,5,6,coral);dot(x+11,78,white)
 }
 // A little illuminated city travelling on its back.
 for(let i=0;i<11;i++){
 const x=201+i*8,y=40+floor(abs(i-4)*.8),h=5+floor(rand()*17)
 r(x,y-h,8,h,plum);line(x,y-h-1,x+4,y-h-6,ink);line(x+4,y-h-6,x+8,y-h,ink)
 r(x+1,y-h,2,h,'#804254')
 for(let j=0;j<h-3;j+=5){r(x+1,y-h+j+1,2,3,sun);r(x+4,y-h+j+1,2,2,coral)}
 line(x-1,y-h,x+4,y-h-6,coral);r(x-1,y-h,10,1,'#ffb875')
 r(x+1,y-h+1,2,3,sun);r(x+5,y-h+1,1,3,coral);r(x,y-1,8,1,'#f9995b')
 }
 for(const x of [215,247,266]){
 r(x,20,6,18,ink);r(x,20,2,18,'#a7493b')
 for(let j=0;j<3;j++){
 const y=29-j*6,w=7-j
 path('M'+(x+3-w)+' '+(y-2)+'q'+w+' 4 '+w+' -6q0 8 '+w+' 6l-2 4h-'+(2*w-4)+'Z',ink)
 r(x+4-w,y+1,w*2-2,1,sun);r(x+2,y+2,2,3,coral)
 }
 line(x+3,9,x+3,15,sun)
 }
 r(235,5,2,25,ink);line(201,27,236,5,ink);line(236,5,277,32,ink)
 star(236,5,3,sun);light(236,5,13,coral)
 },350,160)
 function lamp(x,y,s=1){
 g.save();g.translate(floor(x),floor(y));g.scale(s,s)
 r(-1,-20,2,42,ink);r(-4,-11,9,23,ink);oval(0,0,7,9,'#d03038');oval(0,-1,5,8,coral);oval(0,-2,3,6,sun)
 for(let i=-6;i<=6;i+=3)r(-6,i,13,1,'#a7293c88')
 r(-1,14,3,9,coral);light(0,0,32,'#ff6633',.56);g.restore()
 }
 function letters(s,x,y,size,c){
 g.fillStyle=c;g.font='bold '+size+'px serif';g.fillText(s,x,y)
 }
 function wire(x,y,u,v,k,c){
 path('M'+x+' '+y+'Q'+(x+u)/2+' '+((y+v)/2+k)+' '+u+' '+v,c,1)
 }
 function timber(x,y,w,h){
 r(x,y,w,h,ink);r(x+1,y,w*.28,h,'#67333f');r(x+w-2,y,1,h,'#b05740')
 n(h/3,()=>r(x+rand()*w,y+rand()*h,1,rand()*6,'#0d102c77'))
 }
 function pole(x,h){
 timber(x,h,7,293-h);r(x-17,h+6,42,4,ink);r(x-13,h+19,31,2,ink)
 for(let i=-2;i<3;i++){r(x+i*8,h,3,8,ink);r(x+i*8-1,h+2,5,1,slate)}
 line(x-12,h+9,x,h+27,ink,2);line(x+19,h+9,x+5,h+27,ink,2)
 }
 const dock=layer(()=>{
 for(let i=0;i<4;i++)wire(76,86+i*9,577,131+i*6,105-i*12,plum)
 pole(576,129)
 for(let i=0;i<3;i++)wire(576,132+i*8,655,103+i*8,15,ink)
 for(let x=0;x<640;x+=66){
 line(x,300,x+57,342,ink,5);line(x+6,341,x+63,301,ink,4)
 timber(x,293,12,57);r(x-1,325,14,3,plum)
 r(x-7,344,23,16,'#16173999')
 }
 r(0,287,W,23,ink);r(0,287,W,4,'#b05450')
 n(80,i=>{r(i*8,291,6,6,plum);r(i*8,290,7,1,coral);r(i*8,297,6,1,slate)})
 for(const y of [281,285,300,307])r(0,y,W,2,ink)
 r(0,280,W,1,'#ffc898')
 })
 const house=layer(()=>{
 r(0,164,209,124,ink)
 r(0,185,204,97,gradient(185,97,'#401d33','#be4839','#63243b'))
 for(let i=0;i<28;i++)r(i*8,182,1,103,'#341d38')
 for(let x=4;x<195;x+=49){
 r(x,204,45,58,ink);r(x+3,207,39,50,gradient(207,50,coral,sun,'#e75539'))
 n(5,i=>r(x+3,209+i*10,39,1,'#883137'))
 n(4,i=>r(x+2+i*10,207,2,51,plum))
 n(15,()=>{const a=x+3+rand()*36,h=rand()*10;r(a,255-h,3,h,plum)})
 r(x-1,258,48,3,'#b66346')
 }
 for(let i=0;i<6;i++)r(0,262+4*i,203,2,'#29172d')
 for(const x of [0,48,99,148,200])timber(x,175,7,113)
 // Tile courses, exposed rafters and a rain gutter.
 path('M0 112H159L242 169L221 181H0Z',ink)
 for(let i=0;i<11;i++){
 let w=152+i*7
 r(0,111+i*5,w,5,i%2?'#293058':'#25284d')
 n(w/9,j=>{const x=j*9+rand()*2;r(x,111+i*5,8,1,'#545482');line(x,112+i*5,x+4,116+i*5,ink);dot(x+1,112+i*5,'#9190af')})
 r(w,111+i*5,6,5,'#993b39')
 }
 r(0,165,241,5,ink);r(0,165,240,1,'#f58f50');r(0,171,232,2,'#953632')
 n(20,i=>{r(i*12,174,6,7,plum);r(i*12,174,6,2,coral)})
 line(205,205,232,177,ink,5);line(208,205,234,178,'#ae5147')
 r(66,139,86,29,ink);r(68,141,82,24,sun);r(70,143,78,20,plum)
 letters('鲸 落 驿',81,158,14,white)
 for(const x of [18,67,120,177,221])lamp(x,193)
 for(let i=0;i<5;i++){r(94+i*10,199,9,18,'#292856');r(96+i*10,203,5,1,'#f3b083')}
 // Ticket hatch, stools, a lit drinks machine, ceramic pots.
 r(7,248,93,6,ink);r(7,247,93,2,sun)
 for(let i=0;i<3;i++){const x=13+i*27;r(x,265,20,5,ink);r(x,265,20,1,coral);r(x+2,269,3,18,ink);r(x+15,269,3,18,ink)}
 r(155,231,32,56,ink);r(157,233,27,52,'#a52d39');r(159,235,23,25,ice)
 n(15,i=>{const x=160+i%5*4,y=237+floor(i/5)*8;r(x,y,3,6,[coral,plum,'#028195'][i%3]);dot(x,y,white)})
 r(161,274,18,5,ink);r(174,263,7,4,plum);light(170,248,26,ice,.21)
 timber(83,44,7,67);r(66,50,42,4,ink);r(70,63,31,2,ink);wire(83,49,-10,14,32,ink);wire(83,60,-10,26,32,ink)
 r(71,77,22,24,slate);r(74,78,13,21,ink)
 for(let i=0;i<5;i++)r(75,81+i*3,10,1,plum)
 // Platform clock with minute notches.
 timber(253,201,6,86);r(233,199,34,4,ink);line(255,215,268,203,ink,2)
 oval(256,191,15,15,ink);oval(256,191,12,12,sun);oval(256,191,10,10,white)
 n(12,i=>dot(256+cos(i*pi/6)*9,191+sin(i*pi/6)*9,plum))
 line(256,191,252,186,ink,2);line(256,191,263,185,ink)
 light(256,191,29,coral,.26)
 for(let i=0;i<3;i++){r(227,263+i*4,59,3,'#68333a');r(227,263+i*4,59,1,coral)}
 r(231,274,4,13,ink);r(277,274,4,13,ink)
 for(const x of [111,134,193,212]){
 oval(x,279,6,8,'#773449');r(x-7,272,14,3,coral)
 for(let i=0;i<18;i++){
 let u=x+rand()*20-10,v=254+rand()*18
 line(x,273,u,v,'#134054');r(u,v,4,2,'#419782');dot(u,v,ice)
 }
 }
 r(0,287,640,2,'#ffc76d')
 n(310,()=>r(rand()*640,287+rand()*9,rand()*6,1,'#21133099'))
 // Signal.
 timber(510,207,6,81);r(504,198,18,36,ink);r(506,200,13,31,plum)
 oval(512,207,5,5,coral);oval(512,222,5,5,ink)
 light(512,207,21,coral)
 })
 const trees=layer(()=>{
 function leaves(x,y,k,front){
 n(k,()=>{
 const a=rand()*pi*2,l=rand()**.5
 const X=x+cos(a)*l*43,Y=y+sin(a)*l*29
 const c=front?[ink,'#192444','#214065','#335580','#795481']:[ink,'#382247','#852c55','#cf4661','#ff996f']
 const j=Math.max(0,Math.min(4,floor(1.3+(y-Y)*.089+rand()*1.65)))
 r(X,Y,3+rand()*6,2+rand()*4,c[j]);r(X+2,Y-2,2,2,c[j])
 })
 }
 path('M0 0H19Q13 53 70 74L39 67Q82 96 132 71Q104 106 44 89L0 56Z',ink)
 for(const [x,y] of [[0,96],[38,68],[85,44],[126,16],[178,3],[23,8]])leaves(x,y,332,false)
 for(let i=0;i<4;i++){line(641,332,591+i*15,247-i*26,ink,6);leaves(638,262+i*24,230,true)}
 for(let x=-18;x<700;x+=30){
 const y=340+47*sin(x*.007-.2)
 leaves(x,y,250,true)
 n(24,()=>{
 let a=x+rand()*42,b=y-rand()*27
 r(a,b,2,5,rand()<.45?'#da5377':'#7162a7');r(a-1,b,4,2,'#f48388');dot(a,b-1,sun)
 })
 }
 })
 const car=layer(()=>{
 for(let i=0;i<2;i++){
 const x=4+i*192
 r(x,13,190,60,ink);r(x+4,10,181,5,slate);r(x+6,8,171,2,'#b68b97')
 r(x+11,2,62,6,ink);r(x+120,5,53,3,plum)
 r(x+1,19,187,44,'#b13740');r(x+2,24,186,27,'#ffc487')
 for(let j=0;j<8;j++){
 const u=x+j*23+4
 if(j===1||j===6)r(u-2,21,22,43,plum)
 r(u,25,18,22,ink);r(u+2,27,14,18,gradient(27,18,sun,coral))
 r(u+2,31,14,1,'#752338')
 if(rand()<.7){oval(u+9,39,3,4,plum);oval(u+9,44,5,2,plum)}
 }
 for(let j=0;j<4;j++)oval(x+21+j*48,71,7,7,ink)
 r(x,57,190,2,white);r(x,64,189,2,'#7e2d40')
 }
 oval(6,54,4,4,white);light(6,54,33,sun)
 },395,80)
 let x=311,target=x,time=0,phase='collect',clock=0,got=0
 const wishes=[346,428,483]
 function walk(u){target=Math.max(95,Math.min(573,u*W))}
 function action(){
 if(phase==='collect')target=wishes.find(a=>a!==null)??510
 else if(phase==='signal'){if(abs(x-510)<19){phase='arrive';clock=0}else target=510}
 else if(phase==='board'){if(abs(x-412)<17){phase='depart';clock=0}else target=412}
 else if(phase==='end'){phase='collect';got=clock=0;x=target=311;wishes.splice(0,3,346,428,483)}
 }
 function draw(dt){
 dt=Math.min(.1,dt);time+=dt;clock+=dt
 const t=time,move=abs(target-x)>1
 x+=Math.sign(target-x)*Math.min(abs(target-x),dt*87)
 g=canvas.getContext('2d');g.imageSmoothingEnabled=false
 g.drawImage(sky,0,0)
 const X=floor(163+23*sin(t*.12)),Y=floor(18+6*sin(t*.63))
 for(let i=0;i<350;i++){
 const dy=floor(7*sin(t*1.4+i*.023)*Math.max(0,1-i/211))
 g.drawImage(whale,i,0,1,160,X+i,Y+dy,1,160)
 }
 n(44,i=>{
 const u=X+64-i*3,v=Y+64+14*sin(t*1.4-i*.073)+7*sin(i*71+t)
 if(i%8===0)star(u,v,1,ice);else dot(u,v,ice)
 })
 n(25,i=>{
 const u=400+sin(i*83)*123,v=224+(t*17+i*49)%126
 r(u,v,3+4*sin(t+i),1,'#69dcff88')
 })
 g.drawImage(dock,0,0)
 if(['arrive','board','depart'].includes(phase)){
 const a=phase==='arrive'?380+280*Math.max(0,1-clock/3)**2:phase==='depart'?380-clock*clock*68:380
 g.drawImage(car,floor(a),203)
 if(phase==='arrive'&&clock>3){phase='board';target=412}
 if(phase==='depart'&&a< -399)phase='end'
 }
 g.drawImage(house,0,0)
 if(phase!=='collect'&&phase!=='signal'){oval(512,207,5,5,ink);oval(512,222,5,5,ice);light(512,222,25,ice)}
 for(let i=0;i<3;i++)if(wishes[i]!==null){
 const a=wishes[i],b=261+sin(t*2+i)*4
 light(a,b,20,sun,.55);star(a,b,5,white);star(a+5,b-7,1,sun)
 if(abs(x-a)<8){wishes[i]=null;got++;if(got===3)phase='signal'}
 }
 if(!['depart','end'].includes(phase)){
 g.save();g.translate(floor(x),286)
 const step=move?floor(3*sin(t*17)):0
 for(const side of [-1,1]){r(side*3-2+side*step,-10,4,10,ink);r(side*3+side*step,-2,3,2,plum)}
 oval(0,-16,7,10,ink);r(-5,-19,10,11,'#ce4142');r(-4,-19,3,11,coral)
 oval(0,-27,8,8,ink);r(1,-29,7,7,'#ffc495');r(6,-27,1,2,ink)
 r(-7,-23,13,3,sun);line(-5,-22,-16,-18+sin(t*4)*3,coral,3)
 r(7,-40,1,27,ink);r(5,-17,4,3,sun)
 path('M-18 -32Q0 -56 22 -34L10 -35L4 -32L-6 -34Z','#d83244')
 line(-18,-32,1,-44,coral);line(1,-44,22,-34,sun);line(1,-44,4,-33,sun)
 g.restore()
 }
 g.drawImage(trees,0,0)
 n(62,i=>{let u=(i*81+t*(10+i%19))%652,v=(i*97+t*13+8*sin(i+t))%363;r(u,v,1+i%3,1,'#ff9d98');if(i%5===0)dot(u+1,v-1,white)})
 }
 return {draw,walk,action,get state(){return {phase,got,x,target}}}
}

// Audio is opt-in. Schedule against the game state, no external samples.
export function sound(ctx){
 const master=ctx.createGain();master.gain.value=.32;master.connect(ctx.destination)
 function tone(hz,dur,v,delay=0,bend=1){
 const start=ctx.currentTime+delay,o=ctx.createOscillator(),a=ctx.createGain()
 o.frequency.setValueAtTime(hz,start);o.frequency.exponentialRampToValueAtTime(hz*bend,start+dur)
 a.gain.setValueAtTime(.0001,start);a.gain.exponentialRampToValueAtTime(v,start+.045);a.gain.exponentialRampToValueAtTime(.0001,start+dur)
 o.connect(a);a.connect(master);o.start(start);o.stop(start+dur+.01)
 }
 let last='',count=0,next=0,bar=0
 return ({phase,got})=>{
 if(ctx.currentTime>=next){
 const chord=[[146.83,220,277.18,369.99],[110,164.81,246.94,329.63],[123.47,185,220,293.66],[98,146.83,220,277.18]][bar++%4]
 chord.forEach((f,i)=>tone(f,4,.16,i*.29))
 next=ctx.currentTime+2.4
 }
 if(got>count){const f=[659,880,1175][got-1];tone(f,2,.5);tone(f*2.01,.8,.15);tone(f*1.5,1.4,.16,.19)}
 if(phase!==last){
 if(phase==='arrive'||phase==='depart'){
 for(const f of [220,277,330])tone(f,2.8,.24,.15,.89)
 for(let i=0;i<16;i++)tone(88,.17,.32,phase==='arrive'?i**1.3*.08:Math.sqrt(i)*.78,.45)
 }
 if(phase==='board'){tone(987,1.4,.4);tone(740,1.7,.34,.24)}
 }
 last=phase;count=got
 }
}
