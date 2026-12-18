// Scale-independent canvas widgets. State comes from the game when supplied.
const ink='#243d40',gold='#f7c763',pale='#fff2cf',mint='#6bb4a5',deep='#23595b',red='#d7583c';
export function widget(c,id,{value=.67,active=2,pressed=false,angle=0}={}){
  c.save();c.translate(256,256);
  const fill=(col,edge=ink,w=6)=>{c.fillStyle=col;c.fill();if(edge){c.strokeStyle=edge;c.lineWidth=w;c.stroke();}};
  function plate(x,y,w,h,r,col,edge=ink,sw=6){
    c.beginPath();c.roundRect(x,y,w,h,r);fill(col,edge,sw);
  }
  function jewel(x,y,s,col=gold){
    c.save();c.translate(x,y);c.scale(s,s);
    c.beginPath();c.moveTo(0,-45);c.lineTo(32,-7);c.lineTo(0,42);c.lineTo(-32,-7);c.closePath();fill(col,ink,4/s);
    c.beginPath();c.moveTo(-28,-7);c.lineTo(0,-39);c.lineTo(11,-7);c.fillStyle='#fff7dcad';c.fill();
    c.beginPath();c.moveTo(11,-7);c.lineTo(28,-7);c.lineTo(0,36);c.fillStyle='#53163655';c.fill();c.restore();
  }
  function crest(r){
    c.save();c.rotate(angle);
    for(let i=0;i<16;i++){c.rotate(Math.PI/8);plate(-3,r-14,6,i%2?9:22,2,gold,null);}
    c.restore();
  }
  if(id==='inventory'){
    plate(-195,-146,390,292,40,deep);
    plate(-195,-156,390,292,40,'#c88347');
    plate(-182,-143,364,266,32,pale,ink,3);
    for(let i=0;i<6;i++){
      const x=(i%3-1)*112,y=i<3?-66:46;
      plate(x-49,y-49,98,98,19,i===active?deep:'#dcc6a4',i===active?red:'#b19169',5);
      if(i<4)jewel(x,y,.88,[gold,red,mint,'#9389de'][i]);
      else if(i===4){plate(x-20,y-15,40,49,10,mint);plate(x-14,y-32,28,16,5,'#ad6438');}
    }
  }else if(id==='card'){
    c.rotate(-.09+angle*.16);
    plate(-126,-184,252,378,24,ink);
    plate(-126,-194,252,378,24,pale);
    plate(-111,-179,222,277,15,deep,ink,3);
    c.save();c.translate(0,-40);crest(92);jewel(0,0,1.43);c.restore();
    for(let i=-1;i<=1;i++)jewel(i*47,139,.39,i===0?red:gold);
  }else if(id==='meter'){
    plate(-192,-30,390,66,30,deep);
    const w=350*Math.max(0,Math.min(1,value));
    if(w>0){plate(-170,-18,w,40,20,mint,null);plate(-166,-13,Math.max(1,w-8),9,5,'#ffffff75',null);}
    for(let i=1;i<10;i++)plate(-170+i*35,-18,3,40,1,'#123b4333',null);
    jewel(-184,0,1.18);
  }else if(id==='button'){
    plate(-134,-51,268,121,34,'#983f2c');
    if(pressed)c.translate(0,14);
    plate(-134,-68,268,121,34,red);
    plate(-116,-54,232,8,4,'#ffc16b',null);
    c.beginPath();c.moveTo(-16,-37);c.lineTo(32,-7);c.lineTo(-16,23);c.closePath();fill(pale,ink,5);
  }else if(id==='badge'||id==='skill'){
    const badge=id==='badge';
    if(badge)for(const s of [-1,1]){c.save();c.rotate(s*.35);plate(-43,32,86,161,4,red);plate(-25,42,9,142,3,gold,null);c.restore();}
    if(badge)c.translate(0,-36);
    plate(-130,-130,260,260,badge?130:62,gold);
    plate(-114,-114,228,228,badge?114:46,deep);
    crest(95);
    if(badge)jewel(0,0,1.47);
    else{c.beginPath();c.moveTo(33,-83);c.lineTo(-55,12);c.lineTo(-8,12);c.lineTo(-29,83);c.lineTo(58,-20);c.lineTo(9,-20);c.closePath();fill(gold);}
  }else{c.restore();throw new Error('Unknown widget');}
  c.restore();
}
export const items=[['inventory','背包物品栏'],['card','收藏卡牌'],['skill','技能图标'],['badge','成就徽章'],['button','确认按钮'],['meter','进度条']]
  .map(([id,name])=>({id,name,group:'ui',draw(c,t){
    const k=t*2*Math.PI/2.4;
    widget(c,id,{value:.5-.45*Math.cos(k),active:Math.floor(t/.4)%6,pressed:Math.cos(k)<-.68,angle:.22*Math.sin(k)});
  }}));
