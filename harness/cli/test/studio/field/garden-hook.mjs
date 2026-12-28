export function garden(edit,add){
  edit('core.js','let audio,mute=false',`import {voicePool} from './mixer.mjs'
const pool=window.voices=voicePool(24)
let audio,mute=false`);
  edit('core.js','o.start(s);o.stop(s+d)','o.start(s);o.stop(s+d);pool.track(o,"garden")');
  edit('garden.js','function undo(){','function undo(){window.voices.cancel("garden");');
  edit('garden.js','function load(n){','function load(n){window.voices.cancel("garden");');
  edit('garden.js','canvas.onpointerdown=e=>{down=pick(e,hit);canvas.setPointerCapture(e.pointerId)}',`import {transfer} from './pointer.mjs'
import {counts} from './locale-ui.mjs'
const pours=counts({en:{one:'{count} pour',other:'{count} pours'},'zh-CN':{other:'倒了 {count} 次'}})
const gesture=transfer(canvas,e=>{const j=pick(e,hit);return j<0?null:j},(down,j)=>{
 if(down!==j&&amount[down])selected=down
 pickJar(j)
},{active:()=>!move&&!win&&!window.locked})`);
  edit('garden.js','canvas.onpointerup=e=>{const j=pick(e,hit);if(!move&&down>=0&&j>=0&&down!==j&&amount[down])selected=down;pickJar(j);down=-1}','');
  edit('garden.js',"tr('倒了 '+history.length+' 次',history.length+' pours')","pours(document.documentElement.lang,history.length)");
  add('garden.js','window.bench={jars,marks,hit,solve,gesture}');
}
