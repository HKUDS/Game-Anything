---
name: ga-save-progression
description: Build local progress, checkpoints, resume and versioned saves for a Game-Anything game. Use when a run spans sessions, choices persist, a content update changes IDs or recovery must survive a reload. Not for cloud accounts, monetization or economic balance.
---

# Saves and progression

Start by naming what a player expects to keep after retry, reload, a content patch and a new campaign.
For a long delivery game the current day can resume from a checkpoint, a completed route remains in the
log after a retry, and an abandoned run keeps the player's control settings. Record this contract next
to the package's progression graph before wiring storage.

## 1. Give each kind of state a lifetime

| State | Save at | On retry or new run |
| --- | --- | --- |
| Episode, including rules RNG, timers and in-flight choices | A named, committed boundary | Restore that checkpoint or reset the episode according to the chosen action |
| Campaign, including earned routes and durable flags | The transition that earns or spends progress | Retain for the campaign. Select another campaign explicitly. |
| Preferences, including locale, controls and motion | A settings confirmation | Retain |

Keep the unlock graph in stable data. For each unlock identify prerequisites, the reward, how the
player can see the next opportunity and how they can recover if a route closes. Check the starting
state, every incoming path to a goal and one path where a prerequisite is missing. Key durable grants to
their committed result or milestone so a resumed action cannot award it twice. If a persistent unlock
changes a rules action, supply the same initial condition explicitly in the headless task descriptor
and browser replay. Keep ordinary preferences and local progress outside unrelated agent episodes.

## 2. Save and load at a real boundary

1. Save one validated record with schema version, package ID, rules/content compatibility label,
   slot and revision. Keep only serializable state and stable data IDs. Save pending rule state when a
   checkpoint can fall mid-action. Otherwise checkpoint after the whole action settles in rules.
   Keep camera, DOM, animation queues and transient device state outside the record.
2. Use the supported [runtime snapshot](../../../../harness/core/schemas/game-api.md#browser-replay-and-environment-v2)
   for exact same-build continuation. Check the identity binding before restore. Migrate supported old
   formats with explicit rules for renamed IDs and missing fields. Validate the result against the
   current model and construct a valid current state through the game's supported interfaces. When an
   old checkpoint cannot be resumed correctly, keep it intact and offer a new episode or a supported
   campaign boundary with the earned progress that can be verified.
3. Commit one complete revision before showing “Saved”. If multiple records must advance together,
   use one transaction, for example an IndexedDB transaction for the payload and slot pointer. Keep
   a prior good revision where recovery is supported. Define behavior for two open tabs so a stale
   writer cannot replace newer progress. Handle quota or disabled storage with a visible failure and
   keep the currently running session playable.
4. Read, parse, classify, migrate and validate before applying. Apply the new state once and then
   clear the old presentation/input queues. A bad or future save should remain available for explicit
   recovery. Starting a new run while a continue slot exists needs a clear slot decision.

## 3. Prove resume and updates

### Shared genre kernel

For a game that can be left mid-run, declare `GAME_RULES.save` before constructing its kernel.
Emit the same stable ID as `ga.json` into the shipped rules at build time so the offline entry
can find its slot. Raise the positive integer version when old snapshots become incompatible.

```js
GAME_RULES.save = {
  id: packageId,
  version: 1,
  level: (state) => state.round,
  validate: validatePlayableSnapshot,
};
```

Return a stable level ID or an integer from `level`. The game supplies a pure validator that
returns `true` only when the snapshot's fields, references and values meet the current rules.
The shared kernel checks the ID, version, level, seed, RNG and turn before applying a playable
snapshot. Its slot is `ga-continue:<package-id>:<save-version>`, with one record per game and
version on the current browser origin.

The kernel saves after an accepted action while the run is active, and removes the checkpoint
on explicit reset or completion. The ready screen offers Continue and Restart for a valid
checkpoint. A managed ready screen and the shared authored ready screen handle these controls.
For custom flow, set `data-ga-flow="off"` on the root and mark the ready panel with
`data-ga-run-ready` and its button with `data-ga-ui="start"`. The kernel restores before
the button's Start handler. Its restore listener should drop stale
effects, selections and onboarding hints and render the legal actions for the restored state.
Use the game's normal initial seed when restarting.

Seeded QA launches (`?seed=`) and fast launches (`?fast=`) skip the slot. Structured training
resets leave the player slot alone. Quiet probes through `withoutNotifications` leave it alone
too. Last-five history stays separate from the in-progress slot. The ready screen explains
unavailable storage and unreadable saves. Separate version keys stay available for recovery.
The local slot checks the last observed value before writing. Games that require simultaneous
writers or transactional recovery should use a store that can enforce those guarantees.

### Browser witness

Use a real browser profile. Record seed, checkpoint, save version, action suffix, before/after state,
and terminal verifier result. Save just before a consequential choice and replay the next five actions
or to the next result, whichever comes first. After a page reload, use the visible Continue control
and compare those outcomes against uninterrupted play. Check the first intended action after restore.
Repeat with an older supported fixture and a choice that references renamed content. Test corruption,
future version, an interrupted write and a second tab if tabs can share the slot. Observe what the
player sees when a load or write fails.

```sh
ga validate "$game" --only restart,env
ga serve "$game"
```

Set `game` to the package directory. The restart and environment checks cover reset and runtime
snapshot continuation. Use the served build for the storage checks, on the same origin after reload.
Keep sample save fixtures, action suffixes and the browser continuation verdict with QA. If Continue
or recovery changes the opening or result, include those screens in visual review.
