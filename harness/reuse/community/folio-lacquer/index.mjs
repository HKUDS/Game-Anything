import {craft} from '../folio-workshop/craft.mjs'
export function create(THREE){
 return craft(THREE,{size:7.53,angle:-.44,elevation:.35,center:2.6,bg:['#ecd8b0','#624757']},({T,root,group,mesh,mat,ball,box,cyl,rod,ring,tube,lathe,surface,leaf,gold,brass,ink,ivory,n,pivot,light,plank,rivets,wheel,wood,oak,red,jade,steel,blue,lamp,sin,cos,PI,abs,R})=>{
 const pine=mat(0x124d42),water=mat(0x207984,.48,.12),basalt=mat(0x504850)
 cyl(root,red,0,.27,0,3.52,.443,3.16,84)
 cyl(root,water,0,.52,0,3.39,.067,3.39,84)
 ring(root,gold,0,.523,0,3.48,.064)
 n(21,i=>{
 const a=R()*3-1.44,x=2.68*sin(a),z=-2.65*cos(a)
 mesh(root,new T.DodecahedronGeometry(.33+R()*.45),basalt,x,.56,z).scale.y=.56+R()
 })
 tube(root,wood,[[-1.95,.55,-1.33],[-2.32,1.41,-1.14],[-1.94,2.08,-1.18],[-2.12,3.22,-1.38],[-1.22,3.89,-1.28]],.186)
 for(const [x,y,z] of [[-2.79,2.28,-.51],[-1.18,2.66,-1.49],[-2.38,3.37,-1.16],[-.89,3.99,-1.19],[.14,3.66,-1.83]]){
 rod(root,wood,[-2.1,y-.68,-1.19],[x,y,z],.093)
 n(14,i=>ball(root,pine,x+R()*.98-.49,y+R()*.22,z+R()*.57-.28,.34,.17,.3,12))
 }
 const bird=pivot(root,.721,1.78,.76,.53)
 for(const s of [-1,1]){
 rod(bird,ink,[s*.13,-1.29,0],[s*.11,-.58,.11],.034)
 rod(bird,ink,[s*.11,-.58,.11],[s*.15,0,0],.051)
 ring(bird,gold,s*.13,-1.2,0,.24,.014)
 }
 ball(bird,ivory,0,0,0,.476,.446,.93)
 tube(bird,ivory,[[0,.05,.55],[0,.64,.98],[0,1.24,.64],[0,1.79,.72]],.14)
 ball(bird,ink,0,1.83,.791,.186,.171,.307)
 ball(bird,red,0,1.959,.797,.148,.098,.21)
 rod(bird,gold,[0,1.84,.967],[0,1.88,1.77],.112,.005)
 const wings=[]
 for(const s of [-1,1]){
 ball(bird,gold,s*.155,1.87,.84,.038)
 const wing=group(bird,s*.28,.17,0);wings.push([wing,s])
 n(15,i=>{
 const m=ball(wing,i>10?ink:ivory,s*(.18+i*.098),.03*i,.02*i-.43,.197,.125,.75+.34*sin(i*.213))
 m.rotation.y=-s*i*.087
 })
 }
 return(t,q)=>{bird.rotation.y=.53+q*.77*sin(t*.68);wings.forEach(([p,s])=>{p.rotation.z=s*(.11+q*.68+.18*q*sin(t*3));p.rotation.y=s*.44*(1-q)})}
 })
}
