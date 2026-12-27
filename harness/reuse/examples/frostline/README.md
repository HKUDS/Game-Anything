# Frostline · Night rescue

One drill serves two sealed shelters. East has two turns of oxygen. Switch to East, finish drilling, then resume North. Keeping the drill at North for two turns loses East. The scheduler owns legal actions, preserved progress, patience, penalties and termination. The game maps those states to ice layers, shelter lights and synthesized sound.

## Play or adapt

In a new creation workspace copy [index.html](index.html) to `game/index.html` and call `play_game` with `{"steps":["#preempt"]}`. The imports are relative to the generated game. Opening this source file directly will miss the dependencies. Edit the installed files under `game/part-*/reuse/community/`. Play again with the same inputs. The host keeps existing folders.

From a checkout with dependencies installed, run the following at repository root to serve a fresh copy.

```sh
export FROSTLINE="$(mktemp -d)"
mkdir "$FROSTLINE/game"
cp harness/reuse/examples/frostline/index.html "$FROSTLINE/game/"
GA_LESSON_WORKSPACE="$FROSTLINE/history" node --input-type=module <<'JS'
import {creationTools} from './scripts/creation-tools.mjs';
console.log(await creationTools(process.env.FROSTLINE).resolveImports());
JS
python3 -m http.server 25185 --bind 127.0.0.1 --directory "$FROSTLINE/game"
```

## What changed from c0eec31e

Earlier trials reported that selected mechanics could disappear from the final game. This example tests retention through actual player input. At the baseline, the host skipped static resolution until a renderer was selected. A Canvas game using these two AGX adapters needed two explicit installs. The queue snippet also referenced undefined jobs. The new search result supplies the import, setup, and sample preview input. The host still checks exact static paths and preserves renderer selection for Three.js modules.

The 96-line game uses three static imports and zero explicit install calls. The two AGX entry files total 10,645 bytes. The local fracture module adds 1,756 bytes. These counts exclude notices, demos and originals, which are also copied. The input changes the schedule and creates falling ice fragments. The first move adds a generated bass and melody phrase to the action cues. This is a small deterministic rescue puzzle. No model completion rate, player preference or blind quality score was measured.

| Search | First result | Preview action |
| --- | --- | --- |
| 街区红绿灯 | hub-town | Change junction priority |
| 角色行走动画 | hub-troupe | Trigger a gesture |
| 冰墙受击破碎 | frostline-slab | Strike twice to clear the barrier |
| 雨幕着色器 | raincourt-rain | Increase particle density |
| 抢修任务插队 | playcraft-preemptive-queue | Preempt a job |
| procedural music | earcraft-cue-player | Play tide and show waveform |

## Reproduce the checks

Run `node --test harness/cli/test/creation-host.test.mjs harness/cli/test/find-parts.test.mjs`. The host test installs into a temporary workspace, previews without writing game files, and exercises the returned Three.js snippets together on a button click. The individual examples render the visuals. The combined Three.js check counts scene objects and calls.

In Frostline the browser reports input-window calls in all three original selected entries. Two `#tick` clicks yield “Signal lost”. Changing only the installed scheduler’s urgent penalty from 2 to 1 and replaying yields “Turn 3” and the edited module loses original-source status. The unchanged win route is `#preempt #tick #dispatch-0 #tick #tick`. This edit is a test in a temporary copy.

A local Chromium check at 390 × 690 showed fragments above the East shelter after switching. To check audio separately, run this in the served game's browser console. A 48 kHz offline render produced 12 voices and RMS 0.01414 over 2.5 seconds. This checks the generated signal, independent of speaker volume.

```js
const {createCuePlayer}=await import('./part-earcraft-cue-player/reuse/community/earcraft/cue-player.mjs');
const context=new OfflineAudioContext(1,120000,48000);
const cue=createCuePlayer({context}).play('tide');
const data=(await context.startRendering()).getChannelData(0);
console.log(cue.voices, Math.sqrt(data.reduce((s,v)=>s+v*v,0)/data.length));
```

## Source and permission

- [Clinic Scheduler](https://agx.cool/#/gamehub/assets/a9660ca882545910) by Wait-Again, MIT. [Receipt](../../community/playcraft/provenance.json) includes the original archive and scheduler hashes.
- [Goldfish in the Machine](https://agx.cool/#/gamehub/assets/ab3792c10a3a69a0) by Matzo02, MIT (copyright ishwaq). [Receipt](../../community/earcraft/provenance.json) separates original and adapted files. The tide phrase is new.
- [Slab](../../community/fracture/fracture.mjs) and Frostline are original local MIT code. Slabs handle segmented damage and ballistic motion with floor bounce. The host owns collision detection.
- The scene examples retain their own MIT notices and receipts for [town](../../community/hub-town/receipt.json), [troupe](../../community/hub-troupe/receipt.json) and [rain](../../community/raincourt/provenance.json). Checks use bundled source bytes and license records. Live AGX availability and current listing status were not checked.
