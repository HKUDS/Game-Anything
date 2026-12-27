import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#202b37',rust='#94493d',mist='#e3e5cb',pine='#315454'
 const cliff=layer(()=>{
 rect(0,0,W,H,grad(0,612,'#85a9ae',mist))
 o(584,179,82,'#d1664f')
 ridge(295,119,'#91b0ab');ridge(387,105,'#678c8d',74)
 n(19,i=>{let x=R(490),h=R(83,369);o(x,642,87,pine,652-h);n(22,j=>rect(x+R(-49,43),h+R(134),R(6),R(295),'#e1f8dd22'))})
 rect(0,458,W,352,grad(458,H,'#bbd1bf',pine))
 for(let x of [47,142,311]){
 rect(x,304,89,427,grad(304,708,mist,'#a3cccb','#ffffff'))
 n(21,i=>rect(x+R(89),319,3,R(418),'#45606543'))
 n(14,i=>o(x+R(77),705+R(42),R(39,89),'#e5ead677'))
 }
 n(59,i=>{let x=R(797,1490),y=R(421,566)
 rect(x,y,97,641,ink);rect(x,y,19,497,pine);o(x+46,y,48,ink,21)})
 n(6,i=>group(1044,412-i*56,1-i*.094,()=>{
 rect(-129,-66,258,69,rust)
 n(9,j=>rect(j*28-121,-56,15,49,ink))
 p('M-203 -74Q-126 -41 -42 -118H42Q144 -45 203 -74Q142 -19 0 -35Q-148 -20 -203 -74Z',ink)
 p('M-189 -61Q0 -21 192 -61',null,'#d19966',4)
 }))
 rect(1039,5,9,87,ink)
 for(let x of [845,1242,1395]){
 p('M'+x+' 471q-76 -86 24 -219t-33 -159',null,ink,17)
 n(41,i=>o(x+R(-88,112),R(142,345),R(19,68),i%3?pine:ink,R(8,24)))
 }
 p('M389 307Q651 588 856 382',null,ink,7)
 n(55,j=>{let a=j/54;rect(389+522*a-55*a*a,307+562*a-487*a*a,6,57,ink)})
 p('M389 359Q651 640 856 434',null,ink,11)
 })
 return(t,q,x,y)=>{
 image(cliff,0,0)
 for(let u of [47,142,311])n(26,i=>rect(u+i*17%87,319+(i*91+t*309)%348,3,57,'#ffffff96'))
 n(41,i=>o((171*i+t*27)%2100-305,471+178*sin(i*8)+89*i%71,331,'#eef1df19',71*(1-q)))
 n(8,i=>group(463+i*47+42*sin(t*.7),149+41*sin(i*3+t),1,()=>line(ink,3,-15,9*sin(t*5+i),0,8,18,8*cos(i+t*5))))
 }
 })
}
