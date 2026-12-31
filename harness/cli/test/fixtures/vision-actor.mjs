// Original local fixture. Tapered links and ellipsoids with orthographic shading.
const w=720,h=1080,skin=[212,148,99],pants=[64,80,101],tee=[65,137,119],hair=[60,35,27],white=[249,242,226];
for(let frame=0;frame<12;frame++){
 const buf=Buffer.alloc(w*h*3,223),depth=new Float32Array(w*h).fill(-200);
 function link(x,y,x2,y2,r,t,z,c,scale=1){
   const dx=x2-x,dy=y2-y,l=dx*dx+dy*dy||1,R=Math.max(r,t);
   for(let j=Math.max(0,Math.floor(Math.min(y,y2)-R));j<Math.min(h,Math.max(y,y2)+R);j++)
   for(let i=Math.max(0,Math.floor(Math.min(x,x2)-R));i<Math.min(w,Math.max(x,x2)+R);i++){
     const a=Math.max(0,Math.min(1,((i-x)*dx+(j-y)*dy)/l));
     const d=r+(t-r)*a,u=(i-x-dx*a)/d,v=(j-y-dy*a)/d;
     if(u*u+v*v>1)continue;
     const n=Math.sqrt(1-u*u-v*v),k=w*j+i;
     if(depth[k]>=z+n*d*scale)continue;
     depth[k]=z+n*d*scale;
     for(let p=0;p<3;p++)buf[3*k+p]=Math.min(255,c[p]*(.47+.56*n-.15*u-.18*v));
   }
 }
 const C=(x,y,r,z,c)=>link(x,y,x,y,r,r,z,c);
 link(360,468,360,546,99,91,0,pants);
 for(const s of [-1,1]){
  const x=360+s*56;
  link(x,520,x+s*20,758,61,40,0,pants);link(x+s*20,746,x+s*38,970,40,29,0,pants);
  link(x+s*36,967,x+s*64,1000,28,26,8,hair);
  const a=360+s*112,b=a+s*56,dy=s===1?frame*0.105:0;
  const m=b+s*143*Math.sin(dy+.36),n=420+143*Math.cos(dy+.36);
  link(a,266,b,420,40,29,4,skin);link(b,420,m,n,29,18,6,skin);link(m,n,m+s*12,n+40,21,19,9,skin);
  link(a,265,a+s*28,338,42,39,16,tee);
 }
 link(360,310,360,478,123,103,15,tee,.84);
 link(280,263,440,263,58,58,14,tee);
 link(360,156,360,220,31,34,49,skin);
 link(360,108,360,162,61,43,68,skin);
 for(const s of [-1,1]){
  C(360+s*57,129,11,67,skin);C(360+s*62,96,10,75,hair);
  const x=360+s*25;
  link(x-11,107,x+11,106,4,4,131,hair);
  link(x-10,119,x+10,119,5,5,132,white);
  C(x,119,5,139,hair);C(x-1,117,1.5,144,white);
 }
 link(360,67,367,75,50,43,107,hair);
 link(315,81,342,56,17,28,113,hair);
 link(360,123,360,146,4,9,128,skin);
 link(343,166,377,166,4,4,121,[128,53,41]);
 link(350,166,370,166,2+frame*.36,2+frame*.36,128,[65,30,22]);
 process.stdout.write(buf);
}
