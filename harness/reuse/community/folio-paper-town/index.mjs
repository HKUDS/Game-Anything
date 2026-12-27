import {seek} from '../folio-paint/seek.mjs'
export const targets=[[185,421],[551,293],[845,565],[1063,181],[1328,658],[486,675]]
export function create(canvas){
return seek(canvas,targets,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 const ink='#2a2433',cream='#ffebc4',ochre='#e2914a',red='#c73739',teal='#368880'
 const city=layer(()=>{
 rect(0,0,W,H,grad(0,H,'#74afc2',cream));o(776,142,106,cream)
 n(47,i=>o(R(W),R(249),R(88), '#fff2d756',R(13,36)))
 n(15,i=>{let x=i*107,y=R(159,268)
 rect(x,y,107,391,'#719593');n(4,j=>rect(x+44,y+23+j*49,28,29,cream))})
 for(let i=0;i<9;i++){
 let x=i*163,y=R(223,383),a=[teal,ochre,cream,red][i%4]
 rect(x,y,163,586-y,a);rect(x+151,y,12,586-y,'#21152166');rect(x+28,y-109,32,113,ink)
 p('M'+(x-9)+' '+y+'l93 -103 91 103Z',i%2?red:ink)
 o(x+81,y-34,16,cream,16,ink,4)
 for(let j=0;y+71*j<478;j++)n(3,k=>{let u=x+15+k*44,v=y+13+71*j;rect(u,v,33,56,ink);rect(u+4,v+4,24,15,cream);rect(u+4,v+24,24,26,teal);rect(u-4,v+49,41,7,cream)})
 rect(x+53,489,54,96,ink);o(x+95,536,5,cream)
 }
 rect(0,584,W,226,grad(584,H,'#bca37b',ink))
 n(9,j=>n(26,i=>rect(-61+i*63+29*(j%2),596+j*26,60,23,'#f8e2b335')))
 for(let x of [104,611,1137]){
 rect(x,332,9,319,ink);rect(x-24,323,57,71,ink);rect(x-18,332,44,46,cream);glow(x,348,94,ochre,.53)}
 rect(743,518,247,117,red);rect(761,467,141,76,red);rect(774,480,117,45,ink);rect(801,562,144,36,cream)
 for(let x of [791,949])o(x,633,34,ink,34,cream,6)
 })
 return {view(t,x,y,done){image(city,0,0);dust(t,'#fffae69b',97,67,25);if(done)glow(859,566,244,cream,.7)},object(i){group(0,0,1,()=>{rect(-31,-22,62,44,ink);rect(-28,-19,56,38,red);line(cream,4,-27,-16,0,5,27,-16);o(0,5,5,cream)},sin(i)*.35)}}
})
}
