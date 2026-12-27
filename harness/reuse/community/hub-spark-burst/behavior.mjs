export function sparkBurst(seed,count,speed,seconds) {
  if (!(seconds>=0 && seconds<=2)) throw RangeError('seconds');
  const sparks=[];
  let state=seed>>>0;
  const R=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296);
  function burst(x, y, z, color, n = 24, speed = 6) {
    for (let i = 0; i < n && sparks.length < 400; i++) {
      const a = R() * Math.PI * 2, e = R() * 0.9 + 0.3;
      sparks.push({ x, y, z, vx: Math.cos(a) * speed * Math.cos(e), vy: speed * Math.sin(e) + 2, vz: Math.sin(a) * speed * Math.cos(e), life: 1, color });
    }
  }
  burst(0,0,0,0xffaa00,count,speed);
  for(let t=0;t<seconds;t+=1/60){
    const dt=Math.min(1/60,seconds-t);
      for (let i = sparks.length - 1; i >= 0; i--) {
        const p = sparks[i];
        p.life -= dt * 0.9; p.vy -= 14 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (p.y < 0.2) { p.y = 0.2; p.vy *= -0.4; p.vx *= 0.7; p.vz *= 0.7; }
        if (p.life <= 0) { sparks.splice(i, 1); continue; }
      }
  }
  return sparks;
}
