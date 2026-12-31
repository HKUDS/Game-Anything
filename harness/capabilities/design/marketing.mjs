import {studio,id,str,int,list,obj,check,digest,json,unique,template} from '../../cli/lib/project/production/common.mjs';
const hash={...str,pattern:'^[a-f0-9]{64}$'};
const fields={
  title:str,pitch:str,features:list(str,1,12),platforms:list(str,1,12),call:str,
  capture:obj({build:hash,frames:hash,count:int(1,18000)}),fps:int(1,120),
  shots:list(obj({start:int(),end:int(1),caption:str}),1,100),
  source:str,origin:{...str,pattern:'^(example|export)$'},
  wishlist:list(obj({day:{...str,pattern:'^\\d{4}-\\d{2}-\\d{2}$'},channel:id,visits:int(),added:int(),removed:int()}))
};
export const marketing=studio('marketing','release','build',fields,input=>{
  const {title,pitch,features,platforms,call,capture,fps,shots,wishlist,source,origin}=input;
  check(shots.every(s=>s.start<s.end&&s.end<=capture.count)&&shots.reduce((n,s)=>n+s.end-s.start,0)<=18000,'Shot outside recording');
  unique(wishlist.map(r=>r.day+'/'+r.channel),'daily channel');
  const totals=new Map();
  for(const r of wishlist){
    check(!Number.isNaN(Date.parse(r.day))&&new Date(r.day).toISOString().startsWith(r.day),'Invalid day');
    const t=totals.get(r.channel)??{channel:r.channel,visits:0,added:0,removed:0};
    for(const key of ['visits','added','removed'])t[key]+=r[key];
    totals.set(r.channel,t);
  }
  const channels=[...totals.values()].map(t=>({...t,net:t.added-t.removed,addsPerVisit:t.visits?t.added/t.visits:null}));
  const store=['# '+title,pitch,features.map(f=>'- '+f).join('\n'),platforms.join(' · '),call,
    'Draft · build '+capture.build].join('\n\n')+'\n';
  return {assets:{'store.md':store,'cut.json':json({capture,fps,shots,store:digest(store)}),
    'cut.mjs':template('cut.mjs'),'wishlist.json':json({origin,source,inputDigest:digest(wishlist),wishlist,channels,
      interpretation:'Gross adds per reported visit. No unique user or causal attribution assumed.'})},
    warnings:origin==='example'?['Illustrative acquisition data']:[]};
});
