import {DatabaseSync} from 'node:sqlite';
import {randomUUID,randomBytes,createHmac,timingSafeEqual} from 'node:crypto';

// Test-only provider. The signer stays with the fixture, never the client.
export function sandbox(key=randomBytes(32)){
  const sign=payload=>createHmac('sha256',key).update(payload).digest();
  return {
    issue(order,status='paid',transaction=order.id){
      const payload=JSON.stringify({...order,status,transaction});
      return {payload,signature:sign(payload).toString('hex')};
    },
    verify({payload,signature}){
      if(!/^[a-f0-9]{64}$/.test(signature)||!timingSafeEqual(sign(payload),Buffer.from(signature,'hex')))
        throw Error('Invalid sandbox receipt');
      return JSON.parse(payload);
    }
  };
}

export function store(file,verify,now=Date.now){
  const db=new DatabaseSync(file);
  db.exec(`PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS orders(
      id TEXT PRIMARY KEY, player TEXT, sku TEXT, price INTEGER, currency TEXT,
      kind TEXT, days INTEGER, status TEXT DEFAULT 'pending', tx TEXT UNIQUE, expires INTEGER
    );
    CREATE TABLE IF NOT EXISTS attempts(player TEXT, request TEXT, id TEXT UNIQUE, PRIMARY KEY(player,request));
    CREATE TABLE IF NOT EXISTS settlements(id TEXT PRIMARY KEY, paidAt INTEGER);
    CREATE TABLE IF NOT EXISTS redemptions(player TEXT, request TEXT, sku TEXT, id TEXT UNIQUE, PRIMARY KEY(player,request));
    CREATE TABLE IF NOT EXISTS deliveries(
      seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT, event TEXT, happened INTEGER,
      delivered INTEGER, lease TEXT, until INTEGER, UNIQUE(id,event));
    CREATE TABLE IF NOT EXISTS steam_orders(
      id TEXT PRIMARY KEY,appid INTEGER,orderid TEXT,steamid TEXT,itemid INTEGER,net INTEGER,UNIQUE(appid,orderid));
    CREATE INDEX IF NOT EXISTS order_owner ON orders(player,sku,status);`);
  function write(fn){
    db.exec('BEGIN IMMEDIATE');
    try{const result=fn();db.exec('COMMIT');return result;}
    catch(error){db.exec('ROLLBACK');throw error;}
  }
  function key(value){
    if(typeof value!=='string'||!value.length||value.length>128)
      throw Object.assign(Error('Expected request ID'),{status:400});
    return value;
  }
  function checkout(player,sku,request=randomUUID()){
    return write(()=>{
      const prior=db.prepare(`SELECT o.id,o.player,o.sku,o.price,o.currency,o.kind
        FROM attempts a JOIN orders o ON a.id=o.id WHERE a.player=? AND a.request=?`).get(player,key(request));
      if(prior){
        if(prior.sku!==sku)throw Object.assign(Error('Request ID reused'),{status:409});
        return {...prior};
      }
      const order=create(player,sku);
      db.prepare('INSERT INTO attempts VALUES(?,?,?)').run(player,request,order.id);
      return order;
    });
  }
  function create(player,sku){
    const item=config.products.find(x=>x.sku===sku);
    if(!item||!player||typeof player!=='string')throw Error('Unknown account or product');
    const id=randomUUID();
    const {price,kind,days}=item;
    db.prepare('INSERT INTO orders(id,player,sku,price,currency,kind,days) VALUES(?,?,?,?,?,?,?)')
      .run(id,player,sku,price,config.currency,kind,days);
    return {id,player,sku,price,currency:config.currency,kind};
  }
  async function notify(receipt){
    return settle(await verify(receipt));
  }
  function settle(event,steam=false){
    return write(()=>{
      const order=db.prepare('SELECT * FROM orders WHERE id=?').get(event.id);
      const {transaction,status}=event;
      const bound=Boolean(db.prepare('SELECT 1 FROM steam_orders WHERE id=?').get(event.id));
      if(bound!==steam||!order||['player','sku','price','currency','kind'].some(k=>order[k]!==event[k])||
          typeof transaction!=='string'||!transaction||(order.tx&&transaction!==order.tx)||
          !['paid','refunded'].includes(status))throw Error('Order mismatch');
      // A refund arriving before settlement is terminal too.
      const duplicate=order.status===status||order.status==='refunded';
      if(!duplicate){
        if(status==='paid')db.prepare('INSERT INTO settlements VALUES(?,?)').run(order.id,now());
        db.prepare('UPDATE orders SET status=?,tx=? WHERE id=?').run(status,transaction,order.id);
        if(order.days)recalculate(order.player,order.sku);
        enqueue(order.id,status);
      }
      return {duplicate,status:duplicate?order.status:status};
    });
  }
  // Preserve legacy receipts by deriving their original start from expiry.
  function recalculate(player,sku){
    const paid=db.prepare(`SELECT o.id,o.days,coalesce(s.paidAt,o.expires-o.days*86400000) AS started
      FROM orders o LEFT JOIN settlements s ON o.id=s.id
      WHERE o.player=? AND o.sku=? AND o.status='paid' AND o.days>0
      ORDER BY started,o.rowid`).all(player,sku);
    const update=db.prepare('UPDATE orders SET expires=? WHERE id=?');
    let end=0;
    for(const row of paid){
      end=Math.max(end,row.started)+row.days*86400000;
      update.run(end,row.id);
    }
  }
  function consume(player,sku,request){
    return write(()=>{
      const prior=db.prepare('SELECT * FROM redemptions WHERE player=? AND request=?').get(player,key(request));
      if(prior&&prior.sku!==sku)throw Error('Request ID reused');
      const order=prior?.id??db.prepare(`SELECT id FROM orders WHERE player=? AND sku=? AND kind='ad'
        AND status='paid' AND id NOT IN (SELECT id FROM redemptions) ORDER BY rowid LIMIT 1`).get(player,sku)?.id;
      if(!order)throw Error('No grant available');
      if(!prior)db.prepare('INSERT INTO redemptions VALUES(?,?,?,?)').run(player,request,sku,order);
      if(!prior)enqueue(order,'consumed');
      return {player,sku,request,order};
    });
  }
  function enqueue(id,event){
    db.prepare('INSERT INTO deliveries(id,event,happened) VALUES(?,?,?)').run(id,event,now());
  }
  // At-least-once effects. Only the oldest unacknowledged change for a
  // player and SKU can be leased. Dedupe in the receiving game's transaction.
  function claim(leaseMs=30000){
    if(!Number.isSafeInteger(leaseMs)||leaseMs<1||leaseMs>3600000)throw Error('Invalid lease');
    return write(()=>{
      const at=now();
      const event=db.prepare(`SELECT d.seq,d.id,d.event,d.happened,o.player,o.sku,o.kind FROM deliveries d
        JOIN orders o ON d.id=o.id WHERE d.delivered IS NULL AND (d.until IS NULL OR d.until<=?)
        AND NOT EXISTS(SELECT 1 FROM deliveries prev JOIN orders p ON prev.id=p.id
          WHERE prev.delivered IS NULL AND p.player=o.player AND p.sku=o.sku AND prev.seq<d.seq)
        ORDER BY d.seq LIMIT 1`).get(at);
      if(!event)return null;
      const lease=randomUUID();
      db.prepare('UPDATE deliveries SET lease=?,until=? WHERE seq=?').run(lease,at+leaseMs,event.seq);
      return {...event,lease,key:event.id+'/'+event.event,
        grants:restore(event.player).filter(item=>item.sku===event.sku)};
    });
  }
  function acknowledge({seq,lease}){
    if(!db.prepare('UPDATE deliveries SET delivered=?,lease=NULL WHERE seq=? AND lease=? AND until>? AND delivered IS NULL')
      .run(now(),seq,lease,now()).changes)throw Error('Expired or unknown lease');
  }
  const uint64=s=>typeof s==='string'&&/^[1-9][0-9]{0,19}$/.test(s)&&BigInt(s)<2n**64n;
  function bindSteam(id,{appid,orderid,steamid,itemid,net}){
    const order=db.prepare('SELECT * FROM orders WHERE id=?').get(id);
    if(!order||order.kind!=='purchase'||order.status!=='pending'||!uint64(steamid)||!uint64(orderid)||
      ![appid,itemid].every(n=>Number.isSafeInteger(n)&&n>0&&n<=4294967295)||
      !Number.isSafeInteger(net)||net<1||net>order.price)throw Error('Invalid Steam checkout');
    db.prepare('INSERT INTO steam_orders VALUES(?,?,?,?,?,?)').run(id,appid,orderid,steamid,itemid,net);
  }
  // Trusted server-side QueryTxn v3 transport. No client-provided status.
  async function reconcileSteam(id,query){
    const row=db.prepare('SELECT * FROM steam_orders JOIN orders USING(id) WHERE id=?').get(id);
    if(!row)throw Error('No Steam binding');
    const {response}=await query({appid:row.appid,orderid:row.orderid});
    const p=response?.params;
    const item=p?.items?.[0];
    if(response?.result!=='OK'||p?.orderid!==row.orderid||p.steamid!==row.steamid||
        !uint64(p.transid)||p.currency!==row.currency||!Array.isArray(p.items)||p.items.length!==1||
        item?.itemid!==row.itemid||item.qty!==1||item.amount!==row.net||item.itemstatus!==p.status||
        !['Succeeded','Refunded','Chargedback'].includes(p.status))throw Error('Steam order requires review');
    return settle({...row,transaction:'steam/'+row.appid+'/'+p.transid,
      status:p.status==='Succeeded'?'paid':'refunded'},true);
  }
  function history(player){
    return db.prepare(`SELECT o.id,o.sku,o.price,o.currency,o.kind,o.status,o.expires,s.paidAt,r.request AS redemption
      FROM orders o LEFT JOIN settlements s ON o.id=s.id LEFT JOIN redemptions r ON o.id=r.id
      WHERE o.player=? ORDER BY o.rowid DESC`).all(player);
  }
  function restore(player){
    return db.prepare(`SELECT sku,kind,count(*) AS grants,max(expires) AS expires
      FROM orders WHERE player=? AND status='paid' AND (expires IS NULL OR expires>?)
      AND id NOT IN (SELECT id FROM redemptions) GROUP BY sku,kind ORDER BY sku`).all(player,now()).map(row=>({...row}));
  }
  const catalog=()=>structuredClone(config);
  function request(player,{action,sku,requestId}){
    if(action==='catalog')return catalog();
    if(action==='restore')return restore(player);
    if(action==='checkout'&&config.products.some(p=>p.sku===sku))return checkout(player,sku,requestId);
    throw Object.assign(Error('Unknown shop action or SKU'),{status:400});
  }
  return {catalog,checkout,notify,restore,consume,history,claim,acknowledge,bindSteam,reconcileSteam,request,close:()=>db.close()};
}
