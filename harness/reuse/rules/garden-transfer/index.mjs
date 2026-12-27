function bind({amount,cap,target}){
function pour(a,i,j){
 if(i===j||i<0||j<0)return
 const d=Math.min(a[i],cap[j]-a[j])
 if(d>0){const b=a.slice();b[i]-=d;b[j]+=d;return b}
};
function solve(){
 const q=[[amount,[]]],seen=new Set()
 for(const [a,path] of q){
  if(a.join()===target.join())return path
  if(seen.has(a.join()))continue
  seen.add(a.join())
  for(let i=0;i<3;i++)for(let j=0;j<3;j++){const b=pour(a,i,j);if(b)q.push([b,[...path,[i,j]]])}
 }
};
return {pour,solve};
}
function step(cap,current,target,from=-1,to=-1){
 const valid=(xs,min)=>Array.isArray(xs)&&xs.length===3&&[0,1,2].every(i=>Number.isInteger(xs[i])&&xs[i]>=min&&xs[i]<=cap[i]);
 if(!valid(cap,1)||cap.some(n=>n>64)||!valid(current,0)||!valid(target,0))throw Error('Invalid capacity or volume');
 if(!((from===-1&&to===-1)||[from,to].every(n=>Number.isInteger(n)&&n>=0&&n<3)))throw Error('Invalid container index');
 const state={amount:current,cap,target};
 const next=bind(state).pour(current,from,to);
 state.amount=next??current.slice();
 const path=bind(state).solve();
 return {amount:state.amount,changed:!!next,solved:path?.length===0,remaining:path?.length??null,hint:path?.[0]??null};
}
export function create(){return {step,dispose(){}}}
