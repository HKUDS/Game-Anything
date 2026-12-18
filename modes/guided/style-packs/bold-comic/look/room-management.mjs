import { halftone, line, oval, shape } from '../../_shared/draw.mjs';
import { burst, clipPolygon, local } from '../../_shared/look/geometry.mjs';

const ink='#272034', steel='#605174', amber='#efa044', yellow='#ffe17e', flame='#c64e4e', teal='#41877b', paper='#fff0b3';
const key = (g,p,color,width=3.4) => shape(g,p,color,ink,width);
const mix = (a,b,t) => a.map((v,i)=>v+(b[i]-v)*t);
function dots(g, points, k) {
  g.save();
  clipPolygon(g, points);
  const xs=points.map(([x])=>x), ys=points.map(([,y])=>y);
  const x=Math.min(...xs), y=Math.min(...ys);
  halftone(g,{ x, y, width:Math.max(...xs)-x, height:Math.max(...ys)-y },'#38264465',
    { step:Math.max(3, 8*k), radius:Math.max(.75,1.65*k), mask: (px,py) => px + py > x + y + 60*k });
  g.restore();
}

function wall({ctx:g}, {polygon,side,windows,scale:k}) {
  key(g,side,'#7e5264',5*k);
  key(g,polygon,amber,6*k);
  dots(g,polygon,k);
  for (const [a,b,c,d] of windows) {
    key(g,[a,b,c,d],steel,6*k);
    shape(g,[mix(a,d,.18),mix(b,c,.42),mix(b,c,.83),mix(a,d,.64)],'#909f8d');
    shape(g,[mix(a,d,.25),mix(b,c,.82),mix(b,c,.91),mix(a,d,.45)],'#ffe6a5',null);
    line(g,[mix(a,b,.43),mix(d,c,.54)],ink,4*k);
    line(g,[[a[0]-7*k,a[1]],[b[0]+7*k,b[1]]],ink,7*k);
  }
}

function stock({ctx:g}, {at,lamp,scale:k,index}) {
  g.save();
  local(g,at,k);
  line(g,[[-53,3],[54,0]],ink,7);
  for (let i=0;i<4;i++) {
    const x=-44+24*i,h=19+(i+index)%3*8;
    key(g,[[x,0],[x-2,-h],[x+14,-h-3],[x+18,-3]],i%2 ? flame : teal,2.8);
    shape(g,[[x+1,-h+5],[x+10,-h+3],[x+10,-h+8],[x+2,-h+10]],paper);
  }
  g.restore();
  local(g,lamp,k);
  line(g,[[-15,-23],[0,-11],[0,-4]],ink,4);
  key(g,[[-24,6],[-10,-8],[8,-10],[23,3]],paper,4);
  shape(g,[[-17,9],[17,6],[38,24],[-33,25]],'#fff4b455');
}

function deck({ctx:g}, {polygon:[a,b,c,d],base,scale:k,state}) {
  key(g,[d,c,base[2],base[3]],steel,5*k);
  key(g,[b,c,base[2],base[1]],'#3d314e',5*k);
  const pts=[a,b,c,d];
  key(g,pts,state==='lost' ? '#bc7472' : '#e7b979',5*k);
  const angle=[mix(a,b,.52),b,c,mix(d,c,.31)];
  shape(g,angle,'#a8796f');
  dots(g,angle,k);
  for (const f of [.26,.55,.8]) line(g,[mix(a,d,f),mix(b,c,f)],'#674459a9',2.3*k);
}

function counter({ctx:g}, {polygon:[a,b,c,d],base,scale:k,index}) {
  const front=[d,c,base[2],base[3]];
  key(g,front,[teal,flame,'#b85b56'][index],4.6*k);
  dots(g,front,k*.74);
  key(g,[b,c,base[2],base[1]],steel,3.8*k);
  key(g,[a,b,c,d],yellow,4.5*k);
  shape(g,[a,mix(a,b,.48),mix(d,c,.33),d],'#fff1bd');
}

function person({ctx:g}, {at,size,content,index,pose,stride,rise,hand}) {
  oval(g,at.x,at.y,24*size,6*size,'#38243e9a');
  local(g,{x:at.x,y:at.y-rise*size},size);
  if (pose==='fail') g.rotate(-.15);
  const coat=[flame,teal,amber,'#a15172'][index];
  key(g,[[-14,-28],[-2,-27],[-5+stride*8,-2],[-17+stride*8,0]],steel,3);
  key(g,[[1,-28],[13,-29],[16-stride*8,-3],[3-stride*8,-1]],ink,3);
  key(g,[[-24,-47],[-6,-55],[17,-52],[23,-39],[13,-21],[-16,-23]],coat,4);
  shape(g,[[-11,-43],[10,-44],[8,-24],[-10,-25]],paper,ink,1.8);
  key(g,[[13,-42],[23,hand-4],[32,hand],[25,hand+8],[16,-35]],coat,3);
  key(g,[[-14,-52],[-20,-65],[-11,-75],[12,-73],[19,-62],[15,-50],[3,-44]],'#efab84',3.2);
  shape(g,[[0,-70],[14,-68],[17,-60],[12,-48],[3,-46]],'#ce7367');
  if (content.visual.symbol==='cap') key(g,[[-18,-66],[-20,-77],[-9,-83],[8,-85],[20,-78],[24,-68]],paper);
  else key(g,[[-18,-58],[-22,-68],[-10,-77],[12,-76],[22,-67],[12,-65],[-7,-69]],coat,2.8);
  line(g,[[-7,-59],[-6,-56]],ink,2.8);
  line(g,[[8,-60],[8,-57]],ink,2.8);
  line(g,[[-4,-51],[2,pose==='fail' ? -53 : -48],[8,-51]],ink,2);
}

function tool({ctx:g,time}, {at,size,content}) {
  local(g,at,size);
  const {symbol}=content.visual;
  if (symbol==='bowl') {
    key(g,[[-45,-19],[-35,-2],[-15,3],[24,0],[39,-8],[45,-22],[29,-29],[-25,-30]],teal,3.4);
    key(g,[[-43,-19],[-26,-28],[26,-28],[42,-20],[24,-10],[-23,-9]],yellow,2.8);
    shape(g,[[-26,-21],[-5,-25],[12,-23],[3,-17],[-15,-16]],paper);
    key(g,[[10,-15],[29,-54],[38,-54],[18,-11]],flame,2.6);
  } else if (symbol==='oven') {
    key(g,[[-42,1],[-40,-47],[-27,-58],[37,-53],[45,-43],[41,-1]],steel,4.2);
    key(g,[[-32,-8],[-25,-42],[26,-39],[36,-8]],flame,3.5);
    const heat=Math.sin(time*9)*3;
    shape(g,[[-29,-11],[-20,-24],[-12,-17],[-3,-35+heat],[6,-19],[14,-31],[26,-24],[31,-11]],yellow,ink,1.8);
    line(g,[[-14,-48],[19,-48]],paper,3.4);
  } else if (symbol==='bicycle') {
    for (const x of [-25,25]) key(g,burst(x,-17,17,15,8),steel,3.6);
    line(g,[[-25,-17],[-11,-44],[9,-17],[-25,-17],[25,-17],[15,-47],[28,-51]],yellow,4.2);
  } else {
    const printing=['screen','ink','print'].includes(symbol);
    for(let i=0;i<3;i++){
      const x=-40+i*13,y=-i*11;
      key(g,[[x,y],[x+50,y-3],[x+46,y-19],[x+4,y-22]],printing ? teal : amber,3);
      shape(g,[[x+6,y-16],[x+33,y-16],[x+27,y-11],[x+6,y-12]],paper);
    }
  }
}

function parcel({ctx:g},{at,size}) {
  local(g,at,size);
  key(g,[[-16,-10],[12,-12],[17,10],[-10,13]],amber,3);
  shape(g,[[-6,-11],[1,-12],[5,11],[-2,12]],paper);
}

function marker({ctx:g},{at,scale,state}) {
  local(g,at,scale);
  if(state==='active'){
    key(g,[[-34,2],[-20,-9],[18,-11],[33,-1],[20,8],[-18,9]],yellow,2.7);
    return;
  }
  key(g,burst(0,0,15,11,8),state==='good' ? teal : flame,2.8);
  line(g,state==='good' ? [[-5,0],[-1,4],[6,-5]] : [[-5,0],[5,0]],paper,2.8);
}

export const painters={
  background:{'room-wall':wall,'room-stock':stock},
  tile:{'room-deck':deck,'room-counter':counter},
  link:{'room-counter-edge':({ctx:g},{points,state,scale})=>line(g,points,state==='active'?paper:ink,(state==='active'?5:3)*scale)},
  entity:{'room-person':person,'room-tool':tool,'room-parcel':parcel},
  hint:{'room-marker':marker},
};
