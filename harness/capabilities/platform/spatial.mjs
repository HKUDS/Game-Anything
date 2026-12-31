import {studio,template,int,num,id,str,check} from '../../cli/lib/project/production/common.mjs';
export const spatial=studio('spatial','integration','build',{mode:{...str,pattern:'^(vr|ar)$'},reach:num(.1,50),grab:id,mask:int(1,65535)},c=>{
  const source=template('spatial_rig.gd').replace('@ar@',String(c.mode==='ar'))
    .replace('@reach@',String(c.reach)).replace('@grab@',c.grab).replace('@mask@',String(c.mask));
  return {assets:{'spatial_rig.gd':source,'rig.tscn':template('rig.tscn'),
    'check_spatial.gd':template('check_spatial.gd'),'project.godot':template('spatial.godot')}};
});
