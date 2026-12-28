import {studio,id,obj,num,list,str,unique,check,json,template,digest} from '../../cli/lib/project/production/common.mjs';

const point = list(num(),2,2);
const layer = obj({name:id,ink:id,points:list(point,3,1024)});
const layers = list(layer,1,256);
const instance = obj({actor:id,at:point,scale:num(.01,100)});
const header = '[gd_scene format=3]\n';
const root = name => '\n[node name="'+name+'" type="Node2D"]\n';

function validateContour(name,points){
  unique(points.map(p=>p.join(',')),name+' vertex');
  const cross=([x,y],[u,v],[a,b])=>(u-x)*(b-y)-(v-y)*(a-x);
  const n=points.length;
  const between=(a,b,c)=>c.every((v,i)=>v>=Math.min(a[i],b[i]) && v<=Math.max(a[i],b[i]));
  const straddles=(a,b,c,d)=>cross(a,b,c)*cross(a,b,d)<0;
  const touches=(a,b,c)=>cross(a,b,c)===0 && between(a,b,c);
  let area=0;
  for(let i=0;i<n;i++){
    const a=points[i],b=points[(i+1)%n];
    area+=a[0]*b[1]-b[0]*a[1];
    for(let j=i+2;j<n;j++){
      if(i===0 && j===n-1) continue;
      const c=points[j],d=points[(j+1)%n];
      check(!(straddles(a,b,c,d) && straddles(c,d,a,b)) && !touches(a,b,c) && !touches(a,b,d)
        && !touches(c,d,a) && !touches(c,d,b),'Crossed contour '+name);
    }
  }
  check(Math.abs(area)>1e-8,'Empty contour '+name);
}

export const atelier = studio('atelier','art','build',{
  palette:list(obj({name:id,color:{...str,pattern:'^#[0-9a-fA-F]{6}$'}}),1,256),
  actors:list(obj({name:id,variants:list(id,1,32),layers}),1,512),
  scenes:list(obj({name:id,layers,cast:list(instance,1,256)}),1,512)
},({palette,actors,scenes})=>{
  const assets={}, identities={};
  for(const item of [...actors,...scenes]) for(const layer of item.layers)
    validateContour(item.name+'/'+layer.name,layer.points);
  unique(palette.map(p=>p.name),'ink');
  const inks=new Map(palette.map(p=>[p.name,p.color]));
  const paint = (parts,accent)=>{
    unique(parts.map(p=>p.name),'layer');
    return parts.map(({name,ink,points})=>{
      const color=inks.get(ink==='Accent' && accent ? accent : ink);
      check(color,'Unknown ink '+ink);
      const rgb=color.slice(1).match(/../g).map(s=>parseInt(s,16)/255);
      const origin = points[0];
      const local = points.map(([x,y])=>[x-origin[0],y-origin[1]]);
      return '\n[node name="'+name+'" type="Polygon2D" parent="."]\nposition = Vector2('+origin+')\npolygon = PackedVector2Array('+local.flat()+')\ncolor = Color('+rgb+',1)\n';
    }).join('');
  };
  unique(actors.map(a=>a.name),'actor');
  for(const a of actors){
    unique(a.variants,'variant');
    const choices=a.variants.map((ink,i)=>{
      check(inks.has(ink),'Unknown variant '+ink);
      const file='actor_'+a.name+(i?'_'+i:'')+'.tscn';
      check(!assets[file],'Actor path collision');
      assets[file]=header+root(a.name)+paint(a.layers,ink);
      return {file,ink,sha256:digest(assets[file])};
    });
    identities[a.name]=choices;
  }
  unique(scenes.map(s=>s.name),'scene');
  for(const s of scenes){
    const names=[...new Set(s.cast.map(c=>c.actor))];
    const refs=names.map((n,i)=>{
      check(Object.hasOwn(identities,n),'Unknown actor '+n);
      return '[ext_resource type="PackedScene" path="'+identities[n][0].file+'" id="'+i+'"]\n';
    });
    unique([...s.layers.map(l=>l.name),...s.cast.map((_,i)=>'Cast'+i)],'scene node');
    assets['stage_'+s.name+'.tscn']=header+refs.join('')+root(s.name)+paint(s.layers)+s.cast.map(({actor,at,scale},i)=>
      '\n[node name="Cast'+i+'" parent="." instance=ExtResource("'+names.indexOf(actor)+'")]\nposition = Vector2('+at+')\nscale = Vector2('+scale+','+scale+')\n').join('');
  }
  assets["baseline.json"]=json(assets);
  assets["cast3d.mjs"]=template("cast3d.mjs");
  assets["reimport.mjs"]=template("reimport.mjs");
  assets['concepts.json']=json({palette,identities,scenes});
  return {assets};
});
