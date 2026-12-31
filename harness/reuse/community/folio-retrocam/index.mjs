import {craft} from '../folio-workshop/craft.mjs'
export function create(THREE){
 return craft(THREE,{angle:-.51,elevation:.38,size:6.55,center:1.65,bg:['#ffd59e','#8c534c']},({T,root,group,mesh,mat,ball,box,cyl,rod,ring,tube,lathe,surface,leaf,gold,brass,ink,ivory,n,pivot,light,plank,rivets,wheel,wood,oak,red,jade,steel,blue,lamp,sin,cos,PI,abs,R})=>{
box(root,ink,0,.709,0,5.22,1.38,3.07,.201)
box(root,ivory,0,2.147,0,5.21,2.12,2.61,.243)
box(root,jade,0,2.025,1.305,5.09,1.59,.079)
box(root,ink,0,.602,1.511,3.812,.23,.141)
for(let i=0;i<5;i++)box(root,[red,oak,gold,jade,blue][i],-1.93+i*.17,1.957,1.355,.168,1.676,.052)
const lens=group(root,.098,2.116,1.342)
for(let i=0;i<5;i++)cyl(lens,[steel,ink,brass,ink,blue][i],0,0,i*.109,.947-i*.095,.142).rotation.x=PI/2
n(39,(i,a,u,v)=>box(lens,steel,.813*u,.813*v,.169,.03,.09,.077).rotation.z=-a)
ball(lens,mat(0x1b3241,.75,.069),0,0,.442,.483,.483,.238)
ring(lens,steel,0,0,.514,.54,.023,true)
box(root,ink,1.721,2.48,1.397,1.02,.663,.253,.111)
box(root,blue,1.721,2.48,1.54,.81,.453,.061)
cyl(root,red,1.737,1.675,1.42,.247,.249).rotation.x=PI/2
cyl(root,ink,1.67,3.27,0,.329,.186);cyl(root,red,1.67,3.417,0,.271,.148)
const photo=group(root,0,.6,.037)
box(photo,ivory,0,0,0,3.448,.073,2.98)
plank(photo,blue,0,.048,-.149,3.08,.022,2.32)
ball(photo,oak,.514,.068,-.42,.531,.021,.531)
n(15,i=>plank(photo,jade,-1.43+i*.205,.099,.761-R()*.111,.196,.023,.364+R()*.332))
const flash=light(root,0,3,2.67)
return(t,q)=>{photo.position.z=.037+q*2.88;flash.intensity=46*Math.exp(-((q-.139)**2)*381);lens.position.z=1.342+q*.149}
 })
}
