import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#171a32',blue='#49688c',steel='#acc4d1',gold='#e5ad59',ruby='#bb2b43'
 const portrait=layer(()=>{
 rect(0,0,W,H,grad(0,H,'#552137',ink))
 o(706,357,327,ruby,327,gold,8)
 n(62,(i,a)=>group(706,357,1,()=>rect(-3,-332,6,132,gold),a))
 p('M671 184Q453 128 323 311Q47 499 91 774Q-48 204 299 114Q562 -103 744 134Z',ruby,ink,14)
 n(13,i=>p('M'+(101+i*7)+' 498Q268 '+(53-i*5)+' 667 114',null,'#ff9267',4))
 p('M219 810L312 623L578 509L429 312Q593 48 844 162Q969 207 975 354L1041 402L952 605L771 693L806 810Z',steel,ink,14)
 p('M411 316Q546 91 783 163Q565 212 611 517Z',blue,ink,8)
 p('M557 385L1019 346L1007 382L699 442Z',ink)
 p('M636 446L1030 394L907 639L684 668Z',blue,ink,7)
 n(9,i=>line(ink,14,708+i*32,472-i*4,717+i*23,591-i))
 line(gold,17,655,392,701,629,928,603)
 o(590,403,79,ink,79,gold,10);o(590,403,44,ruby,44,gold,5)
 p('M142 810Q317 438 611 637L960 810Z',blue,ink,14)
 n(5,i=>p('M'+(190+i*63)+' 821Q374 '+(482+i*49)+' 714 '+(718+i*31),null,gold,8))
 })
 return(t,q,x,y)=>{
 image(portrait,0,0)
 group(1126,792-136*q,1,()=>{
 p('M-51 -80L-37 -520L0 -613L37 -520L51 -80Z',steel,ink,7)
 p('M0 -604L37 -523L48 -81H0Z',blue)
 rect(-135,-97,270,39,gold);rect(-22,-61,44,228,ink)
 o(0,-82,38,ruby,38,gold,8);glow(0,-399+112*sin(t),129,'#ffeabd',q*.83)
 },.17-.268*q)
 dust(t,'#ffcb77b9',139,42,-36)
 }
 })
}
