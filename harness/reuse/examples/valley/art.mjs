import {ground} from '../../community/hub-ground/behavior.mjs'
import {sparkBurst} from '../../community/hub-spark-burst/behavior.mjs'
import {cameraKick} from '../../community/hub-camera-kick/behavior.mjs'
import {smootherstep} from '../../community/hub-smootherstep/behavior.mjs'
import {easeAt} from '../../community/hub-ease-at/behavior.mjs'
import {truckLoads} from '../../community/hub-truck-loads/behavior.mjs'

const tau=Math.PI*2,ink='#19343b',cream='#fff1cc',gold='#ffbf54',red='#ec5e38',blue='#429dd4'
const noise=i=>(Math.sin(i*45.17)*7393.4%1+1)%1
export function illustrator(canvas){
 const c=canvas.getContext('2d')
 c.scale(2,2)
 c.lineJoin='round';c.lineCap='round'
 function box(x,y,w,h,color,r=0){
   c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,r);c.fill()
 }
 function oval(x,y,r,color,h=r){
   c.fillStyle=color;c.beginPath();c.ellipse(x,y,r,h,0,0,tau);c.fill()
 }
 function path(points,color,w){
   c.beginPath()
   for(const [x,y] of points)c.lineTo(x,y)
   if(w){c.strokeStyle=color;c.lineWidth=w;c.stroke()}
   else{c.fillStyle=color;c.closePath();c.fill()}
 }
 function label(x,y,text,size=22,color=cream){
   c.font='bold '+size+'px system-ui';c.textAlign='center';c.fillStyle=color;c.fillText(text,x,y)
 }
 function gradient(y,h,a,b){
   const g=c.createLinearGradient(0,y,0,y+h);g.addColorStop(0,a);g.addColorStop(1,b);return g
 }
 function local(x,y,angle,draw){
   c.save();c.translate(x,y);c.rotate(angle);draw();c.restore()
 }
 function pine(x,y,h,color){
   box(x-h*.035,y-h*.6,h*.07,h*.6,color)
   for(let j=0;j<3;j++){
     const r=h*(.23-j*.045),a=y-h*(.12+j*.22)
     path([[x-r,a],[x,a-h*.45],[x+r,a]],color)
   }
 }
 function stars(t){
   for(let i=0;i<115;i++)oval(noise(i)*1120,noise(i+328)*440,.7+noise(i+9)*(1.1+.55*Math.sin(i+t*2)),cream)
 }
 function sky(t,night=false){
   box(-20,-20,1160,500,gradient(0,330,...(night?['#1b284e','#a56c82']:['#71c5cf','#ffe2a1'])))
   if(night)stars(t)
   const sun=night?865:740
   oval(sun,102,86,'#fff6cf30');oval(sun,102,night?38:65,'#ffedab')
   if(night)oval(sun-14,90,35,'#3c3c64')
   for(let i=0;i<8;i++){
     const x=(i*367+t*6)%1380-155,y=38+noise(i+5)*130
     box(x-80,y,190,8,'#fff4d566',7);box(x-23,y-8,78,9,'#fff4d566',7)
   }
   for(let j=0;j<3;j++){
     const color=(night?['#64557b','#47436a','#263754']:['#87aeb1','#5c9296','#34747a'])[j]
     for(let i=0;i<9;i++){
       const x=i*174-j*79,y=40+noise(i+8*j)*126+j*97
       path([[x-270,y+260],[x-50,y+56],[x,y],[x+46,y+52],[x+260,y+260]],color)
       if(!j)path([[x-52,y+58],[x,y],[x+48,y+54],[x+15,y+37],[x+4,y+48],[x-16,y+30]],night?'#967994':'#f9ecd0')
     }
   }
   for(let i=0;i<80;i++)pine(i*15,335,24+noise(i)*72,night?'#243650':'#286169')
   box(-20,330,1160,170,gradient(330,130,night?'#42537a':'#63b4ae',night?'#152b47':'#186271'))
   for(let i=0;i<126;i++)box((noise(i)*1300+t*12)%1250-90,332+noise(i+11)*125,8+noise(i+2)*60,2,'#fff1cd55',2)
   if(!night)for(let i=0;i<6;i++){
     const x=305+32*i+14*Math.sin(t),y=65+Math.sin(i)*19
     path([[x-10,y-4],[x,y+Math.sin(t*3+i)*4],[x+11,y-5]],ink,2)
   }
 }
 function truck(x,y,angle,spacing){
   local(x,y,angle,()=>{
     box(-spacing-24,-35,spacing+46,23,ink,5)
     box(-spacing-23,-68,spacing-4,43,red,5)
     for(let i=0;i<3;i++)box(-spacing-16,-60+i*11,spacing-18,4,'#af412d',2)
     path([[-24,-25],[-24,-81],[5,-81],[20,-52],[26,-49],[26,-25]],gold)
     path([[-15,-72],[1,-72],[13,-51],[-15,-51]],ink)
     box(16,-39,11,10,cream,3)
     for(const dx of [0,-spacing]){
       oval(dx,-13,15,ink);oval(dx,-13,8,cream);oval(dx,-13,4,'#627984')
     }
   })
 }
 function bridge(l,plan,r,u,t,fx,full){
   sky(t)
   for(const x of [-60,902]){
     path([[x,292],[x+278,292],[x+255,374],[x+229,396],[x+213,471],[x,471]],'#364854')
     for(let i=0;i<6;i++)box(x+i*45,318,20,60+noise(i)*95,'#465e62',7)
     box(x,285,278,27,'#957361',4)
     for(let i=0;i<6;i++)pine(x+22+i*33,289,77+noise(i+4)*134,ink)
   }
   const {site}=l,k=700/(site.bays*4)
   const X=i=>210+k*site.nodes[i].x
   const dt=easeAt(fx,0,.62),broken=r&&!r.pass&&u===1
   const xf=r?.position??-1.8
   // Visual aftermath only. The solver stops at the first failed member.
   const drop=broken&&full?145*dt*dt:0
   const Y=i=>288-k*site.nodes[i].y+drop*Math.sin(Math.PI*site.nodes[i].x/(site.bays*4))
   const steel=plan.flatMap(i=>l.groups[i])
   const loads=full?truckLoads(site.nodes,site.bays,site.truck,xf):[]
   for(const x of [0,910]){
     box(x,289,210,11,ink)
     for(let j=0;j<200;j+=32)box(x+j,291,18,3,'#efc88b')
   }
   truck(210+k*xf,287+drop,broken?dt*.45:0,k*site.truck.spacing)
   if(r?.braked)box(210+k*xf-k*site.truck.spacing-26,238,8,14,'#ff2a23',3)
   for(const [i,s] of site.slots.entries()){
     const a=[X(s.a),Y(s.a)],b=[X(s.b),Y(s.b)]
     const mid=[(a[0]+b[0])/2,(a[1]+b[1])/2]
     const fail=broken&&r.broken.includes(i)
     const pts=fail?[a,[mid[0]+30*dt,mid[1]+23*dt],b]:[a,b]
     const w=s.kind==='diag'?7:12
     path(pts,ink,w+5);path(pts,fail?red:steel.includes(i)?'#83e7ef':s.kind==='diag'?'#935344':'#d2864f',w)
     if(r?.warning&&r.broken.includes(i)){
       path(pts,Math.sin(t*18)>0?'#ff3724':'#ffe176',w+3)
       oval(mid[0],mid[1],23,red);label(mid[0],mid[1]+10,'!',29)
     }
     if(fail)burst(...mid,fx)
   }
   for(const [i,node] of site.nodes.entries()){
     oval(X(i),Y(i),10,ink);oval(X(i),Y(i),4,cream)
     if(!broken&&node.deck&&loads[i]>4){
       const x=X(i),y=316+(loads[i]-4)*1.3
       path([[x,306],[x,y]],gold,6);path([[x-9,y-3],[x,y+10],[x+9,y-3]],gold)
     }
   }
   if(drop>45){
     const age=fx-.33
     box(218,407,684,55,'#286977cd')
     for(let j=0;j<50;j++){
       const x=212+k*xf+age*(noise(j)-.5)*550
       const y=410-age*(110+noise(77+j)*510)+age*age*580
       if(y<440)oval(x,y,3+noise(j)*6,'#bbf1e6',9)
     }
   }
   if(r?.warning){
     box(384,30,352,60,'#7f3027',22)
     label(560,70,r.braked?'已停车 · 点红梁加固':'点红梁抢修  '+Math.max(0,(r.x-xf)/1.12).toFixed(1)+' s',30)
   }
 }
 function burst(x,y,age){
   if(age<0||age>1.2)return
   for(const p of sparkBurst(27,33,10,age)){
     const a=x+p.x*16,b=y-p.y*13
     path([[a,b],[a+p.vx*1.2,b-p.vy]],p.life>.55?'#fff49f':gold,4*p.life)
   }
 }
 function market(l,plan,r,u,t,fx){
   sky(t,true)
   const peak=u>.55,lines=r?.states[+peak]
   l.options.forEach((name,i)=>{
     const x=560+190*(i-(l.options.length-1)/2),h=157+36*(i%2),y=340-h
     const on=+plan.includes(i),color=on?gold:blue,lit=lines?.[on].lit??true
     box(x-92,y,184,h,'#683e50')
     box(x-85,y+9,170,h-10,'#a55a4d')
     path([[x-100,y+9],[x-64,y-42],[x+64,y-42],[x+100,y+9]],ink)
     for(let k=-3;k<=3;k++)path([[x+k*18,y-38],[x+k*27,y+5]],'#417076',6)
     box(x-100,y+4,200,10,color,3)
     for(let j=-1;j<=1;j++){
       const a=x+51*j
       box(a-22,253,44,82,ink,3)
       box(a-18,259,36,60,lit?'#ffcf74':'#344056')
       box(a-1,259,3,60,ink);box(a-18,280,36,4,ink)
       if(lit){
         c.fillStyle='#ffd77d44';c.fillRect(a-15,344,28,60+Math.sin(t*3+i)*16)
         oval(a,284,56,'#ffbc4d1a',66)
       }
     }
     box(x-47,y+20,94,42,ink,6);label(x,y+50,name,24)
     for(const a of [x-68,x+68]){
       path([[a,y+10],[a,y+35]],ink,3)
       oval(a,y+40,15,lit?red:'#702f40',21);box(a-9,y+57,18,4,gold)
     }
     if(peak&&!lit)burst(x,y+10,fx)
   })
   box(0,336,1120,12,ink)
 }
 function flight(l,plan,r,u,t,fx,full){
   sky(t)
   const X=x=>62+x*.142,Y=h=>426-h*.40
   const pts=[]
   for(let i=-500;i<=7700;i+=35)pts.push([X(i),Y(ground(l.terrain,i))])
   path([[-20,470],...pts,[1150,470]],'#21565a');path(pts,'#e7ca77',6)
   for(let i=0;i<pts.length;i+=2)pine(...pts[i],14+noise(i)*32,ink)
   const x=X(7000)
   box(x,308,6,94,cream);path([[x,308],[x+45,322],[x,337]],red)
   ;[920,1810,2650].forEach((v,i)=>{
     const a=X(v)
     for(let j=0;j<8;j++){
       const y=370-((t*58+j*31)%242)
       path([[a-15,y],[a,y-10],[a+15,y]],plan.includes(i)?gold:'#fff9d6aa',5)
     }
     box(a-46,62,92,58,ink,12);label(a,87,l.options[i],20);label(a,110,'↑ '+(full?l.winds[i]:6)+' m/s',17,gold)
   })
   const fs=r?.frames.slice(0,1+Math.floor(u*(r.frames.length-1)))??[{x:0,h:370,angle:0}]
   path(fs.map(p=>[X(p.x),Y(p.h)]),cream,3)
   const s=fs.at(-1)
   local(X(s.x),Y(s.h),s.bank?Math.sin(s.angle)*.58:-.08,()=>{
     path([[-46,-26],[45,0],[-39,18],[-22,0]],cream)
     path([[-46,-26],[45,0],[-22,0]],red)
     path([[-22,0],[-6,17],[45,0]],'#e58b45')
   })
 }
 function cafe(l,plan,r,u,t){
   box(0,0,1120,460,gradient(0,380,'#713e39','#d69860'))
   for(let i=0;i<17;i++)box(10+i*69,0,6,420,'#562c303d')
   box(103,44,914,214,ink,26)
   box(117,56,886,184,gradient(60,180,'#19395a','#cb8860'),16)
   for(let i=0;i<18;i++){
     const x=128+i*49,h=noise(i)*65+43
     box(x,235-h,45,h,ink)
     for(let k=0;k<3;k++)box(x+6+k*12,247-h,6,10,noise(k+i)>.5?gold:'#8ab9ac')
   }
   const jobs=r?r.frames[Math.floor(u*(r.frames.length-1))].jobs:l.jobs
   for(let i=0;i<13;i++){
     const x=20+i*89
     box(x,0,84,47,i%2?cream:red,11)
   }
   box(0,340,1120,120,'#c67748');box(0,344,1120,15,'#e8a455')
   jobs.forEach((j,i)=>{
     const x=560+300*(i-(jobs.length-1)/2),y=250+Math.sin(t*3+i)*4
     const color=['#e99046','#f7e9ca','#a2b0b3'][i],lost=j.state==='left',done=j.state==='done'
     local(x,lost?y+72:y,0,()=>{
       for(const k of [-1,1]){
         path([[k*83,-37],[k*77,-105],[k*19,-65]],color)
         path([[k*70,-51],[k*68,-87],[k*36,-60]],'#eb9784')
       }
       oval(0,51,83,color,63);oval(0,-9,94,color,73)
       oval(0,17,47,cream,31)
       for(const k of [-1,1]){
         oval(k*36,-13,7,ink,done?2:11);oval(k*60,6,13,'#e78879',7)
         for(let z=0;z<2;z++)path([[k*70,13+z*6],[k*106,7+z*17]],ink,2)
       }
       oval(0,5,7,ink,5);path([[-12,18],[0,lost?12:24],[12,18]],ink,3)
       box(-66,47,132,31,j.state==='running'?red:'#316c65',10)
       label(0,70,lost?'离开':done?'送达':j.id+' · '+j.progress+'/'+j.work,20)
     })
     if(!lost&&!done)for(let k=0;k<j.patience&&k<9;k++)oval(x+(k-(Math.min(j.patience,9)-1)/2)*20,104,7,gold)
     box(x-48,341,96,73,cream,19);oval(x,343,48,cream,14)
     oval(x,344,40,done?'#985939':'#c6a783',10)
     if(done||j.state==='running')for(let k=0;k<3;k++)oval(x-22+k*22,335-(t*40+k*9)%42,6,'#fffae799',13)
   })
 }
 function traffic(l,plan,r,u,t){
   box(0,0,1120,460,'#91b887')
   local(560,230,Math.PI/4,()=>{
     for(let i=-6;i<=6;i++)for(let j=-6;j<=6;j++){
       if(!i||!j)continue
       const x=i*98-37,y=j*98-37
       if(noise(i+j*7)<.34){
         for(let k=0;k<3;k++){
           const a=x+20+noise(k+j)*56,b=y+noise(k+i)*54
           oval(a,b,29,'#387267');oval(a-8,b-6,21,'#5d9f6d')
         }
       }else{
         box(x+11,y,74,74,'#34493a55',9);box(x,y,74,74,cream,6)
         box(x-4,y-4,74,74,['#c86542','#49787c','#b66d50'][Math.abs(i+j)%3],6)
         box(x+2,y+3,61,25,'#ffffff44',6);box(x+14,y+8,20,17,cream,3)
       }
     }
     for(const [w,color] of [[105,cream],[85,'#475260']]){
       box(-w/2,-680,w,1360,color);box(-680,-w/2,1360,w,color)
     }
     for(let i=-26;i<=26;i++)if(Math.abs(i)>2){
       box(i*25,-33,14,3,cream);box(-33,i*25,3,14,cream)
     }
     for(let i=-3;i<=3;i++)for(const k of [-1,1]){
       box(i*10-3,k*53-6,6,12,cream);box(k*53-6,i*10-3,12,6,cream)
     }
     const frame=r?.frames[Math.floor(u*(r.frames.length-1))]
     l.counts.forEach((count,k)=>{
       const cars=frame?.lanes[k]??Array.from({length:count},(_,i)=>({u:-1-i*3}))
       const x=k?68:-68,y=k?68:-68
       box(x-22,y-22,44,44,ink,10);oval(x,y,14,(frame?frame.green[k]:!k)?'#6df19b':red)
       cars.forEach(({u,braking},i)=>{
         local(k?0:-62+u*11,k?62-u*11:0,k?-Math.PI/2:0,()=>{
           box(-10,-7,20,14,[gold,'#87d9cf',red,cream][i%4],4)
           box(1,-6,5,12,ink,2);box(-8,-5,3,10,ink,2)
           if(braking)box(-12,-6,3,12,'#ff392b')
         })
       })
     })
   })
   for(const k of [0,1]){
     const x=k?936:184
     box(x-83,194,166,72,ink,16)
     label(x,222,k?'南北':'东西',22)
     label(x,251,(k?100-parseInt(l.options[plan[0]]):parseInt(l.options[plan[0]]))+'% 绿灯',21,gold)
   }
 }
 function orbit(l,plan,r,u,t){
   box(0,0,1120,460,gradient(0,460,'#101934','#343361'));stars(t)
   const scale=190/l.R,rx=l.r*scale
   local(560,230,0,()=>{
     for(const radius of [rx,190]){
       c.beginPath();c.arc(0,0,radius,0,tau);c.strokeStyle='#a8d1f77a';c.lineWidth=2;c.stroke()
     }
     c.beginPath();c.arc(0,0,190,Math.PI-l.tol,Math.PI+l.tol);c.strokeStyle=gold;c.lineWidth=8;c.stroke()
     oval(0,0,57,'#4aafff33');oval(0,0,49,gradient(-50,100,'#8befdb','#2a60ae'))
     path([[-45,-15],[-30,-37],[0,-36],[11,-18],[4,-4],[-18,2]],'#78be87')
     path([[-17,4],[9,1],[20,15],[-5,39]],'#78be87')
     const at=E=>[l.a*scale*(Math.cos(E)-l.e),l.a*scale*Math.sqrt(1-l.e*l.e)*Math.sin(E)]
     c.setLineDash([6,9]);path(Array.from({length:81},(_,i)=>at(Math.PI*i/80)),cream,3);c.setLineDash([])
     box(-478,-33,210,66,'#182344',15)
     label(-373,9,'交会区  →',25,gold)
     box(265,-33,210,66,'#182344',15)
     label(370,9,'等待 '+l.options[plan[0]],25)
     const {angle,E}=r?.frames[Math.floor(u*120)]??{angle:l.start+l.omega*600*plan[0],E:0}
     local(190*Math.cos(angle),190*Math.sin(angle),angle,()=>{
       box(-31,-10,62,20,blue,3);box(-10,-18,20,36,cream,4);oval(0,0,6,gold)
     })
     local(...at(E),E+Math.PI/2,()=>{
       path([[-29,-6],[-48-Math.sin(t*23)*6,0],[-29,6]],gold)
       path([[-26,-17],[25,0],[-26,17],[-18,0]],red);oval(0,0,25,cream,10);oval(8,-1,6,blue)
     })
   })
 }
 function printing(l,plan,r,u,t){
   sky(t,true)
   for(const x of [95,1025]){
     local(x,0,Math.sin(t*1.6)*.055,()=>{
       box(-3,-10,6,120,ink)
       box(-22,85,44,196,gold,6)
       oval(0,165,68,red,80)
       for(const k of [-1,1])oval(26*k,165,16,'#ffac503d',71)
       box(-35,81,70,12,ink,5);box(-35,236,70,12,ink,5)
       label(0,181,'印',41,cream)
     })
   }
   box(0,347,1120,113,'#783a32')
   for(let i=0;i<4;i++)box(0,352+i*29,1120,7,'#572c31')
   box(262,42,596,372,ink,15);box(272,33,576,366,'#edd09b',12)
   box(282,43,556,346,'#fff1cd',8)
   label(560,114,l.order.word,46,ink)
   const q=smootherstep(u,0,.64)
   for(const i of [0,1]){
     const x=560+(i?1:-1)*118*(1-q)
     if(q<1){
       box(x-75,162,150,175,ink,14);box(x-75,155,150,169,'#bf502f',14)
       label(x,272,l.options[plan[i]],98)
     }
   }
   if(q===1){
     box(462,139,196,203,r.pass?'#235b52':'#b5432e',14)
     label(560,287,r.glyph,126)
     if(r.pass)burst(560,267,(u-.64)*2)
   }
 }
 return (id,l,plan,r,u,t,age,full)=>{
   const kick=full&&id===0&&age>=0&&age<.3&&!r.pass?cameraKick(Math.floor(t*60),.016,17*(1-age/.3)):{x:0,y:0}
   c.save();c.translate(kick.x,kick.y)
   const fx=id===1?(u-.55)*3:age
   ;[bridge,market,flight,cafe,traffic,orbit,printing][id](l,plan,r,u,t,fx,full)
   c.restore()
 }
}
