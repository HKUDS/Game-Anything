import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';

function allow(condition,msg='Not allowed'){
  if(!condition)throw Object.assign(Error(msg),{status:403});
}

// Persistent contacts, blocks and review queue. Session-only parties and media.
export function community(file,{now=Date.now,inviteMs=120000}={}){
  allow(Number.isSafeInteger(inviteMs)&&inviteMs>0,'Invalid invitation expiry');
  const db=new DatabaseSync(file);
  db.exec(`CREATE TABLE IF NOT EXISTS contacts(
    sender TEXT, peer TEXT, kind TEXT, PRIMARY KEY(sender,peer,kind));
    CREATE TABLE IF NOT EXISTS reports(
    id TEXT PRIMARY KEY, sender TEXT, peer TEXT, reason TEXT, decision TEXT);
    CREATE TABLE IF NOT EXISTS muted(peer TEXT PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS decisions(report TEXT, actor TEXT, decision TEXT, at INTEGER)`);
  const parties=new Map(),invites=new Map(),queues=new Map();
  const relation=(a,b,k)=>db.prepare('SELECT 1 FROM contacts WHERE sender=? AND peer=? AND kind=?').get(a,b,k);
  const link=(a,b,k)=>db.prepare('INSERT OR IGNORE INTO contacts VALUES(?,?,?)').run(a,b,k);
  const muted=user=>db.prepare('SELECT 1 FROM muted WHERE peer=?').get(user);
  const blocked=(a,b)=>relation(a,b,'block')||relation(b,a,'block');
  const friends=(a,b)=>relation(a,b,'friend')&&relation(b,a,'friend');
  const leader=user=>parties.get(user)??user;
  const group=user=>[leader(user),...[...parties].filter(([,v])=>v===leader(user)).map(([k])=>k)];
  function leave(user){
    const members=group(user);
    const disband=leader(user)===user;
    for(const member of members){
      // Rejoining must not resurrect queued audio from a previous party.
      const queue=queues.get(member);
      if(queue)queues.set(member,queue.filter(e=>!(e.pcm||e.opus)||(!disband&&member!==user&&e.from!==user)));
      if(disband)parties.delete(member);
    }
    parties.delete(user);
    for(const [target,owner] of invites)if(target===user||owner.from===user)invites.delete(target);
  }
  function invitation(user){
    const offer=invites.get(user);
    if(offer?.expires>now())return offer.from;
    invites.delete(user);
  }
  function purge(user,peer){
    for(const [a,b] of [[user,peer],[peer,user]]){
      if(invitation(a)===b)invites.delete(a);
      queues.set(a,(queues.get(a)??[]).filter(event=>event.from!==b));
    }
  }
  function request(user,{action,peer,text,pcm,seq,opus,previous},{exists}){
    if(action==='state'){
      const contacts=db.prepare("SELECT peer FROM contacts WHERE sender=? AND kind='friend'").all(user);
      const incoming=db.prepare("SELECT sender FROM contacts WHERE peer=? AND kind='friend'").all(user);
      return {friends:contacts.filter(r=>friends(user,r.peer)).map(r=>r.peer),
        requests:incoming.filter(r=>!friends(user,r.sender)).map(r=>r.sender),
        party:group(user),invite:invitation(user)};
    }
    if(action==='poll'){
      const events=queues.get(user)??[];
      queues.delete(user);
      return events.filter(e=>!blocked(e.from,user)&&!muted(e.from));
    }
    if(action==='leave'){leave(user);return {ok:true};}
    allow(typeof peer==='string'&&peer!==user&&exists(peer),'Unknown peer');
    if(action==='report'){
      allow(typeof text==='string'&&text.trim()&&text.length<=config.messageLength);
      const id=randomUUID();
      db.prepare("INSERT INTO reports VALUES(?,?,?,?,'pending')").run(id,user,peer,text);
      return {id};
    }
    if(action==='unblock'){
      db.prepare("DELETE FROM contacts WHERE sender=? AND peer=? AND kind='block'").run(user,peer);
      return {ok:true};
    }
    if(action==='remove'||action==='block'){
      if(action==='block')link(user,peer,'block');
      db.prepare("DELETE FROM contacts WHERE kind='friend' AND ((sender=? AND peer=?) OR (sender=? AND peer=?))")
        .run(user,peer,peer,user);
      if(leader(user)===leader(peer))leave(user);
      purge(user,peer);
      return {ok:true};
    }
    allow(!muted(user)&&!muted(peer)&&!blocked(user,peer));
    if(action==='friend'){link(user,peer,'friend');return {ok:true};}
    allow(friends(user,peer));
    if(action==='invite'){
      allow(leader(user)===user&&group(peer).length===1&&group(user).length<config.partySize);
      invites.set(peer,{from:user,expires:now()+inviteMs});
    }else if(action==='join'){
      allow(invitation(user)===peer&&leader(peer)===peer&&group(user).length===1&&
        group(peer).length<config.partySize&&group(peer).every(k=>!blocked(k,user)));
      leave(user);parties.set(user,peer);
    }else{
      if(action==='voice'){
        allow(seq===undefined||Number.isSafeInteger(seq)&&seq>=0,'Invalid voice sequence');
        const valid=(s,n)=>typeof s==='string'&&s.length<=856&&s.length>0&&
          (n?Buffer.from(s,'base64').length===n:Buffer.from(s,'base64').length<=256)&&
          Buffer.from(s,'base64').toString('base64')===s;
        allow(leader(user)===leader(peer)&&(opus===undefined?
          previous===undefined&&valid(pcm,640):
          pcm===undefined&&seq!==undefined&&valid(opus)&&(previous===undefined||seq>0&&valid(previous))),
          'Invalid voice frame or party');
      }else allow(action==='chat'&&typeof text==='string'&&text.trim()&&text.length<=config.messageLength);
      const q=queues.get(peer)??[];
      const event=action==='chat'?{from:user,text}:{from:user,...(opus?{opus,...(previous&&{previous})}:{pcm}),...(seq!==undefined&&{seq})};
      if(q.length>=config.queue){
        const media=q.findIndex(e=>e.pcm||e.opus);
        if(media>=0)q.splice(media,1);
        else if(action==='voice')return {ok:true,dropped:true};
        else q.shift();
      }
      q.push(event);
      queues.set(peer,q);
    }
    return {ok:true};
  }
  function review(id,decision,actor='local'){
    allow(typeof actor==='string'&&actor.length>0&&actor.length<=100);
    db.exec('BEGIN IMMEDIATE');
    let peer;
    try{
      const row=db.prepare('SELECT * FROM reports WHERE id=?').get(id);
      allow(row&&(row.decision==='pending'?['mute','dismiss'].includes(decision)
        :row.decision==='mute'&&decision==='lift'));
      peer=row.peer;
      db.prepare('UPDATE reports SET decision=? WHERE id=?').run(decision,id);
      if(decision==='mute')db.prepare('INSERT OR IGNORE INTO muted VALUES(?)').run(peer);
      if(decision==='lift'&&!db.prepare("SELECT 1 FROM reports WHERE peer=? AND decision='mute'").get(peer))
        db.prepare('DELETE FROM muted WHERE peer=?').run(peer);
      db.prepare('INSERT INTO decisions VALUES(?,?,?,?)').run(id,actor,decision,Date.now());
      db.exec('COMMIT');
    }catch(error){db.exec('ROLLBACK');throw error;}
    if(decision==='mute'){
      leave(peer);
      for(const [user,queue] of queues)queues.set(user,queue.filter(e=>e.from!==peer));
    }
  }
  const canInvite=(user,peer)=>!blocked(user,peer)&&!muted(user)&&!muted(peer);
  return {request,review,canInvite,audit:()=>db.prepare('SELECT * FROM decisions ORDER BY rowid').all(),reports:()=>db.prepare('SELECT * FROM reports').all(),close:()=>db.close()};
}
