// The rule adapter owns progress. This scene only illustrates its live state.
export function turnStage(createStage,canvas,options){
  const s=createStage(canvas,options);
  const ctx=s.ctx;
  let state,start=0,last,muted=false;
  const quiet=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mute=document.querySelector('#sound');
  mute.onclick=()=>{
    muted=!muted;
    mute.setAttribute('aria-pressed',String(muted));
    mute.textContent=muted?'× ♫':'♫';
    s.mute(muted);
  };
  function draw(now){
    const w=canvas.width,h=canvas.height;
    const t=quiet?0:now*.001;
    const age=quiet?1:Math.min(1,(now-start)/520);
    const bounce=Math.sin(age*Math.PI);
    const floor=s.theme.floor*h,size=Math.min(w*(w<h?.365:.28),h*.384);
    const failed=state.outcome==='lost',cleared=state.outcome==='won';
    s.begin(now,Math.sin(t*.23)*.13);
    const pose=failed?'hurt':cleared||bounce>.12?'active':'idle';
    if('gap' in state){
      const risk=Math.min(1,Math.abs(state.gap)/1.5);
      s.glow(w*.7,h*.38,h*.64,risk>.7?'#ed6846':'#ffbd5a');
      for(let i=0;i<22;i++){
        const front=i>=11,x=(i%11-.5)*.102*w;
        const height=h*(.14+.22*(.5+.5*Math.sin(i*7.23))+(front?0:.18));
        const y=floor-height;
        s.cut('M0 100V20L38 0H72L100 16V100Z',x,y,w*.115,height,front?'#324f60':'#704b66',{rim:'#ffbf75'});
        for(let j=0;j<8;j++){
          ctx.fillStyle=(j+i)%4>risk*2?'#ffc46d':'#28243a';
          ctx.fillRect(x+w*(.017+.022*(j%4)),y+height*(.28+.29*Math.floor(j/4)),w*.01,height*.15);
        }
      }
      ctx.strokeStyle='#fff0ae';ctx.lineWidth=5;ctx.beginPath();
      last.forEach((gap,i)=>ctx.lineTo(w*(.12+.125*i),h*(.52-gap*.12)));
      ctx.stroke();
      s.label(String(state.gap.toFixed(2)),w*(.12+.125*(last.length-1)),h*(.46-state.gap*.12),25);
    }else{
      const hero=w*.218;
      s.sprite(pose,hero,floor,size,{lift:bounce*size*.15,tilt:bounce*(failed?-.13:.07)});
      if('amount' in state){
        state.amount.forEach((n,i)=>{
          const x=w*(.44+.16*i),box=Math.min(size*.38,w*.14);
          for(let j=0;j<Math.max(1,Math.min(6,n));j++){
            ctx.globalAlpha=n?1:.4;
            s.sprite('crate',x,floor-j*box*.45,box,{lift:bounce*box*.18,shadow:j===0});
          }
          ctx.globalAlpha=1;
          s.label(String(n),x,floor-box*.4,box*.37);
        });
      }else if('backlog' in state){
        const {p,rect,oval,glow}=s.brush;
        const u=Math.min(w*.21,h*.21),signal=w*.91;
        const risk=state.backlog/(state.queueLimit??80);
        const lamp=failed?'#ff4c30':risk>.6?'#ffc65f':'#82f89a';
        rect(signal-u*.028,floor-u*1.45,u*.056,u*1.45,3,p.ink);
        rect(signal-u*.14,floor-u*1.55,u*.28,u*.78,u*.09,p.ink,p.light,2);
        for(let i=0;i<3;i++){
          const y=floor-u*(1.4-i*.24),on=i===(failed?0:risk>.6?1:2);
          if(on)glow(signal,y,u*.5,lamp);
          oval(signal,y,u*.095,u*.095,on?lamp:p.near);
        }
        const n=1+Math.min(2,Math.ceil(risk*2));
        const scale=Math.min(u*1.23,w*.48/n);
        for(let i=0;i<n;i++){
          const x=w*.88-scale*(i+.5)-bounce*u*.2;
          s.sprite('car',x,floor,scale,{tilt:failed?-.06*bounce:0});
        }
      }else if('voltage' in state||'span' in state){
        for(let i=0;i<2;i++){
          const x=w*(.54+i*.19);
          s.sprite('stone',x,floor,size*.51,{tilt:failed?(i?-.18:.18):0});
          if('voltage' in state){
            ctx.globalAlpha=cleared?1:.55;
            s.sprite('crystal',x,floor-size*.45,size*.38,{focus:cleared,lift:failed?-size*.23:5*Math.sin(t*2),shadow:false});
            ctx.globalAlpha=1;
          }
        }
        if('span' in state)s.cut('M0 0H100V100H0Z',w*.45,floor-size*.51,w*.37,size*.06,failed?'#ad5733':'#aaada4',{angle:failed?.25:0});
      }else{
        const lift=failed?0:h*(.12+.11*Number(state.turn>0))+Math.sin(t*2)*6;
        s.sprite('airship',w*(.6+Math.sin(t*.55)*.025),floor,size*1.11,{lift,tilt:failed?.21:-bounce*.16});
      }
    }
    s.finish();
    requestAnimationFrame(draw);
  }
  return next=>{
    const first=!state;
    state=next;
    if(!state.turn)last=[];
    if('gap' in state)last.push(state.gap);
    if(first)requestAnimationFrame(draw);
    else{
      start=performance.now();
      s.cue(!state.turn?'retry':state.outcome==='playing'?'move':state.outcome,canvas.width*.59,canvas.height*(canvas.width<canvas.height?.67:.53));
    }
  };
}
