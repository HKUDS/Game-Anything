import {craft} from '../folio-workshop/craft.mjs'
export function create(THREE){
 return craft(THREE,{angle:.61,elevation:.34,size:5.9,center:1.91,bg:['#b78966','#382335']},({T,root,group,mesh,mat,ball,box,cyl,rod,ring,tube,lathe,surface,leaf,gold,brass,ink,ivory,n,pivot,light,plank,rivets,wheel,wood,oak,red,jade,steel,blue,lamp,sin,cos,PI,abs,R})=>{
const enamel=mat(0x123031,.36,.265)
box(root,wood,0,.229,0,6.334,.449,3.144,.106)
box(root,enamel,0,.524,0,5.612,.19,2.68,.117)
box(root,brass,0,.636,0,5.384,.023,2.426)
box(root,enamel,0,.668,0,5.259,.081,2.319)
cyl(root,enamel,1.263,1.794,0,.473,2.314,.69)
for(let y of [.877,.978,2.254,2.345])ring(root,gold,1.263,y,0,.687-.089*(y-.63),.029)
box(root,enamel,-.051,2.81,0,3.744,.799,1.01,.256)
ball(root,enamel,-1.706,2.589,0,.572,.772,.519)
n(14,i=>ball(root,gold,-1.438+i*.21,2.801+.093*sin(i*1.39),.518,.045,.091,.029))
cyl(root,steel,-1.713,1.83,0,.146,.498)
const needle=group(root,-1.713,1.671,0)
cyl(needle,steel,0,-.481,0,.033,.945)
cyl(root,brass,.53,3.55,0,.071,.92)
cyl(root,red,.53,3.554,0,.228,.592)
n(11,i=>ring(root,0xd34037,.53,3.294+i*.049,0,.232,.011))
tube(root,red,[[.37,3.64,0],[-1.6,3.46,.119],[-2.111,3,.338],[-1.78,1.663,.121]],.015)
rod(root,brass,[1.382,2.71,0],[2.377,2.71,0],.11)
const w=wheel(root,2.121,2.71,0,.869)
w.rotation.order='YXZ';w.rotation.y=PI/2
const cloth=group(root,-1.657,.735,0)
plank(cloth,red,0,0,0,1.85,.034,1.68)
n(13,i=>plank(cloth,ivory,-.056,.021,.731-i*.12,.034,.01,.071))
return(t,q,dt)=>{w.rotation.z-=q*dt*13;needle.position.y=1.777+.121*cos(w.rotation.z);cloth.position.z=.33*sin(w.rotation.z*.16)}
 })
}
