import {paint} from '../folio-paint/tools.mjs'
export function create(canvas){
 return paint(canvas,({W,H,sin,cos,PI,abs,floor,R,n,group,grad,rect,p,line,o,glow,layer,image,clip,ridge,dust,reflect,label})=>{
 let offset=0,last=0
 const ink='#351e31',wood='#a55435',gold='#ffbe67',rice='#fff2c8',fish='#ee543d'
 const shop=layer(()=>{
 rect(0,0,W,H,wood)
 n(51,i=>rect(i*29,0,4,H,'#662e25'))
 rect(190,155,1060,271,ink);rect(203,168,1034,245,grad(168,413,'#253457','#af4460',gold))
 n(45,i=>{let x=209+i*23,y=R(239,381);rect(x,y,23,415-y,ink);n(5,j=>rect(x+6,y+23*j,9,13,gold))})
 n(9,i=>{let x=i*160;rect(x,0,155,194,'#163748');o(x+78,117,44,null,44,rice,4);label('鮨',x+52,135,53,rice)})
 rect(0,404,W,185,ink)
 n(23,i=>{let x=13+i*64;rect(x,338,47,89,i%2?'#205e56':wood);rect(x+12,291,23,59,ink);rect(x+5,362,37,43,rice);rect(x+15,368,17,26,fish)})
 for(let x of [132,1306]){o(x,248,91,fish,142,ink,9);n(16,i=>rect(x-75,142+14*i,150,3,ink));glow(x,232,161,gold,.65)}
 rect(0,471,W,252,grad(471,723,'#c18c57',wood))
 rect(0,526,W,127,ink)
 n(34,i=>rect(i*44,526,4,123,wood))
 rect(0,711,W,99,ink);n(4,i=>o(175+357*i,806,151,fish,52,ink,14))
 })
 return(t,q,x,y)=>{
 image(shop,0,0)
 n(7,i=>group((i*240+offset+170)%1680-116,576,1,()=>{
 o(0,0,111,i%2?'#61a7a4':gold,28,ink,6)
 o(0,-8,94,rice,18)
 if(i%3===0)n(3,j=>{let a=-51+j*48;rect(a-21,-67,43,52,ink);o(a,-65,22,rice,13);o(a,-67,12,fish,8)})
 else{rect(-62,-61,124,47,rice);o(0,-49,76,rice,33)
 o(0,-74,92,i%2?fish:'#efaf3e',25,ink,4)
 n(6,j=>line(rice,5,j*23-67,-57,j*23-51,-91));if(i%2===0)rect(-16,-98,33,78,ink)}
 }),0)
 offset=(offset+tStep(t)*q*126)%1680
 }
 function tStep(t){let v=t-last;last=t;return v}
 })
}
