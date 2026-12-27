import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#102138',snow='#deedf2',ice='#7eafc3',orange='#e54f27',lamp='#ffcd7a'
 const shelf=layer(()=>{
 rect(0,0,W,H,grad(0,490,'#132950','#426c9a','#f29e86','#fece95'))
 n(780,()=>o(R(W),R(319),R(1.5),snow))
 o(1031,359,93,lamp);glow(1031,360,232,orange,.61)
 n(19,i=>{
 const x=i*86,h=R(79,269),y=508-h
 p('M'+x+' '+y+'l216 '+h+'h-390Z',ice)
 p('M'+x+' '+y+'l216 '+h+' -147 -53 -43 -16 -41 -93Z',snow)
 })
 rect(0,485,W,336,grad(485,H,snow,ice,'#295b86'))
 n(370,()=>{const x=R(W),y=R(504,827);o(x,y,R(14,190),'#e3fbff4a',R(1,6))})
 for(const [x,y,k] of [[830,501,.64],[126,546,1.21],[477,586,.89]]){
 group(x,y,k,()=>{
 p('M-31 0L246 8L414 61L19 30Z','#5580a897')
 n(5,i=>line(ink,10,i*56,-93,i*56,0))
 rect(-20,-199,282,151,ink);rect(-17,-190,277,132,orange)
 n(14,i=>rect(i*19,-185,3,128,'#bf3f2f'))
 n(6,i=>{rect(i*42,-164,34,49,ink);rect(5+i*42,-159,24,34,lamp);glow(i*42+19,-144,49,lamp,.51)})
 rect(-27,-202,296,15,snow)
 rect(184,-274,20,75,ink)
 line(ink,4,68,-341,68,-193)
 p('M65 -339L147 -317L69 -290Z',orange)
 rect(81,-114,61,63,ink);line(ink,6,108,-59,169,11)
 n(4,j=>rect(99+j*14,-41+j*14,39,5,ink))
 })
 }
 for(const x of [1007,1176,1344]){
 line(ink,6,x,467,x,557)
 p('M'+x+' 491l48 -24 -48 -7Z',orange)
 }
 })
 return(t,q,x,y)=>{
 image(shelf,0,0)
 const u=900+246*(x-.5)+50*sin(t*.7),v=373-245*q
 p('M736 507Q'+(u-150)+' '+(v+215)+' '+u+' '+v,null,ink,2)
 group(u,v,1-q*.33,()=>{
 o(0,0,68,orange,86,ink,4)
 o(-8,0,37,snow,86);o(-11,0,12,orange,85)
 line(ink,3,-40,68,0,123,40,68);rect(-13,107,26,32,ink);o(0,116,5,lamp)
 })
 group(832+sin(t*.38)*209,676,1,()=>{
 o(0,13,137,'#19376177',14);o(0,-11,93,ink,23)
 n(6,i=>o(-70+i*28,-10,11,ice,11,ink,3))
 p('M-107 -19L-93 -67H-11V-109H52L90 -37H107V-22Z',orange,ink,5)
 p('M1 -99H46L64 -61H1Z',ink);rect(-83,-57,53,13,ink)
 glow(94,-42,58,lamp)
 })
 dust(t,'#fffef4bf',662,-140,110,3.6)
 }
 })
}
