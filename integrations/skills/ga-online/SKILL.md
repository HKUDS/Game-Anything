---
name: ga-online
description: Create or retrofit network multiplayer with ga online, authoritative rooms and remote seat clients. Not for local pass-and-play or host-only agent simulation.
---

Choose live for simultaneous fixed steps or turn for strict revisions. For local pass-and-play use ga-multi-seat.
Identify the smallest authoritative transition and what each seat may see. Never send the host environment or a full private snapshot to clients.

Run `ga online init demo live` or `ga online init demo turn`. For an existing game, extract its pure transition, keep its original entry, and supply an adapter importing the transition relative to the future online/game.mjs. Review `ga online add project adapter.mjs --preview`, then repeat without --preview. Test the original game too. `ga online undo project` removes unchanged generated files and refuses edited ones.

The adapter exports mode, version (string), seats, optional ms, initial(), valid(state,seat,action), reduce(state,moves,revision), view(state,seat), result(state). Use JSON values, null for missing input, a truthy public result at game over. Validate bounds, resources and turn ownership. Keep rules synchronous and total. Live accepts the latest valid intent per seat per tick and advances even when idle. Turn applies one accepted action immediately. Change version when rules or wire meaning changes.

Run node online/server.mjs and node online/play.mjs in two other terminals. Send one JSON object per line to both:
~~~
{"op":"match"}
{"op":"sync"}
{"op":"act","action":1}
{"op":"sync"}
~~~
Alternatively create with optional private:true and join by room, list public waiting rooms, leave explicitly. Each join issues an opaque bearer token. Keep it private. Within 30 seconds resume using sync with room and token. On expiry active games end by departure. Memory resets on server restart.

For a browser or engine replace local mutation with this loop. Serve browser modules on the same origin via a proxy. For other engines implement the same HTTP POST JSON interface or inject a send function into Player and route decoded requests to authority(game).request.
~~~js
import {Player,http} from './online/client.mjs'
const player = new Player(http('/match'), '1')
await player.call('match')
while (!player.state.end) {
  const action = readIntent()
  const frame = action == null ? await player.call('sync') : await player.input(action)
  if (frame.error) report(frame.error)
  render(player.state.view, frame.rtt, frame.bytes)
  await new Promise(resolve => setTimeout(resolve, 100))
}
~~~
Serialize calls. After lost responses sync before retry. v=1, game=version, room and token accompany sync/input/leave. input includes action, seq=ack+1 and rev from last snapshot. Repeated/gapped inputs and outdated revisions (live allows four ticks) fail. ack acknowledges acceptance, not simulation. Interpolate remote positions between two snapshots. Predict only reversible local motion, replace with authoritative state on correction and replay unacknowledged intents only when safe. Never predict hidden choices or scores.

Ship Node 22+ with the online directory and adapter dependencies. No bundler required. HOST and PORT default to 127.0.0.1 and 8787. For public service separately provision TLS, access controls, quotas, origin checks and sticky routing. Do not publish the server source or log tokens. This single-process polling transport targets small low-frequency games. Test independent clients, lost responses, private views, final results and teardown before claiming support.

For a packed multi-seat turn task run `ga online add PACK env --preview` then apply without the preview flag. Run `node PACK/online/server.mjs` and use `node PACK/online/play.mjs http://127.0.0.1:8787 1.0.0` with the task version. Keep the whole package server-side. The bridge projects legal actions and observations from a restored host snapshot per room. Only the SDK and rendering code belong in the client build.
