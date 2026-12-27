import {seek} from '../folio-paint/seek.mjs'
export const targets=[[443,338],[591,657],[1268,226],[846,385],[1003,553]]
export function create(canvas){
return seek(canvas,targets,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#292437',cream='#ffe5be',wood='#9d5442',green='#508077',yellow='#efa747',red='#d0453b'
 const loft=layer(()=>{
 rect(0,0,W,H,grad(0,H,'#a2af9b','#616974'))
 rect(61,36,474,515,ink);rect(73,49,447,489,grad(49,527,'#88c3d7',cream))
 o(214,242,95,cream);n(13,i=>{let x=74+i*34,y=R(311,448);rect(x,y,36,540-y,green);rect(x+17,y+8,8,22,yellow)})
 n(3,i=>rect(174+i*118,41,9,498,ink));rect(71,286,451,13,ink)
 rect(0,604,W,206,wood);n(18,i=>line(ink,3,i*83,604,i*102-195,810))
 for(let x of [593,889])line(wood,33,x,138,x+Math.sign(x-728)*91,761)
 rect(719,49,41,512,wood);rect(517,105,464,433,ink);rect(532,118,434,398,cream)
 o(736,296,152,yellow);o(748,383,76,green,109)
 n(13,i=>{let x=R(614,890),y=R(159,291);line(green,5,745,345,x,y)
 n(7,(j,a)=>o(x+23*sin(a),y+23*cos(a),14,i%2?red:cream));o(x,y,14,ink)})
 rect(482,527,524,27,wood)
 rect(1081,97,358,519,ink)
 n(4,j=>{let y=207+j*122;rect(1069,y,371,17,wood)
 n(5,i=>{let x=1122+i*67;rect(x-19,y-67,38,42,cream);o(x,y-32,31,[green,yellow,red][(i+j)%3],31);rect(x-25,y-81,50,17,wood)})})
 rect(0,523,424,93,ink);rect(38,606,38,247,ink);rect(361,606,38,247,ink)
 n(25,i=>{let x=R(72,351),y=R(201,467);line(wood,8,199,464,x,y);o(x,y,12,i%2?ink:red,29)})
 rect(136,388,123,133,green)
 o(1148,698,212,cream,77);n(7,i=>o(1006+i*48,666+41*sin(i),22,[red,green,ink,yellow][i%4],15))
 p('M77 48H235L997 810H484Z','#fff4b922')
 })
 return {view(t,x,y,done){image(loft,0,0);dust(t,'#fff7d776',142,17,-12);if(done)glow(738,253,381,yellow,.53)},object(i){group(0,0,1,()=>{
 rect(-14,-35,28,71,ink);rect(-11,-22,22,54,cream);rect(-11,-12,22,23,'#2046aa');rect(-7,-38,14,14,ink)
 },i*1.11+.52)}}
})
}
