const colors = {
  ink: '#3c3027', header: '#fff4dc', shadow: '#8c735f', frame: '#594437', deck: '#f5e7c7',
  light: '#fff5db', recess: '#e0d0ae', edge: '#9a8469', spark: '#f5ce80', fault: '#98362f',
  wires: ['#9c3b32','#315a69','#516742'],
};
function plate(g, { x,y,width:w,height:h }, fill, edge, variant) {
  g.fillStyle = fill;
  g.fillRect(x,y,w,h);
  g.strokeStyle = edge;
  g.lineWidth = variant === 'case' ? 2 : .8;
  g.beginPath();
  g.moveTo(x+.4,y+.5); g.lineTo(x+w-.2,y); g.lineTo(x+w-.5,y+h);
  g.lineTo(x,y+h-.2); g.closePath(); g.stroke();
  if (variant === 'case' || variant === 'active') {
    for (let u=5;u<w-6;u+=5) stroke(g,[[x+u,y+h-3],[x+u+3,y+h-7]],.65,edge,'mark');
  }
}
function stroke(g, points, width, fill, variant) {
  const [first,...rest] = points;
  g.beginPath();
  g.moveTo(...first);
  if (variant === 'line' && rest[0][1] !== first[1]) {
    const [a,b] = rest[0], mid = (first[0]+a)/2;
    g.bezierCurveTo(mid,first[1],mid,b,a,b);
  } else {
    for (const point of rest) g.lineTo(...point);
  }
  g.strokeStyle = fill;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.lineWidth = width;
  g.stroke();
}
function symbol(g,x,y,r,signal,fill,edge) {
  g.beginPath();
  if (signal === 0) g.ellipse(x,y,r,r*.96,.17,0,2*Math.PI);
  else if (signal === 1) g.rect(x-r,y-r,2*r,2*r);
  else { g.moveTo(x,y-r-1); g.lineTo(x+r+1,y); g.lineTo(x,y+r+1); g.lineTo(x-r-1,y); g.closePath(); }
  g.fillStyle = fill;
  g.strokeStyle = edge;
  g.lineWidth = 1.5;
  g.fill(); g.stroke();
}
function room({ ctx: g }, { bounds: { width:w,height:h }, horizon }) {
  g.fillStyle = '#eaddc3'; g.fillRect(0,0,w,h);
  g.fillStyle = '#d7c5a9'; g.fillRect(0,horizon-10,w,h);
  for (let y=horizon;y<h;y+=(y-horizon)*.13+13) stroke(g,[[0,y],[w,y+2]],.7,'#8d745d80','mark');
  for (let i=0;i<600;i++) {
    const x=i*1091%Math.floor(w), y=i*743%Math.floor(h);
    stroke(g,[[x,y],[x+2+i%9,y-1]],.55,'#7e644038','mark');
  }
}
function windowPane({ ctx:g },{ bounds:{x,y,width:w,height:h}, state, variant }) {
  plate(g,{ x:x-5,y:y-5,width:w+10,height:h+10 },'#d0b894','#634d41','case');
  g.fillStyle = '#e5cfa5'; g.fillRect(x,y,w,h);
  const end = y+h*.85;
  for (let i=0;i<9;i++) {
    const u=x+w*i/8;
    stroke(g,[[u,end],[x+w*.5+(u-x-w*.5)*.54,y+h*.2]],.8,'#aa896d','mark');
  }
  if (variant === 'lane') {
    for (let i=0;i<5;i++) {
      const u=x+w*(.04+i*.18), v=y+h*(.54+(i%2)*.075);
      plate(g,{x:u,y:v,width:w*.12,height:end-v},'#ead5a9','#7f5a51','open');
      stroke(g,[[u-3,v],[u+w*.06,v-h*.17],[u+w*.12+3,v]],2,'#925e54','mark');
      symbol(g,u+w*.06,v+h*.10,3,1,state === 'won' ? colors.spark : '#bc976f','#765c4a');
    }
  } else {
    for (const side of [-1,1]) {
      const center=x+w/2, pad=state === 'won' ? .16 : .055;
      g.beginPath(); g.moveTo(center+side*w*pad,y+2);
      g.quadraticCurveTo(center+side*w*.36,end-8,center+side*w*.45,end);
      g.lineTo(center+side*w*.48,y+2); g.closePath();
      g.fillStyle='#aa7160'; g.fill(); g.strokeStyle='#624737'; g.stroke();
    }
  }
}
function tester({ ctx:g,time },{ at:{x,y},size,pose,swing }) {
  g.translate(x,y); g.scale(size/64,size/64);
  const bright=pose==='work'||pose==='celebrate', lifted=pose==='celebrate';
  const blink=pose==='idle'&&time%3.4>3.2;
  symbol(g,0,-3,18,0,'#9f836041','#9f836041');
  for(const side of [-1,1]) {
    stroke(g,[[side*10,-19],[side*14,-2],[side*19,-2]],3,colors.ink,'mark');
    const hand=[side*28,lifted ? -53-swing*5 : bright&&side<0 ? -38-swing*6 : -19];
    stroke(g,[[side*14,-32],[side*21,-27],hand],3,colors.ink,'mark');
    symbol(g,...hand,3,0,'#edc699',colors.ink);
  }
  plate(g,{ x:-16,y:-32,width:32,height:20 },'#a18065',colors.ink,'active');
  g.beginPath(); g.ellipse(0,-43,19,16,-.10,0,Math.PI*2);
  g.fillStyle=bright?'#ffe7af':'#efd8ac'; g.fill(); g.strokeStyle=colors.ink; g.lineWidth=2; g.stroke();
  stroke(g,[[-19,-51],[-11,-58],[8,-59],[19,-52]],4,'#7e584d','mark');
  for (const side of [-1,1]) {
    if (blink) stroke(g,[[side*8-2,-44],[side*8+2,-44]],1.4,colors.ink,'mark');
    else symbol(g,side*8,-44,1.4,0,colors.ink,colors.ink);
  }
  const mouth=pose==='fail'? -39 : -35;
  stroke(g,[[-4,-37],[0,mouth],[4,-37]],1.5,colors.ink,'mark');
}
function ambient({ctx:g,time},{ bounds:b,at,rows }) {
  for(let i=0;i<3;i++) {
    const x=b.x+b.width*(.18+i*.23);
    stroke(g,[[x,b.y+10],[x+Math.sin(time+i)*7,b.y+b.height*.63]],2,'#fff4c760','mark');
    const u=at.x-23+(time*24+i*5)%17;
    stroke(g,[[u,rows[i]],[u+5,rows[i]]],2,'#f4cb75','mark');
  }
}
function effect({ctx:g},{at:{x,y},state,phase,reducedMotion}) {
  g.strokeStyle=state==='lost'||state==='fail'?'#a23a2f':'#915b29';
  const r=reducedMotion?15:14+phase*11;
  g.globalAlpha=reducedMotion?1:1-phase*.6;
  for (let i=0;i<2;i++) {
    g.lineWidth=i?.65:1.8;
    g.beginPath(); g.ellipse(x+1,y-1,r+i*3,r*.92+i*2,-.18,.18,6.03); g.stroke();
  }
}

export const style = {
  colors, font: 'Georgia, serif', icon: 'ink', room, window: windowPane, plate, symbol, stroke, tester, ambient, effect,
  treatment: 'stamp',
  glyph(g, tracks) {
    g.strokeStyle=colors.ink; g.lineWidth=2.7; g.lineCap='round';
    for (const track of tracks) g.stroke(new Path2D(track));
  },
};
