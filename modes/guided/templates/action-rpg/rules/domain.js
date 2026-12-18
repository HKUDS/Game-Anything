  const { rooms, gear, tiers, slots } = config;
  const status = (S) => S.loss ? 'lost' : S.good === S.target ? 'won' : 'playing';
  const emit = (S, notice, ok = true) => { S.notice = notice; S.events.push(notice); S.ok = ok; };
  const rewind = { id: 'rewind', type: 'rewind' };
  const preview = { id: 'preview-strike', type: 'preview' };

  function setRelay(S) {
    const i = S.bay, j = S.relay, room = rooms[i];
    const [side, turn] = S.route[i];
    const window = room.window + tiers[S.tier].windowBonus;
    const frameAdvance = room.frameAdvance ?? 0;
    const rotation = (turn + (frameAdvance ? j + frameAdvance : i === 3 || i === 5 ? j : 0)) % 4;
    const sign = i === 8 ? -1 : 1;
    const mirror = (i !== 3 && i !== 5 && j % 2 ? -1 : 1) * side;
    const aim = i !== 0;
    const axis = i <= 3 && i !== 1 || !j ? 0 : Math.floor(j / 2) % 2;
    const width = i === 5 ? 3 : 2;
    const pad = [0, width * mirror];
    const lane = (point) => rotate(rotate(point, axis), rotation);
    const p = lane(pad);
    const spare = lane([mirror, width * mirror]);
    const near = lane([0, mirror]);
    const alternate = lane([-mirror, width * mirror]);
    const blocked = i === 4 && j % 2 === 0;
    const latches = S.drill ? 1 : room.count;
    const contacts = i === 0 ? [p, near, spare, alternate, lane([mirror, mirror]), lane([-mirror, mirror])]
      : i === 3 ? [p, near] : [p, near, spare, alternate];
    if (i === 2 && !j) contacts.push(...contacts.map(([x, y]) => [-x, -y]));
    S.enemy = {
      visual: room.visual, attack: room.attack, rotation, frameAdvance, axis: rotation % 2 ? 'y' : 'x', sign, aim,
      signed: i >= 2, resist: i >= 2, fit: i === 5 || i >= 8, rest: room.rest, load: room.load,
      window, windup: room.windup, damage: room.damage, clock: window, stance: 'open',
      left: latches - j, latches, pad: p, blocked, bridge: side * 2,
      contacts, aimX: S.x, aimY: S.y, aimRow: true, counter: config.opposition, threshold: slots.K4.limit * room.load,
    };
    if (i >= 2 && i !== 8 && axis === 0 && mirror < 0 ||
        i >= 2 && i !== 8 && axis === 1 && mirror > 0 ||
        i === 8 && (axis === 0 ? mirror > 0 : mirror < 0)) {
      // Flip the frame, not the layout. The required sign is stable across mirrored targets.
      S.enemy.rotation = (rotation + 2) % 4;
    }
    S.reading = null;
    S.previewed = false;
  }

  function enter(S, index) {
    const room = rooms[index];
    S.bay = index;
    S.relay = 0;
    S.mode = 'fight';
    S.x = 0;
    S.y = index === 0 ? 2 : 3;
    S.time = room.limit;
    S.cooldown = 0;
    S.dodgeCooldown = 0;
    S.hp = Math.min(S.hpMax, S.hp + (room.rest ? S.hpMax : config.benchHeal));
    setRelay(S);
    // Exposure pressure is the authored damaging output per guard cycle; protected rooms have zero.
    S.pressure = room.attack === 'none' ? 0 : room.damage / (S.enemy.window + S.enemy.windup);
    if (!index) S.pressure = 0;
  }

  const familyLayouts = {
    'family-front': [1, 2], 'family-back': [1, 3], 'family-mirror': [-1, 3], 'family-offset': [-1, 2],
  };

  function start(seed, tier, random, split = 'plain') {
    const level = tiers[tier];
    const familyLayout = familyLayouts[split];
    const route = rooms.map((_, i) => [
      i === 0 ? 1 : random() < .5 ? -1 : 1,
      i === 0 || i === 6 ? 0 : i === rooms.length - 1
        ? { train: 0, heldout: 1 }[split] ?? Math.floor(random() * 4)
        : Math.floor(random() * 4),
    ]);
    if (familyLayout) route[rooms.length - 1] = [...familyLayout];
    const S = { seed, tier, route, round: 0, good: 0, bad: 0, target: rooms.length, gear: 'quick',
      hp: level.hp, hpMax: level.hp, supplies: level.supplies, notice: '', events: [], last: '', ok: false,
      guide: 0, loss: '', reward: 0, torque: 0 };
    enter(S, 0);
    return S;
  }

  function actions(S) {
    if (S.mode === 'bench') return [...fits, wait];
    const e = S.enemy;
    const walk = activeLanes(slots, gear[S.gear], e, S.x, S.y);
    const contact = e.contacts.some(([x, y]) => x === S.x && y === S.y);
    const canStrike = contact && !S.cooldown && e.stance === 'open';
    return [
      ...(canStrike ? (e.aim ? [strike, crossStrike] : [strike]) : []),
      ...walk,
      ...(S.guide && !S.dodgeCooldown && e.stance === 'warn' ? [dodge] : []),
      ...(S.supplies && S.hp < S.hpMax ? [patch] : []),
      ...(S.bay === 5 && contact ? fits.filter((tool) => tool.gear !== S.gear && (tool.gear === 'long' || S.relay === 0)) : []),
      ...(S.bay === 2 || S.bay === 7 && S.previewed ? [rewind] : []),
      ...(S.bay === 7 && !S.previewed ? [preview] : []),
      wait,
    ];
  }

  function wind(S) {
    Object.assign(S.enemy, { stance: 'warn', clock: S.enemy.windup, aimX: S.x, aimY: S.y,
      aimRow: Math.abs(S.y) >= Math.abs(S.x) });
  }

  function pickDodge(S) {
    const e = S.enemy;
    const steps = routeDistances(slots, gear[S.gear], e);
    const choices = moves.filter(({ dx, dy }) => walkable(e, S.x + dx, S.y + dy));
    const score = ({ dx, dy }) => Number(threatens(e, S.x + dx, S.y + dy)) * 20 +
      (steps.get(S.x + dx + 7 * (S.y + dy)) ?? 15);
    return choices.reduce((best, action) => score(action) < score(best) ? action : best, { dx: 0, dy: 0 });
  }

  function clear(S) {
    S.good++;
    S.round++;
    S.reward += .55;
    if (S.good === S.target) {
      emit(S, 'allClear');
    } else if (S.bay === 4) {
      S.mode = 'bench';
      S.time = 20;
      emit(S, 'partRecovered');
    } else {
      const ceremony = S.bay === 5;
      const reading = S.reading;
      enter(S, S.round);
      if (ceremony) S.ceremony = reading;
      emit(S, ceremony ? 'netReleased' : 'bayClear');
    }
  }

  function lose(S, reason) {
    S.loss = reason;
    S.bad = S.target - S.good;
    S.reward -= 1;
    emit(S, reason, false);
  }

  const readStrike = (S, action) => resolve(slots, gear[S.gear], S.enemy, S.x, S.y, action.line);
  function apply(S, action) {
    S.events = [];
    S.notice = '';
    S.ok = false;
    S.ceremony = null;
    S.last = action.id;
    S.reward = -.015;
    S.time = Math.max(0, S.time - 1);
    if (S.mode === 'bench') {
      if (action.type === 'fit') {
        S.gear = action.gear;
        enter(S, S.round);
        emit(S, 'fitted');
      } else if (S.time <= 0) lose(S, 'timeOut');
      return;
    }

    const e = S.enemy;
    S.cooldown = Math.max(0, S.cooldown - 1);
    S.dodgeCooldown = Math.max(0, S.dodgeCooldown - 1);
    if (action.type === 'move') {
      S.x += action.dx;
      S.y += action.dy;
      S.ok = true;
    } else if (action.id === 'dodge') {
      const { dx, dy } = pickDodge(S);
      S.x += dx;
      S.y += dy;
      S.dodgeCooldown = 2;
      S.guide = 2;
      emit(S, 'slipped');
    } else if (action.id === 'patch') {
      S.supplies--;
      S.hp = Math.min(S.hpMax, S.hp + config.patchHeal);
      emit(S, 'patched');
    } else if (action.type === 'fit') {
      S.gear = action.gear;
      emit(S, 'fitted');
    } else if (action.type === 'rewind') {
      S.reading = null;
      S.previewed = false;
      if (S.bay === 2) { S.x *= -1; S.y *= -1; }
      emit(S, 'rewound');
    } else if (action.type === 'preview') {
      S.reading = readStrike(S, strike);
      S.previewed = true;
      emit(S, 'previewed');
    } else if (action.type === 'strike') {
      const reading = readStrike(S, action);
      S.reading = reading;
      S.torque = reading.net;
      S.cooldown = gear[S.gear].recovery;
      const success = reading.release && e.stance === 'open';
      emit(S, success ? 'released' : e.stance === 'warn' ? 'shuttered' : reading.contact ? 'glanced' : 'outOfReach', success);
      if (success) {
        S.reward += .18;
        e.left--;
        S.relay++;
        if (!e.left) { clear(S); return; }
        setRelay(S);
        if (!S.time) { lose(S, 'timeOut'); return; }
        if (!S.guide) {
          S.guide = 1;
          wind(S);
          S.enemy.clock = 1;
        }
        return;
      }
    }

    if (!e.rest && --e.clock <= 0) {
      if (e.stance === 'open') wind(S);
      else {
        if (S.bay !== 0 && threatens(e, S.x, S.y) && action.id !== 'dodge') {
          const damage = Math.min(S.hp, e.damage);
          S.hp -= damage;
          S.reward -= damage * .06;
          emit(S, 'clipped', false);
        }
        e.stance = 'open';
        e.clock = e.window;
        if (e.blocked) { e.blocked = false; S.events.push('laneOpened'); }
        if (S.guide === 1) S.guide = 2;
      }
    }
    if (!S.hp) lose(S, 'noStamina');
    else if (S.time <= 0) lose(S, 'timeOut');
  }

  function actionTags(S, action) {
    if (S.mode !== 'fight' || S.enemy.stance !== 'open') return [];
    const e = S.enemy;
    if (action.type === 'move' && S.bay === 0) {
      const next = resolve(slots, gear[S.gear], e, S.x + action.dx, S.y + action.dy, 0);
      const current = readStrike(S, strike);
      if (current.release && next.contact && !next.release) return ['K1:violate'];
    }
    if (action.type !== 'strike') return [];
    const reading = readStrike(S, action);
    if (!reading.contact) return [];
    const required = rooms[S.bay].slots;
    if (reading.release) return required.map((id) => id + ':follow');
    const tags = [];
    const other = e.aim && strikeOptions(slots, gear[S.gear], e, S.x, S.y)[1 - action.line];
    if (required.includes('K1') && (!e.aim || other.release)) tags.push('K1:violate');
    if (required.includes('K2') && other.release) tags.push('K2:violate');
    if (required.includes('K3') && (other.release || reading.aligned < 0 || reading.withoutOpposition)) tags.push('K3:violate');
    if (required.includes('K4') && (other.release || reading.withoutOpposition)) tags.push('K4:violate');
    return tags;
  }

  function progress(S) {
    if (S.mode === 'bench') return (S.good - .025) / rooms.length;
    const e = S.enemy;
    const tool = gear[S.gear];
    const paths = routeDistances(slots, tool, e);
    const cursor = S.x + 7 * S.y;
    const distance = paths.get(cursor) ?? 16;
    const danger = e.stance === 'warn' && threatens(e, S.x, S.y);
    const readiness = e.stance === 'open' ? .08 : .05 / e.clock;
    const approach = .58 - .035 * distance;
    const room = (S.relay + approach + readiness + .03 * Number(!S.cooldown)
      + .16 * S.hp / S.hpMax - .06 * Number(danger)) / e.latches;
    return (S.good + room) / rooms.length;
  }

  function observe(S) {
    const { round, good, bad, target, mode, guide, x, y, hp, hpMax, time, supplies, tier, enemy, gear,
      cooldown, dodgeCooldown, bay, relay, previewed } = S;
    return { round, good, bad, target, mode, guide, x, y, hp, hpMax, time, supplies, tier, enemy, gear,
      cooldown, dodgeCooldown, bay, relay, previewed, guard: enemy.stance,
      atPad: x === enemy.pad[0] && y === enemy.pad[1] };
  }

  window.GAME_RULES = {
    config, init: (seed, tools) => start(seed, config.browserTier, tools.rand),
    changeSlot(id, key, value) {
      if (!Object.hasOwn(slots, id) || !Object.hasOwn(slots[id], key)) throw new Error('Unknown slot parameter');
      slots[id][key] = value;
      caches.delete(slots);
    },
    status, actions, apply, progress, phase: (S) => rooms[S.bay].id, tags: actionTags,
    env: {
      observe,
      task({ difficulty, split }, random) {
        const layout = Math.floor(random() * 0x100000000);
        return { tier: difficulty, split, layout,
          ...(difficulty === 0 && { drill: {
            bay: 1 + Math.floor(random() * 2),
            beats: 5 + Math.floor(random() * 4),
            approach: random() < .25,
          } }),
        };
      },
      setup(S, { spec }) {
        let word = (S.seed ^ spec.layout) >>> 0;
        const random = () => {
          word = (Math.imul(word, 1664525) + 1013904223) >>> 0;
          return word / 0x100000000;
        };
        Object.assign(S, start(S.seed, spec.tier, random, spec.split));
        if (spec.drill) {
          Object.assign(S, { drill: true, target: 1 });
          if (familyLayouts[spec.split]) S.route[spec.drill.bay] = [...familyLayouts[spec.split]];
          enter(S, spec.drill.bay);
          [S.x, S.y] = spec.drill.approach ? S.enemy.contacts[1] : S.enemy.pad;
          S.time = spec.drill.beats;
        }
      },
      counterfactual(S) {
        const alternative = copy(S);
        alternative._rng = (S._rng ^ 311) >>> 0;
        alternative.route.slice(S.bay + 1).forEach((bay) => { bay[0] *= -1; });
        return [alternative];
      },
      reward: (S) => S.reward + Number(status(S) === 'won'),
      verify(S) {
        const outcome = status(S);
        return { success: outcome === 'won', outcome, score: S.good,
          metrics: { drives: S.good, stamina: S.hp, supplies: S.supplies, beats: S.turn } };
      },
    },
  };
