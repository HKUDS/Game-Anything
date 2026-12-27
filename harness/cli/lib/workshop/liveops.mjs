import { open, transaction, requireValue as check, name, hash } from './store.mjs';

function timestamp(s) {
  const date =
    typeof s === 'string' &&
    /^(\d{4}-\d\d-\d\d)T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.exec(
      s,
    );
  check(
    date && Number.isFinite(Date.parse(s)) && new Date(date[1]).toISOString().startsWith(date[1]),
    'Use valid ISO time with offset',
  );
  return Date.parse(s);
}
// Keep original, unscoped stores readable. The public origin vocabulary excludes slashes.
function stream(origin, project) {
  check(project === undefined || name(project), 'Invalid project id');
  return project === undefined ? origin : project + '/' + origin;
}
function ingest(db, { events, origin, project }) {
  const channel = stream(origin, project);
  check(
    Array.isArray(events) && ['simulation', 'playtest', 'live'].includes(origin),
    'Specify events and origin',
  );
  const insert = db.prepare('INSERT OR IGNORE INTO events VALUES (?,?,?,?,?,?)');
  const prior = db.prepare('SELECT * FROM events WHERE origin=? AND id=?');
  let added = 0;
  for (const e of events) {
    const { id, user, event, segment = 'default', at } = e;
    check(
      [id, user, event, segment].every(name) &&
        Object.keys(e).every((k) => ['id', 'user', 'event', 'segment', 'at'].includes(k)),
      'Use pseudonymous event fields only',
    );
    const time = timestamp(at);
    if (insert.run(channel, id, user, event, segment, time).changes) added++;
    else {
      const old = prior.get(channel, id);
      check(
        old.user === user && old.event === event && old.segment === segment && old.time === time,
        'Conflicting event id ' + id,
      );
    }
  }
  return { origin, ...(project && { project }), added, duplicates: events.length - added };
}
function report(db, { origin, project, zone, steps, days = [1, 7], segment = 'all', asOf }) {
  check(
    ['simulation', 'playtest', 'live'].includes(origin) && typeof zone === 'string' && zone.length,
    'Supply origin and time zone',
  );
  check(
    Array.isArray(steps) &&
      steps.length &&
      steps.every(name) &&
      Array.isArray(days) &&
      days.every((n) => Number.isInteger(n) && n >= 0 && n <= 3650),
    'Invalid funnel or days',
  );
  const fmt = new Intl.DateTimeFormat('sv-SE', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const day = (t) => Date.parse(fmt.format(t)) / 86400000;
  const until = asOf === undefined ? Date.now() : timestamp(asOf);
  const users = new Map();
  for (const { user, event, segment: group, time } of db
    .prepare('SELECT * FROM events WHERE origin=? AND time<=? ORDER BY time,id')
    .iterate(stream(origin, project), until)) {
    const d = day(time);
    if (!users.has(user)) users.set(user, { group, first: d, visits: new Set(), step: 0 });
    const u = users.get(user);
    u.visits.add(d - u.first);
    if (steps[u.step] === event) u.step++;
  }
  const segments = new Map();
  for (const { first, group, step, visits } of users.values()) {
    if (segment !== 'all' && group !== segment) continue;
    if (!segments.has(group))
      segments.set(group, {
        segment: group,
        players: 0,
        funnel: steps.map((event) => ({ event, count: 0 })),
        cohorts: new Map(),
      });
    const g = segments.get(group);
    g.players++;
    for (let i = 0; i < step; i++) g.funnel[i].count++;
    if (!g.cohorts.has(first))
      g.cohorts.set(first, {
        date: new Date(first * 86400000).toISOString().slice(0, 10),
        players: 0,
        retention: days.map((offset) => ({ offset, returned: first + offset < day(until) ? 0 : null })),
      });
    const c = g.cohorts.get(first);
    c.players++;
    for (const r of c.retention) if (r.returned !== null && visits.has(r.offset)) r.returned++;
  }
  return {
    origin,
    ...(project && { project }),
    zone,
    asOf: new Date(until).toISOString(),
    segments: Array.from(segments.values(), (g) => ({
      ...g,
      funnel: g.funnel.map((step, i) => {
        const entrants = i === 0 ? g.players : g.funnel[i - 1].count;
        return { ...step, entrants, conversion: entrants ? step.count / entrants : null };
      }),
      cohorts: Array.from(g.cohorts.values(), (c) => ({
        ...c,
        retention: c.retention.map((r) => ({
          ...r,
          rate: r.returned === null ? null : r.returned / c.players,
        })),
      })),
    })),
  };
}
const money = (n) => Number.isSafeInteger(n) && n >= 0 && n <= 1e9;
function prices(p) {
  check(
    p && typeof p === 'object' && !Array.isArray(p) && Object.keys(p).every((k) => name(k) && money(p[k])),
    'Expected integer prices',
  );
}
function validate(config) {
  prices(config.prices);
  check(Array.isArray(config.activities), 'Expected activities');
  const ids = new Set();
  for (const a of config.activities) {
    check(
      name(a.id) && !ids.has(a.id) && timestamp(a.start) < timestamp(a.end) && name(a.segment ?? 'all'),
      'Invalid activity',
    );
    ids.add(a.id);
    prices(a.prices);
    for (const b of config.activities) {
      if (b === a) break;
      const sameGroup =
        (a.segment ?? 'all') === 'all' || (b.segment ?? 'all') === 'all' || a.segment === b.segment;
      if (sameGroup && timestamp(b.start) < timestamp(a.end) && timestamp(a.start) < timestamp(b.end))
        check(!Object.keys(a.prices).some((k) => Object.hasOwn(b.prices, k)), 'Overlapping price rules');
    }
  }
}
export function active(config, { at = new Date().toISOString(), segment = 'default' } = {}) {
  const t = timestamp(at),
    prices = { ...config.prices },
    activities = [];
  for (const a of config.activities) {
    if (a.segment && a.segment !== 'all' && a.segment !== segment) continue;
    if (timestamp(a.start) <= t && t < timestamp(a.end)) {
      Object.assign(prices, a.prices);
      activities.push(a.id);
    }
  }
  return { at, segment, activities, prices };
}
function calendar(db, action, input) {
  const load = (version) => {
    if (version === 0) return { version, config: { prices: {}, activities: [] } };
    const row = db.prepare('SELECT * FROM calendar WHERE version=?').get(version);
    check(row, 'Unknown version');
    return { ...row, config: JSON.parse(row.config) };
  };
  const latest = db.prepare('SELECT COALESCE(MAX(version),0) AS v FROM calendar').get().v;
  if (action === 'history')
    return db.prepare('SELECT version,created,restored FROM calendar ORDER BY version').all();
  const current = load(latest);
  if (action === 'active') {
    const { version, config } = load(input.version ?? latest);
    return { version, ...active(config, input) };
  }
  const { base, restore, at, segment, basket = [] } = input;
  check(base === latest, 'Stale base, preview again');
  const config = restore === undefined ? input.config : load(restore).config;
  check(
    config && at && Array.isArray(basket) && basket.every(name),
    'Supply config or restore, preview time and optional basket',
  );
  validate(config);
  const preview = hash(
    JSON.stringify({ base, previous: current.config, restore, config, at, segment, basket }),
  );
  function quote(c) {
    const q = active(c, { at, segment });
    const total = basket.every((k) => Object.hasOwn(q.prices, k))
      ? basket.reduce((s, k) => s + q.prices[k], 0)
      : null;
    return { ...q, total };
  }
  const before = quote(current.config),
    after = quote(config);
  const result = { base, preview, origin: 'simulation', before, after, config, restore, basket, at, segment };
  if (action === 'preview') return result;
  check(
    (action === 'rollback') === (restore !== undefined) && input.preview === preview,
    'Preview the exact change first',
  );
  db.prepare('INSERT INTO calendar VALUES (?,?,?,?)').run(
    base + 1,
    new Date().toISOString(),
    restore ?? null,
    JSON.stringify(config),
  );
  return { ...result, version: base + 1 };
}
export function execute(action, input, dir) {
  const db = open(dir, 'liveops.sqlite');
  try {
    db.exec(`CREATE TABLE IF NOT EXISTS events(origin TEXT,id TEXT,user TEXT,event TEXT,segment TEXT,time INTEGER,PRIMARY KEY(origin,id));
 CREATE INDEX IF NOT EXISTS chronology ON events(origin,time,id);
 CREATE TABLE IF NOT EXISTS calendar(version INTEGER PRIMARY KEY,created TEXT,restored INTEGER,config TEXT);`);
    if (['ga.session/1', 'ga.browser-session/1'].includes(input.schema))
      check(
        input.origin === 'simulation' && input.project === input.game?.id && name(input.project),
        'Invalid simulation origin or project',
      );
    return transaction(db, () => {
      if (action === 'ingest') return ingest(db, input);
      if (action === 'report') return report(db, input);
      check(['preview', 'active', 'history', 'apply', 'rollback'].includes(action), 'Unknown action');
      return calendar(db, action, input);
    });
  } finally {
    db.close();
  }
}
