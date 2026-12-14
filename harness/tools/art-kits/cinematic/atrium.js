// Architectural bays recede on a common vanishing point. Separate planting planes
// let the camera look through the foliage without repainting the whole house.
const { PI, sin, cos } = Math;
const iron = '#234941', gilt = '#edc176', light = '#fff5be';

function seed(n) {
  return () => ((n = Math.imul(n, 1664525) + 1013904223 >>> 0) / 4294967296);
}
function grad(g, y, end, ...colors) {
  const fill = g.createLinearGradient(0, y, 0, end);
  colors.forEach((c, i) => fill.addColorStop(i / (colors.length - 1), c));
  return fill;
}
function line(g, stroke, w, x, y, a, b) {
  g.strokeStyle = stroke;
  g.lineWidth = w;
  g.beginPath(); g.moveTo(x, y); g.lineTo(a, b); g.stroke();
}
function oval(g, color, x, y, rx, ry, rot = 0) {
  g.fillStyle = color; g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, PI * 2); g.fill();
}
function poly(g, color, ...pts) {
  g.fillStyle = color;
  g.beginPath(); g.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
  g.closePath(); g.fill();
}

function house(g, r) {
  g.fillStyle = grad(g, -80, 598, '#4d9899', '#a6cebe', '#fff0b2', '#fffbd3');
  g.fillRect(-1800, -2000, 3600, 4100);
  const sun = g.createRadialGradient(322, 127, 5, 322, 127, 594);
  sun.addColorStop(0, '#fffce4'); sun.addColorStop(1, '#ffffdc00');
  g.fillStyle = sun; g.fillRect(-350, -530, 1400, 1400);
  for (let i = 0; i < 2200; i++) {
    const x = r() * 2300 - 1150, y = 315 + 130 * sin(x / 125) + r() * 282;
    oval(g, i % 3 ? '#678e5744' : '#fcf69b77', x, y, 5 + r() * 20, 7 + r() * 18);
  }
  // Fluted roof and translucent glass.
  const ray = (a, s) => [650 * s * cos(a), 520 - s * (170 + 425 * sin(a))];
  for (let i = 0; i <= 32; i++) {
    const a = i * PI / 32;
    const p = ray(a, 3.8), q = ray(a + PI / 32, 3.8);
    if (i < 32) poly(g, ['#f6faed44','#589ea222','#fef2bf29','#fffdea33'][i % 4], 0, 520, ...p, ...q);
    line(g, '#477669aa', i % 4 ? 2 : 6, 0, 520, ...p);
  }
  for (const dir of [-1, 1]) {
    for (let i = 0; i < 8; i++) line(g, '#486956', 3, 0, 520, dir * 2450, -125 + i * 242);
  }
  // Leaded fanlight over the central arcade.
  oval(g, '#f4efc9', 0, 432, 156, 156);
  for (let i = 0; i < 36; i++) {
    const a = i * PI / 18;
    const pt = (angle, radius) => [radius * cos(angle), 432 + radius * sin(angle)];
    poly(g, ['#e9ad50','#d1844f','#7cbfb2','#9fc190'][i % 4],
      ...pt(a, 48), ...pt(a + PI / 36, 100), ...pt(a, 141), ...pt(a - PI / 36, 100));
    line(g, '#6b805d', 2, 0, 432, ...pt(a + PI / 36, 155));
  }
  for (const radius of [38, 49, 143, 155]) {
    g.strokeStyle = '#496455'; g.lineWidth = 4;
    g.beginPath(); g.arc(0, 432, radius, 0, 2 * PI); g.stroke();
  }
  oval(g, '#fff8b0', 0, 432, 37, 37);
  // Polished stone floor. Tile rows shrink towards the far end of the aisle.
  g.fillStyle = grad(g, 569, 1020, '#f7eab0', '#b9a471', '#37655a', '#112f30');
  g.fillRect(-2100, 569, 4200, 1800);
  for (let j = 1; j <= 24; j++) {
    const y = 1180 / j, z = 1180 / (j + 1);
    for (let i = -14; i < 14; i++) {
      const l = i * 0.47, b = l + 0.47;
      poly(g, (i + j) % 2 ? '#183e3890' : '#ffe8a961', l*y,520+y,b*y,520+y,b*z,520+z,l*z,520+z);
      line(g, '#ffefaf66', 1, l*y,520+y,l*z,520+z);
    }
    line(g, '#fff5ce88', 1, -1600, 520+y, 1600, 520+y);
  }
  for (let i = 0; i < 1400; i++) {
    const x = (r() - 0.5) * 1400, y = 587 + r() * 470;
    oval(g, '#ffe9ab24', x, y, r() * 19, 0.9);
  }
  for (let i = 0; i < 12; i++) {
    const x = i * 88 - 630;
    poly(g, '#0d352f54', x, 612, x + 14, 612, x - 420, 1130, x - 453, 1130);
  }
}

function vault(g, s) {
  g.save();
  g.translate(0, 520); g.scale(s,s);
  for (const [rad, w, color] of [[650,20,iron],[643,3,gilt],[599,7,iron],[595,2,gilt]]) {
    g.strokeStyle = color; g.lineWidth = w;
    g.beginPath(); g.ellipse(0,-170,rad,rad-225,0,PI,2*PI); g.stroke();
  }
  for (let i = 0; i < 64; i++) {
    const a = PI * i / 64, b = a + PI / 128;
    line(g, iron, 4, 600*cos(a),-170-375*sin(a), 648*cos(b),-170-423*sin(b));
    line(g, iron, 4, 600*cos(a+PI/64),-170-375*sin(a+PI/64),648*cos(b),-170-423*sin(b));
    if (i % 4 === 0) oval(g,gilt,624*cos(a),-170-398*sin(a),6,6);
  }
  for (const dir of [-1,1]) {
    g.save(); g.scale(dir,1);
    for (const [x,w,c] of [[623,42,iron],[606,5,gilt],[619,3,'#86a580'],[634,10,'#102f2e']]) line(g,c,w,x,-171,x,382);
    for (let i = 0; i < 5; i++) line(g, i % 2 ? gilt : iron, 8, 584+i*5,-175+i*8,666-i*5,-175+i*8);
    g.strokeStyle = iron; g.lineWidth = 8; g.beginPath(); g.arc(525,-170,76,0,PI/2); g.stroke();
    g.restore();
  }
  g.restore();
}

function leaf(g, x, y, length, angle, color, edge) {
  g.save(); g.translate(x,y); g.rotate(angle); g.scale(length/100,length/100);
  g.fillStyle = color;
  g.beginPath(); g.moveTo(0,0); g.bezierCurveTo(-21,-38,-22,-67,5,-100);
  g.bezierCurveTo(26,-58,19,-33,0,0); g.fill();
  g.fillStyle = length>140 ? grad(g,-100,0,edge,color) : edge;
  g.beginPath(); g.moveTo(0,0); g.bezierCurveTo(-21,-38,-22,-67,5,-100);
  g.quadraticCurveTo(-3,-47,0,0); g.fill();
  line(g,'#f4ea9254',0.9,0,0,3,-93);
  for (let j = 2; j < 9; j++) {
    const h = 11 * j;
    line(g,'#ffeba537',0.55,1,-h+12,16*sin(h*PI/100),-h);
  }
  g.restore();
}

function plant(g, r, x, y, size, dark = false) {
  const colors = dark ? ['#0b2826','#173e30','#2b5736','#3c6940'] : ['#235039','#4f7f3d','#80a343','#c5cd6d'];
  for (let i = 0; i < 16; i++) {
    const n = Math.floor(r()*3);
    leaf(g, x,y, size*(1.15-i*0.039)*(0.65+r()*0.48), (r()-0.5)*3, colors[n], colors[n+1]);
  }
}

function frond(g, r, x, y, s) {
  g.save(); g.translate(x,y); g.scale(s,s);
  for (let n=0;n<6;n++) {
    g.save(); g.rotate(n*0.39-1.2+r()*0.25);
    const c = ['#436832','#668c42','#bbbc52'][n%3];
    for (let i=0;i<25;i++) {
      const d = i/25, a = d*d*98, b = d*-320;
      line(g,c,3,a,b,(d+0.04)**2*98,b-13);
      for(const side of [-1,1]) {
        const length = 12+51*sin(PI*d);
        oval(g,c,a+side*length*0.79,b-length*0.45,length,5.5,side*-0.52);
        line(g,'#f9ed8260',1,a,b,a+side*length*1.6,b-length);
      }
    }
    g.restore();
  }
  for(let n=0;n<11;n++) {
    const a = (r()-0.5)*222, b = -r()*97-88;
    line(g,'#617230',2,0,0,a,b);
    for(let j=0;j<5;j++) {
      const p = j*PI*0.4;
      oval(g,j<2?'#eb7135':'#f8bb51',a+12*cos(p),b+12*sin(p),14,7,p);
    }
    oval(g,'#a23f25',a,b,6,6);
    oval(g,light,a+3,b-2,3,3);
  }
  g.restore();
}

function basket(g, r, x, y, s) {
  for (const sign of [-1,1]) line(g,iron,2,x,y-147*s,x+sign*53*s,y);
  oval(g, '#8f492f', x,y,55*s,32*s);
  oval(g, '#e69d57', x,y-8*s,59*s,11*s);
  for (let j=0;j<13;j++) {
    const a = x + (r()-0.5)*110*s, n = 5 + r()*22;
    for (let k=0;k<n;k++) {
      const b = a + sin(k*0.48)*6*s;
      oval(g,k%3 ? '#386234':'#8aaa46', b,k*5*s+y-9*s,9*s,5*s,k%2?0.7:2.45);
    }
  }
  plant(g,r,x,y-7*s,82*s);
}

function fountain(g) {
  oval(g,'#11382f87',-42,692,224,37);
  const bronze = grad(g,406,700,'#f8dfa1','#647a5a','#344f40','#102c26');
  for (const [y,w,h] of [[651,173,45],[554,95,31],[476,52,19]]) {
    if (y<650) {
      poly(g,iron,-11,y,11,y,28,y+97,-28,y+97);
      line(g,gilt,3,8,y,18,y+95);
    }
    oval(g,bronze,0,y,w,h);
    oval(g,gilt,0,y-6,w+4,w*0.146);
    oval(g,'#487973',0,y-7,w-3,w*0.126);
    oval(g,'#ade3cd',8,y-10,w*0.8,w*0.076);
    oval(g,'#fff2b8',w*0.41,y-10,w*0.39,w*0.032);
  }
  line(g,iron,9,0,442,0,475);
  oval(g,gilt,0,447,10,12);
}

function garden(g, fine) {
  const r = seed(124);
  house(g,r);
  for (const s of [0.29,0.366,0.458,0.58,0.755,1.035,1.54,2.32]) {
    vault(g,s);
    for (const side of [-1,1]) {
      basket(g,r,side*497*s,520-291*s,s);
      for (let i=0;i<(fine?9:5);i++) {
        plant(g,r,side*(365+360*r())*s,520+s*(286+65*r()),s*(180+r()*306));
      }
    }
  }
  for (const side of [-1,1]) {
    frond(g,r,side*315,716,0.52);
    frond(g,r,side*519,841,0.91);
    frond(g,r,side*712,851,1.27);
  }
  fountain(g);
}

export function createAtrium(canvas, {quality='high'}={}) {
  const g = canvas.getContext('2d');
  const layers = [document.createElement('canvas'),document.createElement('canvas')];
  const r = seed(827);
  const dust = Array.from({length:quality==='high'?163:62},()=>[r(),r(),r()]);
  let key;
  function render(t,{exposure=1,distance=14,view='wide',effect=true,pointer=[0,0]}={}) {
    const {width:w,height:h}=canvas;
    const scale = Math.max(w/1760,h/1070)*14/distance*(view==='close'?1.24:1);
    const top = h/2 - (view==='high'?355:448)*scale;
    const next = [w,h,distance,view].join('/');
    if (key!==next) {
      for (const [i,layer] of layers.entries()) {
        layer.width=w+112; layer.height=h+88;
        const b = layer.getContext('2d');
        b.setTransform(scale,0,0,scale,w/2+56,top+44);
        if (!i) garden(b,quality==='high');
        else {
          const random = seed(103);
          for(const side of [-1,1]) {
            plant(b,random,side*731,1022,542,true);
            plant(b,random,side*512,1110,335,true);
            basket(b,random,side*857,12,1.56);
            frond(b,random,side*780,1007,1.13);
          }
        }
      }
      key=next;
    }
    g.save();
    g.fillStyle='#16433b'; g.fillRect(0,0,w,h);
    g.drawImage(layers[0],-56,-44);
    g.save(); g.translate(w/2,top); g.scale(scale,scale);
    for(const sign of [-1,1]) for(const [y,x,n] of [[470,47,79],[549,91,94]]) {
      for(let i=0;i<9;i++){
        const u = (i/9 + t*1.8)%1;
        const pos = a => [sign*(x+22*a),y+n*a*a];
        line(g,'#e4fff5bb',1.8,...pos(u),...pos(Math.min(1,u+0.072)));
        oval(g,light,sign*(x+22+i*1.5),y+n-5*sin(u*PI),1,2);
      }
    }
    if(effect) {
      g.globalCompositeOperation='screen';
      const shaft = grad(g,0,794,'#fff7cb99','#ffd57652','#ffd99100');
      for(const x of [262,334,517,550]) poly(g,shaft,x,0,x+52,0,x-635,813,x-779,813);
      for(const [a,b,z] of dust) oval(g,light,a*1680-840+sin(b*36+t)*17,((b*1300+t*(9+z*26))%1300)-170,0.5+2*z,0.5+2*z);
    }
    g.restore();
    g.drawImage(layers[1],-56+sin(t*0.55)*3+pointer[0]*27,-44+pointer[1]*19);
    if(exposure!==1) {
      g.globalAlpha=Math.min(1,Math.abs(exposure-1)*0.6);
      g.fillStyle=exposure>1?'#fffad8':'#081516'; g.fillRect(0,0,w,h);
    }
    g.restore();
  }
  return {render,dispose(){for(const layer of layers) layer.width=layer.height=0; key=undefined;}};
}
