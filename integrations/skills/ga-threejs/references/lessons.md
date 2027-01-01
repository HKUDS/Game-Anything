# One playable change at a time

Use the installed `use_part` tool with `id:"three",sculpt:true,sketch:js`. The sketch is a short JS string. Run a move with `play_game` immediately. Once game/index.html exists, edit game/sketch.mjs in place. Leave the working input and camera loop intact. Keep the game visible while adding controls.

Start from one file below, change the action and subject for the brief. Each exercise has a deliberately broken variant. Capture the same action before and after one edit. Work on a copy for a destructive exercise. Keep a frame from actual gameplay, a side view and a phone view.

## 1 · Can the player recognize the silhouette?

Run [first-branch.mjs](first-branch.mjs). In a small frame follow the two arcs outward to the leaves. Move one horn from `parent:host.head` to `parent:scene` to see it detach when the head nods. Restore its parent. Its fork is local to the first path point. `grove.sweep` takes local points and one **radius** per point, unlike the full sizes on solid forms. The returned group pivots about the first point. Its `.tip` can carry a moving light, tool or leaf.

For an animal, run [first-gait.mjs](first-gait.mjs). Hold color, light and controls fixed. Swap runner for glider or crawler. Pause just after input and compare which limbs bear the weight. Pick the structure closest to the requested motion. Change proportions and build a distinctive moving contour with sweep. Check that the feature remains visible from the side before adding surface marks.

Transfer the method to curved exhausts. Use different paths, adjust the section with `flatten:.6` and concentrate detail at real joints. Preserve empty space between adjacent outlines. Remove a redundant part before adding fine features.

## 2 · Does the light show where contact occurs?

Run [first-contact.mjs](first-contact.mjs). Change only `style.light` between dawn and dusk. Locate the shadow under the ball and the bright face of the brass bearing. The key gives direction, sky and ground fill protect dark faces, the rear light separates edges. Open [world.mjs](world.mjs) and compare one frame with the rim intensity at zero. Keep the rim only if it separates an important contour. A bright outline on every surface can make the goal disappear.

Use a low grazing light to reveal raised detail. Check again when the tool crosses the target. Never infer contact from a shadow alone.

## 3 · Can players distinguish materials without labels?

On the same base try `surface:'soft'`, then `'painted-metal'`. Compare highlight width on the moving bevel. Keep the focal hue distinct, repeat a quiet secondary color on structurally related parts. Test the scene in grayscale. If the goal disappears, change its value or profile. Avoid putting the only success cue in a red/green color change.

## 4 · Does the world explain the action?

Use one setting in `space.setting`. Choose workshop for a built interior, wild for a clearing, harbor for an open working deck. Use the closest spatial structure only when it fits. Change light, ground, horizon, silhouette rhythm and task props together. For a very different world, author your own backdrop and use the lower-level functions in [details.mjs](details.mjs). Keep the active band open. Try `space:{setting:'harbor',layers:{harbor:.8,wild:.3},density:.7}` for vegetation reclaiming a dock. Use density:0 when building all props yourself. Compare both phone and landscape views.

In the branching example compare an empty floor with a deep clearing. Identify the low foreground groups, the player's clear operating area, and the distant softened forms. Replace the edge clusters with items that explain what happens here. Check lateral motion against the densest group. A deliberate sparse scene can work if scale and purpose remain clear.

## 5 · What must stay visible?

Name focal parts in `focus`, then register the matching object with `stage.track(id,mesh)` or create it with a stage method. Fit once after placement. For a moving object include its path extremes using separate small marker objects if needed. Leave camera tracking off during short gestures.

Place a disposable panel between the goal and camera. Run `inspect_scene` and look at `after.art` plus the image. Inspect `game/index.html?sculpt=left` or `?sculpt=above` for support. Return to the main URL and try `device:"phone"`. A transparent layer can intercept clicks. An overlay with pointer-events disabled can still cover the action visually. Check the actual result with a click. For a deliberate menu test the close action too.

## 6 · Did the impact really land?

In [first-contact.mjs](first-contact.mjs) shorten the reach to 1.4. Verify an attempted strike cannot score from beyond reach. Restore the reach, try heavy timing, compare press, wind-up, contact and return. Call `stage.react` once from the rule event. Avoid screen shake on precision decisions. Set `muted:true` or `reducedMotion:true` in compose options to check visual readability without audio or particles. The author owns reset of game state and custom DOM. Call `stage.reset()` to cancel pending motion and feedback.

For a grab, reparent a caught object only when the rule accepts contact. To preserve its world transform on attachment, use Three's Object3D.attach with uniform parent scales. A failed claw must return empty.

## 7 · What did the player learn?

Run loss, retry, changed input, win and the real next level. The [play evidence course](../../ga-game-design/references/c2a-play.md) shows how to retest both tactics. Keep counters tied to actual gameplay. Teach by changing one visible constraint, such as a stationary target becoming mobile. Ask fresh players to explain the goal and their error without the author's route. Replay confirms what happened. Only the players can say what they understood.
