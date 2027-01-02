import {craft} from '../folio-workshop/craft.mjs'
export function create(THREE){
 return craft(THREE,{angle:.61,elevation:.42,size:8.2,center:2.17,bg:['#f4d1a1','#6b7167']},({T,root,group,mesh,mat,ball,box,cyl,rod,ring,tube,lathe,surface,leaf,gold,brass,ink,ivory,n,pivot,light,plank,rivets,wheel,wood,oak,red,jade,steel,blue,lamp,sin,cos,PI,abs,R})=>{
const cream=mat(0xf5c987),leafy=mat(0x41743a)
box(root,wood,0,.16,0,6.44,.31,5.21,.11)
n(10,i=>n(4,j=>plank(root,(i+j)%2?ivory:cream,i*.61-2.75,.371,.654+j*.52,.595,.12,.51)))
box(root,cream,0,2.22,-.716,5.33,3.69,3.074)
box(root,jade,0,4.146,-.716,5.736,.233,3.415)
box(root,red,0,4.317,-.716,5.43,.158,3.24)
for(const x of [-1.863,0,1.863]){
 box(root,wood,x,3.302,.834,1.17,1.164,.162)
 box(root,blue,x,3.302,.941,1.016,.973,.067)
 box(root,ivory,x,3.302,.971,.056,1.031,.06)
 box(root,ivory,x,3.302,.971,1.046,.056,.06)
 box(root,jade,x,2.771,1.031,1.38,.18,.39)
 n(12,i=>ball(root,i%3?leafy:red,x+R()*1.17-.58,2.971,1.12,.148,.157,.122,9))
 box(root,wood,x,1.359,.86,1.69,1.891,.171)
 box(root,x===0?jade:ink,x,1.467,.953,1.447,1.536,.104)
 if(x!==0)n(5,i=>box(root,oak,x+i*.264-.53,1.418,1.016,.049,1.45,.051))
}
ball(root,gold,.549,1.271,1.034,.079)
const awning=group(root,0,2.46,1.044)
n(19,i=>{let x=i*.296-2.672,c=i%2?ivory:jade
box(awning,c,x,0,.619,.294,.08,1.242)
ball(awning,c,x,-.091,1.211,.146,.193,.051)})
for(let x of [-1.73,1.73]){
 cyl(root,ink,x,.777,1.844,.057,.724)
 cyl(root,oak,x,1.18,1.844,.486,.108)
 cyl(root,ivory,x,1.347,1.844,.118,.194,.083)
 cyl(root,wood,x,1.447,1.844,.105,.016)
 for(let s of [-1,1]){let z=x+s*.682;cyl(root,wood,z,.607,1.79,.074,.462);cyl(root,red,z,.858,1.79,.222,.087)}
}
for(let i=0;i<7;i++)n(9,j=>ball(root,leafy,2.662,4.416-j*(.132+i*.03),.44-i*.43+R()*.19,.14,.237,.194,9))
return(t,q)=>{awning.rotation.x=1.061-.795*q}
 })
}
