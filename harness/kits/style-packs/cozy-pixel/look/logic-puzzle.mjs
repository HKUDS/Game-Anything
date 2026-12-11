const colors = {
  ink: '#36283d', header: '#fff0ce', shadow: '#403349', frame: '#683f58', deck: '#fae4c2',
  light: '#fff0cf', recess: '#dfc3a4', edge: '#a77a7c', spark: '#ffc86e', fault: '#a13846',
  wires: ['#a73853', '#236481', '#4b6840'],
};
const block = (g, x, y, w, h, fill) => {
  g.fillStyle = fill;
  g.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
};
function plate(g, { x, y, width: w, height: h }, fill, edge, variant) {
  const step = variant === 'case' ? 5 : variant === 'chip' ? 1 : 2;
  block(g, x+step,y,w-2*step,h,edge);
  block(g, x,y+step,w,h-2*step,edge);
  block(g, x+step,y+step,w-2*step,h-2*step,fill);
  if (variant === 'case') block(g, x+step*2,y+step,w-step*4,3,'#a77479');
  if (variant === 'active') block(g,x+2,y,w-4,3,colors.spark);
}
function symbol(g, x, y, r, signal, fill, edge) {
  if (signal === 1) return plate(g, { x: x-r, y: y-r, width: 2*r, height: 2*r }, fill, edge, 'chip');
  const unit = Math.max(1, Math.round(r / 4));
  const steps = signal === 2 ? [1, 3, 5, 7, 7, 5, 3, 1] : [4, 6, 8, 8, 8, 8, 6, 4];
  steps.forEach((n,i) => {
    block(g,x-n*unit/2,y+(i-4)*unit,n*unit,unit,edge);
    if (i > 0 && i < 7 && n > 2) block(g,x-(n-2)*unit/2,y+(i-4)*unit,(n-2)*unit,unit,fill);
  });
}
function stroke(g, points, width, fill, variant) {
  g.strokeStyle = fill;
  g.lineWidth = width;
  g.lineCap = 'square';
  g.lineJoin = 'miter';
  g.beginPath();
  const [[x,y], [endX,endY]] = points;
  g.moveTo(x,y);
  if (variant === 'line' && y !== endY) {
    const run = endX-x;
    g.lineTo(x+run*.26,y);
    g.lineTo(x+run*.73,endY);
  }
  for (const point of points.slice(1)) g.lineTo(...point);
  g.stroke();
}
function room({ ctx: g }, { bounds: { width: w, height: h }, horizon }) {
  block(g,0,0,w,h,'#56394e');
  block(g,0,0,w,14,'#423044');
  block(g,0,horizon-18,w,h-horizon+18,'#372f44');
  for (let y = horizon-15; y < h; y += 26) {
    block(g,0,y,w,2,'#514055');
    for (let x = (y % 3)*31; x < w; x += 150) block(g,x,y,2,25,'#42354a');
  }
  block(g,0,h-15,w,15,'#282638');
}
function windowPane({ ctx: g }, { bounds: { x,y,width:w,height:h }, state }) {
  plate(g,{ x:x-5,y:y-5,width:w+10,height:h+10 },'#82526b','#3a293e','case');
  block(g,x,y,w,h,'#83667e');
  const px = Math.max(3, Math.floor(h/21));
  block(g,x+w*.28,y+h*.17,px*5,px*5,'#f7c998');
  for (let i=0;i<16;i++) {
    const u=x+i*w/16, wide=w/16+1, high=(3+(i*13)%7)*px;
    block(g,u,y+h-high,wide,high,'#6a526e');
    block(g,u,y+h-high+px*2,wide,high-px*2,'#57435f');
  }
  for (let i=0;i<5;i++) {
    const u=x+w*(.06+i*.185), v=y+h-4*px, wide=w*.10;
    for (let j=0;j<3;j++) block(g,u+wide*j/8,v-(j+1)*px,wide*(1-j/4),px,'#a66f74');
    block(g,u,v,wide,3*px,'#4a344d');
    block(g,u+wide*.23,v+px,px,px,state === 'won' || i%2 === 0 ? '#ffcc78' : '#9b6777');
  }
  block(g,x,y+h-px,w,px,'#3b2b43');
}
function tester({ ctx: g, time }, { at: { x,y }, size, pose, swing }) {
  g.translate(Math.round(x),Math.round(y));
  g.scale(size/16,size/16);
  const raised = pose === 'celebrate';
  const reach = pose === 'work';
  const idle = pose === 'idle';
  const blink = idle && Math.floor(time*8)%29 === 28;
  for (const side of [-1,1]) {
    block(g,side*4-1,-2,3,2,'#2b2337');
    const handY = raised || reach && side < 0 ? -11-Math.round(swing*2) : -5;
    block(g,side*7-1,handY,3,2,'#492a3f');
    block(g,side*7,Math.min(handY,-8),1,Math.abs(handY+8)+1,'#b27473');
  }
  block(g,-6,-11,12,9,'#422d44');
  block(g,-5,-10,10,7,'#ab7859');
  block(g,-5,-15,10,2,'#d2976f');
  block(g,-4,-16,7,2,'#73485b');
  block(g,-4,-12,8,6,pose === 'fail' ? '#e8a489' : '#ffdb98');
  block(g,-2,-10,1,blink ? 1 : 2,'#34263a');
  block(g,2,-10,1,blink ? 1 : 2,'#34263a');
  block(g,0,pose === 'fail' ? -7 : -8,2,1,'#704553');
  if (reach) block(g,-9,-13,2,2,colors.spark);
}
function ambient({ ctx: g, time }, { bounds: b, at, rows }) {
  for (let i=0;i<6;i++) block(g,b.x+b.width*(.059+i*.14),b.y+b.height*.32+Math.floor(time*4+i*3)%7,2,2,'#eab38a');
  for (const [i,y] of rows.entries()) block(g,at.x-24+Math.floor((time*23+i*7)%18),y-1,4,3,colors.spark);
}
function effect({ ctx: g }, { at: { x,y }, state, phase, reducedMotion, particleCount }) {
  const fill = state === 'lost' || state === 'fail' ? colors.fault : '#ec9d35';
  const r = reducedMotion ? 13 : 10+Math.floor(phase*5)*4;
  for (const side of [-1,1]) {
    block(g,x+side*r-1,y-r,3,7,fill);
    block(g,x+side*r-1,y+r-6,3,7,fill);
  }
  for (let i=0;i<particleCount;i++) {
    block(g,x+(i%2 ? -1 : 1)*(r+6+i*2),y+(i%3-1)*(r+i),4,4,fill);
  }
}

export const style = {
  colors, font: 'monospace', icon: 'pixel', plate, symbol, stroke, room, window: windowPane, tester, ambient, effect,
  treatment: 'particles',
  glyph(g, tracks) {
    g.strokeStyle = colors.ink;
    g.lineWidth = 3.6;
    g.lineCap = 'square';
    for (const track of tracks) g.stroke(new Path2D(track));
  },
};
