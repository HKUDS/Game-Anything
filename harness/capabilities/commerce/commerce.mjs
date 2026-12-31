import {studio,template,json,int,id,str,obj,list,check,unique} from '../../cli/lib/project/production/common.mjs';
export const commerce=studio('commerce','economy','build',{
  currency:{...str,pattern:'^[A-Z]{3}$'},products:list(obj({
    sku:id,price:int(),kind:{...str,pattern:'^(purchase|subscription|ad)$'},days:int(0,366)
  }),1,500)
},c=>{
  unique(c.products.map(p=>p.sku),'SKU');
  for(const p of c.products){
    check((p.kind==='ad')===(p.price===0),'Only rewarded ads are free');
    check((p.kind==='subscription')===(p.days>0),'Expected subscription duration');
  }
  return {assets:{'store.mjs':'export const config='+json(c)+';\n'+template('store.mjs'),'shop.mjs':template('shop.mjs'),
    'AppleStore.swift':template('AppleStore.swift'),
    'apple-orders.mjs':template('apple-orders.mjs')}};
});
