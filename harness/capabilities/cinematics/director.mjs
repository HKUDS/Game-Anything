import {studio,num,id,int,list,obj,json,str,template,check} from '../../cli/lib/project/production/common.mjs';
const xy=list(num(),2,2);
export const director=studio('director','narrative','build',{
  shots:list(obj({duration:num(.01,3600),line:str,speaker:id,voice:id,
    camera:list(xy,2,2),motion:list(xy,2,2),pose:id,
    lips:list(obj({at:num(0,3600),frame:int(0,255)}),1,10000)}),1,10000)
},({shots})=>{
  for(const s of shots){
    check(s.lips[0].at===0 && s.lips.every(({at},i)=>at<s.duration && (!i || at>s.lips[i-1].at)),'Invalid lip timing');
  }
  return {assets:{'shots3d.mjs':template('shots3d.mjs'),'director.json':json(shots),'director.gd':template('director.gd')}};
});
