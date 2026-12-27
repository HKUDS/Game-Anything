# Which behavior belongs in this game?

The examples below use public interfaces available in the local GameHub library. They describe small experiments with editable modules. Keep the interaction, fictional meaning, timing and art direction in the game. A shorter implementation can be the better choice when the interaction is unusual.

## Short cues

An instrument needs continuous control over pitch and pressure. A discrete cue player fits a different problem, such as distinguishing a catch from an empty grab while looking elsewhere. In the local sound library a cue player can share a mixer with an existing instrument.

```js
// context is the game's unlocked AudioContext. effects is a connected GainNode.
const cues = createCuePlayer({context, output: effects, gain: 0.6});
function signalCatch(landed) {
  cues.play(landed ? 'good' : 'remove', {volume: 0.7});
}
// Call cues.dispose() when the scene is released.
```

Listen once without looking. Try five quick misses followed by a catch. If voices pile up, emit on an edge in the game state instead of each overlap frame. A correct answer that can only be heard needs a visible equivalent. If the sound competes with the beat the player is following, try removing it.

## Framing

A scripted camera move can disclose the direction of the next threat. Give the landing point enough screen time to plan the next input. An interpolator such as the local shot sampler takes a caller-owned camera and two poses.

```js
const shot = {
  from: [4, 2, 5], to: [1, 3, 6],
  lookFrom: [0, 0, 0], lookTo: [1, 1, -2],
  fovFrom: 42, fovTo: 52
};
sampleShot({camera, THREE, shot, progress: elapsedSeconds / 0.65, sway: 0});
```

Try committing at the beginning and end of the move. If the destination slides under a stationary pointer, hold the camera during aiming. A pose sampler cannot keep walls out of the view. A follow camera needs collision and look-ahead tested separately.

## Scarce capacity

A station is occupied for three beats. A new item expires after two. Pausing the first item is a decision only if the player can predict what they will give up. The local queue simulator retains work and exposes available actions.

```js
const jobs = [
  {id: 'a', work: 4, progress: 1, patience: 8, state: 'running', station: 0},
  {id: 'b', work: 2, patience: 2, urgent: true}
];
const line = createScheduler({jobs, stations: 1});
function choose(id) {
  if (!line.actions().some(action => action.id === id)) return;
  line.step(id);
  return line.snapshot();
}
```

Compare choosing `preempt` with choosing `tick` twice. Replay the same arrivals with a different first choice. Show remaining work and the impending loss before commitment. If time must pass during a long gesture, a turn simulator needs an explicit clock conversion. For a single customer without competing tasks, a timer may suffice.

## Local effects

Measure the volume an effect actually covers. A short patch of falling particles with a fixed floor works beside a shelter. A long tracking shot can leave that patch almost immediately. Move the emitter relative to the ground under the camera, or choose an effect designed for the whole route. Test with the camera at both limits and tilt the view upward. Moving the patch vertically with the camera can leave ground splashes floating in midair.

## Evidence

A demo can answer whether a look fits. In the game, compare an idle frame to an input on the same build. Observe both the called export and the result, such as a changed queue, a shifted view or a distinct sound. A render callback can run continuously while the player presses a key. Timing alone cannot establish what the key changed.
