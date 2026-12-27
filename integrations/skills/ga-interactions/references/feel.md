# Input and game feel

Game feel depends on how an intention becomes an action and how clearly the result answers it. Tune around the requested devices and experience. A heavy crane, a nimble character and a patient puzzle need different response curves.

## Tune a short repeated activity

Try a few seconds of the core action before expanding its rules. Observe the delay from intention to response, movement and stopping, contact, recovery and the next input. Camera movement can change the perceived speed, weight and precision of the same action. For a turn or a menu choice, inspect acknowledgement, state change and the opportunity to choose again.

Ask what makes repeating or varying this action appealing. A small response, a controllable arc, an interesting contact or an expressive variation may already reward the player. Match feedback to the activity's rhythm. Give a quiet or careful action enough space for its result to register. Check whether repeated sounds, effects or forced waits become tiring after several attempts.

## Separate commitment and consequence

In a bell workshop the mallet lifts when pressed, rings only on contact and rebounds before it can strike again. A loud chime on the press makes a miss sound successful. Watch the mallet just before contact, at contact and just after it. If the animation plays faster, sound and scoring should still follow the intersection. Compare a glancing blow, a square hit and an empty swing.

Try a second strike during recovery, then release and wait. A short buffer may help a rhythm game but surprise someone delicately tuning a bell. Check that an old press cannot fire after changing tools. Pause mid-swing, resume and listen for a duplicate. Compare muted play and reduced motion. Preserve the timing cue in each.

## Tune forgiveness against intent

A platformer may accept a jump briefly after leaving an edge or remember a press made shortly before landing. Start with a small interval, observe early and late attempts, then adjust for the audience. Treat these as options. A precision game may deliberately demand exact timing.

Separate the accepted input window from the reachable trajectory. The [jump calculation and replay example](../../ga-physics-tuning/references/tuning.md#a-jump-that-always-falls-short) distinguishes an early press from insufficient range.

Capture a miss just before, inside and just after the intended window. Check whether the input reached the game, whether the action was accepted and where the result diverged. Predict which attempt a change should rescue and which should still fail. If every attempt succeeds after widening a window, check whether the timing decision still serves the game. A failed attempt also needs a readable cause so the next attempt can change.

For dragging, retain the pointer's offset inside the object so pickup does not jump. Make the destination readable before release. Consider a generous hit area around a small visible handle. Cancel or return an invalid drop visibly. Touch and mouse may share the same move operation while using different input handlers. Test release outside the target, an interrupted gesture and an immediate second gesture.

## Make feedback explain the event

A successful hit can combine target movement, a contact sound and a brief accent. Keep the point of contact visible. A failed placement can show the occupied space or incompatible connection. Color, words and sound can reinforce each other, helping players who miss one cue.

Use shake, flashes and particles sparingly enough to preserve the next cue. Provide a mute control and honor reduced motion where available. Unlock browser audio from the player's gesture and check the mix during actual interaction. Loudness and rapid repetition can make otherwise clear feedback tiring.

The shipped glider keeps the warning tied to current conditions. In `games/glider/game/rules.js`, `stallSpeed(bank)` raises the required speed as the bank steepens. In `games/glider/game/main.js`, `drawTape` moves the warning band with that value, while `flightMessage` uses current instrument readings for lift and sink guidance. A past lift message could otherwise outlive the patch of rising air.

Test the proposed benefit by changing bank at the same airspeed and watching the band before a stall. Ask a fresh player what changed and what they will try. If the band moves correctly but the player repeats the same mistake without understanding it, inspect cue placement or interpretation. If the band disagrees with the actual stall, inspect the state connection. Faster reactions and larger effects alone do not resolve either problem.

## Compare one change in play

Hold the starting situation constant. Try the action before and after changing input timing, movement or feedback. Observe whether the player can anticipate, commit, see the result and act again. Separate intended weight from input delay. Smooth animation alone does not establish a usable control.
