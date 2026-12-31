// Supply an authenticated backend session. No client-side grants.
export async function mount(parent,{catalog,checkout,restore}){
  const {currency,products}=await catalog();
  const view=document.createElement('section'),message=document.createElement('output');
  const zh=/^zh/i.test(document.documentElement.lang);
  view.setAttribute('aria-label',zh?'商城':'Store');
  message.setAttribute('aria-live','polite');
  const format=new Intl.NumberFormat(document.documentElement.lang||undefined,{style:'currency',currency});
  const unit=10**format.resolvedOptions().maximumFractionDigits;
  function button(text,run){
    const b=document.createElement('button');
    b.textContent=text;b.type='button';
    b.onclick=async()=>{
      b.disabled=true;
      try{message.textContent=await run();}
      catch{message.textContent=zh?'暂时不可用':'Unavailable';}
      finally{b.disabled=false;}
    };
    view.append(b);
  }
  for(const {sku,price,kind,days} of products){
    const cost=kind==='ad'?(zh?'观看广告':'Watch ad'):format.format(price/unit)+(days?' / '+days+(zh?' 天':' days'):'');
    let requestId;
    button(sku+' · '+cost,async()=>{
      requestId??=crypto.randomUUID();
      await checkout(sku,requestId);
      requestId=undefined;
      return zh?'请用恢复购买查询状态':'Check status with Restore';
    });
  }
  button(zh?'恢复购买':'Restore',async()=>(await restore()).map(x=>x.sku+' × '+x.grants).join(', ')||(zh?'暂无权益':'No grants'));
  view.append(message);parent.append(view);
  return ()=>view.remove();
}
