// Normalized time and seeded paths let preview, replay and sprite export share a frame.
export const effects = ['stardust','splash','petals','confetti'];
const tau=Math.PI*2;
export function drawEffect(c,kind,t,x,y,size,seed=71){
  if(!effects.includes(kind)) throw new Error('Unknown effect');
  if(t<0||t>=1)return;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const ease=1-(1-t)**3, fade=Math.min(1,t*16,(1-t)*3);
  c.save();
  c.translate(x,y);c.scale(size/600,size/600);
  function glow(x,y,r,color){
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');
    c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
  }
  c.globalAlpha=fade;
  if(kind==='stardust'){
    c.globalCompositeOperation='lighter';
    glow(0,0,150,'#ee8a303a');
    for(let i=0;i<460;i++){
      const lane=i%3, u=rand(), r=(18+225*u)*ease, a=lane*tau/3 + u*3.1 - 4*t + (rand()-.5)*(.04+u*u*.86);
      const px=r*Math.cos(a),py=r*Math.sin(a)*.82;
      const s=(1+rand()**5*4)*(.55+.45*Math.cos(t*21+i));
      c.globalAlpha=fade*(1-u*.65);
      glow(px,py,3+s*4,'#ffa93299');
      c.fillStyle='#fff1bc';
      c.beginPath();c.arc(px,py,.5+s*.55,0,tau);c.fill();
      if(i%27===0){
        c.save();c.translate(px,py);c.rotate(.24);
        c.beginPath();c.moveTo(0,-6*s);c.quadraticCurveTo(0,0,4*s,0);
        c.quadraticCurveTo(0,0,0,6*s);c.quadraticCurveTo(0,0,-4*s,0);
        c.quadraticCurveTo(0,0,0,-6*s);c.fill();c.restore();
      }
    }
    glow(0,0,82*(1-t),'#fff2aacc');
  } else if(kind==='splash'){
    for(let i=0;i<6;i++){
      const age=t-i*.063;
      if(age<0)break;
      const r=260*Math.sqrt(age);
      c.lineWidth=1+5*(1-age);
      c.globalAlpha=fade*(1-age);
      c.strokeStyle=i%2?'#60cddf':'#e7fffb';
      c.beginPath();c.ellipse(0,12,r,r*.26,0,i*2,i*2+5.5);c.stroke();
    }
    for(let i=0;i<110;i++){
      const a=rand()*tau,v=50+rand()*200,h=24+rand()**2*211;
      const u=t/(.4+h/390), s=1+rand()**4*8;
      if(u>=1)continue;
      c.save();c.globalAlpha=fade*(1-u**4);
      c.translate(v*u*Math.cos(a),v*u*.23*Math.sin(a)-4*h*u*(1-u));
      c.rotate(Math.atan2(-v*Math.cos(a),h*4*(2*u-1)));
      c.fillStyle='#65dce8';c.beginPath();c.ellipse(0,0,s,s*(1+2*Math.abs(2*u-1)),0,0,tau);c.fill();
      c.fillStyle='#eaffff';c.beginPath();c.arc(-s*.32,-s*.4,s*.47,0,tau);c.fill();c.restore();
    }
  } else {
    const flower=kind==='petals';
    const colors=flower?['#ffadb0','#ffd4be','#fff1d5','#ef7883']:['#ffc758','#ee604d','#3ccaba','#fff0ac','#8982e6'];
    for(let i=0;i<92;i++){
      const a=rand()*tau, r=rand()**.6*218, s=4+rand()**2*14;
      const phase=a+t*(flower?4:0), spin=a+t*(6+rand()*10);
      c.save();
      c.translate(Math.cos(phase)*r*ease,Math.sin(phase)*r*ease*.65 + (flower?90*t*t-40:360*t*t-282*t));
      c.rotate(spin);c.scale(s,s*Math.cos(spin*.73));
      c.fillStyle=colors[i%colors.length];
      if(flower){
        c.beginPath();c.moveTo(-1,0);c.bezierCurveTo(-.1,-1,1,-.65,1,-.18);
        c.lineTo(.76,0);c.bezierCurveTo(1.4,.55,.08,1,-1,0);c.fill();
        c.fillStyle='#fff8e97a';c.beginPath();c.moveTo(-1,0);c.quadraticCurveTo(.3,-.35,.76,0);c.fill();
      }else{
        c.fillRect(-.9,-.36,1.8,.72);c.fillStyle='#ffffff66';c.fillRect(-.9,-.36,.72,.72);
      }
      c.restore();
    }
  }
  c.restore();
}

export function renderSheet(sheet,kind){
  sheet.width=1536;
  sheet.height=1152;
  const c=sheet.getContext('2d');
  for(let i=0;i<12;i++){
    drawEffect(c,kind,(i+.5)/12,192+384*(i%4),192+384*Math.floor(i/4),384);
  }
}
