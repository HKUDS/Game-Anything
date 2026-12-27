// Pin-jointed lattice. Distance constraints accumulate damage from axial strain.
// World metres, fixed 120 Hz. Ground anchors and nodal contacts only.
export function createFrame({bays=8,stories=10,pitch=1,gravity=9.81,strength=.064}={}){
  const nodes=[],members=[],n=bays+1,h=1/120;
  let acc=0,time=0,failed=0;
  function link(a,b,type){
    members.push({a:nodes[a],b:nodes[b],type,rest:pitch*(type==='brace'?Math.SQRT2:1),
      stiffness:({beam:.76,column:.89,brace:.39})[type],damage:0,stress:0,broken:false});
  }
  for(let j=0;j<=stories;j++)for(let i=0;i<=bays;i++){
    const x=i*pitch,y=j*pitch,k=i+j*n;
    nodes.push({x,y,px:x,py:y,weight:j?1:0,floor:j});
    if(j){
      link(k-n,k,'column');
      if(i){
        link(k-1,k,'beam');
        if((i+j)%2)link(k-1-n,k,'brace');else link(k-n,k-1,'brace');
      }
    }
  }
  function breakBar(b){if(!b.broken){b.broken=true;failed++}}
  function blast(x,y,r=1.2,power=5){
    for(const b of members){
      const dx=(b.a.x+b.b.x)/2-x,dy=(b.a.y+b.b.y)/2-y;
      if(dx*dx+dy*dy<r*r)breakBar(b);
    }
    for(const p of nodes)if(p.weight){
      const X=p.x-x,Y=p.y-y,d=Math.max(.15,Math.hypot(X,Y)),impulse=h*power*Math.max(0,1-d/(r*2))/d;
      p.px-=X*impulse;p.py-=Y*impulse;
    }
  }
  function update(seconds,{wind=0,load=1}={}){
    acc+=Math.min(.1,seconds);
    while(acc>=h){
      acc-=h;time+=h;
      for(const p of nodes)if(p.weight){
        const {x,y}=p;
        p.x+=(x-p.px)*.996+h*h*wind*(p.floor/stories);
        p.y+=(y-p.py)*.996-h*h*gravity*(p.floor===stories?load:1);
        p.px=x;p.py=y;
      }
      for(let iter=0;iter<7;iter++){
        for(const b of members)if(!b.broken){
          const a=b.a,c=b.b;
          const x=c.x-a.x,y=c.y-a.y,d=Math.sqrt(x*x+y*y)||.00001;
          const strain=(d/b.rest-1);
          if(!iter){
            const capacity=strength*(b.type==='brace'?.7:1)*(strain<0?.81:1);
            b.stress=.85*b.stress+.15*strain/capacity;
            b.damage+=h*7*Math.max(0,Math.abs(strain)/capacity-.68)**2;
            if(b.damage>=1){breakBar(b);continue}
          }
          const w=(d-b.rest)/d*b.stiffness/(a.weight+c.weight);
          a.x+=a.weight*w*x;a.y+=a.weight*w*y;c.x-=c.weight*w*x;c.y-=c.weight*w*y;
        }
        // Local broad phase. Contact after failure transfers impulses to nearby floors.
        if(failed&&iter%3===0){
          const grid=new Map(),cell=pitch*.34;
          for(const p of nodes){
            const key=Math.floor(p.x/cell)+4096*Math.floor(p.y/cell);
            for(let j=-4096;j<=4096;j+=4096)for(let i=-1;i<=1;i++){
              const bucket=grid.get(key+i+j);
              if(!bucket)continue;
              for(const q of bucket){
                const x=p.x-q.x,y=p.y-q.y,d=x*x+y*y;
                if(d>=cell*cell||!d)continue;
                const f=(cell/Math.sqrt(d)-1)/(p.weight+q.weight||1);
                p.x+=p.weight*x*f;p.y+=p.weight*y*f;q.x-=q.weight*x*f;q.y-=q.weight*y*f;
              }
            }
            if(!grid.has(key))grid.set(key,[]);
            grid.get(key).push(p);
          }
        }
        for(const p of nodes)if(p.weight&&p.y<.13*pitch){
          p.py=p.y=.13*pitch;p.px+=.4*(p.x-p.px);
        }
      }
    }
    return {time,failed,roof:Math.max(...nodes.map(p=>p.y))};
  }
  return {nodes,members,update,blast};
}
