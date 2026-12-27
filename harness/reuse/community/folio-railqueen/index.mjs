import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#271a31',bronze='#bf6938',light='#ffd17c',red='#b62e3d',blue='#246379'
 const clock=(x,y,r,a)=>group(x,y,r,()=>{
 n(24,(i,b)=>group(0,0,1,()=>rect(-.044,.81,.088,.214,bronze),b))
 o(0,0,.84,ink,.84,light,.026)
 n(6,(i,b)=>group(0,0,1,()=>rect(-.04,0,.08,.81,bronze),b))
 o(0,0,.26,bronze,.26,light,.04)
 },a)
 const face=layer(()=>{
 o(703,422,383,blue,383,light,11)
 p('M245 811Q324 636 506 605Q306 555 446 253Q779 74 884 249L898 324L956 426L902 448L891 532Q880 571 767 564L751 661L966 810Z','#f79962',ink,10)
 p('M795 251Q759 372 655 442Q544 572 633 692L319 699Q221 597 398 425Q288 308 499 191Z',ink)
 n(19,j=>p('M'+(406+j*14)+' 333Q'+(615+j*15)+' 442 437 541Q'+(302+j*21)+' 617 495 708',null,bronze,3))
 p('M732 364Q826 317 883 349L808 376Z',ink)
 p('M774 391L882 382L847 422Z',ink);o(845,397,9,light)
 p('M822 482L877 473L903 486L866 501Z',red)
 p('M202 812L588 551L794 721L845 599L1097 810Z',blue,ink,12)
 n(7,j=>line(light,5,570-j*19,608+j*24,792-j*38,810))
 group(649,255,1,()=>{
 rect(-226,-246,444,234,ink);rect(-232,-124,451,84,red)
 o(0,0,419,ink,51,light,6)
 n(2,i=>{let x=31+i*163;o(x,-86,88,bronze,86,ink,9);o(x,-86,67,blue,67,light,8);line('#a7fff6',16,x-48,-68,x+13,-137)})
 },-.116)
 o(625,412,86,ink,86,light,9);line(light,6,626,492,626,609);o(626,604,19,red,34,light,4)
 })
 return(t,q,x,y)=>{
 rect(0,0,W,H,ink);clock(111,227,270,t*.09);clock(1307,612,338,-t*.12);clock(1316,92,178,t*.21);image(face,0,0);clock(624,410,75,t*.45+x*4)
 n(19,i=>{let a=(i/19+t*.41)%1;o(912+a*421,477-a*209+sin(a*7)*33,67*a*q,'#fff5dd33')})
 dust(t,'#ffdd919c',65,28,-58)
 }
 })
}
