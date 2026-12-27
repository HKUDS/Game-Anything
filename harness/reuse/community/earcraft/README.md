# Editable audio and result feedback

These modules come from **Goldfish in the Machine / 机器里的金鱼**, a community GameHub game. The original files, AGX metadata, fixed upstream commit and MIT license are included. The AGX author is Matzo02 and the original MIT copyright names ishwaq. Keep the adjacent LICENSE when copying these modules.

The source archive is AGX asset `ab3792c10a3a69a0`, version `0.2.0`. Its SHA-256 is `ab3792c10a3a69a0afb4d827961618c28724e86cf575be3b2e4939904922ccca`. [provenance.json](provenance.json) records archive and original file hashes. It points to [the source commit](https://github.com/Matzo02/goldfish-in-the-machine/tree/7e33c7e04f784694ea1f016815ae23dd05a72f6d). The original license was also fetched at that commit and matched the archive byte for byte. The archive used here was an existing local AGX cache, rehashed against the catalog.

## Try the example

Serve this folder with a local static HTTP server and open [demo.html](demo.html). The example needs no dependencies or media downloads. Press one of the four cue buttons, then adjust pitch, volume or mute. A waveform and a result stamp show the response. Audio starts after the first gesture.

## Audio

```js
import {createCuePlayer} from './cue-player.mjs';
const context = new AudioContext();
const sound = createCuePlayer({context, gain: 0.7});
// In an existing user input handler.
await context.resume();
sound.play('good', {impact: resultElement});
// Later, when this presentation is removed.
sound.dispose();
```

The caller owns the AudioContext and chooses which game outcome causes each cue. `dispose()` stops and disconnects this instance’s voices and gains. It leaves the caller’s context open. Several instances can share one context. An optional `output` AudioNode supports an existing mixer or analyser. Nothing plays on import or construction.

`CUES` exports 22 editable presets including `add`, `remove`, `send`, `good`, `bad`, `ask`, `tool`, `retry`, `coin`, `combo`, `win` and `lose`. Every voice is `[frequencyHz, durationSeconds, oscillatorType, amplitude, frequencySlideHz, delaySeconds]`. The local addition `tide` generates a two-bar phrase with 12 voices. Edit `phrase(root,beat)` to change its key or pulse. The other names carry the source’s labels. Pass a different `cues` map to use other sounds.

| Control | Effect |
| --- | --- |
| `play(name, {pitch:1})` | Multiplies voice frequencies and slide endpoints |
| `play(name, {timeScale:1})` | Scales duration, voice delay and envelope timing |
| `play(name, {volume:1})` | Scales this cue’s voice amplitudes |
| `play(name, {at:context.currentTime})` | Schedules no earlier than the current audio time |
| `setGain(0.7)` | Changes the instance master level |
| `setMuted(true)` | Silences this instance while presentation can continue |
| `onCue(receipt)` | Receives name, occurrence, scheduled times and the cue bus |

Calling `play` with an `impact` element stamps a new occurrence and schedules on the next animation frame. A later cue for the same element before that frame supersedes the pending one. The returned receipt then has `cancelled:true`. Calls without an impact schedule immediately. Audio availability and resume errors remain visible to the host. No storage, global listeners or game rules are installed by the module.

## Visual feedback

Include [feedback.css](feedback.css) or supply equivalent classes.

```js
import {createFeedback} from './feedback.mjs';
const feedback = createFeedback({element: resultElement, stage: sceneElement});
feedback.show('Your result text', 'good');
feedback.show('Another result', 'bad', {shake:true});
// Pair a visible result with a sound when the caller wants both.
sound.play('bad', {impact: resultElement});
```

`show(text,kind,{shake})` updates text safely, restarts the source stamp animation and optionally applies the short source shake. The available kinds are `good`, `bad`, `warn` and `plum`. The meaning and timing are caller-selected. `clear()` hides the stamp and clears motion classes. `dispose()` also prevents later use. The module follows reduced-motion settings. A `reducedMotion` boolean or function can supply an application preference. CSS variables `--earcraft-good`, `--earcraft-bad`, `--earcraft-warn`, `--earcraft-neutral`, `--earcraft-ink` and `--earcraft-font` let the caller restyle it.

The original code used `burst`, `kick` and `shake` for result acknowledgement and linked sound to the visible occurrence. The adaptation takes the DOM elements as arguments and removes the original game’s selectors and rules. Reduced motion and mute leave result text visible.

## Verification scope

Real Chromium playback produced distinct waveforms for `good`, `bad` and `ask`, with live RMS above zero. OfflineAudioContext rendered four distinct non-silent PCM outputs, including altered pitch and duration. Mute rendered exact zero. Tests also checked visible stamps, reduced motion, pending-cue supersession, caller context ownership and original file hashes. Audio samples, screenshots and the repeatable verification script are kept in the development evidence folder, outside the shipped component. This establishes functioning cues and presentation. The caller still needs to evaluate the mix and usefulness during actual gameplay.
