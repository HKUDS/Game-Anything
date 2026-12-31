// Deposit Lagrangian parcels into a world-space extinction grid. Each packet
// entrains air on leaving the spray fan and decelerates faster than a drop.
export function mist(T,random){
 const nx=106,ny=72,nz=46,plane=nx*ny;
 const values=new Float32Array(plane*nz),pixels=new Uint8Array(values.length);
 const texture=new T.Data3DTexture(pixels,nx,ny,nz);
 texture.format=T.RedFormat;texture.minFilter=texture.magFilter=T.LinearFilter;
 const {sin,cos,exp,sqrt,floor,PI}=Math;
 const packets=Array.from({length:27600},()=>{
  const az=random(0,PI*2),speed=random(1.3,6.7),fine=random();
  return [random(),speed*cos(az)-1.07,speed*sin(az),random(.11,2.61),random(-.36,.23),random(-.41,.43),fine,random(.9,2.74)];
 });
 function flux(t){return .97+.17*sin(t*6.7)+.12*sin(t*11.9+1.3)+.09*sin(t*19.8)}
 function deposit(t){
  values.fill(0);
  for(const [phase,vx,vz,vy,rx,rz,fine,life] of packets){
   const age=(phase+t/life)%1*life,launch=t-age;
   const drag=.19+.31*fine,ballistic=drag*(1-exp(-age/drag)),drift=age-ballistic;
   const volume=flux(launch-1.493);
   const wind=1.19+.61*sin(launch*1.77)+.22*cos(launch*3.43);
   let x=-.24+rx+vx*ballistic*volume+drift*(wind+.44*sin(vz*1.83+launch*2.17));
   let z=.32+rz+vz*ballistic+drift*(.59+.42*cos(launch*1.83+vx));
   let y=3.79+rx*.43+vy*ballistic*volume-drift*(.51+fine*2.16);
   y+=drift*(.41*cos(x*3.74+launch*2.71)+.31*sin(z*4.23-t*2.13));
   if(x<-.61)y-=Math.min(1.7,(-x-.61)*drift*2.);
   else if(x>.33&&z<1.8)y+=Math.min(.46,x*.39)*Math.min(1,age*4);
   // Coherent rolling structures in the shear layer.
   const a0=.33*Math.min(1,age*2.8);
   x+=a0*cos(4.1*y+2.7*z-2.24*t);
   y+=a0*sin(3.9*x-3.47*t+1.2*z)*.68;
   const X=(x+5.3)*10,Y=(y+.52)*10,Z=(z+1.6)*10;
   const i=floor(X),j=floor(Y),k=floor(Z);
   if(i<1||j<1||k<1||i>=nx-2||j>=ny-2||k>=nz-2)continue;
   const a=X-i,b=Y-j,c=Z-k;
   const m=volume*Math.min(1,age*5)*(1-age/life)*(.21+.79*fine);
   for(let l=0;l<2;l++)for(let n=0;n<2;n++){
    const q=i+(j+n)*nx+(k+l)*plane,w=m*(n?b:1-b)*(l?c:1-c);
    values[q]+=w*(1-a);values[q+1]+=w*a;
   }
  }
  for(let i=plane+nx;i<values.length-plane-nx;i++){
   const v=values[i]*.34+.11*(values[i-1]+values[i+1]+values[i-nx]+values[i+nx]+values[i-plane]+values[i+plane]);
   pixels[i]=255*(1-exp(-v*.49));
  }
  texture.needsUpdate=true;
 }
 return {deposit,texture};
}
