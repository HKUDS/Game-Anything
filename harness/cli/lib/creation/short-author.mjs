// Optional OpenCode host hook for small browser games. No model-specific
// settings, file rewrites, background processes or access to player records.
export default async function shortAuthor(){
  const sessions=new Map();
  const session=id=>{
    if(!sessions.has(id))sessions.set(id,{runs:0,plays:0});
    return sessions.get(id);
  };
  return {
    'tool.execute.before':async({tool,sessionID},{args})=>{
      if(tool!=='bash'||!/(?:^|[\s;&|/])(?:node|bun|deno|python3?|tsx)\s+[^\n]*\.(?:[cm]?[jt]s|py)\b/.test(args.command??''))return;
      const s=session(sessionID);
      if(s.runs>=(s.plays?2:1))throw Error('Browser checkpoint. Pause standalone scripts. Write or edit game/index.html now. Run play_game with an actual input on that page, then compare_routes on two starts. A real browser test reopens script runs. Keep the rules in the game and simplify any decision that needs a separate solver.');
      s.runs++;
    },
    'tool.execute.after':async({tool,sessionID,args},output)=>{
      if(!/(?:^|_)(?:play_game|compare_routes)$/.test(tool))return;
      if((args?.entry??'game/index.html')!=='game/index.html')return;
      const routes=args?.routes??[args?.steps??[]];
      if(!routes.some(r=>Array.isArray(r)&&r.some(a=>typeof a==='string'||a?.key||a?.keys||a?.point||a?.drag)))return;
      const receipt=output.content?.find(c=>c.type==='text')?.text??output.output;
      if(!/"(?:inputEvidence|matrix)"\s*:/.test(receipt??''))return;
      const s=session(sessionID);
      s.runs=0;s.plays++;
    },
    event:async({event})=>{
      if(event.type==='session.deleted')sessions.delete(event.properties.info.id);
    }
  };
}
