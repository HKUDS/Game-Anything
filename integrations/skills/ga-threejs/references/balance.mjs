const beam=joint(scene,[0,0,0]),brass=finish(0xf9b131,.3,.4),ink=finish(0x14314b);
panel(scene,finish(0xf2d7a5),[0,-1.6,0],[64,.24,64],.08);
panel(scene,ink,[0,-1.32,0],[2.3,.32,1.8],.15);
for(const z of [-.48,.48])link(scene,brass,[0,-1.2,z],[0,0,z],.13);
link(scene,ink,[0,0,-.67],[0,0,.67],.25);
link(scene,brass,[0,0,.67],[0,0,.71],.15);
panel(beam,finish(0x008a80),[0,0,0],[4,.3,.68],.12);
function weight(x){return oval(beam,finish(0xeb5424),[x,.53,0],[.76,.76,.76])}
weight(-1.4);
const counter=weight(1.4);
counter.visible=false;
beam.rotation.z=.26;
say('Choose the lighter side');
function press(x){
  if(!x)return;
  counter.visible=x>0;
  beam.rotation.z=x>0?0:.45;
  state.outcome=x>0?'won':'lost';
  say(x>0?'Balanced':'Try the other side');
}
