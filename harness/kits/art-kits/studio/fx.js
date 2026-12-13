// Each animation is a pure function of its clock. Coordinates are centred on the
// contact point. A single phase wraps the whole scene including the emitters.
const TAU = Math.PI * 2;
const { sin, cos, PI, sqrt, abs } = Math;
const wrap = n => n - Math.floor(n);
const noise = n => wrap(sin(43.913 * n + 11.74) * 23469.783);
const pulse = u => sin(PI * u) ** 2;
const ice = '#a5efff', mint = '#72ffcf', sun = '#ffcd5f', pearl = '#fffae4', plum = '#be85ff';
const blue = '#4c8bff', amber = '#fb8032', aqua = '#33d9fa';

function layer(c, x, y, rot, opacity, fn) {
  c.save();
  c.translate(x, y); c.rotate(rot); c.globalAlpha *= Math.max(0, Math.min(1, opacity));
  fn();
  c.restore();
}
function gradient(c, top, end, ...stops) {
  const g = c.createLinearGradient(0, top, 0, end);
  stops.forEach((v, i) => g.addColorStop(i / (stops.length - 1), v));
  return g;
}
function oval(c, x, y, w, h, color, a = 0) {
  c.fillStyle = color;
  c.beginPath(); c.ellipse(x, y, w, h, a, 0, TAU); c.fill();
}
function glow(c, x, y, size, color, opacity = 1, height = size) {
  c.save();
  c.translate(x, y); c.scale(size, height);
  c.globalAlpha *= opacity;
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, color); g.addColorStop(0.32, color + '79'); g.addColorStop(1, color + '00');
  oval(c, 0, 0, 1, 1, g);
  c.restore();
}
function stroke(c, color, w) {
  c.strokeStyle = color; c.lineWidth = w; c.stroke();
}
function path(c, color, w, ...points) {
  c.beginPath(); c.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  if (w) stroke(c, color, w);
  else { c.fillStyle = color; c.fill(); }
}
function ring(c, x, y, rx, ry, color, w, a = 0, len = TAU) {
  c.beginPath(); c.ellipse(x, y, rx, ry, 0, a, a + len); stroke(c, color, w);
}
function star(c, x, y, size, color = pearl, a = 0, n = 4, inner = 0.21) {
  const pts = [];
  for (let i = 0; i < 2 * n; i++) {
    const r = size * (i % 2 ? inner : 1), b = a + i * PI / n;
    pts.push(x + r * sin(b), y - r * cos(b));
  }
  path(c, color, 0, ...pts);
}
function twinkles(c, u, count, color, radius = 202) {
  for (let i = 0; i < count; i++) {
    const a = i * 2.4, r = radius * (0.53 + noise(i) * 0.47), s = pulse(wrap(2 * u + noise(i + 72)));
    const x = cos(a) * r, y = sin(a) * r;
    glow(c, x, y, 24, color, s * 0.5);
    star(c, x, y, s * (4 + 14 * noise(i + 44)), color, 0.2 * sin(a + TAU * u));
  }
}
function shard(c, x, y, r, angle, light, dark) {
  layer(c, x, y, angle, 1, () => {
    path(c, dark, 0, 0, -r, r * 0.44, 0, 0, r, -r * 0.44, 0);
    path(c, light, 0, 0, -r, 0, r, -r * 0.44, 0);
    path(c, pearl, 0, 0, -r, 3, -r * 0.38, -r * 0.44, 0);
  });
}

function rain(c, u) {
  glow(c, 0, 76, 207, '#265699', 0.57, 143);
  for (let i = 0; i < 92; i++) {
    const v = wrap(noise(i) + (1 + i % 3) * u), d = noise(i + 110);
    const x = (noise(i + 220) - 0.5) * 331 + 54 - 102 * v, y = -218 + 376 * v;
    layer(c, x, y, 0.26, sin(PI*v), () => {
      const h = 17 + 55 * d;
      path(c, gradient(c, -h, 0, '#53ceff00', i % 4 ? '#61bcfb' : ice), 0, 0, -h, d * 2.7 + 1, 0, -d * 2.4, 0);
      oval(c, 0, 0, 0.6 + d, 2 + d, ice);
    });
  }
  for (let i = 0; i < 16; i++) {
    const v = wrap(3 * u + noise(i)), s = noise(i + 20);
    layer(c, (noise(i + 83) - 0.5) * 341, 31 + 151 * s, 0, 1 - v, () => {
      ring(c, 0, 0, 4 + 42 * v, 1 + 10 * v, ice, 2.4);
      for (let j = -1; j <= 1; j++) oval(c, j * v * 24, -sin(v * PI) * (j ? 17 : 25), 1.5, 3, '#d3f5ff', j * 0.52);
    });
  }
}

function snow(c, u) {
  glow(c, 0, -10, 226, '#669add', 0.42);
  for (let i = 0; i < 68; i++) {
    const v = wrap(u + noise(i)), s = noise(i + 17), x = (noise(i + 76) - 0.5) * 385 + 23 * sin(7 * v + i);
    layer(c, x, v * 440 - 220, i + v * 2, sin(v * PI), () => {
      if (s < 0.81) {
        glow(c, 0, 0, 5 + 12 * s, ice, 0.72);
        oval(c, 0, 0, 1 + s * 3, 1 + s * 3, pearl);
        return;
      }
      const r = (s - 0.68) * 92;
      glow(c, 0, 0, r * 1.6, '#9bdfff', 0.47);
      for (let j = 0; j < 6; j++) {
        c.rotate(TAU / 6);
        path(c, ice, 2, 0, 0, 0, -r);
        path(c, pearl, 1.7, -0.24*r, -0.8*r, 0, -0.53*r, 0.24*r, -0.8*r);
      }
      star(c, 0, 0, r * 0.46, pearl, 0, 6, 0.66);
    });
  }
}

function cloud(c, u) {
  const a = TAU * u;
  glow(c, 60, -78, 140, sun, 0.64);
  oval(c, 60, -78, 72, 72, gradient(c, -150, 0, '#fffbc4', '#ff954c'));
  for (let j = 0; j < 3; j++) {
    const y = j * 59 - 29, x = sin(a + j) * 19 + [-65, 54, -29][j];
    const fill = gradient(c, y - 92, y + 43, '#fff6cf', '#ffd6b0', '#dd9faa', '#8582b4', '#373f76');
    for (let i = 0; i < 48; i++) {
      const v = i / 47, h = sin(v * PI);
      const b = x + (v - 0.5) * 288, top = y - h * (29 + 22 * sin(v * 8 + j)) + 6 * sin(i + a);
      const r = 7 + h * (7 + 28 * noise(i + j));
      oval(c, b, top - 3, r * 1.27, r, '#ffeabc');
      oval(c, b, top, r * 1.31, r, fill);
      oval(c, b, y + 8, r * 1.34, r * 0.84, fill);
    }
    for (let i = 0; i < 12; i++) oval(c, x + cos(i) * 106, y + 23 + i * 2, 30 + noise(i) * 26, 1.8, '#ddbbdb88');
  }
}

function mist(c, u) {
  for (let i = 0; i < 7; i++) {
    const phase = TAU * u * (i % 2 ? 1 : -1) + i;
    const x = 26 * sin(phase), y = i * 38 - 118;
    glow(c, x, y, 199, i % 2 ? '#9fcfec' : '#7191c5', 0.26, 57);
    for (let j = 0; j < 46; j++) {
      const a = j / 45, b = a * 391 - 195, p = phase + 8 * a;
      const h = y + sin(p) * 18 + sin(1.7 * p - phase * 0.7) * 13;
      glow(c, b, h, 49, i % 2 ? '#d7ffea' : '#92deff', 0.21 * sin(PI * a), 9 + 13 * noise(j));
    }
  }
}

function cascade(c, u) {
  glow(c, 0, 141, 224, '#207dec', 0.6, 72);
  for (let i = 0; i < 47; i++) {
    const x = (i / 46 - 0.5) * 223, d = noise(i), y = -152 - d * 35;
    const a = sin(u * TAU + i) * 6;
    const fill = gradient(c, y - 22, 154, '#aaffff00', '#affeff', i % 3 ? '#38bed4' : '#1678c4', '#adfff7');
    c.beginPath(); c.moveTo(x - 19, y);
    c.quadraticCurveTo(x + 6, y - 12, x + 6, y + 45);
    c.lineTo(x + a + 10, 152); c.lineTo(x - 8, 144);
    c.quadraticCurveTo(x + 5, y + 22, x - 19, y); c.fillStyle = fill; c.fill();
    const v = wrap(d + 4 * u), b = y + 36 + 263 * v * v;
    path(c, '#e7ffffac', d * 3 + 0.8, x + a, b, x + a, b + 64 * v);
  }
  for (let i = 0; i < 109; i++) {
    const d = noise(i), v = wrap(d + 3 * u), x = (noise(i + 80) - 0.5) * 277;
    const y = 142 - sin(v * PI) * (i % 3 ? 18 : 69);
    oval(c, x + 13 * sin(i + TAU * u), y, 1 + d * 4, d * 6, '#c7ffffb0');
    if (i % 3) oval(c, x, 156 + sin(i + TAU * u) * 15, 10 + d * 18, 7 + d * 15, i % 2 ? '#cdfbff' : '#8febe9');
  }
  for (let i = 0; i < 18; i++) oval(c, 141 * sin(i + u * TAU), 182 + i, 40 + 26 * cos(i), 1.6, ice);
}

function waves(c, u) {
  const a = TAU * u;
  for (let j = 0; j < 4; j++) {
    const x = (j % 2 ? 27 : -16) + 15 * sin(a + j);
    layer(c, x, -97 + 56 * j + 9 * sin(a + j), 0, 1, () => {
      if (j % 2) c.scale(-1, 1);
      const fill = gradient(c, -68, 92, '#ccfff9', '#46e4d9', '#1b8ccd', '#16458b', '#0b205900');
      c.fillStyle = fill; c.beginPath(); c.moveTo(-193, 40);
      c.bezierCurveTo(-62, 41, -98, -97, 48, -63);
      c.quadraticCurveTo(93, -51, 74, -16);
      c.bezierCurveTo(52,-57,-15,30,171,44);
      c.lineTo(166,92); c.lineTo(-182,92); c.fill();
      for (let i = 0; i < 7; i++) {
        c.beginPath(); c.moveTo(-190, 41 + i * 5);
        c.bezierCurveTo(-58 + i * 7, 36, -93 + i * 9, -102 + i * 10, 56, -60 + i * 3);
        stroke(c, i ? '#e6fff792' : pearl, i ? 1.7 : 6);
      }
      for (let i = 0; i < 41; i++) {
        const v = wrap(2 * u + noise(i));
        const x = 22 + v * 88 - 57 * noise(i + 30);
        oval(c, x, -57 - sin(PI * v) * (i % 3 ? 22 : 55) + 32 * v, 1 + 5 * (1 - v), 3, '#edffff');
      }
    });
  }
}

function leaves(c, u) {
  for (let i = 0; i < 22; i++) {
    const v = wrap(noise(i) + u), a = 6.1 * v + i * 2, r = 13 + noise(i + 41) * 32;
    layer(c, (noise(i + 79) - 0.5) * 302 + 52 * sin(a), 434 * v - 217, sin(a) + v * 4, sin(v * PI), () => {
      c.scale(0.23 + abs(cos(a)) * 0.74, 1);
      const tone = [sun, '#ff6435', '#ff9931', '#e64627'][i % 4];
      const fill = gradient(c, -r, r, '#ffe58c', tone, '#a93619');
      path(c, fill, 0, 0,-r,.21*r,-.48*r,.48*r,-.6*r,.39*r,-.09*r,.86*r,-.3*r,.69*r,.03*r,r,.1*r,.42*r,.47*r,.5*r,.67*r,0,.58*r,-.5*r,.67*r,-.42*r,.47*r,-r,.1*r,-.69*r,.03*r,-.86*r,-.3*r,-.39*r,-.09*r,-.48*r,-.6*r,-.21*r,-.48*r);
      path(c, '#853214', 1.4, 0, -r*.8, 0, r*.52, 5, r);
      for (const s of [-1,1]) path(c, '#a5431a', 1, 0,r*.48,s*r*.6,0);
    });
  }
}

function flies(c, u) {
  const a = TAU * u;
  glow(c, 0, 39, 218, '#18755c', 0.4);
  for (let i = 0; i < 39; i++) {
    const v = noise(i + 34), x = sin(i + v) * 172 + 27 * sin(a + i), y = 343 * v - 167 + 24 * cos(a + i * 5);
    const k = 0.21 + 0.79 * pulse(wrap(2 * u + noise(i))), r = 1.4 + noise(i + 98) * 4;
    glow(c, x, y, r * 11, '#b6f535', k * 0.7);
    glow(c, x, y, r * 3, '#f7ff53', k);
    oval(c, x, y, r * k, r * k * 1.36, '#fdffbe');
    if (r > 4.2) for (const d of [-1,1]) oval(c, x + d * 4, y - 5, 2.9, 6, '#ebffc671', d * (0.72 + 0.42 * cos(a * 12 + i)));
  }
}

function flow(c, u) {
  const a = u * TAU;
  glow(c, 0, 0, 213, '#334bd9', 0.69, 133);
  for (let i = 0; i < 17; i++) {
    const color = [mint, blue, plum, aqua][i % 4];
    const at = v => [-219 + 438 * v, 94 - v * 188 + sin(12 * v + 0.8 * i - a) * (44 + 34 * noise(i)) * sin(v * PI)];
    const p = [], b = wrap(u + noise(i));
    for (let j = 0; j <= 64; j++) p.push(...at(j / 64));
    path(c, color + '90', 1.7 + noise(i) * 2.9, ...p);
    for (let j = 0; j < 13; j++) {
      const v = b - j * 0.006;
      if (v <= 0) break;
      oval(c, ...at(v), 4 - j * 0.26, 4 - j * 0.26, color);
    }
    glow(c, ...at(b), 29, color, 0.8);
    oval(c, ...at(b), 2.7, 2.7, pearl);
  }
  for (const sign of [-1,1]) star(c, sign * 218, -sign * 94, 27, ice, -0.3);
}

function burst(c, u) {
  const radius = 23 + 177 * sqrt(u);
  glow(c, 0, 0, radius, '#2faeff', 0.96 - u * 0.48);
  for (let i = 0; i < 3; i++) {
    const v = wrap(u + i / 3), r = 24 + 181 * sqrt(v);
    layer(c, 0, 0, 0, sin(PI * v), () => {
      ring(c, 0, 0, r, r, '#5a93ff4f', 22 - 14 * v);
      ring(c, 0, 0, r, r, ice, 6 - v * 5);
      for (let j = 0; j < 12; j++) ring(c, 0, 0, r * 0.96, r * 0.96, pearl, 2.5, j * 0.53 + v, noise(j) * 0.39);
    });
  }
  for (let i = 0; i < 59; i++) {
    const a = i * 2.4, v = wrap(u * 2 + noise(i)), r = 51 + v * 167;
    layer(c, 0, 0, a, sin(v * PI), () => path(c, i % 3 ? aqua : pearl, 0, r,0,r-54,1+noise(i)*3,r-29,0,r-54,-2));
  }
  star(c, 0, 0, 64 + 18 * cos(TAU * u), pearl, 0.05, 8, 0.24);
}

function trail(c, u) {
  const at = v => [170 * cos(v * TAU), 134 * sin(2 * v * TAU)];
  for (let i = 90; i >= 0; i--) {
    const v = i / 90, [x,y] = at(u - 0.62 * v), s = (1 - v) * 15;
    const color = v > 0.62 ? '#a343f6' : v > 0.36 ? '#fa539b' : v > 0.14 ? amber : sun;
    glow(c, x, y, 6 + s * 3, color, 0.36);
    path(c,color,2+s*1.22,x,y,...at(u - 0.62 * (i+1)/90));
    star(c,x + sin(i*7) * 53*v,y + cos(i*37)*72*v,s*0.94,color,i);
  }
  glow(c,...at(u),73,sun,1);
  star(c,...at(u),55,pearl,0.2);
}

function portal(c, u) {
  const a = u * TAU;
  glow(c, 0, 0, 201, '#762cff', 0.94, 225);
  for (let i = 0; i < 14; i++) {
    const v = wrap(u + i / 14), w = 118 * v ** 0.45, h = 172 * v ** 0.45;
    ring(c,0,0,w,h,'#967bfc70',4);
    ring(c,0,0,w,h,i%2?mint:plum,3,7*v+a,2.3);
  }
  for (let i = 0; i < 28; i++) {
    const b = TAU*i/28+a, v = sin(i+a);
    shard(c,140*cos(b),190*sin(b),9+v*6,b+PI/2,ice,blue);
  }
  ring(c,0,0,119,173,ice,4);
  ring(c,0,0,124,180,plum,2);
  for (const d of [-1,1]) {
    glow(c,d*119*cos(a),d*173*sin(a),66,aqua);
    star(c,d*119*cos(a),d*173*sin(a),32);
  }
  ring(c,0,182,169,24,'#b58cfc99',3);
  glow(c,0,182,182,plum,0.8,26);
}

function dissolve(c, u) {
  const p = 0.5 - 0.5 * cos(TAU * u);
  glow(c, 0,0,205,plum,0.58);
  for (let i = -10; i <= 10; i++) for (let j = -10; j <= 10; j++) {
    if (abs(i)+abs(j)>10) continue;
    const n = i * 26 + j, d = noise(n);
    const v = Math.max(0, Math.min(1,p * 1.68 - (j + 10) / 17 + d * 0.25));
    const x = 13*i + v*(112*d-25), y = j*16 - v*(28+60*noise(81+n));
    layer(c,x,y,PI/4+v*d*6,1-v,()=>{
      const s = 9*(1-v);
      c.fillStyle = v>0 ? pearl : j < -abs(i)*0.32 ? ice : i<0 ? '#6993ff' : plum;
      c.fillRect(-s/2,-s/2,s,s);
      if (v>0) glow(c,0,0,19,plum,0.6);
    });
  }
  const y = p * 307 - 160;
  glow(c,9,y,177,aqua,0.87,28);
  star(c,12,y,22,pearl,0.15);
}

function gem(c, x, y, s, tone) {
  layer(c, x, y, 0, 1, () => {
    c.scale(s,s);
    glow(c,0,0,119,tone,0.75);
    path(c, tone, 0, -76,-19,-41,-56,41,-56,76,-19,0,69);
    path(c, '#ffffff88', 0,-76,-19,-41,-56,-26,-19,0,-56,37,-19,41,-56,76,-19);
    path(c, '#28256368', 0, 76,-19,0,69,37,-19);
    path(c, '#ffffff51',0,-76,-19,-26,-19,0,69);
    path(c, '#fffde9ad',2.8,-76,-19,-41,-56,41,-56,76,-19,0,69,-76,-19,76,-19);
    star(c,-37,-39,23);
  });
}
function pickup(c, u) {
  const a = u*TAU;
  twinkles(c,u,21,ice);
  glow(c,0,116,171,aqua,0.66,39);
  ring(c,0,119,129,29,mint,3);
  for(let i=0;i<16;i++) {
    const v = wrap(u+noise(i)), x = 121*sin(i*4);
    layer(c,x,118-219*v,0,sin(PI*v),()=>path(c,gradient(c,0,96,ice,'#42ffd100'),3,0,0,0,96));
  }
  gem(c,0,-26+20*cos(a),1.16,mint);
}
function level(c,u) {
  twinkles(c,u,24,sun);
  glow(c,0,0,200,amber,0.72);
  for(let i=0;i<4;i++){
    const v = wrap(u+i/4);
    layer(c,0,161-342*v,0,sin(PI*v),()=>{
      path(c,gradient(c,-70,48,pearl,sun,amber),0,-117,0,0,-69,117,0,117,45,0,-19,-117,45);
      path(c,pearl,3,-117,0,0,-69,117,0);
    });
  }
  for(const s of [-1,1]) {
    path(c,gradient(c,-172,155,'#ffdb6b00',sun,'#ffaa3300'),3,s*132,-172,s*132,155);
    shard(c,s*132,-94+53*sin(u*TAU),25,0,pearl,sun);
  }
}
function fusion(c,u) {
  const a = TAU*u, k = pulse(u), r = 154*(1-k);
  twinkles(c,u,24,plum);
  for (const sign of [-1,1]) {
    const color = sign>0?mint:plum;
    const theta = a + (sign>0 ? 0 : PI);
    for (let i=0;i<32;i++) {
      const z = theta-i*0.042;
      oval(c,(r+i*1.5)*cos(z),(r+i*1.5)*sin(z),9-i*0.27,9-i*0.27,color);
    }
    gem(c,r*cos(theta),r*sin(theta),0.66,color);
  }
  glow(c,0,0,178,pearl,k);
  gem(c,0,0,1.27*k,sun);
  star(c,0,0,203*k**6,pearl,a);
}

function combo(c,u) {
  const a = TAU*u;
  for(let i=0;i<41;i++) {
    const v = wrap(noise(i)+u*3);
    layer(c,0,0,i*2.4,sin(PI*v),()=>path(c,i%2?amber:sun,0,130+v*96,0,99+v*96,5,66+v*96,0));
  }
  layer(c,0,0,-0.17,1,()=>{
    star(c,0,0,168,'#a42550',0,11,0.6);
    star(c,0,0,143,'#f05538',0,11,0.56);
    for(let i=0;i<3;i++){
      const x=i*75-77, y=sin(a*3-i)*7;
      layer(c,x,y,0,1,()=>{
        path(c,'#441348',0,-57,109,-16,-49,63,-109,12,55);
        path(c,gradient(c,-100,97,pearl,sun,amber),0,-53,96,-13,-54,62,-114,8,44);
        path(c,pearl,0,-53,96,-13,-54,62,-114,3,-38);
      });
    }
  });
}
function reward(c,u) {
  const k=0.55+0.45*pulse(u);
  twinkles(c,u,31,sun);
  glow(c,0,-18,197,amber,0.9);
  for(let i=0;i<23;i++){
    const a = TAU*i/23+u*TAU/23;
    layer(c,0,0,a,0.32,()=>path(c,gradient(c,-190,0,'#ff903800',sun),0,0,0,-16,-190,16,-190));
  }
  layer(c,0,-12+68*(1-k),0,1,()=>{
    ring(c,0,0,105,105,amber,13);
    oval(c,0,0,102,102,gradient(c,-99,100,pearl,sun,'#dd6629'));
    ring(c,0,0,85,85,'#ac4c23',6);
    ring(c,0,0,82,82,'#ffe489',3);
    star(c,0,6,71,'#b55621',0,5,0.52);
    star(c,0,0,71,gradient(c,-71,66,pearl,sun),0,5,0.52);
    star(c,71,-74,36*k);
  });
}
function status(c,u) {
  const a = TAU*u, b = pulse(u);
  const tone = '#55eed8';
  twinkles(c,u,17,tone);
  glow(c,0,0,212,tone,0.56);
  for(let i=0;i<6;i++) ring(c,0,0,172,172,tone,4,a+i*PI/3,0.84);
  for(const s of [-1,1]) {
    const p=[0,-132,118*s,-82,97*s,48,64*s,100,0,142];
    path(c,gradient(c,-132,142,tone,s===1?'#185993':'#2779ac','#14254c'),0,...p);
    path(c,ice,6,...p);
  }
  star(c,0,-10,62*(1-abs(2*b-1))**4,pearl,a);
  layer(c,0,-7,-0.7*b,Math.max(0, 1-2*b),()=>{
    path(c,pearl,15,-46,49,38,-35);
    path(c,pearl,15,-27,-35,38,-35,38,30);
  });
  layer(c,0,-7,0.7*(1-b),Math.max(0, 2*b-1),()=>{
    path(c,pearl,16,-54,0,-14,42,55,-39);
  });
}

function item(group,id,name,paint) {
  return {group,id,name,draw(ctx,t) {
    ctx.save();
    try {
      ctx.translate(256,256); ctx.lineJoin='round'; ctx.lineCap='round';
      paint(ctx,wrap(t/2.4));
    } finally {ctx.restore();}
  }};
}

export const items = [
  item('nature','rain','雨滴',rain), item('nature','snow','飘雪',snow),
  item('nature','cloud','流云',cloud), item('nature','mist','薄雾',mist),
  item('nature','waterfall','瀑布',cascade), item('nature','waves','波浪',waves),
  item('nature','leaves','落叶',leaves), item('nature','fireflies','萤火虫',flies),
  item('effects','energy-flow','能量流',flow), item('effects','shockwave','冲击波',burst),
  item('effects','particle-trail','粒子拖尾',trail), item('effects','portal','传送',portal),
  item('effects','dissolve','消散',dissolve),
  item('feedback','pickup','拾取',pickup), item('feedback','level-up','升级',level),
  item('feedback','fusion','合成',fusion), item('feedback','combo','连击',combo),
  item('feedback','reward','奖励',reward), item('feedback','status-change','状态变化',status),
];
