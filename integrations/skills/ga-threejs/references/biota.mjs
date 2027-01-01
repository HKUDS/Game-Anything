// Small, grounded natural forms. All coordinates are local and all surfaces
// are editable geometry. No texture, model, font or remote resource is needed.
export function biota({T,root,plan={},rand=Math.random,palette={},kind='frond'}){
  if(!['bough','frond','shard','fungus'].includes(kind))throw Error('Choose bough, frond, shard or fungus.');
  if(!root?.isObject3D)throw Error('biota needs a local Object3D root.');
  const p={ink:0x254d43,mid:0x589969,trim:0xb7ce79,glow:0xf6d897,...palette};
  const paints=new Map(),water=plan.scenery==='lagoon',frost=plan.climate==='frost',night=plan.light==='night';
  const color=(c,b)=>new T.Color(c).lerp(new T.Color(b),.28).getHex();
  function paint(c,glow=false){
    const k=c+':'+glow;
    if(!paints.has(k))paints.set(k,glow?new T.MeshBasicMaterial({color:c}):new T.MeshStandardMaterial({color:c,roughness:kind==='shard'?.32:.68,metalness:kind==='shard'?.17:0,side:T.DoubleSide}));
    return paints.get(k);
  }
  function mesh(g,c,name,glow=false){const m=new T.Mesh(g,paint(c,glow));m.name='biota.'+name;m.castShadow=!glow;m.receiveShadow=!glow;root.add(m);return m;}
  function solid(g,c,pos,scale,name){const m=mesh(g,c,name);m.position.set(...pos);m.scale.set(...scale);return m;}
  const v=a=>new T.Vector3(...a);
  // Taper along a sampled curved spine. Parallel frames preserve round cross
  // sections while the trunk bends, including its narrow branch junctions.
  function stem(points,r0,r1,c,name,steps=10,sides=7){
    const curve=new T.CatmullRomCurve3(points.map(v)),frames=curve.computeFrenetFrames(steps,false),pos=[],idx=[];
    for(let i=0;i<=steps;i++){
      const t=i/steps,at=curve.getPointAt(t),r=r0*(1-t)+r1*t;
      for(let j=0;j<=sides;j++){
        const a=j/sides*Math.PI*2,q=at.clone().addScaledVector(frames.normals[i],Math.cos(a)*r).addScaledVector(frames.binormals[i],Math.sin(a)*r);
        pos.push(q.x,q.y,q.z);
        if(i<steps&&j<sides){const k=i*(sides+1)+j;idx.push(k,k+sides+1,k+1,k+1,k+sides+1,k+sides+2);}
      }
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();return mesh(g,c,name);
  }
  // Folded leaf surfaces carry a midrib, unequal side widths and a pointed tip.
  function leaf(a,b,width,c,name='leaf',vein=true){
    const from=v(a),to=v(b),delta=to.clone().sub(from),axis=delta.clone().normalize(),cross=new T.Vector3(-axis.z,0,axis.x);
    if(cross.length()<.1)cross.set(1,0,0);cross.normalize();
    const pos=[],idx=[],steps=8;
    for(let i=0;i<=steps;i++){
      const t=i/steps,at=from.clone().addScaledVector(delta,t);at.y+=Math.sin(t*Math.PI)*width*.55;
      const w=Math.pow(Math.sin(t*Math.PI),.8)*width*(.86+.14*Math.sin(t*5));
      for(let j=-1;j<=1;j++){
        const q=at.clone().addScaledVector(cross,w*j*(j<0?.82:1));q.y-=Math.abs(j)*w*.18;pos.push(q.x,q.y,q.z);
      }
      if(i<steps)for(let j=0;j<2;j++){const n=i*3+j;idx.push(n,n+3,n+1,n+1,n+3,n+4);}
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();mesh(g,c,name);
    if(vein)stem([a,[from.x+delta.x*.5,from.y+delta.y*.5+width*.55,from.z+delta.z*.5],b],.005,.0015,color(c,p.trim),'midrib',6,4);
  }
  function pebble(at,scale,c,name='pebble'){
    const g=new T.DodecahedronGeometry(1,0),a=g.attributes.position;
    for(let i=0;i<a.count;i++){
      const x=a.getX(i),y=a.getY(i),z=a.getZ(i),r=1+.12*Math.sin(x*7+z*3+y*4);
      a.setXYZ(i,x*r,Math.max(-.44,y)*r,z*r);
    }
    g.computeVertexNormals();const m=solid(g,c,at,scale,name);m.rotation.y=rand()*6.28;return m;
  }
  function blossom(at,size,c){
    const [x,y,z]=at;
    for(let i=0;i<5;i++){
      const a=i/5*6.283,petal=solid(new T.SphereGeometry(1,7,4),c,[x+Math.cos(a)*size*.49,y+.005,z+Math.sin(a)*size*.49],[size*.58,size*.16,size*.32],'petal');petal.rotation.y=-a;
    }
    solid(new T.SphereGeometry(1,7,4),p.glow,[x,y+.015,z],[size*.24,size*.2,size*.24],'pollen');
  }
  function basal(){
    for(let i=0;i<7;i++){
      const a=rand()*6.283,r=.06+rand()*.22;
      pebble([Math.cos(a)*r,.015,Math.sin(a)*r],[.04+rand()*.04,.022+rand()*.018,.035+rand()*.035],i%3?p.ink:p.mid,'root-stone');
    }
    // Low fan leaves and fern pinnules cover the soil with distinct scales.
    // Keep them close to the local origin so they never occupy the play lane.
    const patchStart=root.children.length;
    for(let i=0;i<11;i++){
      const a=i*2.39996,r=.19+rand()*.21;
      leaf([Math.cos(a)*.04,.008,Math.sin(a)*.04],[Math.cos(a)*r,.035+rand()*.08,Math.sin(a)*r],.027+rand()*.025,i%3===0?color(p.mid,p.trim):p.ink,'ground-rosette',false);
    }
    for(let i=0;i<3;i++){
      const a=i*2.39996,dx=Math.cos(a),dz=Math.sin(a),rise=.11+rand()*.08;
      const base=[dx*.1,.012,dz*.1],tip=[dx*.37,rise,dz*.37];
      stem([base,[dx*.22,rise*.9,dz*.22],tip],.003,.001,p.mid,'fern-spine',5,4);
      for(let j=1;j<=3;j++){
        const t=j/4,x=dx*(.1+t*.27),y=.012+rise*t,z=dz*(.1+t*.27),w=.055*(1-t*.5);
        for(const sign of [-1,1])leaf([x,y,z],[x-dz*w*sign+dx*.035,y+.02,z+dx*w*sign+dz*.035],.017,p.mid,'fern-pinna',false);
      }
    }
    // Consolidate the small ground cover within its material groups. The
    // caller can still merge larger sets without paying for each pinnule.
    const patches=new Map();
    for(const child of root.children.slice(patchStart)){
      if(!patches.has(child.material))patches.set(child.material,[]);
      patches.get(child.material).push(child);
    }
    for(const [material,children]of patches){
      const positions=[],normals=[];
      for(const child of children){
        child.updateMatrix();const transformed=child.geometry.clone().applyMatrix4(child.matrix),g=transformed.index?transformed.toNonIndexed():transformed;
        positions.push(...g.attributes.position.array);normals.push(...g.attributes.normal.array);
        if(g!==transformed)g.dispose();transformed.dispose();child.geometry.dispose();child.removeFromParent();
      }
      const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
      const cover=new T.Mesh(g,material);cover.name='biota.ground-cover';cover.castShadow=cover.receiveShadow=true;root.add(cover);
    }
  }
  if(kind==='bough'){
    const bark=color(p.ink,0x6b4c39),bend=(rand()-.5)*.1;
    stem([[0,0,0],[-.06,.27,.02],[bend,.61,-.035],[.08,1.03,0]],.095,.024,bark,'trunk',15,9);
    for(let i=0;i<6;i++){
      const a=i/6*6.283+.2,r=.16+rand()*.045;
      stem([[Math.cos(a)*r,.006,Math.sin(a)*r],[Math.cos(a)*r*.3,.035,Math.sin(a)*r*.3],[0,.2,0]],.014,.038,bark,'root',5,5);
    }
    for(let i=0;i<8;i++){
      const a=i*2.39996,r=.27+rand()*.12,h=.75+rand()*.25;
      const end=[Math.cos(a)*r,h,Math.sin(a)*r*.75];
      stem([[bend,.44+i*.047,0],[end[0]*.5,h-.14,end[2]*.45],end],.031,.009,bark,'branch',7,6);
      // Dense leaf sprays cover a narrow inner volume. Their tapered edges
      // keep the crown botanical even in silhouette and at oblique angles.
      const shade=solid(new T.SphereGeometry(1,12,7),p.ink,[end[0],end[1]+.025,end[2]],[.12,.065,.105],'inner-crown');shade.rotation.y=a;
      for(let j=0;j<9;j++){
        const theta=a+j*2.39996,reach=.13+rand()*.095;
        const from=[end[0]+Math.cos(theta)*.025,end[1]+.025+(j%3)*.037,end[2]+Math.sin(theta)*.025];
        const to=[from[0]+Math.cos(theta)*reach,from[1]+.025-rand()*.03,from[2]+Math.sin(theta)*reach];
        leaf(from,to,.052+rand()*.025,j%4===0?p.trim:j%3===0?color(p.mid,p.trim):p.mid,'canopy-leaf',j===0);
      }
      if(i%2===0){
        const tip=[end[0]*1.1,end[1]-.28-rand()*.13,end[2]*1.1];
        stem([end,[end[0]*1.12,end[1]-.13,end[2]],tip],.005,.002,p.ink,'hanging-vine',6,4);
        for(let j=0;j<3;j++){
          const t=(j+1)/4,at=end.map((n,k)=>n+(tip[k]-n)*t);
          leaf(at,[at[0]+.06*(j%2?1:-1),at[1]-.075,at[2]+.025],.025,p.mid,'vine-leaf',false);
        }
        if(plan.dressing==='botanical'||night)blossom(tip,.045,night?p.glow:p.trim);
      }
    }
    basal();
  }
  if(kind==='frond'){
    basal();
    if(water){
      for(let i=0;i<7;i++){
        const a=i*2.39996,r=.2+rand()*.18,h=.4+rand()*.52;
        const top=[Math.cos(a)*r,h,Math.sin(a)*r],base=[Math.cos(a)*.055,.018,Math.sin(a)*.055];
        stem([base,[top[0]*.24,h*.58,top[2]*.35],top],.010,.003,p.mid,'kelp-spine',10,6);
        for(let j=1;j<=4;j++){
          const t=j/5,at=[top[0]*t*.8,h*t,top[2]*t*.8],sg=j%2?1:-1;
          leaf(at,[at[0]+Math.cos(a+1.57)*.25*sg,at[1]+.055,at[2]+Math.sin(a+1.57)*.25*sg],.085+rand()*.025,j%2?p.mid:color(p.mid,p.trim),'kelp-blade');
        }
      }
    }else{
      for(let i=0;i<9;i++){
        const a=i*2.39996,r=.29+rand()*.19,h=.25+rand()*.38;
        const base=[Math.cos(a)*.035,.018,Math.sin(a)*.035],top=[Math.cos(a)*r,h,Math.sin(a)*r];
        leaf(base,top,.07+rand()*.055,i%3===0?p.trim:i%2?p.mid:p.ink,'broad-leaf');
      }
      for(let i=0;i<3;i++){
        const a=rand()*6.283,r=.1+rand()*.14,h=.58+rand()*.24,top=[Math.cos(a)*r,h,Math.sin(a)*r];
        stem([[top[0]*.3,0,top[2]*.3],[top[0]*1.2,h*.6,top[2]],top],.009,.004,p.ink,'flower-stalk',9,5);
        blossom(top,.055+rand()*.023,p.glow);
      }
    }
  }
  if(kind==='shard'){
    const dry=plan.climate==='dry'||plan.scenery==='dunes',rock=frost?color(p.mid,0xc8e0e1):dry?color(p.mid,0xa36d53):color(p.ink,0x697b86);
    for(let i=0;i<5;i++){
      const a=i*2.39996,r=i===0?0:.2+rand()*.1,h=i===0?.4:.12+rand()*.19;
      pebble([Math.cos(a)*r,h*.35,Math.sin(a)*r],[.18+rand()*.14,h,.15+rand()*.1],i%2?rock:color(rock,p.trim),'bedrock');
    }
    for(let i=0;i<7;i++){
      const a=i*2.39996,r=.05+rand()*.18,h=i===0?.72:.22+rand()*.33,w=.036+rand()*.036;
      const group=new T.Group();root.add(group);group.position.set(Math.cos(a)*r,.1,Math.sin(a)*r);group.rotation.set(Math.sin(a)*.15,rand()*6.283,Math.cos(a)*.18);
      const shaft=new T.Mesh(new T.CylinderGeometry(w,w*1.14,h*.77,6),paint(i%2?p.mid:p.trim));shaft.position.y=h*.385;shaft.name='biota.crystal-body';group.add(shaft);
      const tip=new T.Mesh(new T.ConeGeometry(w,h*.23,6),paint(frost?p.glow:color(p.trim,p.glow)));tip.position.y=h*.885;tip.name='biota.crystal-tip';group.add(tip);
      shaft.castShadow=shaft.receiveShadow=tip.castShadow=tip.receiveShadow=true;
      // Thin bright bevels expose each facet instead of a flat polygon rod.
      for(let j=0;j<3;j++){
        const ang=j/3*6.283+.52;
        const edge=new T.Mesh(new T.CylinderGeometry(.0016,.0023,h*.79,3),paint(j===0?p.glow:color(p.trim,p.glow),j===0));
        edge.name='biota.crystal-edge';edge.position.set(Math.sin(ang)*w*1.06,h*.385,Math.cos(ang)*w*1.06);group.add(edge);
      }
      const core=new T.Mesh(new T.ConeGeometry(w*.53,h*.16,6),paint(p.glow,true));core.position.y=h*.91;core.name='biota.crystal-glint';group.add(core);
      if(night){const band=new T.Mesh(new T.CylinderGeometry(w*1.018,w*1.018,.009,6),paint(p.glow,true));band.position.y=h*.63;band.name='biota.crystal-band';group.add(band);}
    }
    for(let i=0;i<8;i++){
      const a=rand()*6.283,r=.22+rand()*.19;
      pebble([Math.cos(a)*r,.018,Math.sin(a)*r],[.02+rand()*.035,.018,.025+rand()*.025],i%2?rock:p.trim,'scree');
    }
  }
  if(kind==='fungus'){
    basal();
    for(let i=0;i<5;i++){
      const a=i*2.39996,r=i===0?0:.16+rand()*.19,h=i===0?.73+rand()*.21:.18+rand()*.47,cap=i===0?.21+rand()*.065:.095+rand()*.09;
      const x=Math.cos(a)*r,z=Math.sin(a)*r,bend=(rand()-.5)*.23;
      stem([[x,-.018,z],[x+bend,h*.51,z-.025],[x,h*.94,z]],cap*.28,cap*.12,color(p.trim,p.ink),'mushroom-stem',10,7);
      solid(new T.SphereGeometry(1,10,6),p.ink,[x,.005,z],[cap*.65,.025,cap*.51],'mycelium-bed');
      for(let j=0;j<3;j++){
        const a=j/3*6.283;
        stem([[x+Math.cos(a)*cap*.64,.003,z+Math.sin(a)*cap*.64],[x+Math.cos(a)*cap*.2,.021,z+Math.sin(a)*cap*.2],[x,.07,z]],.005,.011,color(p.mid,p.trim),'mycelium',5,4);
      }
      const ring=[new T.Vector2(.001,h+cap*.22),new T.Vector2(cap*.28,h+cap*.19),new T.Vector2(cap*.64,h+cap*.07),new T.Vector2(cap*.91,h-cap*.15),new T.Vector2(cap,h-cap*.28),new T.Vector2(cap*.93,h-cap*.34),new T.Vector2(cap*.55,h-cap*.31),new T.Vector2(cap*.09,h-cap*.46)];
      const g=new T.LatheGeometry(ring,32),attr=g.attributes.position,colors=[];
      const capTop=new T.Color(p.trim).lerp(new T.Color(p.glow),.19),capRim=new T.Color(p.mid),capShade=new T.Color(p.ink);
      const capForm=i%3===0?.94:i%3===1?1.75:1.3;
      for(let n=0;n<attr.count;n++){
        const px=attr.getX(n),py=attr.getY(n),pz=attr.getZ(n),ang=Math.atan2(pz,px),q=Math.hypot(px,pz)/cap;
        const scallop=Math.sin(ang*9+i)*cap*.045*q*q;
        attr.setXYZ(n,px*(1+.035*Math.sin(ang*5+i)),h+(py-h)*capForm+scallop,pz*(1+.035*Math.sin(ang*5+i)));
        const shade=capTop.clone().lerp(capRim,Math.min(1,q*.83)).lerp(capShade,Math.max(0,(h-py)/cap)*.43);
        const grain=.96+.04*Math.sin(ang*21+q*51)*Math.sin(ang*39-q*31);shade.multiplyScalar(grain);colors.push(shade.r,shade.g,shade.b);
      }
      g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.computeVertexNormals();
      const capPaint=paint(0xffffff);capPaint.vertexColors=true;capPaint.roughness=.57;
      const top=new T.Mesh(g,capPaint);top.name='biota.mushroom-cap';top.castShadow=top.receiveShadow=true;root.add(top);top.position.set(x,0,z);
      const hem=mesh(new T.TorusGeometry(cap*.965,cap*.014,4,32),color(p.glow,p.trim),'mushroom-skirt',night);hem.rotation.x=Math.PI/2;hem.position.set(x,h-cap*.29*capForm,z);
      const inner=mesh(new T.ConeGeometry(cap*.88,cap*.09,24,1,true),p.glow,'mushroom-gills',true);inner.position.set(x,h-cap*.34*capForm,z);inner.rotation.x=Math.PI;
      for(let j=0;j<10;j++){
        const ang=j/10*6.283,rr=cap*(.25+rand()*.5),py=h+cap*(.2-.42*(rr/cap)**1.6)*capForm;
        const spot=solid(new T.SphereGeometry(1,6,4),p.glow,[x+Math.cos(ang)*rr,py,z+Math.sin(ang)*rr],[cap*.048,cap*.023,cap*.065],'cap-speckle');spot.rotation.y=-ang; if(night&&j<3)spot.material=paint(p.glow,true);
      }
    }
  }
  root.userData.biota={kind,underwater:water,materialCount:paints.size};
  return root;
}
