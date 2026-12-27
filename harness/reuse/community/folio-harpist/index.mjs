import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#121933',sea='#258a92',gold='#f0b567',cream='#ffe0a6',rose='#ce5a62'
 const ocean=layer(()=>{
 rect(0,0,W,H,grad(0,H,'#18264d',sea,ink))
 o(612,293,223,cream);o(554,257,198,'#264968')
 n(360,i=>o(R(W),R(H),R(2),cream))
 n(4,j=>n(9,i=>{let x=i*194-j%2*96,y=543+j*85;o(x,y,125,j%2?ink:sea,81,gold,3)
 n(6,k=>o(x,y,107-k*14,null,68-k*9,'#6fc0b881',2))}))
 p('M105 710Q412 456 382 305Q434 126 673 159Q782 174 716 467L821 721Z',ink,gold,6)
 n(22,i=>p('M702 216Q443 '+(118+i*9)+' 436 396Q367 627 '+(71+i*34)+' 697',null,sea,5))
 p('M623 176Q731 129 741 250L780 288L742 300Q740 389 646 359L662 419L749 487L601 709L441 612Q528 421 565 417L591 293Z',rose,ink,7)
 p('M640 266Q691 281 711 254Q693 306 640 266',ink)
 o(590,305,26,gold);o(590,355,13,cream)
 p('M371 788Q465 508 588 535L704 609Q1019 846 1217 548Q1183 367 1280 348L1286 495L1409 434Q1416 576 1267 581Q1107 914 371 788',sea,ink,7)
 n(6,i=>p('M456 '+(645+i*32)+'Q653 '+(471+i*53)+' 791 749',null,gold,4))
 p('M749 233Q919 67 1137 152L1022 704H922Z',null,gold,27)
 })
 return(t,q,x,y)=>{
 image(ocean,0,0)
 n(13,i=>{let u=777+i*28;line(cream,4,u,213-84*sin(i*.19),u+q*19*sin(t*15+i),320,924+i*8,685)})
 line(rose,37,598,469,719,541,865+x*116,393+54*q*sin(t*7));o(865+x*116,393+54*q*sin(t*7),28,rose,21)
 glow(857,416,211,gold,.48*q);dust(t,'#fff2b9b1',77,-23,-42)
 }
 })
}
