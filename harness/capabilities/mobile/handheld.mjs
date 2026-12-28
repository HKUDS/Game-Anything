import {studio,int,num,template,json,check} from '../../cli/lib/project/production/common.mjs';
export const handheld=studio('handheld','performance','build',{
  fps:int(15,240),eco:int(10,120),idle:num(1,600),battery:int(1,90)
},c=>{
  check(c.eco<=c.fps,'Eco cap exceeds active cap');
  return {assets:{'pointer.mjs':template('pointer.mjs'),'handheld.json':json(c),'handheld.gd':template('handheld.gd'),
    'touch.c':template('touch.c'),'touch.m':template('touch.m'),
    'handheld.h':template('handheld.h').replace('@limits@',[c.fps,c.eco,c.idle,c.battery].join(','))}};
});
