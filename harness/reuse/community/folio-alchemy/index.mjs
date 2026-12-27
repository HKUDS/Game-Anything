import {seek} from '../folio-paint/seek.mjs'
export const targets=[[246,287],[1157,178],[570,664],[966,421],[1311,633]]
export function create(canvas){
return seek(canvas,targets,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#18162b',wood='#77403c',gold='#ffca59',blue='#435087',mint='#4cdbc5'
 const room=layer(()=>{
 rect(0,0,W,H,grad(0,H,ink,'#78384d',ink))
 o(702,348,318,blue,341,ink,29)
 o(616,187,94,'#fff9cd');glow(616,187,172,'#fff689',.48)
 clip('M396 348a306 330 0 1 0 612 0a306 330 0 1 0 -612 0',()=>{
 n(312,i=>o(R(395,998),R(17,566),R(2),gold))
 n(7,i=>rect(439+i*92,0,12,594,ink));n(5,i=>rect(345,126+i*99,688,11,ink))
 })
 for(let s of [-1,1])group(720,0,s,()=>{
 rect(311,0,419,611,ink)
 n(4,j=>{let y=127+j*147
 rect(297,y,428,22,wood);rect(297,y,428,5,gold)
 n(5,i=>group(359+i*78,y,.8,()=>{
 const c=[mint,blue,'#bb3950',gold][floor(R(4))]
 if(R()<.33){n(3,k=>{let h=R(79,146);rect(-36+k*26,-h,22,h,k%2?wood:c);rect(-34+k*26,-17,17,4,gold)});return}
 rect(-12,-134,24,84,c);rect(-17,-143,34,22,wood)
 o(0,-49,43,c,48);o(-19,-68,8,'#fffac287',16);rect(-33,-53,67,31,'#f2cf95');o(0,-38,9,ink)
 },0,R(.65,.86)))
 })
 },0,1)
 rect(0,576,W,235,grad(576,H,'#995335',ink))
 n(11,i=>rect(0,593+i*21,W,4,'#25102861'))
 o(732,661,221,ink,45)
 o(732,542,183,ink,132,gold,5);o(732,465,204,ink,52,gold,8);o(732,463,184,mint,36)
 n(37,i=>o(R(567,884),R(448,484),R(12),'#dcff9d'))
 o(413,533,87,ink,79);o(442,465,67,ink)
 p('M383 453L391 367L433 411L489 375L511 466Z',ink)
 for(let x of [428,477]){o(x,461,12,gold,15);o(x,461,4,ink,13)}
 n(4,i=>{let x=1024-i*8,y=703-i*41;rect(x,y,266,42,i%2?ink:wood);rect(x+8,y+7,240,23,'#eeb678')})
 })
 return {view(t,x,y,done){
 image(room,0,0);glow(732,452,done?424:198,mint,.78)
 n(31,i=>{let v=(t*.36+i*.174)%1;o(732+94*sin(i*25+t),451-v*244,(1-v)*14,mint)})
 dust(t,'#fff49798',82,24,-38)
 },object(i){group(0,0,1,()=>{line(ink,12,0,-9,0,28,10,28);line(gold,7,0,-9,0,28,10,28);o(0,-16,12,ink,12,gold,5);rect(0,14,13,5,gold)},.69*i)}}
})
}
