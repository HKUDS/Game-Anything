import {studio,template,json,int} from '../../cli/lib/project/production/common.mjs';
export const social=studio('social','hub','build',{partySize:int(2,32),messageLength:int(1,2000),queue:int(2,256)},c=>{

  return {assets:{'community.mjs':'export const config='+json(c)+';\n'+template('community.mjs'),
    'voice.mjs':template('voice.mjs'),
    'voice-worklet.mjs':template('voice-worklet.mjs'),
    'weak-voice.mjs':template('weak-voice.mjs'),}};
});
