import { requireThat, digest } from '../project/core/index.mjs';

// Money, damage and costs use integral minor units. Never silently round a design table.
function units(value) {
  requireThat(Number.isSafeInteger(value) && value >= 0, 'Use nonnegative safe integers in the smallest unit');
  return value;
}
const name = s => typeof s === 'string' && s.trim().length;
function simulate({ routes, combat = [] }) {
  requireThat(Array.isArray(routes) && routes.length && Array.isArray(combat), 'Expected routes and optional combat');
  const names = new Set();
  const results = routes.map(({ route, initial, rows, assumption }, r) => {
    requireThat(name(route) && !names.has(route) && name(assumption) && Array.isArray(rows) && rows.length,
      'Expected distinct routes with explicit assumptions and rows');
    names.add(route);
    const stock = new Map(Object.entries(initial).map(([k,v]) => [k,units(v)]));
    const claims = new Set();
    let last = 0;
    const ledger = rows.map(({ time, source, sink, amount, unit, claim }, i) => {
      const coordinate = '/routes/' + r + '/rows/' + i + '/amount';
      requireThat(Number.isFinite(time) && time >= last && name(unit) && name(source) && name(sink) &&
        (source === 'inventory') !== (sink === 'inventory'), 'Invalid transaction at ' + coordinate);
      last = time;
      if (claim !== undefined) {
        requireThat(name(claim) && !claims.has(claim), 'Invalid or duplicate reward at ' + coordinate);
        claims.add(claim);
      }
      const before = stock.get(unit) ?? 0;
      const after = before + (sink === 'inventory' ? 1 : -1) * units(amount);
      requireThat(Number.isSafeInteger(after), 'Overflow at ' + coordinate);
      stock.set(unit, after);
      return { route, time, unit, source, sink, amount, before, after, coordinate };
    });
    const firstGap = ledger.find(row => row.after < 0) ?? null;
    const minimumExtra = new Map();
    for (const row of ledger) if (row.after < 0)
      minimumExtra.set(row.unit, Math.max(minimumExtra.get(row.unit) ?? 0, -row.after));
    return { route, assumption, ledger, firstGap, minimumExtra: Object.fromEntries(minimumExtra), final: Object.fromEntries(stock) };
  });
  const attacks = combat.map(({ route, move, unit, cost, damage, health }) => {
    const match = results.find(row => row.route === route);
    requireThat(match && name(unit) && name(move) && units(damage) > 0, 'Invalid combat row');
    const hits = Math.ceil(units(health) / damage);
    const required = units(units(cost) * hits);
    const remaining = (Object.hasOwn(match.final, unit) ? match.final[unit] : 0) - required;
    requireThat(Number.isSafeInteger(remaining), 'Combat overflow');
    return { route, move, unit, hits, required, remaining, affordable: remaining >= 0 && !match.firstGap };
  });
  return { routes: results, combat: attacks };
}

export function balance(input) {
  const { changes = [], ...table } = input;
  const baseline = simulate(table);
  const candidate = structuredClone(table);
  const seen = new Set();
  const inverse = [];
  for (const { coordinate, before, after } of changes) {
    const parts = /^\/routes\/(0|[1-9]\d*)\/rows\/(0|[1-9]\d*)\/amount$/.exec(coordinate);
    requireThat(parts && !seen.has(coordinate), 'Expected distinct amount coordinates');
    seen.add(coordinate);
    const row = candidate.routes[parts[1]]?.rows[parts[2]];
    requireThat(row && row.amount === units(before), 'Stale balance edit at ' + coordinate, 4);
    row.amount = units(after);
    inverse.unshift({ coordinate, before: after, after: before });
  }
  const result = simulate(candidate);
  return { schema: 'ga.balance/1', baseline, result, changes, inverse, candidate, originalDigest: digest(table),
    affectedRoutes: result.routes.filter((route, i) => digest(route) !== digest(baseline.routes[i])).map(r => r.route) };
}

// Deterministic design-space search. Each row value is an explicit hypothesis.
export function simulateGrid({table, parameters, targets=[], summary=false}) {
  const baseline=balance(table);
  requireThat(!baseline.changes.length && Array.isArray(parameters) && parameters.length &&
    parameters.length <= 16 && new Set(parameters.map(p=>p.coordinate)).size===parameters.length,
    'Use an unchanged table and distinct parameters');
  const cells=new Map(baseline.result.routes.flatMap(r=>r.ledger.map(row=>[row.coordinate,row.amount])));
  const candidate=structuredClone(table);
  let combinations=1;
  const axes=parameters.map(({coordinate,values,min,max,step=1})=>{
    requireThat(cells.has(coordinate),'Unknown parameter '+coordinate);
    if (values===undefined) {
      requireThat(units(min)<=units(max) && units(step)>0,'Invalid calibration interval');
      const size=Math.floor((max-min)/step)+1;
      requireThat(size<=1000000,'Interval too large');
      values=Array.from({length:size},(_,i)=>min+i*step);
    }
    requireThat(Array.isArray(values) && values.length && new Set(values).size===values.length,
      'Expected distinct parameter values');
    values.forEach(units);
    combinations*=values.length;
    requireThat(combinations<=(summary?10000000:4096),'Too many trials. Use summary for up to 10 million combinations');
    const [, ,r, ,i]=coordinate.split('/');
    return {row:candidate.routes[r].rows[i],coordinate,before:cells.get(coordinate),values};
  });
  const trials=[],counts={evaluated:0,feasible:0,deficit:0,combat:0,outsideTargets:0};
  for (const {route,unit,min,max} of targets) {
    const row=baseline.result.routes.find(r=>r.route===route);
    requireThat(row && Object.hasOwn(row.final,unit) && units(min)<=units(max),'Unknown route/unit or invalid target range');
  }
  let best=null;
  function search(index,cost) {
    if (index<axes.length) {
      const {row,before,values}=axes[index];
      for (const value of values) {
        row.amount=value;
        search(index+1,units(cost+Math.abs(before-value)));
      }
      return;
    }
    const result=simulate(candidate);
    const gaps=result.routes.filter(r=>r.firstGap).map(r=>r.firstGap);
    const unaffordable=result.combat.filter(c=>!c.affordable);
    const misses=targets.filter(({route,unit,min,max})=>{
      const value=result.routes.find(r=>r.route===route).final[unit];
      return value<min || value>max;
    });
    const feasible=!(gaps.length || unaffordable.length || misses.length);
    counts.evaluated++;
    if (gaps.length) counts.deficit++;
    if (unaffordable.length) counts.combat++;
    if (misses.length) counts.outsideTargets++;
    if (feasible) counts.feasible++;
    if (summary && (!feasible || (best && cost>=best.cost))) return;
    const changes=axes.map(({coordinate,before,row})=>({coordinate,before,after:row.amount}));
    const trial={changes,cost,gaps,unaffordable,misses,feasible};
    if (!summary) trials.push(trial);
    if (feasible && (!best || cost<best.cost)) best=trial;
  }
  search(0,0);
  return {schema:'ga.simulate/1',status:best?'passed':'failed',counts,...(!summary && {trials}),
    selected:best?balance({...table,changes:best.changes}):null};
}
