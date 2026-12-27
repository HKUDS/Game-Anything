// 1440 × 810 matte paintings. Pass a callback for each static or moving layer.
export function paint(canvas,build){
 const W=1440,H=810,{sin,cos,PI,abs,floor}=Math
 canvas.width=W;canvas.height=H
 let g=canvas.getContext('2d'),seed=287,tx=.5,ty=.5,x=.5,y=.5,t=0,q=0,open=false
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const R=(a=1,b)=>b===undefined?rand()*a:a+rand()*(b-a)
 function n(count,f){for(let i=0;i<count;i++)f(i,i/count*PI*2)}
 function group(x,y,s,fn,a=0,h=s){g.save();g.translate(x,y);g.rotate(a);g.scale(s,h);fn();g.restore()}
 function grad(y,b,...colors){const l=g.createLinearGradient(0,y,0,b);colors.forEach((c,i)=>l.addColorStop(i/(colors.length-1),c));return l}
 function rect(x,y,w,h,c){g.fillStyle=c;g.fillRect(x,y,w,h)}
 function p(d,c,l,w=1){const path=typeof d==='string'?new Path2D(d):d
 if(c){g.fillStyle=c;g.fill(path)}
 if(l){g.lineWidth=w;g.strokeStyle=l;g.stroke(path)}}
 function line(c,w,...points){const path=new Path2D();for(let i=0;i<points.length;i+=2)path.lineTo(points[i],points[i+1]);p(path,null,c,w)}
 function o(x,y,r,c,h=r,l,w){const path=new Path2D();path.ellipse(x,y,r,h,0,0,PI*2);p(path,c,l,w)}
 function glow(x,y,s,c,a=1){
 const l=g.createRadialGradient(x,y,0,x,y,s);l.addColorStop(0,c);l.addColorStop(1,c+'00')
 g.save();g.globalAlpha*=a;g.globalCompositeOperation='lighter';rect(x-s,y-s,s*2,s*2,l);g.restore()
 }
 function layer(fn,w=W,h=H){
 const tmp=document.createElement('canvas');tmp.width=w;tmp.height=h
 const old=g;g=tmp.getContext('2d');fn();g=old;return tmp
 }
 function image(img,...args){g.drawImage(img,...args)}
 function clip(d,fn){g.save();g.clip(new Path2D(d));fn();g.restore()}
 function ridge(y,amp,c,f=130){
 const d=new Path2D();d.moveTo(-20,H)
 let k=0
 for(let x=-20;x<W+24;x+=2){k=.94*k+R(-3,3);d.lineTo(x,y+amp*(sin(x/f)+.3*sin(x*.033)+.13*sin(x*.051))+k)}
 d.lineTo(W+20,H);p(d,c)
 }
 function dust(t,col,count,dx,dy,s=3){
 n(count,i=>o(((i*237.7+dx*t*(.65+.35*cos(i)))%1490+1490)%1490-25,((i*101.1+dy*t*(.62+.38*sin(i)))%880+880)%880-35,s*(.57+.42*sin(i+t)),col))
 }
 function reflect(y,t,opacity=.6){
 g.save();g.globalAlpha=opacity
 for(let i=0;i<H-y;i+=2){
 const d=(sin(i*.43+t*2)+sin(i*1.65-t)*.7)*(.8+i*.065)
 g.drawImage(canvas,0,y-i-2,W,2,d,y+i,W,2)
 }
 g.restore()
 }
 function label(str,x,y,sz,c,font='serif'){g.fillStyle=c;g.font='bold '+sz+'px '+font;g.fillText(str,x,y)}
 const frame=build({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})
 const grain=layer(()=>n(155000,()=>rect(R(W),R(H),R(3),R(2),R()<.5?'#ffedc520':'#120f232a')))
 return {draw(dt){
 t+=dt;const k=1-Math.exp(-dt*4)
 x+=(tx-x)*k;y+=(ty-y)*k;q+=(Number(open)-q)*k
 frame(t,q,x,y);image(grain,0,0)
 },walk(u,v=.5){tx=u;ty=v},action(){return open=!open},get state(){return {x,y,q,open}}}
}
