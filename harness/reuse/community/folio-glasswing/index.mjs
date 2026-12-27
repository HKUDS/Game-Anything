import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#193747',fern='#228972',sea='#49c8b0',wine='#a82650',rose='#f85768',cream='#ffe8bf'
 const garden=layer(()=>{
 rect(0,0,W,H,grad(0,H,'#e6d694',cream,'#acba85'))
 o(752,364,333,'#fffae13b',333,ink,2)
 n(4,i=>o(751,369,346+i*13,null,346+i*13,'#7b7049',1))
 const leaf=(x,y,r,a)=>group(x,y,r,()=>{
 p('M0 0Q-111 -78 0 -213Q116 -85 0 0',fern,ink,3)
 n(13,i=>{let w=sin(i*.24)*47;line('#89b773',2,-w,-i*15-26,0,-i*15,w,-i*15-26)})
 line(ink,3,0,0,0,-202)
 },a)
 n(9,i=>{leaf(39+i*27,132+i*83,R(.66,1.09),R(.91,2.1));leaf(1375,128+i*86,1,R(-2,-.42))})
 for(let [x,y,r] of [[954,346,1.1],[1177,489,.87],[1067,128,.67],[249,368,.9]]){
 group(x,y,r,()=>{
 p('M0 0Q47 -173 236 -500',null,ink,5)
 n(7,i=>group(0,0,1,()=>o(0,78,24,i%2?wine:rose,78,ink,2),i*.41-1.23))
 n(6,i=>{line(wine,2,0,85,i*12-30,182+sin(i)*21);o(i*12-30,182+sin(i)*21,5,wine)})
 o(0,0,17,fern)
 })
 }
 })
 return(t,q,x,y)=>{
 image(garden,0,0)
 group(615+96*q,448+sin(t*4)*13+37*(y-.5),1,()=>{
 for(let j of [-1,1])group(-35,-8,1,()=>{
 n(13,i=>group(0,0,1,()=>{let h=193-i*7;o(-h,0,h,j===1?fern:ink,23,cream,2);o(-h*.48,0,h*.48,sea,17)},i*.081))
 },.48+j*.26*sin(t*23))
 n(6,i=>group(-107,56,1,()=>o(-132,0,168,ink,16,sea,2),-.32-i*.115))
 p('M-218 146Q-171 -19 26 -61Q17 124 -218 146',fern,ink,5)
 o(15,-27,77,sea,73,ink,5);o(71,-16,50,wine,47)
 p('M67 -56L288 3L76 -33Z',ink)
 o(46,-61,13,ink,13,cream,4);o(43,-64,4,cream)
 n(7,j=>n(8-j,i=>o(-123+i*19+j*4,19+j*11-i*5,11,j%2?sea:fern,7,ink,1)))
 })
 dust(t,'#fffae4c7',62,21,-15,4)
 }
 })
}
