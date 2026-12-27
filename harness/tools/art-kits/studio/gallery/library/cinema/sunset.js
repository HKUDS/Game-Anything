// Standalone browser script. Append the 4K frame to the current document.
const canvas=document.createElement('canvas');
canvas.width=3840;canvas.height=2160;

canvas.style.width='100%';
let c=canvas.getContext('2d');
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
function layerCanvas(){
 const layer=document.createElement('canvas');
 layer.width=3840;layer.height=2160;
 c=layer.getContext('2d');c.scale(2,2);return layer;
}
const city=layerCanvas();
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
const poles=layerCanvas();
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
const fence=layerCanvas();
for(let x=-20;x<=1940;x+=31){
 const y=883-.043*x;
 box(x,y,4,358,ink);
 if((x+20)%248===0){box(x-6,y,14,340,ink);box(x+5,y,2,330,rim)}
}
for(let y of [883,911,1049]){
 line(-20,y,1940,y-84,ink,12);
 line(-20,y-6,1940,y-90,rim,2)
}
const flock=Array.from({length:29},()=>[R(-182,390),R(-47,52),R(4,12),R(0,10)]);
function car(k){
 const car=layerCanvas();
 c.fillStyle=grad(6,196,['#ffecbe','#b28080','#403864','#363358','#141a42']);
 c.beginPath();c.roundRect(4,0,770,189,22);c.fill();
 box(6,44,767,5,'#ef9d76');box(6,52,767,7,'#c85556');
 box(6,138,767,19,'#8c394e');box(6,139,767,2,rim);
 box(9,182,763,24,ink);
 for(let x=64;x<765;x+=119){
  box(x,-15,86,16,ink);box(x,-16,86,3,rim);
  for(let j=0;j<9;j++)box(x+j*9,-11,5,9,'#403557');
 }
 for(const x of [30,255,480,705]){
  box(x,38,61,141,ink);box(x+2,40,57,137,'#47405e');box(x+30,40,2,137,ink);
  for(let j=0;j<2;j++){
   box(x+6+29*j,65,21,54,'#fba868');box(x+6+29*j,74,21,37,'#ffc791');
   box(x+6+29*j,115,21,4,'#9f646b');
  }
  if(x>700)break;
  for(let i=0;i<2;i++){
   const X=x+71+i*77;
   box(X-4,60,80,70,ink);box(X,64,72,62,grad(64,126,['#fff8ad','#ffc796','#bc7175']));
   box(X,71,72,3,'#895555');
   for(let j=0;j<3;j++){
    const a=X+8+j*22;
    line(a,70,a,82,'#825465',1);dot(a,84,3,'#ae7269');
    if(R()<.48)continue;
    const y=R(92,114);
    dot(a+3,y,7,ink);box(a-5,y+7,17,119-y,ink);
   }
   box(X,64,72,6,'#fff4bb');
   box(X,64,7,62,'#ffede257');
   line(X,112,X+71,112,ink,2)
  }
 }
 for(const x of [121,650]){
  box(x-56,193,116,15,ink);
  for(const s of [-1,1])dot(x+36*s,202,13,ink);
 }
 if(k%2){
  line(265,0,225,-52,ink,6);line(225,-52,285,-102,ink,5);line(219,-102,342,-102,ink,4)
 }
 box(0,192,780,7,ink);
 if(!k){box(755,146,16,10,'#fffedf');glow(763,151,80,'#fff2aecf')}
 if(k===4){box(9,147,11,8,'#ff3535');glow(13,151,50,'#ff4343cd')}
 return car;
}
const cars=Array.from({length:5},(_,i)=>car(i));
export function movie(w,h){
 const output=document.createElement('canvas');output.width=w;output.height=h;
 c=output.getContext('2d');c.scale(w/1920,h/1080);
 function layer(src,x,y,scale){c.drawImage(src,x,y,1920*scale,1080*scale)}
 return {frame(t,i,u){
  c.save();
  const p=u*u*(3-2*u);
  c.translate(0,53*p-45);
  layer(canvas,-72+56*u,-6,1.08);
  layer(city,-22-61*u,0,1.07);
  for(const [x,y,w,k] of flock){
   const X=x+98*t,Y=y+360+39*sin(t*.7+k)+x*.18-6*t,dy=w*.63*cos(t*5.9+k);
   wire(X-w,Y+dy,X,Y,-w*.63,1.6);wire(X,Y,X+w,Y+dy,-w*.7,1.8)
  }
  layer(poles,-19-151*u,1,1.12);
  c.save();c.translate(-198*p,790);c.transform(1,-.043,0,1,0,0);
  box(-100,0,2400,63,ink);box(-100,2,2400,5,rim);
  for(let j=0;j<8;j++)box(10+j*342,47,51,381,ink);
  for(let j=0;j<4;j++)line(0,-181+j*3,2500,-181+j*3,ink,1.3);
  for(let j=0;j<5;j++){
   const X=-1310+t*477-j*457;
   if(X>2250||X< -460)continue;
   c.drawImage(cars[j],0,0,1560,438,X,-122,452,127);
   if(j%2){
    line(X+153,-122,X+126,-150,ink,3);
    line(X+126,-150,X+166,-181,ink,3);
    line(X+131,-181,X+197,-181,ink,2);
   }
  }
  c.restore();
  c.globalCompositeOperation='screen';
  const x=840-46*u,y=573+34*u;
  glow(x,y,620,'#ff502da9');glow(x,y,317,'#ff8537ed');
  glow(x,y,120,'#ffbd5dff');glow(x,y,51,'#fff595ff');dot(x,y,25,'#fffde4');
  c.globalCompositeOperation='source-over';
  layer(fence,-355*p,-19,1.21);
  c.globalCompositeOperation='screen';
  for(let j=0;j<12;j++){
   const a=sin(14*j)*2;glow(960+(960-x)*a,540+(540-y)*a,4+24*cos(j)**2,'#77c6ff28');
  }
  c.restore();return output
 }};
}
