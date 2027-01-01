// A few organized, distant movements give the world air without covering play.
// Matrices are functions of absolute seconds. Randomness is sampled only here.
export function weather({T,root,plan={},palette={},rand=Math.random,width=12,height=8,edge=-7,mid=0,floor=-1.72,elevation=.35,up=2}){
  const air=plan.air??'still',allowed=['pollen','flurry','shoal','kites','embers','still'];
  if(!allowed.includes(air))throw Error('Choose air '+allowed.join(', '));
  if(!root?.isObject3D)throw Error('weather needs a local Object3D root.');
  for(const [key,n]of Object.entries({width,height,edge,mid,floor,elevation,up}))if(!Number.isFinite(n))throw Error('Finite weather '+key+' required.');
  if(width<=0||height<=0||Math.cos(elevation)<.08)throw Error('Weather needs positive bounds and an upward camera.');
  const p={ink:0x536e75,mid:0x9bbbc0,trim:0xe6d8a9,glow:0xffe9b4,...palette};
  const cos=Math.cos(elevation),sin=Math.sin(elevation),scale=Math.min(width/12,height/8),objects=[],movers=[];
  const wrap=n=>((n%1)+1)%1,obj=new T.Object3D();
  const worldY=(projected,z)=>Math.max(floor+.08,(projected+z*sin)/cos);
  const verticalTravel=(d,t,low=-.30,high=.37)=>{
    const bottom=Math.max(up+height*low,(floor+.10)*cos-d.z*sin);
    return bottom+(up+height*high-bottom)*t;
  };
  function geometry(vertices,indices){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));g.setIndex(indices);g.computeVertexNormals();return g;}
  function batch(g,c,n,name,opacity=1){
    const paint=new T.MeshBasicMaterial({color:c,side:T.DoubleSide,transparent:opacity<1,opacity,depthWrite:opacity===1,fog:true});
    const mesh=new T.InstancedMesh(g,paint,n);mesh.name='weather.'+name;mesh.frustumCulled=false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);root.add(mesh);objects.push(mesh);return mesh;
  }
  function datum(i){
    const side=i%2?-1:1;
    return {side,phase:rand(),a:rand()*6.283,speed:.018+rand()*.028,z:edge-.65-rand()*Math.min(4,width*.27),band:rand(),size:.65+rand()*.7};
  }
  function place(mesh,i,x,y,z,s,rx=0,ry=0,rz=0,sx=1,sy=1,sz=1){
    obj.position.set(x,y,z);obj.rotation.set(rx,ry,rz);obj.scale.set(s*sx,s*sy,s*sz);obj.updateMatrix();mesh.setMatrixAt(i,obj.matrix);
  }
  // The central fifth is kept free at every time, including wrapped particles.
  const sideX=(d,t,rate=1)=>mid+d.side*width*(.25+.22*wrap(d.phase+t*d.speed*rate));
  if(air==='pollen'||air==='flurry'||air==='embers'){
    const snow=air==='flurry',ember=air==='embers';
    const n=snow?52:ember?27:30;
    const leaf=geometry([0,-.55,0,.22,-.05,.03,0,.57,.07,-.22,-.05,.03,0,-.05,-.04],[0,1,4,1,2,4,2,3,4,3,0,4]);
    const flake=geometry([-.5,-.035,0,.5,-.035,0,.5,.035,0,-.5,.035,0,-.035,-.5,0,.035,-.5,0,.035,.5,0,-.035,.5,0],[0,1,2,0,2,3,4,5,6,4,6,7]);
    const g=ember?new T.OctahedronGeometry(.5,0):snow?flake:leaf;
    if(ember||snow)leaf.dispose();if(!snow)flake.dispose();
    const mesh=batch(g,snow?0xe6f1f5:ember?p.glow:p.trim,n,air,snow?.72:ember?.86:.78);
    const data=Array.from({length:n},(_,i)=>datum(i));
    data.forEach((d,i)=>mesh.setColorAt(i,new T.Color(i%4===0?p.glow:snow?0xf3f7ff:ember?p.trim:p.mid)));
    movers.push(t=>{
      for(let i=0;i<n;i++){
        const d=data[i],travel=wrap(d.band+(ember?1:-1)*t*d.speed*.35),projected=verticalTravel(d,travel);
        const x=sideX(d,t)+(snow?.018:.008)*width*Math.sin(t*.58+d.a);
        const s=scale*(snow?.018:ember?.022:.055)*d.size;
        place(mesh,i,x,worldY(projected,d.z),d.z,s,ember?0:t*.43+d.a,snow?0:t*.25+d.a,t*(snow?.10:.31)+d.a,1,ember?1.6:1,1);
      }
    });
  }
  if(air==='shoal'){
    const fish=geometry([-.38,0,0,0,.15,0,.42,0,0,0,-.15,0,0,0,.09,0,0,-.09,-.36,0,0,-.62,.16,0,-.62,-.16,0],[0,1,4,1,2,4,2,3,4,3,0,4,0,5,1,1,5,2,2,5,3,3,5,0,6,7,8]);
    const mesh=batch(fish,p.mid,17,'shoal',.85),data=Array.from({length:17},(_,i)=>datum(i));
    data.forEach((d,i)=>mesh.setColorAt(i,new T.Color(i%5===0?p.glow:i%3?p.mid:p.trim)));
    movers.push(t=>{
      for(let i=0;i<data.length;i++){
        const d=data[i],school=i<9?-1:1,rank=i<9?i:i-9;
        const center=mid+school*width*.34,drift=Math.sin(t*.13+school)*width*.035;
        const x=center+drift+(rank%3-1)*scale*.25+Math.sin(t*.8+d.a)*scale*.028;
        const z=d.z-((rank/3)|0)*scale*.10,projected=up+height*(.04+school*.09)+(Math.floor(rank/3)-1)*scale*.13+Math.sin(t*.55+d.a)*scale*.025;
        place(mesh,i,x,worldY(projected,z),z,scale*.13*d.size,Math.sin(t*1.7+d.a)*.13,school<0?Math.PI:0,Math.sin(t*.65+d.a)*.055);
      }
    });
    const bubbles=batch(new T.TorusGeometry(.4,.045,3,10),p.trim,18,'bubbles',.33),bubbleData=Array.from({length:18},(_,i)=>datum(i));
    movers.push(t=>{
      for(let i=0;i<bubbleData.length;i++){
        const d=bubbleData[i],projected=verticalTravel(d,wrap(d.band+t*.027),-.34,.38);
        place(bubbles,i,sideX(d,t,.12)+Math.sin(t*.7+d.a)*scale*.05,worldY(projected,d.z),d.z,scale*.04*d.size,elevation,0,0);
      }
    });
  }
  if(air==='kites'){
    const wing=geometry([0,0,0,.41,.10,-.13,.70,.025,-.22,.34,-.025,-.12],[0,1,3,1,2,3]);
    const wings=batch(wing,p.ink,18,'wings',.88),bodies=batch(new T.ConeGeometry(.025,.18,4),p.ink,9,'birds',.88);
    const data=Array.from({length:9},(_,i)=>datum(i));
    movers.push(t=>{
      for(let i=0;i<data.length;i++){
        const d=data[i],side=i<5?-1:1,rank=i<5?i:i-5;
        const x=mid+side*width*(.31+.055*Math.sin(t*.13+side))+(rank-2)*scale*.20;
        const projected=up+height*.14-Math.abs(rank-2)*scale*.09+Math.sin(t*.22+d.a)*scale*.035;
        const y=worldY(projected,d.z),s=scale*.14*d.size,flap=Math.sin(t*(2.1+d.speed*5)+d.a)*.48;
        place(wings,i*2,x,y,d.z,s,0,0,flap,1,1,1);
        place(wings,i*2+1,x,y,d.z,s,0,0,-flap,-1,1,1);
        place(bodies,i,x,y,d.z,s,Math.PI/2,0,0);
      }
    });
  }
  let last;
  const tick=t=>{
    if(!Number.isFinite(t))return;
    if(t===last)return;last=t;
    for(const update of movers)update(t);
    for(const mesh of objects)mesh.instanceMatrix.needsUpdate=true;
  };
  root.userData.weather={air,drawCalls:objects.length,instances:objects.reduce((n,o)=>n+o.count,0)};
  tick(0);return {tick};
}
