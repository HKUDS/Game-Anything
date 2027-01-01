import { createServer } from 'node:http';
import { promisify } from 'node:util';
import { scrypt, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { open, transaction, hash, name, requireValue as check } from './store.mjs';
import { authority } from '../author/online/authority.mjs';
const derive = promisify(scrypt);
const schema = `
CREATE TABLE IF NOT EXISTS players(user TEXT PRIMARY KEY,salt TEXT,verifier BLOB);
CREATE TABLE IF NOT EXISTS sessions(digest TEXT PRIMARY KEY,user TEXT REFERENCES players,expires INTEGER);
CREATE TABLE IF NOT EXISTS saves(user TEXT REFERENCES players,slot TEXT,revision INTEGER,data TEXT,PRIMARY KEY(user,slot,revision));
CREATE TABLE IF NOT EXISTS scores(board TEXT,user TEXT REFERENCES players,best REAL,PRIMARY KEY(board,user));
CREATE TABLE IF NOT EXISTS guilds(guild TEXT PRIMARY KEY,owner TEXT REFERENCES players);
CREATE TABLE IF NOT EXISTS members(guild TEXT REFERENCES guilds,user TEXT REFERENCES players,joined INTEGER,PRIMARY KEY(guild,user));
CREATE TABLE IF NOT EXISTS items(user TEXT REFERENCES players,item TEXT,qty INTEGER CHECK(qty BETWEEN 0 AND 1000000000),PRIMARY KEY(user,item));
CREATE TABLE IF NOT EXISTS orders(user TEXT REFERENCES players,request TEXT,receipt TEXT,PRIMARY KEY(user,request));
CREATE TABLE IF NOT EXISTS trades(id TEXT PRIMARY KEY,maker TEXT REFERENCES players,recipient TEXT REFERENCES players,give TEXT,want TEXT,status TEXT,request TEXT,UNIQUE(maker,request));
`;
function service(db, game, starter, catalog, extensions, guard) {
  db.exec(schema);
  const get = (sql, ...args) => db.prepare(sql).get(...args);
  const all = (sql, ...args) => db.prepare(sql).all(...args);
  const run = (sql, ...args) => db.prepare(sql).run(...args);
  const exists = (user) => get('SELECT user FROM players WHERE user=?', user);
  const owners = new Map();
  const rooms = game && authority(game, { onRemove: (id) => owners.delete(id) });
  let deriving = 0;
  async function auth({ op, user, password }) {
    check(
      name(user) && typeof password === 'string' && password.length >= 12 && password.length <= 256,
      'Invalid username or password length',
    );
    check(deriving < 2, 'Retry authentication shortly', 429);
    const row = get('SELECT * FROM players WHERE user=?', user);
    const salt = row?.salt ?? randomBytes(16).toString('hex');
    let verifier;
    deriving++;
    try {
      verifier = await derive(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 });
    } finally {
      deriving--;
    }
    return transaction(db, () => {
      if (op === 'register') {
        check(!exists(user), 'Account exists', 409);
        run('INSERT INTO players VALUES (?,?,?)', user, salt, verifier);
        for (const [item, n] of Object.entries(starter))
          run('INSERT INTO items VALUES (?,?,?)', user, item, n);
      } else check(row && timingSafeEqual(row.verifier, verifier), 'Invalid credentials', 401);
      const token = randomBytes(32).toString('hex');
      run('DELETE FROM sessions WHERE expires<=?', Date.now());
      run('INSERT INTO sessions VALUES (?,?,?)', hash(token), user, Date.now() + 86400000);
      return { user, token };
    });
  }
  function online(user, q) {
    check(rooms && q && typeof q.op === 'string', 'No online adapter or invalid frame');
    const joining = ['create', 'join', 'match', 'list'].includes(q.op);
    if (!joining) check(owners.get(q.room)?.get(q.token) === user, 'Seat belongs to another player', 403);
    const r = rooms.request(q);
    if (r.error === 'illegal') guard?.observe(user, 'illegal-turn');
    if (r.token) {
      if (!owners.has(r.room)) owners.set(r.room, new Map());
      owners.get(r.room).set(r.token, user);
    }
    if (r.left) owners.get(q.room)?.delete(q.token);
    return r;
  }
  function trade(user, q) {
    const { op, recipient, give, want, request } = q;
    if (op === 'trades')
      return all('SELECT * FROM trades WHERE maker=? OR recipient=? ORDER BY rowid DESC', user, user);
    if (op === 'offer') {
      check(
        name(request) && name(recipient) && recipient !== user && exists(recipient),
        'Invalid offer recipient or request',
      );
      const asset = (a) => {
        check(name(a?.item) && Number.isSafeInteger(a.qty) && a.qty > 0 && a.qty <= 1e9, 'Invalid asset');
        return JSON.stringify({ item: a.item, qty: a.qty });
      };
      const a = asset(give),
        b = asset(want);
      check(give.item !== want.item, 'Use different assets');
      const old = get('SELECT * FROM trades WHERE maker=? AND request=?', user, request);
      if (old) {
        check(old.recipient === recipient && old.give === a && old.want === b, 'Request key reused', 409);
        return old;
      }
      guard?.limit(user, 'trade', Math.max(give.qty, want.qty));
      run("INSERT INTO trades VALUES (?,?,?,?,?,'open',?)", randomUUID(), user, recipient, a, b, request);
      return get('SELECT * FROM trades WHERE maker=? AND request=?', user, request);
    }
    check(name(q.id), 'Missing trade id');
    const t = get('SELECT * FROM trades WHERE id=?', q.id);
    check(t && (op === 'accept' ? t.recipient : t.maker) === user, 'Not authorized', 403);
    const status = op === 'accept' ? 'accepted' : 'cancelled';
    if (t.status === status) return t;
    check(t.status === 'open', 'Trade is closed', 409);
    function transfer(from, to, { item, qty }) {
      check(
        run('UPDATE items SET qty=qty-? WHERE user=? AND item=? AND qty>=?', qty, from, item, qty).changes,
        'Insufficient inventory',
        409,
      );
      run(
        'INSERT INTO items VALUES (?,?,?) ON CONFLICT(user,item) DO UPDATE SET qty=qty+excluded.qty',
        to,
        item,
        qty,
      );
    }
    if (op === 'accept') {
      guard?.transfer?.(db, t.maker, JSON.parse(t.give));
      guard?.transfer?.(db, t.recipient, JSON.parse(t.want));
      transfer(t.maker, t.recipient, JSON.parse(t.give));
      transfer(t.recipient, t.maker, JSON.parse(t.want));
    }
    run('UPDATE trades SET status=? WHERE id=?', status, t.id);
    return { ...t, status };
  }
  function shop(user, q) {
    const { item, request, version, price } = q;
    if (q.op === 'buy') {
      check(name(request), 'Missing purchase request');
      const order = get('SELECT receipt FROM orders WHERE user=? AND request=?', user, request);
      if (order) {
        const receipt = JSON.parse(order.receipt);
        check(
          receipt.item === item && receipt.version === version && receipt.price === price,
          'Request key reused',
          409,
        );
        return receipt;
      }
    }
    check(typeof catalog === 'function', 'Shop unavailable', 404);
    // Only a host callback selects the player's segment, clock and active revision.
    const current = catalog(user);
    if (q.op === 'shop') return current;
    check(
      name(item) &&
        item !== 'coin' &&
        Number.isSafeInteger(price) &&
        price >= 0 &&
        price <= 1e9 &&
        Number.isSafeInteger(version) &&
        current.version === version &&
        Object.hasOwn(current.prices, item) &&
        current.prices[item] === price,
      'Refresh shop quote',
      409,
    );
    guard?.limit(user, 'purchase', price);
    guard?.spend?.(db, user, price);
    if (price)
      check(
        run("UPDATE items SET qty=qty-? WHERE user=? AND item='coin' AND qty>=?", price, user, price).changes,
        'Insufficient inventory',
        409,
      );
    run('INSERT INTO items VALUES (?,?,1) ON CONFLICT(user,item) DO UPDATE SET qty=qty+1', user, item);
    const receipt = { request, item, price, version };
    run('INSERT INTO orders VALUES (?,?,?)', user, request, JSON.stringify(receipt));
    return receipt;
  }
  function handle(user, digest, q) {
    const { op, slot, board, score, guild, member } = q;
    check(q.user === undefined || q.user === user, 'Account is session scoped', 403);
    if (op === 'logout') {
      run('DELETE FROM sessions WHERE digest=?', digest);
      return { loggedOut: true };
    }
    if (op === 'shop' || op === 'buy') return shop(user, q);
    if (op === 'inventory')
      return Object.fromEntries(all('SELECT * FROM items WHERE user=?', user).map((r) => [r.item, r.qty]));
    if (['offer', 'accept', 'cancel', 'trades'].includes(op)) return trade(user, q);
    if (op === 'save' || op === 'load') {
      check(name(slot), 'Invalid slot');
      const last = get(
        'SELECT * FROM saves WHERE user=? AND slot=? ORDER BY revision DESC LIMIT 1',
        user,
        slot,
      );
      const revision = last?.revision ?? 0;
      if (op === 'load') {
        const row =
          q.revision === undefined
            ? last
            : get('SELECT * FROM saves WHERE user=? AND slot=? AND revision=?', user, slot, q.revision);
        check(row || q.revision === undefined, 'Missing revision', 404);
        return { revision: row?.revision ?? 0, latest: revision, data: row ? JSON.parse(row.data) : null };
      }
      check(q.base === revision, 'Save conflict, reload latest', 409);
      check(Object.hasOwn(q, 'data'), 'Missing data');
      run('INSERT INTO saves VALUES (?,?,?,?)', user, slot, revision + 1, JSON.stringify(q.data));
      return { revision: revision + 1 };
    }
    if (op === 'submit' || op === 'leaders') {
      check(name(board), 'Invalid board');
      if (op === 'submit') {
        check(Number.isFinite(score) && Math.abs(score) <= Number.MAX_SAFE_INTEGER, 'Invalid personal score');
        run(
          'INSERT INTO scores VALUES (?,?,?) ON CONFLICT(board,user) DO UPDATE SET best=max(best,excluded.best)',
          board,
          user,
          score,
        );
      }
      return {
        source: 'self-reported',
        entries: all('SELECT user,best FROM scores WHERE board=? ORDER BY best DESC,user LIMIT 100', board),
      };
    }
    if (['found', 'invite', 'join', 'remove', 'roster'].includes(op)) {
      check(name(guild), 'Invalid guild');
      const owner = get('SELECT owner FROM guilds WHERE guild=?', guild)?.owner;
      const membership = get('SELECT joined FROM members WHERE guild=? AND user=?', guild, user);
      if (op === 'found') {
        check(!owner, 'Guild exists', 409);
        run('INSERT INTO guilds VALUES (?,?)', guild, user);
        run('INSERT INTO members VALUES (?,?,1)', guild, user);
      } else if (op === 'invite' || op === 'remove') {
        check(owner === user, 'Owner only', 403);
        check(name(member) && member !== user && exists(member), 'Invalid member');
        if (op === 'invite') run('INSERT OR IGNORE INTO members VALUES (?,?,0)', guild, member);
        else run('DELETE FROM members WHERE guild=? AND user=?', guild, member);
      } else if (op === 'join') {
        check(membership, 'Invitation required', 403);
        run('UPDATE members SET joined=1 WHERE guild=? AND user=?', guild, user);
      } else check(membership?.joined, 'Members only', 403);
      return {
        guild,
        owner: owner ?? user,
        members: all('SELECT user FROM members WHERE guild=? AND joined=1 ORDER BY user', guild).map(
          (m) => m.user,
        ),
      };
    }
    check(false, 'Unknown operation');
  }
  return (q, header) => {
    check(q && typeof q.op === 'string', 'Invalid request');
    if (['login', 'register'].includes(q.op)) return auth(q);
    check(/^Bearer [0-9a-f]{64}$/.test(header), 'Login required', 401);
    const digest = hash(header.slice(7));
    const user = get('SELECT user FROM sessions WHERE digest=? AND expires>?', digest, Date.now())?.user;
    check(user, 'Session expired', 401);
    if (q.op === 'extension') {
      check(name(q.tool) && Object.hasOwn(extensions, q.tool), 'Unknown extension', 404);
      check(!q.user && q.body && typeof q.body === 'object' && !Array.isArray(q.body), 'Invalid extension request');
      return extensions[q.tool](user, q.body, { exists });
    }
    if (q.op === 'online') return online(user, q.frame);
    try {
      return transaction(db, () => handle(user, digest, q));
    } catch (error) {
      if (error.message === 'Request key reused') guard?.observe(user, 'request-conflict');
      if (error.message === 'Invalid asset') guard?.observe(user, 'invalid-quantity');
      throw error;
    }
  };
}

export async function serve(dir, { port = 0, game, catalog, extensions = {}, guard, starter = { coin: 100, ore: 10 } } = {}) {
  check(
    Number.isInteger(port) &&
      port >= 0 &&
      port <= 65535 &&
      starter &&
      !Array.isArray(starter) &&
      typeof starter === 'object' &&
      Object.entries(starter).every(([k, v]) => name(k) && Number.isSafeInteger(v) && v >= 0 && v <= 1e9),
    'Invalid service options',
  );
  const db = open(dir, 'accounts.sqlite');
  try {
    const call = service(db, game, starter, catalog, extensions, guard);
    const server = createServer({ requestTimeout: 10000 }, async (req, res) => {
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Cache-Control', 'no-store');
      // A synchronous game tick can outlast HTTP keep-alive on the shared event loop.
      // Retire the loopback socket after each response. Never replay a POST behind the caller's back.
      res.setHeader('Connection', 'close');
      try {
        const address = server.address();
        check(address, 'Local service shutting down', 503);
        check(
          req.method === 'POST' &&
            req.url === '/v1' &&
            !req.headers.origin &&
            req.headers.host === '127.0.0.1:' + address.port &&
            req.headers['content-type'] === 'application/json',
          'Local JSON clients only',
          403,
        );
        const chunks = [];
        let size = 0;
        for await (const chunk of req) {
          size += chunk.length;
          check(size <= 1048576, 'Request too large', 413);
          chunks.push(chunk);
        }
        let q;
        try {
          q = JSON.parse(Buffer.concat(chunks));
        } catch {
          check(false, 'Invalid JSON');
        }
        res.end(JSON.stringify(await call(q, req.headers.authorization)));
      } catch (e) {
        res.statusCode = e.status ?? 500;
        res.end(JSON.stringify({ error: e.status ? e.message : 'Service error' }));
      }
    });
    await new Promise((resolve, reject) => server.once('error', reject).listen(port, '127.0.0.1', resolve));
    server.once('close', () => db.close());
    return {
      url: 'http://127.0.0.1:' + server.address().port,
      close: () => new Promise((resolve) => server.close(resolve)),
    };
  } catch (e) {
    db.close();
    throw e;
  }
}
export async function execute(action, { port, starter }, dir) {
  const { url } = await serve(dir, { port, starter });
  return { url };
}
