import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const blue='#224067',sky='#61bde1',white='#fff7cd',shade='#866869',red='#d94435',pine='#17686a',gold='#f0ae42'
 const town=layer(()=>{
 rect(0,0,W,H,grad(0,477,'#1467b1',sky,'#e4f8eb'))
 n(320,i=>{const u=720+587*cos(i*33),v=284-161*cos(i*33)**6+R(-38,45);o(u,v,R(40,105),'#fff8dc8c',R(10,83))})
 rect(0,407,W,403,grad(407,H,'#2069a1','#2fafa9',sky))
 n(1500,()=>rect(R(W),R(413,696),R(33),1.7,'#e0fcfaac'))
 for(let x=407;x<1240;x+=137){const y=R(425,530);p('M'+x+' '+y+'l31 -58v58Z',white);rect(x,y,40,6,blue)}
 p('M0 810L630 505H845L1440 810Z','#dcc69e')
 n(18,i=>line(shade,2,0,511+i*i,1440,511+i*i))
 for(const s of [-1,1])group(720,0,s,()=>{
 for(let i=0;i<5;i++)group(153+i*134,531+i*i*16,.34+.45*i,()=>{
 rect(0,-257,218,287,white)
 n(7,j=>rect(j*32,-213,23,83,blue))
 rect(0,-96,208,109,shade)
 n(14,j=>rect(j*15,-91,7,102,blue))
 p('M-52 -207L57 -324H214L307 -207Z',blue)
 n(12,j=>line('#5292ae',4,51+j*14,-320,21*j-45,-210))
 line(blue,7,-32,-207,-32,-123)
 o(-32,-118,26,red,34)
 for(let j=0;j<4;j++)rect(-54,-136+j*12,44,3,shade)
 })
 for(const u of [263,566]){
 line(blue,12,u,114,u,667)
 line(blue,11,u-53,157,u+39,157)
 p('M'+u+' 149Q-'+u+' 453 -'+u+' 136',null,blue,2)
 }
 },0,1)
 n(720,i=>{const u=R(W);o(u,R(-65,75)+102*cos(u*.0044),R(16,59),i%4?[pine,blue,'#408b61'][i%3]:'#9fba57',R(11,31))})
 for(const s of [-1,1])group(720,0,s,()=>{
 n(94,i=>{const x=R(384,760),y=R(712,824);o(x,y,R(20,53),pine);n(7,(j,a)=>o(x+17*sin(a),y+17*cos(a),11,i%2?'#5260b2':'#c48fbb'))})
 },0,1)
 })
 return(t,q,x,y)=>{
 image(town,0,0)
 group(714+(x-.5)*624,436-264*q+43*sin(t),.29+q*.72,()=>{
 p('M0 0q-133 187 19 316t-42 184',null,red,4)
 p('M0 -73L87 0L0 99L-87 0Z',red,blue,4);p('M0 -73L87 0L0 13L-87 0Z',white,blue,3)
 o(0,0,23,blue);o(0,0,16,gold)
 },sin(t)*.22)
 for(const x of [150,331,1137,1312])group(x,118+64*cos(x),1,()=>{
 line(blue,3,0,-210,0,150)
 p('M-44 34Q-38 -72 0 -48Q48 -54 44 34Z','#b0faffaa',blue,3)
 o(0,34,44,sky,13,blue,4);o(0,41,11,red)
 rect(-14,84,28,103,x>700?red:blue);n(4,i=>rect(-8,94+i*18,15,8,white))
 },.24*sin(t*2+x))
 dust(t,'#fff6bbe0',66,51,48,3)
 }
 })
}
