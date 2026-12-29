import {inks} from './touch.js'
export function album(tr){
 const $=id=>document.getElementById(id),button=$('letter'),view=$('print'),panel=$('arrival')
 const history=[]
 let points,colors,last,distance,edition,theme=-1,selected,celebrating=false,mode='ready'
 $('save').textContent=tr('保存图片','Save image','Lưu ảnh')
 $('back').textContent=tr('返回','Back','Quay lại')
 $('older').ariaLabel=tr('上一张','Previous postcard','Bưu thiếp trước')
 $('newer').ariaLabel=tr('下一张','Next postcard','Bưu thiếp tiếp theo')
 $('glide').textContent=tr('继续飞','Keep flying','Bay tiếp')
 $('sent').textContent=tr('这一趟的颜色，都在明信片上。','Your postcard is ready!','Màu sắc của chuyến bay này đều nằm trên bưu thiếp.')
 $('glide').onclick=()=>{celebrating=false;toggle(mode);$('world').focus()}
 $('older').onclick=()=>render(selected-1)
 $('newer').onclick=()=>render(selected+1)
 function begin(nextLap=false){
  points=[];colors=new Set();last=null;distance=0
  edition=crypto.getRandomValues(new Uint32Array(1))[0]
  if(nextLap)theme=(theme+1)%3
  else{
   let previous=theme
   try{previous=Number(sessionStorage.getItem('brushwalk-theme')??theme)}catch{}
   theme=previous<0?edition%3:(previous+1)%3
  }
 }
 begin()
 function remember(value){
  try{sessionStorage.setItem('brushwalk-theme',String(value))}catch{}
 }
 function reset(){
  history.length=0;celebrating=false;begin();toggle('ready')
 }
 function trace(p,i,touch){
  if(touch>.1)colors.add(inks[i])
  if(last!==null&&Math.abs(p.z-last)<2)return
  if(last!==null)distance+=Math.abs(p.z-last)
  points.push([p.x,p.y,inks[i],touch>.1])
  last=p.z
  if(distance>=1797){
   history.push({points,colors,edition,theme})
   remember(theme)
   begin(true)
   celebrating=true
   $('landed').textContent=tr('第 '+history.length+' 圈结束了','Flight '+history.length+' complete!','Vòng '+history.length+' đã kết thúc!')
   toggle('playing')
  }
 }
 function toggle(next){
  mode=next
  const finish=mode==='playing'&&celebrating
  panel.hidden=!(mode==='paused'||mode==='playing'&&history.length)
  panel.classList.toggle('finish',finish)
  button.textContent=finish?tr('看明信片','See postcard','Xem bưu thiếp'):tr('我的明信片','My postcard','Bưu thiếp của tôi')
 }
 function paint(){
  selected=history.length?history.length-1:0
  celebrating=false;toggle(mode)
  render(selected)
 }
 function render(n){
  selected=n
  const current=n===history.length
  const card=current?{points,colors,edition,theme}:history[n]
  $('editions').hidden=!history.length
  $('older').disabled=n===0
  $('newer').disabled=current
  $('number').textContent=current?tr('这一圈','Current flight','Vòng này'):tr('第 '+(n+1)+' 圈','Flight '+(n+1),'Vòng '+(n+1))
  if(current)remember(card.theme)
  draw(card)
  $('save').download='Brushwalk-'+card.edition.toString(36)+'.png'
  $('save').href=view.toDataURL('image/png')
 }
 function draw({points,colors,edition,theme}){
  const ctx=view.getContext('2d'),{sin,cos,PI}=Math
  const path=points.length?points:[[0,4,inks[0],false]]
  const palette=colors.size?[...colors]:[...new Set(path.map(p=>p[2]))]
  let seed=path.reduce((v,p)=>Math.imul(v+Math.round(100*p[0]+10*p[1]),1664525)>>>0,edition)
  const r=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const pick=a=>a[Math.floor(r()*a.length)]
  function mark(x,y,w,h,a,c,alpha=1){
   ctx.globalAlpha=alpha;ctx.fillStyle=c;ctx.beginPath();ctx.ellipse(x,y,w,h,a,0,2*PI);ctx.fill()
  }
  ctx.globalAlpha=1;ctx.fillStyle='#fff4d8';ctx.fillRect(0,0,1440,980)
  ctx.save();ctx.beginPath();ctx.rect(38,38,1364,798);ctx.clip()
  const sky=ctx.createLinearGradient(0,0,0,600)
  const schemes=[
   ['#10285a','#277fab','#f9cc66','#152968','#79ced6','#f2edb5','#114ba1'],
   ['#176f98','#f7b554','#ffdf84','#fec56d','#cce6c4','#f9dd99','#db6730'],
   ['#10193f','#364896','#ffaf81','#5465a2','#68aecc','#ad89b3','#131d62']
  ]
  const [top,mid,light,...skyPaint]=schemes[theme]
  const sunX=240+r()*960,sunY=theme===1?305+r()*70:132+r()*80,phase=r()*6.28
  sky.addColorStop(0,top);sky.addColorStop(.63,mid);sky.addColorStop(1,light)
  ctx.fillStyle=sky;ctx.fillRect(0,0,1440,850)
  for(let j=0;j<12800;j++){
   const x=r()*1440,y=r()*615,a=Math.atan2(y-sunY,x-sunX)
   mark(x,y,5+20*r(),1+2*r(),a+1.57+.3*sin(x*.013+y*.02),pick(skyPaint),r()*.42)
  }
  for(let j=0;j<(theme===1?1:12);j++){
   const x=j===0?sunX:r()*1440,y=j===0?sunY:r()*380,R=j===0?(theme===1?102:48+r()*26):5+12*r()
   for(let k=0;k<280;k++){
    const a=r()*6.28,d=r()*R*1.9
    mark(x+d*cos(a),y+d*sin(a),R*.32,2+r()*3,a+PI/2,d<R?pick(['#fff4bc','#ffca42']):'#ffdf85',d<R?.8:.19)
   }
  }
  for(let j=0;j<3300;j++){
   const u=r(),[x,y,c,hit]=path[Math.floor(u*path.length)]
   const h=355-y*13+x*6+42*sin(12*u+phase)+26*sin(19*u)
   mark(36+1368*u,h+(r()+r()-1)*61,5+r()*16,1+r()*2,.38*cos(12*u+phase)+.31*cos(19*u),hit?c:pick(['#bee7dc','#75d9df',c]),hit?.78:.41)
  }
  for(let j=0;j<3;j++){
   for(let x=0;x<1450;x+=3){
    const y=476+j*58+45*sin(.009*x+j*2+phase)+18*sin(.019*x)
    ctx.globalAlpha=1;ctx.fillStyle=['#355881','#184751','#2a764e'][j];ctx.fillRect(x,y,4,500)
    for(let k=0;k<18;k++)mark(x,y+r()*99,4+14*r(),2,-.25+j*.34,pick(['#8db99a','#122c51','#ffde65']),.23)
   }
  }
  if(theme===2){
   ctx.globalAlpha=1;ctx.fillStyle='#12365d';ctx.fillRect(0,551,1440,300)
   for(let j=0;j<7400;j++){
    mark(r()*1440,551+290*r(),4+r()*29,1+r()*2,.06*sin(j),pick(['#2b7299','#518ba7','#101e46','#6a88a1']),.55)
   }
   for(let j=0;j<28;j++){
    const x=r()*1440,y=546-r()*24
    ctx.fillStyle='#112745';ctx.fillRect(x-40,y-19,80,575-y)
    mark(x,y,8,5,0,'#ffec94')
    for(let k=0;k<68;k++){
     const d=r()
     mark(x+(r()-.5)*(15+60*d),562+268*d,2+11*r(),1+r(),.06*sin(k),k%3?'#ffdf84':pick(palette),.8-d*.48)
    }
   }
   for(let i=0;i<3;i++){
    const x=180+490*i+r()*190,y=600+r()*154,w=49+r()*38
    mark(x,y,w,8,0,'#101e34');mark(x,y-5,w*.85,3,0,'#aa673a')
    mark(x-9,y-37,1.7,42,0,'#101a35')
    for(let j=0;j<50;j++)mark(x+r()*w*2-w,y+11+r()*23,8,1,0,'#132442',.56)
   }
  }else if(theme===1){
   for(let j=0;j<9200;j++){
    const x=r()*1440,y=574+r()*310+30*sin(x*.006+phase)
    mark(x,y,9+25*r(),1+r()*3,-1.18+.36*sin(.017*x+y*.025),pick(['#ffd54b','#c76521','#86552b','#f8bd36','#ffe781']),.89)
   }
   const base=sunX>720?260:1130
   for(let i=0;i<3;i++){
    const h=[465,332,211][i],x=base+i*76
    for(let j=0;j<1950;j++){
     const d=r(),u=(r()-.5)*h*.23*(1-d**3)+12*sin(10*d)
     mark(x+u,744-d*h,8+r()*22,2+r()*5,-1.49+.4*sin(u*.09+d*15),pick(['#0c3437','#133634','#365339','#1d4234','#557033']),.88)
    }
   }
   for(let j=0;j<220;j++)mark(1440*r(),730+r()*110,20+24*r(),2+r()*3,-1.3+r()*.46,pick(palette),.85)
  }else{
  for(let j=0;j<4300;j++){
   const x=r()*1440,y=612+r()*240+38*sin(x*.006)
   mark(x,y,7+19*r(),2+r()*2,-1.2+.33*sin(x*.02+y*.02),pick(['#a7b941','#fbc342','#205744','#eadc74']),.85)
  }
  for(let j=0;j<116;j++){
   const x=r()*1440,y=629+210*j/116+40*sin(x*.006),R=4+r()*5+22*(j/116)**3,c=pick(palette)
   for(let k=0;k<16;k++){
    const a=k*PI/8+r()*.13
    mark(x+R*cos(a),y+R*sin(a),R*(.55+r()*.35),R*.21,a,k%4?c:'#ffdf76')
   }
   mark(x,y,R*.61,R*.56,0,'#653426')
   mark(x-2,y-2,R*.41,R*.41,0,'#392c34')
  }
  }
  ctx.restore()
  ctx.fillStyle='#163655';ctx.font='bold 44px Georgia,serif'
  ctx.fillText(tr('翅膀上的颜色','Colours of my flight','Màu sắc trên đôi cánh'),58,923)
  for(let j=0;j<palette.length;j++)mark(1360-49*j,907,19,13,-.45,palette[j])
 }
 return {reset,trace,toggle,paint,seek:()=>{last=null}}
}
