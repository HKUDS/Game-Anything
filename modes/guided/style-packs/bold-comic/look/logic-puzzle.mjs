const colors = {
  ink: '#28203e', header: '#fff7da', shadow: '#372a53', frame: '#4d426e', deck: '#f2d99c',
  light: '#fff3ca', recess: '#d5b6a5', edge: '#836889', spark: '#ffcc53', fault: '#a52a58',
  wires: ['#aa2752','#006577','#465c2c'],
};
function shape(g, points, fill, edge, width=2) {
  g.beginPath();
  g.moveTo(...points[0]);
  for (const p of points.slice(1)) g.lineTo(...p);
  g.closePath();
  g.fillStyle=fill; g.fill();
  if (edge) { g.strokeStyle=edge; g.lineWidth=width; g.stroke(); }
}
function dots(g,x,y,w,h,color,step=6) {
  g.fillStyle=color;
  for(let v=3;v<h-2;v+=step) for(let u=2;u<w-2;u+=step) {
    g.beginPath(); g.arc(x+u+(Math.round(v/step)%2)*.7,y+v,Math.min(1.5,v/6),0,Math.PI*2); g.fill();
  }
}
function plate(g,{x,y,width:w,height:h},fill,edge,variant) {
  const cut = variant==='case' ? 14 : variant==='chip' ? 2 : 5;
  const pts=[[x+cut,y],[x+w,y],[x+w,y+h-cut],[x+w-cut,y+h],[x,y+h],[x,y+cut]];
  shape(g,pts,fill,edge,variant==='case'?3.6:variant==='chip'?.8:1.4);
  if (variant==='case') {
    shape(g,[[x+cut,y+4],[x+w-6,y+4],[x+w-14,y+9],[x+cut,y+12]],'#9580ab');
  } else if (variant==='active') {
    shape(g,[[x+6,y+3],[x+w-2,y+3],[x+w-8,y+8],[x+1,y+8]],colors.spark);
  }
}
function stroke(g,points,width,fill,variant) {
  g.beginPath(); g.moveTo(...points[0]);
  if (variant==='line'&&points[0][1]!==points[1][1]) {
    const [[x,y],[u,v]]=points;
    g.lineTo(x+(u-x)*.39,y+(v-y)*.12);
    g.lineTo(x+(u-x)*.66,y+(v-y)*.89);
  }
  for (const point of points.slice(1)) g.lineTo(...point);
  g.lineWidth=width; g.strokeStyle=fill; g.lineJoin='bevel'; g.stroke();
}
function symbol(g,x,y,r,signal,fill,edge) {
  const sides=[8,4,4][signal];
  const turn=signal===1?Math.PI/4:0;
  const rr=signal===1?r*1.27:r;
  shape(g,Array.from({length:sides},(_,i)=>{
    const a=turn+i*2*Math.PI/sides;
    return [x+rr*Math.cos(a),y+rr*Math.sin(a)];
  }),fill,edge,r>6?2:1.15);
}
function room({ctx:g},{bounds:{width:w,height:h},horizon}) {
  shape(g,[[0,0],[w,0],[w,h],[0,h]],'#e7bd87');
  shape(g,[[0,horizon-24],[w,horizon-45],[w,h],[0,h]],'#71618c');
  shape(g,[[w*.45,0],[w*.49,0],[w*.61,horizon-36],[w*.56,horizon-36]],'#f9d99c');
  shape(g,[[0,horizon+17],[w,horizon-9],[w,horizon+10],[0,horizon+48]],'#574976');
  dots(g,0,horizon+26,w,h-horizon-43,'#44355f70',8);
  shape(g,[[0,h-19],[w,h-33],[w,h],[0,h]],'#463859');
}
function windowPane({ctx:g},{bounds:{x,y,width:w,height:h},state}) {
  plate(g,{x:x-6,y:y-5,width:w+13,height:h+11},'#4e385e',colors.ink,'case');
  shape(g,[[x+12,y],[x+w,y],[x+w-7,y+h],[x,y+h]],'#eeb561');
  shape(g,[[x+w*.28,y],[x+w*.78,y],[x+w*.39,y+h],[x+w*.05,y+h]],'#ffdb84');
  for(let i=0;i<8;i++) {
    const u=x+w*(.05+i*.113), z=y+h*(.57+(i*7%5)*.063);
    shape(g,[[u,y+h-3],[u+3,z],[u+w*.085,z-h*.08],[u+w*.095,y+h-4]],i%2?'#725574':'#9c6976',colors.ink,1.5);
    if (state==='won'||i%3===0) stroke(g,[[u+8,z+7],[u+13,z+7]],3,'#ffcf72','mark');
  }
  dots(g,x+13,y+h*.3,w*.72,h*.24,'#74487564',5);
  stroke(g,[[x+w*.17,y+1],[x+w*.11,y+h-2]],4,colors.ink,'mark');
  stroke(g,[[x+w*.53,y+2],[x+w*.47,y+h-3]],4,colors.ink,'mark');
}
function tester({ctx:g,time},{at:{x,y},size,pose,swing}) {
  g.translate(x,y); g.scale(size/64,size/64);
  const good=pose==='work'||pose==='celebrate';
  const blink=pose==='idle'&&time%3.3>3.1;
  for(const side of [-1,1]) {
    shape(g,[[side*9,-16],[side*18,-16],[side*19,-1],[side*6,-1]],'#49375e',colors.ink);
    const tip=pose==='celebrate'?-49-swing*4:good&&side<0?-41-swing*7:-19;
    stroke(g,[[side*15,-28],[side*23,-27],[side*32,tip]],6,colors.ink,'mark');
    shape(g,[[side*32-5,tip-3],[side*32+4,tip-5],[side*32+4,tip+3],[side*32-3,tip+4]],'#f9b76c',colors.ink);
  }
  shape(g,[[-20,-36],[18,-38],[21,-18],[6,-11],[-16,-14]],'#507b83',colors.ink,3);
  shape(g,[[-21,-53],[-9,-62],[15,-60],[24,-46],[16,-29],[-13,-30],[-21,-40]],'#f3a674',colors.ink,2.8);
  shape(g,[[-20,-55],[-9,-63],[15,-62],[23,-53],[12,-49],[-20,-50]],'#754d7c',colors.ink,2.4);
  shape(g,[[-13,-44],[14,-46],[15,-36],[-11,-35]],'#ffdb91',colors.ink,1.65);
  for(const i of [-7,8]) stroke(g,[[i,-43],[i+1,blink?-42:-38]],2.6,colors.ink,'mark');
  if(good) stroke(g,[[-5,-27],[0,-25],[6,-29]],2,colors.ink,'mark');
}
function ambient({ctx:g,time},{bounds:b,at,rows}) {
  for (let i=0;i<4;i++) {
    const u=b.x+b.width*(.12+i*.17)+Math.sin(time*1.5+i)*6;
    const v=b.y+b.height*.30+i%2*8;
    stroke(g,[[u-4,v+4],[u+6,v-4]],2.3,'#fff0af99','mark');
  }
  for(const [i,y] of rows.entries()) {
    const x=at.x-25+(time*31+i*7)%19;
    stroke(g,[[x,y+1],[x+7,y-1]],2.5,'#ffdd67','mark');
  }
}
function effect({ctx:g},{at:{x,y},state,easedPhase,reducedMotion}) {
  const r=reducedMotion?18:14+easedPhase*15;
  const fail=state==='fail'||state==='lost';
  const points=Array.from({length:18},(_,i)=>{
    const a=i*Math.PI/9;
    const length=i%2?r*.55:r*(1+(i%4)*.08);
    return [x+Math.cos(a)*length,y+Math.sin(a)*length];
  });
  g.globalAlpha=reducedMotion?1:1-easedPhase*.61;
  shape(g,points.map(([u,v])=>[u+3,v+2]),fail?'#de6f83':'#f08a57');
  shape(g,points,fail?'#f3a8a4':'#ffda62',colors.ink,1.9);
  const mark=fail?[[-5,-5],[5,5]]:[[-6,0],[-2,4],[6,-5]];
  stroke(g,mark.map(([u,v])=>[x+u,y+v]),2,colors.ink,'mark');
  if(fail) stroke(g,[[x-5,y+5],[x+5,y-5]],2,colors.ink,'mark');
}

export const style = {
  colors,font:'system-ui, sans-serif',icon:'comic',treatment:'held-pose',
  room,window:windowPane,plate,symbol,stroke,tester,ambient,effect,
  glyph(g,tracks) {
    g.strokeStyle=colors.ink; g.lineWidth=4; g.lineJoin='bevel';
    for (const track of tracks) g.stroke(new Path2D(track));
  },
};
