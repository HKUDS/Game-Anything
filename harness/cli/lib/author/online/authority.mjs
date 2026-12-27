import { randomUUID } from "node:crypto";
export function authority(
  game,
  { now = Date.now, ttl = 30000, limit = 128, onRemove } = {},
) {
  const { mode, seats, ms = 50, version } = game;
  if (
    !["turn", "live"].includes(mode) ||
    !Number.isInteger(seats) ||
    seats < 1 ||
    seats > 64 ||
    !Number.isInteger(ms) ||
    ms < 10 ||
    typeof version !== "string"
  )
    throw Error("invalid game contract");
  const rooms = new Map();
  function sweep() {
    for (const [id, r] of rooms) {
      const t = now();
      if (r.players.every((p) => !p || t - p.last > ttl)) {
        rooms.delete(id);
        onRemove?.(id);
        continue;
      }
      for (const [i, p] of r.players.entries())
        if (p && t - p.last > ttl) {
          r.players[i] = null;
          if (r.started && !r.end) r.end = { left: i };
        }
      if (r.started && !r.end && mode === "live") {
        // Limit catch-up after suspension. Drop queued commands from abandoned sessions.
        for (let n = 0; n < 5 && t >= r.next && !r.end; n++) {
          const moves = r.players.map((p) => p?.pending ?? null);
          advance(r, moves);
          for (const p of r.players) if (p) p.pending = null;
          r.next += ms;
        }
        if (t >= r.next) r.next = t + ms;
      }
    }
  }
  function advance(r, moves) {
    const state = game.reduce(structuredClone(r.state), moves, r.step);
    const end = game.result(state);
    Object.assign(r, { state, end, rev: r.rev + 1, step: r.step + 1 });
  }
  function request(q) {
    if (q?.v !== 1 || q.game !== version)
      return { error: "version", v: 1, game: version };
    sweep();
    const { op } = q;
    const waiting = [...rooms.values()].filter((r) => !r.started && !r.private);
    if (op === "list")
      return {
        rooms: waiting.map((r) => ({
          id: r.id,
          count: r.players.filter(Boolean).length,
          seats,
        })),
      };
    let r = op === "match" ? waiting[0] : rooms.get(q.room);
    if (op === "create" || (op === "match" && !r)) {
      if (rooms.size >= limit) return { error: "capacity" };
      r = {
        id: randomUUID(),
        private: op === "create" && !!q.private,
        players: Array(seats).fill(null),
        state: game.initial(),
        rev: 0,
        round: 1,
        step: 0,
        end: null,
      };
      rooms.set(r.id, r);
    }
    if (!r) return { error: "room" };
    let seat = r.players.findIndex((p) => p && p.token === q.token);
    const join = ["create", "join", "match"].includes(op);
    if (join) {
      seat = r.players.indexOf(null);
      if (seat < 0 || r.started) return { error: "full" };
      r.players[seat] = { token: randomUUID(), last: now(), seq: 0 };
      if (r.players.every(Boolean)) {
        r.started = true;
        r.next = now() + ms;
      }
    }
    if (seat < 0) return { error: "identity" };
    const p = r.players[seat];
    p.last = now();
    if (op === "leave") {
      r.players[seat] = null;
      if (r.started && !r.end) r.end = { left: seat };
      sweep();
      return { left: true };
    }
    let error;
    if (op === "rematch") {
      if (!r.end || !r.players.every(Boolean) || q.round !== r.round)
        error = "inactive";
      else {
        p.again = true;
        if (r.players.every((player) => player.again)) {
          r.state = game.initial();
          r.end = null;
          r.round++;
          r.step = 0;
          r.rev++;
          r.next = now() + ms;
          for (const player of r.players) {
            player.again = false;
            player.pending = null;
          }
        }
      }
    } else if (op === "input") {
      if (!r.started || r.end) error = "inactive";
      else if (r.round > 1 && q.round !== r.round) error = "stale";
      else if (!Number.isSafeInteger(q.seq) || q.seq !== p.seq + 1)
        error = q.seq <= p.seq ? "duplicate" : "gap";
      else if (
        !Number.isSafeInteger(q.rev) ||
        q.rev > r.rev ||
        r.rev - q.rev > (mode === "live" ? 4 : 0)
      )
        error = "stale";
      else if (!game.valid(structuredClone(r.state), seat, q.action))
        error = "illegal";
      else {
        if (mode === "live") p.pending = q.action;
        else
          advance(
            r,
            r.players.map((_, i) => (i === seat ? q.action : null)),
          );
        p.seq = q.seq;
      }
    } else if (!join && op !== "sync") return { error: "operation" };
    return {
      v: 1,
      game: version,
      room: r.id,
      seat,
      ...(join ? { token: p.token } : {}),
      ack: p.seq,
      rev: r.rev,
      round: r.round,
      again: !!p.again,
      votes: r.players.filter((player) => player?.again).length,
      present: r.players.map((player) =>
        !player ? "empty" : now() - player.last > 5000 ? "away" : "online",
      ),
      ready: !!r.started,
      end: r.end,
      error,
      view: game.view(structuredClone(r.state), seat),
    };
  }
  return { request, sweep };
}
