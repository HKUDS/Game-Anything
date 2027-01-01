import {DatabaseSync} from 'node:sqlite';
import {config} from './store.mjs';

// Server only. Use a distinct database and trusted account registry for each
// app/environment. This ledger never accepts plaintext from a client.
export function appleOrders(file,{verifier,bundleId,environment,accountFor,products,now=Date.now}){
  if(!['Sandbox','Production'].includes(environment)||!bundleId||!verifier||typeof accountFor!=='function')
    throw Error('Invalid Apple setup');
  const scope=JSON.stringify([bundleId,environment]);
  const db=new DatabaseSync(file);
  db.exec(`PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS apple_tx(scope TEXT,tx TEXT,original TEXT,owner TEXT,product TEXT,sku TEXT,
      issued INTEGER,expires INTEGER,withdrawn INTEGER,PRIMARY KEY(scope,tx));
    CREATE INDEX IF NOT EXISTS apple_owner ON apple_tx(scope,owner);
    CREATE INDEX IF NOT EXISTS apple_chain ON apple_tx(scope,original)`);
  async function apply(jws,user,reversed=false){
    const t=await verifier.verifyAndDecodeTransaction(jws);
    const {transactionId:tx,originalTransactionId:original,productId:product,signedDate:issued,expiresDate:expires}=t;
    if(t.bundleId!==bundleId||t.environment!==environment||t.inAppOwnershipType!=='PURCHASED'||
      ![tx,original].every(x=>typeof x==='string'&&/^[0-9]+$/.test(x))||
      !Number.isSafeInteger(issued)||issued<=0||!Number.isSafeInteger(t.purchaseDate)||t.purchaseDate>issued||
      !t.appAccountToken||!Object.hasOwn(products,product))throw Error('Invalid Apple transaction');
    const owner=await accountFor(t.appAccountToken.toLowerCase());
    if(!owner||typeof owner!=='string'||(user!==undefined&&user!==owner))throw Error('Account mismatch');
    const item=config.products.find(x=>x.sku===products[product]);
    const subscription=item?.kind==='subscription';
    if(!item||item.kind==='ad'||(subscription?
      t.type!=='Auto-Renewable Subscription'||!Number.isSafeInteger(expires)||expires<=t.purchaseDate:
      t.type!=='Non-Consumable'||expires!=null))throw Error('Unexpected Apple product');
    const withdrawn=Number(t.revocationDate!=null||!!t.isUpgraded);
    db.exec('BEGIN IMMEDIATE');
    try{
      const old=db.prepare('SELECT * FROM apple_tx WHERE scope=? AND tx=?').get(scope,tx);
      if((old&&(old.owner!==owner||old.original!==original||old.product!==product||old.sku!==item.sku))||
         db.prepare('SELECT 1 FROM apple_tx WHERE scope=? AND original=? AND owner<>?').get(scope,original,owner))
        throw Error('Transaction owner or product changed');
      const ignored=!!old&&(old.issued>issued||(old.issued===issued&&old.withdrawn>=withdrawn)||
        (old.withdrawn&&!withdrawn&&!reversed));
      if(!ignored)db.prepare('INSERT OR REPLACE INTO apple_tx VALUES(?,?,?,?,?,?,?,?,?)')
        .run(scope,tx,original,owner,product,item.sku,issued,expires??null,withdrawn);
      db.exec('COMMIT');
      return {tx,ignored};
    }catch(e){db.exec('ROLLBACK');throw e;}
  }
  return {
    submit(user,jws){
      if(typeof user!=='string'||!user)throw Error('Expected authenticated player');
      return apply(jws,user);
    },
    async notification(signedPayload){
      const n=await verifier.verifyAndDecodeNotification(signedPayload);
      const jws=n.data?.signedTransactionInfo;
      if(!jws)throw Error('Notification requires separate handling');
      return apply(jws,undefined,n.notificationType==='REFUND_REVERSED');
    },
    restore(user){
      return db.prepare(`SELECT DISTINCT sku FROM apple_tx WHERE scope=? AND owner=? AND withdrawn=0
        AND (expires IS NULL OR expires>?) ORDER BY sku`).all(scope,user,now()).map(r=>r.sku);
    },
    close:()=>db.close()
  };
}
