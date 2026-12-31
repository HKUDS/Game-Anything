// Policy violations are rejected immediately. A burst creates a review alert,
// never an automatic player ban. Use only server-provided actors and time.
export function guard(now=Date.now,{file,spendPerWindow,tradePerWindow}={}){
  if(spendPerWindow!==undefined&&(!Number.isSafeInteger(spendPerWindow)||spendPerWindow<1))
    throw Error('Expected a positive spend budget');
  if(tradePerWindow!==undefined&&(!Number.isSafeInteger(tradePerWindow)||tradePerWindow<1))
    throw Error('Expected a positive trade limit');
  const histories=new Map(),alerts=[];
  const db=file?new (process.getBuiltinModule('node:sqlite').DatabaseSync)(file):null;
  db?.exec(`PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS signals(player TEXT, at INTEGER, reason TEXT);
    CREATE INDEX IF NOT EXISTS signal_lookup ON signals(player,at);
    CREATE TABLE IF NOT EXISTS alerts(player TEXT, at INTEGER, reasons TEXT);`);
  function persist(player,reason,at){
    db.exec('BEGIN IMMEDIATE');
    try{
      db.prepare('DELETE FROM signals WHERE at<=?').run(at-config.windowMs);
      db.prepare('INSERT INTO signals VALUES(?,?,?)').run(player,at,reason);
      const recent=db.prepare('SELECT reason FROM signals WHERE player=? ORDER BY rowid').all(player);
      if(recent.length>=config.threshold){
        db.prepare('INSERT INTO alerts VALUES(?,?,?)').run(player,at,JSON.stringify(recent.map(x=>x.reason)));
        db.prepare('DELETE FROM signals WHERE player=?').run(player);
      }
      db.exec('COMMIT');
    }catch(error){db.exec('ROLLBACK');throw error;}
  }
  function observe(player,reason){
    const at=now();
    if(db)return persist(player,reason,at);
    const recent=(histories.get(player)??[]).filter(x=>x.at>at-config.windowMs);
    recent.push({at,reason});
    if(recent.length===config.threshold){
      alerts.push({player,at,reasons:recent.map(e=>e.reason)});
      if(alerts.length>1000)alerts.shift();
      recent.length=0;
    }
    histories.delete(player);
    histories.set(player,recent);
    if(histories.size>10000)histories.delete(histories.keys().next().value);
  }
  function limit(player,operation,amount){
    if(!['trade','purchase'].includes(operation)||!Number.isSafeInteger(amount)||
      amount<(operation==='trade'?1:0)||amount>config[operation]){
      observe(player,'invalid-'+operation);
      throw Object.assign(Error('Outside transaction limits'),{status:409});
    }
  }
  // Run inside the backend's inventory transaction after request deduplication.
  function spend(accounts,player,amount){
    if(spendPerWindow===undefined||!amount)return;
    const at=now();
    accounts.exec(`CREATE TABLE IF NOT EXISTS spend_log(player TEXT, at INTEGER, amount INTEGER);
      CREATE INDEX IF NOT EXISTS spend_lookup ON spend_log(player,at);`);
    accounts.prepare('DELETE FROM spend_log WHERE at<=?').run(at-config.windowMs);
    const used=accounts.prepare('SELECT coalesce(sum(amount),0) total FROM spend_log WHERE player=?').get(player).total;
    if(amount>spendPerWindow-used){
      observe(player,'spend-window');
      throw Object.assign(Error('Purchase budget exceeded'),{status:409});
    }
    accounts.prepare('INSERT INTO spend_log VALUES(?,?,?)').run(player,at,amount);
  }
  // Check outgoing assets for both players in the same transaction as exchange.
  function transfer(accounts,player,{item,qty}){
    if(tradePerWindow===undefined)return;
    const at=now();
    accounts.exec(`CREATE TABLE IF NOT EXISTS transfers(player TEXT,item TEXT,at INTEGER,qty INTEGER);
      CREATE INDEX IF NOT EXISTS transfer_lookup ON transfers(player,item,at);`);
    accounts.prepare('DELETE FROM transfers WHERE at<=?').run(at-config.windowMs);
    const used=accounts.prepare('SELECT coalesce(sum(qty),0) total FROM transfers WHERE player=? AND item=?').get(player,item).total;
    if(qty>tradePerWindow-used){
      throw Object.assign(Error('Outgoing trade budget exceeded'),{status:409});
    }
    accounts.prepare('INSERT INTO transfers VALUES(?,?,?,?)').run(player,item,at,qty);
  }
  function reports(){
    if(!db)return structuredClone(alerts);
    return db.prepare('SELECT * FROM alerts ORDER BY rowid DESC LIMIT 1000').all().reverse()
      .map(row=>({...row,reasons:JSON.parse(row.reasons)}));
  }
  return {observe,limit,spend,transfer,alerts:reports,close:()=>db?.close()};
}
