import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#111724',grey='#334555',fog='#97adad',paper='#f1e8d8',red='#ca3023'
 const street=layer(()=>{
 rect(0,0,W,H,grad(0,H,'#75848c',paper,fog))
 o(751,266,220,red)
 for(const s of [-1,1])group(720,0,s,()=>{
 n(5,i=>group(194+133*i,532+i*38,.55+i*.35,()=>{
 rect(0,-238,320,266,i<2?grey:ink)
 n(9,j=>{rect(9+j*31,-211,21,164,'#a66c50');rect(9+j*31,-102,22,8,ink)})
 p('M-68 -231Q-12 -244 141 -367L340 -372L362 -230Z',ink)
 n(13,j=>line(grey,2,-42+j*31,-244,136+j*18,-358))
 line(ink,8,-58,-238,314,-235)
 line(ink,2,-32,-240,-32,-198)
 o(-32,-171,24,red,38,ink,6)
 n(6,j=>line(ink,2,-52,-193+j*9,-12,-193+j*9))
 }))
 },0,1)
 rect(0,610,W,200,grad(610,H,grey,ink))
 n(450,i=>rect(R(W),R(607,H),R(6,166),R(1,4),i%2?'#8099a745':'#cc513534'))
 })
 const cloak=layer(()=>{
 p('M380 808Q545 652 518 522L386 648L452 431L567 333L607 312L598 235L801 218L800 344Q901 363 944 483L1077 682L887 616L1032 810Z',ink,ink,12)
 p('M506 692L563 452L479 547L585 369L687 405L601 598L666 494L595 657L553 629Z',grey)
 p('M816 387L902 480L953 595L882 541L907 575L774 465L818 582L728 541Z',grey)
 p('M562 327L719 413L849 322L759 519L596 391L719 562L608 474Z',red)
 p('M632 242L794 211L758 301L799 291L754 367L697 345L676 358L618 298Z',fog,ink,5)
 p('M680 253L784 219L754 312L733 303L741 326L707 315L697 335Z',ink)
 p('M715 259L761 239L727 263Z',red)
 p('M357 301Q531 198 638 83L724 75L1063 243Q816 198 357 301Z',ink,ink,12)
 n(51,i=>line(i%4?grey:paper,i%4?3:1.3,635+i*1.75,94,374+13*i,290-1.55*i))
 p('M353 300Q610 232 1067 243Q892 268 353 300',red,ink,4)
 n(12,i=>line(ink,2,420+i*14,291,417+i*14,313+R(52)))
 p('M514 608L840 570L831 626L575 694Z',red,ink,6)
 n(22,i=>line(grey,3,579+i*11,666,427+i*26,823))
 })
 return(t,q,x,y)=>{
 image(street,0,0)
 group((x-.5)*54,12*sin(t*1.7),1,()=>{
 p('M675 371Q418 '+(183+55*sin(t*3))+' 215 388L11 307L157 424Q416 341 648 410Z',red)
 image(cloak,0,0)
 group(627,604,1,()=>{
 p('M0 0Q433 7 765 -78Q620 -14 0 16Z',paper,ink,4)
 line(ink,31,-194,6,17,6)
 n(9,i=>line(red,7,-172+18*i,-6,-152+18*i,17))
 o(9,5,13,ink,48)
 p("M-60 -13Q-51 -62 -32 -37L-13 -22L-10 23L-53 22Z",grey,ink,6)
 n(4,i=>line(ink,3,-50+10*i,-7,-48+10*i,18))
 if(q>.2)glow(668,-47,49,'#e1fcff',.74*q)
 },.21-q*.88)
 })
 n(540,i=>{const u=(i*71+t*242)%W,v=(i*479+t*882)%H;line('#e1faff69',1,u,v,u+9,v+33)})
 }
 })
}
