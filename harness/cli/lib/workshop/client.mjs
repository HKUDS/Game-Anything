// Node/game-host client. Keep the bearer in memory and out of public game modules.
export function client(url) {
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(url)) throw Error('Expected a loopback endpoint');
  let token;
  async function call(op, params = {}) {
    const res = await fetch(url + '/v1', {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
      headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) },
      body: JSON.stringify({ ...params, op }),
    });
    const data = await res.json();
    if (!res.ok) throw Object.assign(Error(data.error), { status: res.status });
    if (op === 'login' || op === 'register') {
      token = data.token;
      delete data.token;
    }
    if (op === 'logout') token = undefined;
    return data;
  }
  return { call, online: (frame) => call('online', { frame }) };
}
