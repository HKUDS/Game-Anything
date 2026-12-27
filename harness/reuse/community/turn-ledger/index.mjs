// A forecast uses the same transition as a committed move, on private copies.
export function forecast(state,choices,advance,measure){
  const before=measure(structuredClone(state));
  return choices.map(choice=>{
    const after=measure(advance(structuredClone(state),structuredClone(choice)));
    const changes=Object.entries(before).map(([id,from])=>{
      const to=after[id];
      if(!Number.isFinite(from)||!Number.isFinite(to))throw TypeError('Use finite margins for '+id);
      return {id,from,to,delta:to-from,crossed:from>0&&to<=0};
    });
    return {choice,changes,minimum:Math.min(...changes.map(c=>c.to))};
  });
}

// Positive margins mean slack. Zero is a deadline. Keep the final decision
// with the player and expose the same information to keyboard users.
export function renderLedger(root,rows,{label=String,choose,unit=''}={}){
  root.replaceChildren();
  for(const row of rows){
    const button=document.createElement('button');
    button.type='button';
    const title=document.createElement('strong');
    title.textContent=label(row.choice);button.append(title);
    for(const {id,from,to,delta,crossed} of row.changes){
      const line=document.createElement('span');
      line.style.display='block';
      line.dataset.trend=to<=0?'danger':delta<0?'decrease':'safe';
      line.textContent=(crossed?'⚠ ':to<=0?'! ':delta>0?'↑ ':delta<0?'↓ ':'· ')+id+'  '+from+' → '+to+unit;
      button.append(line);
    }
    button.onclick=()=>choose(row.choice);
    root.append(button);
  }
}
