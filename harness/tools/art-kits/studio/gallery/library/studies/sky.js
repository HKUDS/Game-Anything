export function still(width,height){
const canvas=document.createElement('canvas');
canvas.width=3840;canvas.height=2160;

canvas.style.width='100%';
const c=canvas.getContext('2d');
c.scale(2,2);
let seed=413;
function R(a=0,b=1){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return a+(b-a)*seed/4294967296}
const {sin,cos,exp,pow,sqrt,abs,floor,min,max}=Math;
const rand=Float32Array.from({length:65536},()=>R(-1,1));
const lerp=(a,b,t)=>a+(b-a)*t;
function noise(x,y){
 let i=floor(x),j=floor(y),a=x-i,b=y-j;
 a*=a*(3-2*a);b*=b*(3-2*b);
 const p=(i+j*317)&65535;
 return lerp(lerp(rand[p],rand[(p+1)&65535],a),lerp(rand[(p+317)&65535],rand[(p+318)&65535],a),b)
}
function fb(x,y,n=7){
 let v=0,s=1;
 for(let k=0;k<n;k++){v+=s*noise(x,y);let t=x;x=1.75*x+1.16*y;y=1.75*y-1.16*t;s*=.53}
 return v;
}
function grad(y,Y,colors){
 let g=c.createLinearGradient(0,y,0,Y);
 colors.forEach((s,i)=>g.addColorStop(i/(colors.length-1),s));return g
}
function box(x,y,w,h,col){c.fillStyle=col;c.fillRect(x,y,w,h)}
function line(x,y,X,Y,col,w=1){c.strokeStyle=col;c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke()}
function dot(x,y,r,col){c.beginPath();c.arc(x,y,r,0,6.284);c.fillStyle=col;c.fill()}
function glow(x,y,r,col){
 const g=c.createRadialGradient(x,y,0,x,y,r);
 g.addColorStop(0,col);g.addColorStop(1,col.slice(0,7)+'00');dot(x,y,r,g)
}
box(0,0,1920,1080,grad(0,805,['#142d89','#146cd5','#44bfee','#ffdcba','#ffaa86']));
const sky=c.getImageData(0,0,3840,1600),d=sky.data;
function mass(x,y){
 const a=(x-1310)/255,b=(y-460)/326;
 return max(1-a*a-b*b,1-((x-1440)/136)**2-((y-204)/158)**2,1-((x-1140)/132)**2-((y-360)/111)**2,1-((x-1620)/250)**2-((y-564)/234)**2,
  1-((x-1060)/240)**2-((y-593)/140)**2,1-((x-370)/416)**2-((y-626)/156)**2,
  1-((y-725)/70)**2)+.73*fb(x/126,y/113)
}
for(let j=0;j<1600;j++)for(let i=0;i<3840;i++){
 const x=i*.5,y=j*.5,k=(j*3840+i)*4;
 let m=mass(x,y),v=fb(x/200,(y+.13*x)/19,5);
 const t=fb(x/380,(y+.15*x+.000057*x*x)/48,6);
 const haze=max(0,t-.19)*.31+max(0,v-.45)*.17;
 for(let a=0;a<3;a++)d[k+a]=lerp(d[k+a],255,haze);
 if(m<-.12)continue;
 const l=mass(x-12,y-11),h=mass(x-39,y-48);
 const light=.42*(m-l)+.55*(m-h)+.57-.32*m+v*.077;
 const f=min(1,max(0,light*1.5+.15)),g=min(1,max(0,(y-220)/480));
 const shade=[105+77*g,157-7*g,229-24*g],lit=[255,255-42*g,254-88*g];
 const edge=max(0,1-abs(m)*9);
 for(let a=0;a<3;a++)d[k+a]=lerp(d[k+a],lerp(shade[a],lit[a],f)+edge*26,min(1,max(0,m*40+.25)));
}
c.putImageData(sky,0,0);
for(let layer=0;layer<4;layer++){
 const col=['#bb8fb2','#8888ba','#656fa1','#494f84'][layer];
 for(let x=0;x<1920;x++){
  const y=680+layer*46-abs(x-780)*.085-42*fb(x/238,layer*3.7,6);
  box(x,y,1,500,col)
 }
}
for(let l=0;l<6;l++){
 for(let x=-10;x<1920;){
  const w=R(12,30)*(l+1),y=736+l*63-R(0,45+l*16)-(R()<.12?R(30,155):0),h=R(3,9);
  const col=['#ac91af','#907da4','#786d9d','#555888','#3b4276','#242955'][l];
  box(x,y,w,380,col);box(x+w*.2,y-h,w*.31,h,col);
  box(x,y,w,1,'#ffd0aa');
  box(x,y,w*.21,360,x>795?'#ffbf9a80':'#3826564d');
  if(R()<.42){
   line(x+3,y,x+3,y-34,col,1);
   for(let z=0;z<5;z++)line(x-3,y-31+z*3,x+9,y-31+z*3,col,.8)
  }
  for(let i=x+1;i<x+w-2;i+=3+l*1.8)for(let j=y+4;j<1060;j+=6+l*2)
    box(i,j,2+l,2+l,R()<.06?'#ffe9a7':R()<.28?'#a0ebff60':'#0d17514d');
  x+=w+R(0,5)
 }
}
const ink='#141a42',rim='#ee9579';
function wire(x,y,X,Y,sag,w,color=ink){
 c.beginPath();c.moveTo(x,y);c.quadraticCurveTo((X+x)/2,(y+Y)/2+sag,X,Y);c.lineWidth=w;c.strokeStyle=color;c.stroke()
}
for(let [x,y,s] of [[1690,344,.63],[305,105,1]]){
 c.save();c.translate(x,y);c.scale(s,s);
 box(-12,0,24,1600,ink);box(9,0,2,1600,rim);
 for(let i=20;i<850;i+=53)box(-14,i,28,5,'#333558');
 for(let j of [54,112,289,370]){
  box(-104,j,208,8,ink);box(-104,j,208,1.6,rim);
  for(let sign of [-1,1]){
   line(0,j+61,sign*74,j+5,ink,4);
   for(let k of [45,94]){
    box(sign*k-2,j-25,4,27,ink);
    for(let a=0;a<4;a++)box(sign*k-6,j-22+a*5,12,3.5,ink)
   }
  }
 }
 for(let a of [-72,15]){
  box(a,168,56,89,ink);box(a+45,170,8,81,'#464065');
  for(let k of [164,172,238,254])box(a-4,k,64,4,ink);
  wire(a+15,170,a+35,113,63,3)
 }
 for(let j=0;j<24;j++){
  let a=R(20,110),y=R(120,385);wire(-a,y,a*.43,y-22,R(25,160),R(.7,2))
 }
 c.restore()
}
for(let j=0;j<12;j++){
 let x=305+[-94,-45,45,94][j%4],y=105+[32,91,268,349][floor(j/3)];
 wire(-350,y-265,x,y,140+j*4,R(2,5));
 wire(x,y,1690+(x-305)*.63,344+(y-105)*.63,156+(j%3)*42,R(1,3));
 wire(1690+(x-305)*.63,344+(y-105)*.63,2190,284+(y-105)*.45,99,2)
}
for(let j=0;j<29;j++){
 let x=R(160,769),y=300+.31*x+R(-35,42),w=R(3,10);
 wire(x-w,y-3,x,y,-4,1.6);wire(x,y,x+w,y-2,-6,1.6)
}
for(let x=-20;x<=1940;x+=31){
 const y=848-.043*x;
 box(x,y,4,358,ink);
 if((x+20)%248===0){box(x-6,y,14,340,ink);box(x+5,y,2,330,rim)}
}
for(let y of [848,876,1014]){
 line(-20,y,1940,y-84,ink,12);
 line(-20,y-6,1940,y-90,rim,2)
}
c.globalCompositeOperation='screen';
glow(792,599,670,'#ff522caa');glow(792,599,330,'#ff8c47ee');
glow(792,599,120,'#ffbd5dff');glow(792,599,51,'#fff595ff');dot(792,599,25,'#fffde4');
for(let i=0;i<15;i++){const t=R(-1.6,1.8);glow(960+168*t,540-59*t,R(3,41),'#77c6ff30')}
c.globalCompositeOperation='source-over';

const output=document.createElement('canvas');
output.width=width;
output.height=height;
output.getContext('2d').drawImage(canvas,0,0,width,height);
return {frame:()=>output};
}
