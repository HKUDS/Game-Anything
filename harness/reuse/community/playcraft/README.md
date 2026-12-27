# Editable preemptive queue

This component adapts a scheduling mechanic from Wait-Again's [Clinic Scheduler](https://agx.cool/#/gamehub/assets/a9660ca882545910), published on AGX under MIT. Its original archive was downloaded through the public endpoint without credentials. The archive hash matches the published catalog. The exact original rules, kernel, license and recorded starting snapshot are included in `original/`. See `provenance.json` for file hashes and source ranges.

A station has limited capacity. Assigning a ready job, preempting occupied work, and waiting each advance one turn. Running work progresses. Waiting jobs spend patience. Preemption preserves the paused job's progress and frees a future choice. An expired urgent job has a configurable penalty. These changes affect later legal actions and outcomes.

```js
import {createScheduler} from './scheduler.mjs';
const game=createScheduler({
  stations:1,
  jobs:[
    {id:'parcel',label:'Parcel',work:5,progress:1,patience:9,state:'running',station:0},
    {id:'urgent',label:'Expiring order',work:1,patience:2,urgent:true}
  ]
});
const choices=game.actions();
// Render choices and let the player select an id.
const result=game.step(choices[0].id);
// Render result.jobs, result.stations, result.events and result.status.
```

The component needs JavaScript with `structuredClone` and has no package dependencies. It has no DOM, timers, network, rewards, built-in level, random generator or renderer. Each `step` is one caller-controlled turn. `snapshot()` returns a copy. The caller supplies all jobs and chooses the theme, input, feedback and difficulty.

| Input | Effect |
| --- | --- |
| `jobs` | Initial tasks, urgency, patience, work and preserved progress |
| `stations` | Number of concurrent work slots |
| `criticalPatience` | Waiting threshold for an ordinary job to challenge calmer work, default 4 |
| `patienceGap` | Required patience difference for that challenge, default 2 |
| `minRemaining` | Running work required for that challenge, default 2 |
| `maxStrikes` | Total penalty budget, default 2 |
| `urgentPenalty` / `routinePenalty` | Consequence when that kind of job leaves, defaults 2 and 1 |

Thresholds live under `settings`. Ready/running/done are the accepted initial states. Running jobs need distinct valid station indices. IDs must be unique. `actions()` offers legal `dispatch-N`, `preempt` and `tick` actions. Terminal status is `lost` when penalties fill the budget, or `finished` after all jobs complete or leave. The caller decides what those outcomes mean for the larger game.

`demo.html` is a small editable visual example. It starts from the original clinic's seed 1000 at turn 8. Select a scheduling action, reset the identical initial state, then select a different action. Progress bars, occupied stations, remaining patience, job departures and events update together. The patience slider edits the example's tolerance. It does not change the component defaults or prescribe a solution for other games.

From this directory run `python3 -m http.server 8191 --bind 127.0.0.1` and open `http://127.0.0.1:8191/demo.html`.

Run `node verify.mjs` to compare the extracted rules with the original source. Run `node verify-browser.mjs` from a Game-Anything checkout with Playwright installed to exercise both choices through the visible buttons. The checked original situation completes the urgent job after preemption, preserving paused work. Waiting two turns causes it to leave. Changing initial patience to 4 survives the same two waits. The browser checker writes screenshots and a JSON report to a fresh temporary directory and prints its location. Pass a directory as the first argument to choose another location.

The extraction deliberately omits the source game's lab I/O, arrivals, memory management and narrative progression. It is a decision mechanic to adapt and combine. Its two demonstrated branches establish functional consequences. They do not establish that a newly composed game is balanced or enjoyable.
