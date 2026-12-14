# Pack audio

The template owns when an event happens and which public consequence it represents. The pack
supplies the cue and mix. Content may name a material, such as a card seating in a slot. The
same template events work with a different palette, including a pack that supplies only the
required roles.

## Stage the selected pack

Call the Node materializer helper with the selected pack manifest, the package's existing
file map, and the material IDs its template can emit.

```js
import { stagePackAudio } from '../style-packs/_shared/audio/stage.mjs';

const filesWithAudio = stagePackAudio(pack, files, {
  materials: ['card-seat', 'card-miss', 'card-score'],
});
```

Use the returned file map in the existing package writer. It includes
`game/audio/{cues,mixer}.mjs`, the runtime's licence, and the media reachable from the default
roles and selected material bindings. Each recording and its licence have their own asset
ledger row. The source, download, author, licence, local licence path, bytes and verified
SHA-256 travel with the recording. Staging reads the local pins and requires no network.
Procedural cues and the bed are original Web Audio recipes in the generated module.

In `pack.json`, `audio.semantic.version` is 1. The `palette` selects the timbre, tuning
and timing. `roles` provides a binding for each role below. A binding names a `recipe`
and may also name a pinned `clip` from the pack's audio asset rows. A `materials` entry
declares its `role` and its recipe, clip, or both. A clip uses the declared recipe until
its bytes decode, or whenever loading/decoding fails. An absent material or a material bound
to another role uses the requested role's default. The sample gallery uses `audio.cue` for
its existing demos.

## Emit at the input and reveal

| Role | When to emit | Pilot material examples |
| --- | --- | --- |
| `ack` | Accepted input, once at dispatch | |
| `contact` | A visible object lands, seats or hits | `card-seat`, `action-contact`, `builder-placement` |
| `mistake` | A visible refusal, failed attempt or scored miss | `card-miss` |
| `pressure` | A public warning crosses its threshold | `action-warning`, `builder-flood` |
| `success` | A visible nonterminal payoff | `card-score`, `action-avoidance`, `builder-arrival` |
| `loss`, `win`, `draw` | The corresponding terminal result becomes visible | |
| `bed` | A live play phase should have quiet ambience | Use `setBed` |

```js
import cues from './audio/cues.mjs';
import { createPackAudio } from './audio/mixer.mjs';

// Omit sampleRate for the device default. The true-peak meter expects 48 kHz.
const audio = createPackAudio(cues, { sampleRate: 48000 });

function onAcceptedInput(occurrence) {
  audio.emit({ role: 'ack', occurrence });
}

function onReveal({ occurrence, status, scored, seated }) {
  const terminal = { won: 'win', lost: 'loss', draw: 'draw' }[status];
  if (terminal) audio.emit({ role: terminal, occurrence });
  else if (seated) audio.emit({ role: 'contact', occurrence, material: 'card-seat' });
  else if (scored === true) audio.emit({ role: 'success', occurrence, material: 'card-score' });
  else if (scored === false) audio.emit({ role: 'mistake', occurrence, material: 'card-miss' });
}
```

Use a nonempty string allocated once per occurrence, such as a run-local sequence assigned
at the accepted input. Carry it through the cue's reveal. The same occurrence can carry an
acknowledgement and a consequence. The mixer plays each occurrence and role pair once per run.
Assign a new occurrence for an independent clock-driven event. Emitting from a repeated render,
snapshot restore or policy simulation would replay old events, so emit from the live input
or presentation transition. Pass an optional public `intensity` from 0 to 1 to vary the cue's
level. Map a normal movement or wait to acknowledgement alone unless the visible outcome
warrants a consequence. Classify the terminal result before any per-action success flag.

Initialize quiet. Call `audio.setEnabled(true)` inside the existing trusted sound-toggle
handler and `audio.setEnabled(false)` for mute. The returned promise reports whether playback
is running. Events seen during mute or pause are discarded. `setVolume(0…1)` sets master gain.
Call `setBed(true)` when a run begins and `setBed(false)` when the scene should rest. Terminal
cues stop the bed automatically. Use `pause()` and `resume()` for the pause control and
when play stops or resumes after a visibility change. Call `reset()` on retry or snapshot
replacement, then request the bed again when play is live. Call `dispose()` when unmounting
the scene to close its context and release playback resources.

Keep the timing, position, public warning and outcome readable with sound off. The template
owns visible effects, captions or other wording, and the results. Use the actual public reveal
and first payoff to audition each pilot, with a matched mute and retry route.
