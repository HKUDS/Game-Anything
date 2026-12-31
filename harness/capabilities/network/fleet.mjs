import {studio,template,json,int,check} from '../../cli/lib/project/production/common.mjs';
export const fleet=studio('fleet','integration','build',{min:int(1,16),max:int(1,32),roomsPerWorker:int(1,1024),timeoutMs:int(500,30000)},c=>{
  check(c.min<=c.max,'Invalid worker range');
  return {assets:{'fleet-server.mjs':'export const config='+json(c)+';\n'+template('fleet-server.mjs'),'shard.mjs':template('shard.mjs'),'arena.mjs':template('arena.mjs'),
    'cluster.mjs':template('cluster.mjs'),
    'realtime.mjs':template('realtime.mjs'),
    'live-host.mjs':template('live-host.mjs'),
    'live-gateway.mjs':template('live-gateway.mjs'),
    'live-client.mjs':template('live-client.mjs'),
    'live-scale.mjs':'export const limits='+json(c)+';\n'+template('live-scale.mjs')}};
});
