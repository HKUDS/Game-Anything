// Optional steamworks.js adapter. Supply an initialized client in the game
// process. Importing this file never starts Steam or sends an update.
import {config,offline,steam} from './distribution.mjs';

export function steamClient(client,{confirmAchievement}={}){
  const account=()=>String(client.localplayer.getSteamId().steamId64);
  const owner=account();
  function check(){
    if(!config.app||client.utils.getAppId()!==config.app)throw Error('Wrong Steam AppID');
    if(!/^[1-9][0-9]*$/.test(owner)||owner!==account())throw Error('Account changed');
  }
  check();
  function storage(){
    check();
    if(!client.cloud.isEnabledForAccount()||!client.cloud.isEnabledForApp())throw Error('Cloud disabled');
    return client.cloud;
  }
  const base=steam({
    cloud:{
      FileRead(name){
        const cloud=storage();
        if(!cloud.fileExists(name))return null;
        const data=cloud.readFile(name);
        if(typeof data!=='string'||Buffer.byteLength(data)>1048832)throw Error('Invalid cloud data');
        return Buffer.from(data);
      },
      FileWrite(name,bytes){return storage().writeFile(name,bytes.toString('utf8'));}
    },
    ugc:{
      StartItemUpdate(app,item){
        check();
        if(config.rights!=='reviewed'||BigInt(item)>18446744073709551615n)throw Error('Check Workshop rights and item');
        return {app,item:BigInt(item),details:{}};
      },
      SetItemTitle(h,title){
        if(typeof title!=='string'||!title.trim()||Buffer.byteLength(title)>128)return false;
        h.details.title=title;return true;
      },
      SetItemContent(h,folder){h.details.contentPath=folder;return true;},
      SetItemPreview(h,preview){h.details.previewPath=preview;return true;},
      async SubmitItemUpdate(h,changeNote){
        check();
        const source=await client.workshop.getItem(h.item,{cachedResponseMaxAge:0});
        check();
        if(!source||source.banned||source.consumerAppId!==h.app||String(source.owner.steamId64)!==owner)
          throw Error('Workshop owner or app mismatch');
        const saved=await client.workshop.updateItem(h.item,{...h.details,changeNote},h.app);
        check();
        if(saved.needsToAcceptAgreement)throw Error('Workshop agreement required');
        return saved.itemId===h.item;
      }
    }
  });
  const adapter={...base,async unlock(id){
    check();
    if(!config.achievements.includes(id))throw Error('Unknown achievement');
    if(typeof confirmAchievement!=='function')throw Error('Achievement confirmation required');
    if(!client.achievement.isActivated(id)&&!client.achievement.activate(id))throw Error('Activation rejected');
    if(!client.stats.store()||!await confirmAchievement({app:config.app,owner,id}))throw Error('Awaiting Steam confirmation');
    check();
  }};
  return {...adapter,account:owner,queue:file=>offline(file,owner,adapter,account)};
}
