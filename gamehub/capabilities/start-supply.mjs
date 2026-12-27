// Only reviewed, self-contained adapters ship in generated browser modules.
// Every input has a standalone default. Ports describe the optional paired mode.
export const startSupply = [
  {
    control:{method:'advance',parameter:'policy signal = 0',index:2,value:0},
    id:'monetary-cycle',revision:'e9ccc989e2533e58e9b63ae84918f0e4817a8013d1555fb2c13278fec010f98d',
    fileDigest:'37141613e1bc20a0b7e15198b95ef35276243c43cbdc6add172109ef19ac9431',
    title:'政策时滞 / Delayed response',facts:'Respond to a demand shock with delayed policy effects',
    adapter:function policy(){
      return {
        initial:{gap:0,core:2,energy:0,expect:2,cred:80,rate:4,rr:[2,2,2,2],month:0},
        method:'advance',available:()=>['ease','hold','tighten'],
        args:(state,action)=>{
          const signal={ease:-1,hold:0,tighten:1}[action];
          return [{...state,rate:state.rate+signal},{demand:state.month?0:1.4,supply:0},signal];
        },
        settle:(state,action,result)=>({patch:{...result,month:state.month+1,
          outcome:Math.abs(result.gap)>1.5?'unstable':state.month>=5?'stable':'open'}}),
      };
    },
  },
  {
    control:{method:'pressure',parameter:'time = 12',index:1,value:12},
    id:'weather-front',revision:'acd79dd5b68fc85712db781ad87c9bdcfb2d524ce3e8c7a81f2d01fde27a6fc3',
    fileDigest:'35ac102f227abc572eab8fa697407d07dc95ae565a0e64d6877ba57f25394164',
    title:'锋面过境 / Passing front',facts:'Sample air pressure as a weather front passes',
    writes:[{name:'launch',phase:'settle',unit:'hour'}],
    adapter:function front(){
      const hour={early:12,late:24,clearance:21};
      return {
        initial:{pressure:1021,hour:0},method:'pressure',available:()=>Object.keys(hour),
        args:(_,action)=>[{sea:{flav:['dry'],sys:[{tc:18,amp:1}]}},hour[action]],
        settle:(_,action,pressure)=>({patch:{pressure,hour:hour[action],...(pressure<1015 && {outcome:'storm'})},
          outputs:{launch:hour[action]}}),
      };
    },
  },
  {
    control:{method:'strength',parameter:'time = 0',index:2,value:0},
    id:'glider-uplift',revision:'e4ea7e2fc1b145eea915ab20f08192b64fcde4d08aafa993a65748141c22e2b0',
    fileDigest:'b23eaa222df141f407620403859a25c29f60b0c5f2ab9b36c84a28e4bf755e49',
    title:'热气流衰减 / Fading thermals',facts:'Choose a launch time before thermal lift fades',
    reads:[{name:'launch',phase:'settle',unit:'hour',arg:2}],
    adapter:function thermal(){
      return {
        initial:{lift:0},method:'strength',available:()=>['climb','linger'],
        args:(_,action)=>[{tDusk:30},{tb:6,L:24,W:3},action==='linger'?24:12],
        settle:(_,action,lift)=>({patch:{lift,...(lift<2 && {outcome:'grounded'})}}),
      };
    },
  },
  {
    id:'circuits-network',revision:'0ff316e3084480e84360ba75919685c1105af2a7243807246402667c2220275b',
    fileDigest:'8a8965f9a4723eb06753c14b50a776145513808359d3a06685d7c2b7e8afb37d',
    title:'灯组接线 / Lamp wiring',facts:'Wire two 60 volt lamps in series or in parallel',
    adapter:function lamps(){
      return {
        initial:{voltage:0,current:0},method:'lineCalc',available:()=>['series','parallel'],
        args:(_,action)=>[{els:{a:{R:12},b:{R:12}}},{branches:action==='series'?[['a','b']]:[['a'],['b']]},0],
        settle:(_,action,result,api)=>({patch:{voltage:result.volts.a,current:result.amps,
          outcome:api.lampState({lantern:{n:1,vr:60},mode:'series'},result.volts.a)}}),
      };
    },
  },
  {
    control:{method:'step',parameter:'destination = origin',index:4,copy:3},
    id:'garden-transfer',fileDigest:'71ee592a9c68f3cf70a7067f517b9448dbe9f28ce0564e4b20b9904d2e2683a9',
    revision:'ba5415096117c6c6b6d65026aad3e6418704b94ee7aaa3162f9854d6583d4457',
    title:'容器转移 / Conserved transfer',facts:'Transfer between containers, conserve volume',
    writes:[{name:'moved',phase:'settle',unit:'batch'}],
    settings:{amount:[6,0,0],capacity:[6,4,3],target:[2,2,2],batches:[1,2,3]},
    adapter:function transfer() {
      const capacity = [6,4,2];
      return {
        initial:{amount:[6,0,0]},method:'step',
        available(state) {
          const cap=state.capacity ?? capacity;
          const batches=state.batches;
          if(batches && (!Array.isArray(batches) || !batches.length || batches.length>64 ||
            batches.some(q=>!Number.isInteger(q) || q<1 || q>64))) throw Error('Expected positive integer batches');
          return ['0>1','0>2','1>0','1>2','2>0','2>1'].flatMap(key=>{
            const room=Math.min(state.amount[key[0]],cap[key[2]]-state.amount[key[2]]);
            if(!batches) return room>0?[key]:[];
            return [...new Set(batches)].filter(q=>q<=room).map(q=>key+'@'+q);
          });
        },
        args(state,action) {
          const cap=[...(state.capacity ?? capacity)];
          const from=Number(action[0]),to=Number(action[2]);
          const quantity=action.split('@')[1];
          // Restrict only this move's receiving space. The reviewed rule still
          // computes the conserved transfer. The real capacity survives it.
          if(quantity) cap[to]=state.amount[to]+Number(quantity);
          return [cap,state.amount,quantity?[0,0,0]:(state.target ?? [2,2,2]),from,to];
        },
        settle(state,action,result) {
          const moved = state.amount[action[0]]-result.amount[action[0]];
          const target=state.target ?? [2,2,2];
          const solved=target && result.amount.every((q,i)=>q===target[i]);
          return {patch:{amount:result.amount,...(solved && {outcome:'solved'})},outputs:{moved}};
        },
      };
    },
  },
  {
    control:{method:'approach',parameter:'arrival rate = 0',index:3,value:0},
    id:'traffic-queues',fileDigest:'20c36e30242089da00066575d9cbcfb53fb095fc21c22017b85e1304be532309',
    revision:'a0eda954b0c8811df8e9b48ddbbbd654f7f307aa6ede0ca6718d756055c814e8',
    title:'放行时间与积压 / Service time and backlog',facts:'Schedule service for arrivals with limited capacity',
    // One batch requires 100 jobs over a ten-minute period.
    reads:[{name:'v',phase:'settle',unit:'jobs/hour',from:'moved',fromUnit:'batch',scale:600,arg:3}],
    settings:{serviceSeconds:30,queueLimit:80},
    adapter:function queue() {
      return {
        initial:{backlog:0},method:'approach',available:()=>['short','long'],
        args(state,action) {
          const service=action==='short'?30:action==='long'?60:(state.serviceSeconds ?? 45);
          const limit=state.queueLimit ?? 80;
          if(!Number.isFinite(service) || service<=0 || service>=90 ||
             !Number.isFinite(limit) || limit<0 || !Number.isFinite(state.backlog) || state.backlog<0)
            throw Error('Expected service within the 90-second cycle and nonnegative queue values');
          return [{cycle:90,junctions:[{queues:[state.backlog]}]},0,0,1800,service];
        },
        settle:(state,_action,result)=>({patch:{backlog:result.q1,...(result.q1>(state.queueLimit ?? 80) && {outcome:'blocked'})}}),
      };
    },
  },
  {
    control:{method:'capacity',parameter:'material = timber',index:0,value:'timber'},
    id:'bridge-truss',fileDigest:'ec5d2f2432ddf8bbae9f06484e9a3be9ed44c7c8402877cc75e5b83061a6c8c1',
    revision:'7b6dbaf40144f18055a713658da899a862a3acd415fe318ed5ae3e250f137884',
    title:'桁架材料 / Truss material',facts:'桥梁材料承载 bridge truss compression timber steel',
    adapter:function truss() {
      return {
        initial:{span:4,load:80,compression:0},method:'capacity',available:()=>['timber','steel'],
        args:(state,action)=>[action,state.span],
        settle:(state,_action,result)=>({patch:{compression:result.compression,
          outcome:result.compression>=state.load?'supported':'buckled'}}),
      };
    },
  },
];
