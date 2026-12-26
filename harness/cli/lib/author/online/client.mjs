export const http = (url, key) => async (q) => {
  const start = performance.now(),
    body = JSON.stringify(q);
  const reply = await fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(key ? { "x-ga-invite": key } : {}),
    },
    body,
    signal: AbortSignal.timeout(5000),
    redirect: "error",
  });
  const text = await reply.text();
  return {
    ...JSON.parse(text),
    rtt: performance.now() - start,
    bytes: new TextEncoder().encode(body + text).length,
  };
};
export class Player {
  constructor(send, game, session = {}) {
    Object.assign(this, { send, game, session });
  }
  async call(op, params = {}) {
    const r = await this.send({
      v: 1,
      game: this.game,
      ...this.session,
      op,
      ...params,
    });
    if (op === "sync" && !r.error && params.token)
      this.session = { room: r.room, token: params.token };
    if (r.token) this.session = { room: r.room, token: r.token };
    if (r.left) {
      this.session = {};
      this.state = null;
    }
    if (
      r.view !== undefined &&
      (!this.state ||
        r.token ||
        r.rev > this.state.rev ||
        (r.rev === this.state.rev && r.ack >= this.state.ack))
    )
      this.state = r;
    return r;
  }
  input(action) {
    return this.call("input", {
      action,
      round: this.state.round,
      rev: this.state.rev,
      seq: this.state.ack + 1,
    });
  }
}
