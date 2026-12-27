import {playerRegistration} from './codex-player.mjs';
import {existsSync,lstatSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import path from 'node:path';

// Never opt a workspace into host trust or change a user's existing server.
export function registerGameHost(ws,pkg,log) {
  const command=process.execPath,args=[path.resolve(pkg,'scripts/game-anything.mjs'),'creation-host'];
  const dir=path.join(ws,'.codex'),file=path.join(dir,'config.toml');
  const safe=p=>{const stat=lstatSync(p,{throwIfNoEntry:false});return !stat||stat.isFile()&&stat.nlink===1;};
  if(!lstatSync(dir,{throwIfNoEntry:false})?.isSymbolicLink()&&safe(file)){
    mkdirSync(dir,{recursive:true});
    const prior=existsSync(file)?readFileSync(file,'utf8'):'';
    if(!/game_anything|^\s*mcp_servers\s*=/m.test(prior)){
      const player=playerRegistration();
      const vars=['GA_LESSON_WORKSPACE','GA_LESSONS_DISABLED','GA_DEADLINE_MS',...player.vars];
      const local=process.env.GA_CODEX_LOCAL_TOOLS==='1'
        ? ['play_game','find_parts','use_part','preview_part','compare_routes','inspect_scene',...(player.lines?['fresh_player','player_report','replay_guest']:[])].map(name=>'\n[mcp_servers.game_anything.tools.'+name+']\napproval_mode = "approve"\n').join(''):'';
      writeFileSync(file,'\n[mcp_servers.game_anything]\ncommand = '+JSON.stringify(command)+'\nargs = '+JSON.stringify(args)+'\ncwd = '+JSON.stringify(ws)+'\ntool_timeout_sec = 100\nenv_vars = '+JSON.stringify(vars)+'\n'+local+player.lines,{flag:'a'});
    }else log('Kept existing Codex server configuration.');
  }else log('Skipped linked Codex configuration.');
  const claude=path.join(ws,'.mcp.json');
  if(!lstatSync(claude,{throwIfNoEntry:false}))writeFileSync(claude,JSON.stringify({mcpServers:{game_anything:{command:'node',args:['node_modules/game-anything/scripts/game-anything.mjs','creation-host']}}},null,2)+'\n',{flag:'wx'});
  else log('Kept existing .mcp.json.');
  log('Open the project in a trusted host session. Check game_anything in the MCP list.');
}
