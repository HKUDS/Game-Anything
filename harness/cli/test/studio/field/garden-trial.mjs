import {paintProps} from './cast3d.mjs';
import {sequence} from './shots3d.mjs';
import {catalog} from './locale-ui.mjs';
const game=window.__GA__,{jars,marks,hit,solve,gesture}=window.bench;
const {canvas,renderer,scene,camera,T,advance}=window.engine;
const check=(ok,msg)=>{if(!ok)throw Error(msg);};
const sync=()=>{advance(.01);scene.updateMatrixWorld(true);camera.updateMatrixWorld(true);};
function fire(type,j,id=5){
  const p=hit[j].getWorldPosition(new T.Vector3()).project(camera);
  canvas.dispatchEvent(new PointerEvent('pointer'+type,{clientX:(p.x+1)*innerWidth/2,clientY:(1-p.y)*innerHeight/2,
    pointerId:id,pointerType:'touch',bubbles:true}));
}
const look=paintProps(jars,'#ff4625','#ec3932');
check(look.changed===3,'mark count');
const render=async name=>{
  renderer.render(scene,camera);
  if(renderer.getContext().getError())throw Error('render failed');
  await window.capture(name,canvas);
};
sync();
const text=document.querySelector('p'),old=text.textContent;
let events=0;
const shot=sequence(camera,[{from:[0,3,8],to:[0,2,6],aim:[0,1,0],duration:2,fov:49,line:old}],{
  lock(){gesture.cancel();window.locked=true;return ()=>{window.locked=false;};},
  caption:s=>text.textContent=s||old,pose(){},cue(){events++;}
});
shot.play();shot.advance(.8);shot.pause();
const save=JSON.parse(JSON.stringify(shot.checkpoint()));
shot.stop();shot.play(save);shot.advance(.3);
fire('down',0);fire('up',1);
check(!game.state().busy&&events===1&&shot.time===.8,'resume drift');
shot.stop();
const levels=[],ui=catalog({en:{}},'en');
for(let i=0;i<4;i++){
  if(i)document.querySelector('#next').click();
  document.querySelector('#lang').click();
  sync();
  const path=solve();
  if(!i){
    const [a,b]=path[0];
    fire('down',a);fire('up',b,9);fire('cancel',a);fire('up',b);
    check(!game.state().busy,'cancel');
    fire('down',a);fire('up',b);
    check(game.state().busy&&window.voices.count>=8,'audio queue');
    check(document.querySelector('small').textContent.match(/1 pour\s+·/),'singular '+document.querySelector('small').textContent);
    document.querySelector('#undo').click();
    check(!game.state().busy&&!window.voices.count,'stale sounds');
  }
  for(const [j,[a,b]] of path.entries()){
    sync();fire('down',a);fire('up',b);
    check(game.state().busy,'missed pour '+i+'/'+j);
    advance(.71);
    if(!j)await render('pour'+i);
    advance(.75);
  }
  const s=game.state();
  check(s.win&&s.pours===s.best,'not optimal');
  const audit=await ui.audit(document.querySelectorAll('h1,button,footer p'));
  check(!audit.errors.length,audit.errors.join(','));
  levels.push({level:i,pours:s.pours,locale:document.documentElement.lang});
}
marks[0].material.opacity=.8;
let conflict=false;
try{look.restore();}catch{conflict=true;}
check(conflict,'overwrote artist');marks[0].material.opacity=1;look.restore();
window.voices.dispose();
await window.report({levels,events,status:game.status(),conflict});
