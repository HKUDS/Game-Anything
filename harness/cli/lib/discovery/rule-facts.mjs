import {readFileSync} from 'node:fs';
// Audited interfaces, keyed by source revision. A catalogue description, even
// from a matching game, cannot grant a different implementation these facts.
const contracts = [
  ['traffic-queues','approach','service','arrivals','backlog','capacity','manage-flow','waiting'],
  ['garden-transfer','step','pour','vessels','redistribute','conserved','target-volume','solved',{vesselCount:3,capacityRange:[1,64]}],
  ['bridge-truss','capacity','choose-material','members','load-test','span','support','compression'],
  ['circuits-network','lineCalc + lampState','wire','branches','distribute-voltage','overload','light','burn'],
  ['sorter-sequence','run','compare','keys','reorder','algorithm','ordered','comparison-count'],
  ['monetary-cycle','advance','set-rate','economy','update-expectations','lag','stability','inflation'],
  ['orbit-kepler','hohmann','change-orbit','radii','transfer-orbit','gravity','target-orbit','delta-v'],
  ['ecology-balance','health','balance','populations','measure-health','carrying-capacity','balance','health'],
  ['harmony-voicing','bassPitch','choose-chord','pitches','voice-bass','nearest','smooth','bass'],
  ['weather-front','pressure','sample-weather','front','interpolate','clock','track','pressure'],
  ['glider-uplift','strength','sample-lift','thermal','decay','daylight','glide','lift'],
  ['relay-navigation','tick','signal','beacons','navigate','rhythm','return-home','arrival'],
  ['harmony-songbook','compose','compose','melody','harmonize','tempo','score','cadence',{tempoRange:[50,200]}],
  ['expedition-dispatch','dispatch.step','service','arrivals','backlog','capacity','manage-flow','spare-time'],
  ['expedition-dispatch','dispatch.step','evacuate','people','reduce-waiting','capacity','rescue','cleared'],
];

const pins = new Map([
  ['relay-navigation',{game:'relay',entry:'pure/relay-navigation/index.mjs',
    revision:'d0d5603ca6fea4c74ee3e39ba4c39718da7f478b4c65adafa55fefa71b7c7b97',digest:'31d441ec965c63b3edb9971db2b040ce996dc51465cf4d1bc1f641a161b3dadf'}],
  ['harmony-songbook',{game:'harmony',entry:'music/harmony-songbook/index.mjs',
    revision:'26c4db6e4ff0239f723d9dfa823363d809d7ccc5de53325da2f197d85613aca2',digest:'294efc5dbff4f4cfd73c7cb89e076f08d430bc373d951eeb094a3402c55a17af'}],
  ['traffic-queues',{game:'traffic',entry:'rules/traffic-queues/index.mjs',
    revision:'a0eda954b0c8811df8e9b48ddbbbd654f7f307aa6ede0ca6718d756055c814e8',digest:'20c36e30242089da00066575d9cbcfb53fb095fc21c22017b85e1304be532309'}],
  ['garden-transfer',{game:'garden',entry:'rules/garden-transfer/index.mjs',
    revision:'ba5415096117c6c6b6d65026aad3e6418704b94ee7aaa3162f9854d6583d4457',digest:'71ee592a9c68f3cf70a7067f517b9448dbe9f28ce0564e4b20b9904d2e2683a9'}],
  ['bridge-truss',{game:'bridge',entry:'rules/bridge-truss/index.mjs',
    revision:'7b6dbaf40144f18055a713658da899a862a3acd415fe318ed5ae3e250f137884',digest:'ec5d2f2432ddf8bbae9f06484e9a3be9ed44c7c8402877cc75e5b83061a6c8c1'}],
  ['circuits-network',{game:'circuits',entry:'rules/circuits-network/index.mjs',
    revision:'0ff316e3084480e84360ba75919685c1105af2a7243807246402667c2220275b',digest:'8a8965f9a4723eb06753c14b50a776145513808359d3a06685d7c2b7e8afb37d'}],
  ['sorter-sequence',{game:'sorter',entry:'rules/sorter-sequence/index.mjs',
    revision:'b7871959243a05ec028a6daeeff08c2acbbb2cf57a018cb35c7b5dd4cffa1d90',digest:'a339add4be4467068b02703d641be6d7c399c041b8c6d363cfb8aebf13166436'}],
  ['monetary-cycle',{game:'monetary',entry:'rules/monetary-cycle/index.mjs',
    revision:'e9ccc989e2533e58e9b63ae84918f0e4817a8013d1555fb2c13278fec010f98d',digest:'37141613e1bc20a0b7e15198b95ef35276243c43cbdc6add172109ef19ac9431'}],
  ['orbit-kepler',{game:'orbit',entry:'rules/orbit-kepler/index.mjs',
    revision:'e6b1f0f219232122154d21ef323737766922c816f51dab3cd8c9a551e755aebd',digest:'3b60815279883fa47a53b25244213878cc9c10638b84ead96756e8cd4c9fda16'}],
  ['ecology-balance',{game:'ecology',entry:'rules/ecology-balance/index.mjs',
    revision:'e928b6518e74a5a884257343247cfa022c3109ce0321a3409a031a2a5b10821d',digest:'8e503c3e76be5b168a647c8472d7b28e97b9cbf24964d56baa5a9a971c67fd91'}],
  ['harmony-voicing',{game:'harmony',entry:'rules/harmony-voicing/index.mjs',
    revision:'ae89bdebd454057163ee948797112d1147b0b3290eb8a9a1c7fb94aa5318e3af',digest:'8632b27391847b1b94d0d7d7f1f6e57714171768c00190a106b3f9694c70424a'}],
  ['weather-front',{game:'weather',entry:'rules/weather-front/index.mjs',
    revision:'acd79dd5b68fc85712db781ad87c9bdcfb2d524ce3e8c7a81f2d01fde27a6fc3',digest:'35ac102f227abc572eab8fa697407d07dc95ae565a0e64d6877ba57f25394164'}],
  ['glider-uplift',{game:'glider',entry:'rules/glider-uplift/index.mjs',
    revision:'e4ea7e2fc1b145eea915ab20f08192b64fcde4d08aafa993a65748141c22e2b0',digest:'b23eaa222df141f407620403859a25c29f60b0c5f2ab9b36c84a28e4bf755e49'}],
  ['expedition-dispatch',{game:'expedition',entry:'queue.mjs',
    revision:'0f134019fcdd7c2687ab668f42a23ac5c6d5221653f2badf7155d24f915277c7',digest:'398e728284a3e450c125b034249679965262f1d29feccb7b2d188b6c02955338'}],
]);

export function suppliedRules(resource) {
  if (resource.kind==='game') return resource[origin] ?? [];
  const pin = pins.get(resource.id);
  const source = resource.source;
  if (!pin || pin.revision!==source.revision || pin.game!==source.game ||
      ![pin.entry,pin.entry.split('/').at(-1)].includes(source.entry) ||
      (source.fileDigest && source.fileDigest!==pin.digest)) return [];
  return contracts.filter(([id])=>id===resource.id).map(([,method,action,input,transition,constraint,goal,consequence,limits])=>({
    method,revision:pin.revision,fileDigest:pin.digest,...limits,action,input,transition,constraint,goal,consequence,
  }));
}

// Source lineage is a lead for inspecting a whole game. It does not prove
// the player can reach that rule, nor award a call or a benefit to its author.
const origin = Symbol('source evidence');
let bundled;
export function withSourceEvidence(resource,starter) {
  if (resource.kind!=='game' || !starter?.fileMap || !starter.source?.buildDigest ||
      resource.id!==starter.id || resource.source.game!==starter.id ||
      resource.source.revision!==starter.source.buildDigest) return resource;
  bundled ??= JSON.parse(readFileSync(new URL('../../../reuse/index.json',import.meta.url),'utf8')).modules;
  const files=new Map();
  for (const group of Object.values(starter.fileMap)) {
    if (!Array.isArray(group)) continue;
    for (const f of group) {
      if (!f?.path || files.has(f.path)) return resource;
      files.set(f.path,f.sha256);
    }
  }
  if (resource.source.fileDigest && files.get(resource.source.entry)!==resource.source.fileDigest) return resource;
  const rules=[];
  for (const row of bundled) {
    if (row.game!==starter.id || row.verified!==true || !row.sources?.length) continue;
    const prefix='games/'+starter.id+'/';
    if (!row.sources.every(s=>s.path?.startsWith(prefix) && s.sha256 && files.get(s.path.slice(prefix.length))===s.sha256)) continue;
    const related=suppliedRules({id:row.id,kind:'system',source:{game:row.game,revision:row.revision,entry:row.entry}});
    const paths=[...new Set(row.sources.map(s=>s.path.slice(prefix.length)))];
    for (const rule of related) rules.push({...rule,origin:{module:row.id,paths,build:starter.source.buildDigest}});
  }
  return {...resource,[origin]:rules};
}
