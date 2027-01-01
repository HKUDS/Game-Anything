import {pathToFileURL} from 'node:url';
let game;
process.on('disconnect',()=>process.exit());
process.on('message',async({id,saved,seat,action})=>{
  try{
    game??=await import(pathToFileURL(process.argv[2]));
    const {version,seats}=game;
    if(game.mode!=='turn'||typeof version!=='string'||saved&&saved.version!==version||saved?.end)
      throw Error('Inactive or incompatible game');
    const state=saved?saved.state:game.initial();
    if(!Number.isInteger(seat)||seat<0||seat>=seats||!game.valid(structuredClone(state),seat,action))
      throw Error('Illegal turn');
    const moves=Array.from({length:seats},(_,i)=>i===seat?action:null);
    const next=game.reduce(state,moves,saved?.rev??0);
    process.send({id,result:{version,state:next,end:game.result(next)??null}});
  }catch(error){process.send({id,error:error.message});}
});
