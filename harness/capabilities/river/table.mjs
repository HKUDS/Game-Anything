const el=id=>document.getElementById(id);
const seat=location.hash==='#west'?1:0;
const names=['东席','西席'];
const buttons=[...el('moves').children];
const dialog=document.querySelector('dialog'),form=document.querySelector('form');
const list=document.querySelector('ul');
let game={},match,busy=false,kit,hasHud=false,disposed=false,inflight;
async function call(op,body={}){
  const res=await fetch('/move',{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({...body,op,seat}),signal:AbortSignal.timeout(6000)});
  if(!res.ok)throw Error('操作未完成，请确认当前回合后重试。');
  const result=await res.json();
  hasHud=result.hud;
  return result.value;
}
const fail=()=>{el('error').textContent='连接中断或操作未完成，请稍后重试。';};
el('partner').href=seat?'#east':'#west';
const stones=Array.from({length:15},(_,i)=>{
  const stone=document.createElement('b');
  stone.style.setProperty('--angle',((i*13)%19-9)+'deg');
  stone.style.setProperty('--tone',['#627a75','#d1c7a6','#849993','#96957f','#425853'][(i*7+Math.floor(i/5))%5]);
  el('stones').append(stone);
  return stone;
});
function remaining(){return game.state?.stones??15;}
function allowed(n){
  return match&&!busy&&!game.end&&(game.state?.active??0)===seat&&n<=remaining();
}
function paint(){
  const end=game.end;
  const active=game.state?.active??0;
  el('seat').textContent=names[seat]+' · 第 '+((game.rev??0)+(end?0:1))+' 手';
  el('title').textContent=end?(end.winner===seat?'此局你赢了':'对席胜出'):active===seat?'轮到你取石':'静候对席';
  el('remaining').textContent='余 '+remaining()+' 颗';
  stones.forEach((s,i)=>s.classList.toggle('gone',i>=remaining()));
  el('again').hidden=!end;
  el('moves').hidden=!!end;
  buttons.forEach((b,i)=>{b.disabled=!allowed(i+1);});
  kit?.refresh();
}
function note(text,who){
  const item=document.createElement('li');
  item.textContent=names[who]+'　'+text;list.prepend(item);
  if(list.children.length>6)list.lastChild.remove();
}
async function poll(){
  if(inflight)return inflight;
  inflight=call('poll').then(data=>{
    if(disposed)return;
    if(match!==data.match||data.game.rev>=(game.rev??0)){
      game=data.game;match=data.match;
    }
    data.messages.forEach(m=>note(m,1-seat));
    paint();
    return data;
  }).finally(()=>{inflight=null;});
  return inflight;
}
async function take(number){
  if(!allowed(number))return false;
  busy=true;el('error').textContent='';paint();
  try{
    const current=match;
    const result=await call('take',{number,match,revision:game.rev,requestId:crypto.randomUUID()});
    if(match===current&&result.rev>=game.rev)game=result;
    return true;
  }catch{fail();return false;}
  finally{busy=false;paint();}
}
buttons.forEach((b,i)=>{b.disabled=true;b.onclick=()=>take(i+1);});
el('again').onclick=async()=>{
  try{await call('reset',{match});await poll();}catch{fail();}
};
form.onsubmit=async e=>{
  e.preventDefault();
  const text=el('message').value.trim();
  if(!text)return;
  try{await call('chat',{text});note(text,seat);el('message').value='';}
  catch{fail();}
};
async function start(){
  const options=await poll();
  if(hasHud){
    const {mount}=await import('./interface.mjs');
    kit=mount({
      hudOptions:{title:'水石局',menuKey:'KeyI',statLabels:{turn:'已走'}},
      state:()=>({turn:game.rev,busy}),step:id=>take(Number(id)),
      legalActions:()=>buttons.flatMap((b,i)=>allowed(i+1)?[{id:String(i+1),label:b.textContent}]:[])
    });
  }
  form.hidden=!options.chat;
  if(options.shop){
    const {mount}=await import('./shop.mjs');
    await mount(el('store'),{catalog:()=>call('catalog'),restore:()=>call('restore'),
      checkout:(sku,requestId)=>call('checkout',{sku,requestId})});
    el('supplies').hidden=false;
    el('supplies').onclick=()=>dialog.showModal();
    el('close').onclick=()=>dialog.close();
    el('refund').onclick=async()=>{
      const b=el('refund');b.disabled=true;
      try{el('result').textContent=await call('refund')?'已退款，可恢复购买核对':'没有待退订单';}
      catch{el('result').textContent='未完成退款，请重试。';}
      finally{b.disabled=false;}
    };
  }
  const timer=setInterval(()=>{if(!document.hidden)poll().catch(fail);},900);
  addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
  addEventListener('pagehide',()=>{disposed=true;clearInterval(timer);kit?.dispose();},{once:true});
}
start().catch(fail);
