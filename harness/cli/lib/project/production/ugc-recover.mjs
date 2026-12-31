// Offline export for the owner of a stopped local rehearsal. Never replay decisions.
import fs from 'node:fs';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';

const [dir,map,out]=process.argv.slice(2);
if(!dir||!map||!out)throw Error('Usage: node recover.mjs PRIVATE_DIR MAP NEW_DIR');
const data=path.join(dir,'ga-sandbox'),file=path.join(data,'moderation.sqlite');
const stat=fs.lstatSync(file);
if(!fs.lstatSync(dir).isDirectory()||!fs.lstatSync(data).isDirectory()||!stat.isFile()||stat.nlink!==1)
  throw Error('Expected a private sandbox database');
const db=new DatabaseSync(file,{readOnly:true});
let row;
try{
  row=db.prepare('SELECT source FROM maps WHERE id=?').get(map);
}finally{db.close();}
if(!row)throw Error('Unknown map');
const source=JSON.parse(row.source);
if(source.map!==map||!Array.isArray(source.events))throw Error('Invalid map history');
const first=source.events.findIndex(e=>['approve','publish','rollback'].includes(e.action)&&!e.subject);
fs.mkdirSync(out,{mode:0o700});
fs.mkdirSync(path.join(out,'ugc'),{mode:0o700});
fs.writeFileSync(path.join(out,'ugc','source.json'),row.source,{flag:'wx',mode:0o600});
console.log('Exported private ugc/source.json without validation or replay.');
if(first>=0)console.log('Review again from unsigned event '+(first+1)+'. Keep the original history.');
