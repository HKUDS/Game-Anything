export const mode='turn',version='1',seats=2;
export const initial=()=>({stones:15,active:0});
export const valid=(state,seat,take)=>seat===state.active&&[1,2,3].includes(take)&&state.stones>=take;
export function reduce(state,moves){
  return {stones:state.stones-moves[state.active],active:1-state.active};
}
export const result=s=>s.stones===0?{winner:1-s.active}:null;
