# Sculpt an original game with Three.js core

### Change a collectible in place

In a timing or route game, call this once in `setup` inside game/sketch.mjs. Design your own silhouette in local coordinates. The first size is full width. The board centers it, keeps it facing the camera and carries the actual mesh through a catch. The callback receives the slot number as its second argument, starting at zero.

```js
board.model((g,i)=>{
  const shell=finish(i%2?0x578378:0x427590,.42,.2);
  oval(g,shell,[0,0,0],[1,.68,.68]);
  panel(g,finish(0xffdb70,.35,.5),[0,0,.29],[.48,.14,.14]);
});
```

Keep controls, hit areas, level logic and the camera unchanged. Review the new contact and retry with `ga check-play --chapters` and a desktop capture. For switches and queues use the fixture and cargo controls instead.

### Model a character from its silhouette

Choose what supports the weight before sculpting. Use `shape.support` ground, air or water. A floating silhouette can use `legs:"none",arms:"none"`. A walking bird can keep `legs:"talon"` with ground support and still spread its wings. On a wing or fin try `membrane:true` inside shape for a broad curved surface. Inspect the root connection at the first action and the clearance to nearby targets. Set membrane false for the original feather or fin construction.

For a mountain pass, valley or deep reef, choose `relief:"gorge"` with ridge, dunes or lagoon. Use `open` for a long horizon. `token:"mote"` gives a moving luminous pickup. `reward` names the unit in a route or timing objective. A switch board previews affected neighbors from the real links.

Run `ga build-game` with your JSON and `--chapters --brief` to check recovery and all chapters in one pass. Look at `review.path` for the actual opening, loss, retry, contact, second chapter and ending. If an important detail is missing, use `ga refine-game` with changed fields and `--brief`. The shorter `--play --brief` preview checks entry into chapter two only. In switch games use `token:"flame"` for a persistent lamp with a dark lens when off and rays when lit. Use the full traces for a specific discrepancy. With `loft`, set `glow` from 0 to 1 for luminous rims. At night choose plain for no automatic glow. Basket and crate deliveries already animate.

A returned `playedCopy.entry` is a separate local copy of the game files loaded in both browser checks. It preserves a working iteration if a later edit breaks. Its scope is the checks in that result. Test the current entry again after any change. Guest and strategy checks stay separate.

**Choose the silhouette first.** Compare the negative space between limbs with the outline of a single continuous body. For a flexible form with a fine tail, add `"loft":{"width":2.8,"height":1.1,"length":3.6,"peak":0.55,"tail":0.6,"bend":-0.7,"pattern":"bands"}` to the plan. Reduce width and move peak towards the nose to create a slender glider. Raise width, lower height and move peak towards the tail for a wide sail. Width 1.25–4, height 0.55–2.5 and length 2–5 are full spans. Peak is measured from tail to nose (0.35–0.69), tail 0.18–0.82 sets the thin fraction before peak, bend −1–1 curves the centre line. Choose spots, bands, edge, dorsal or plain. This surface carries its own eyes, mouth and tail. Separate skeletal parts are inactive. Keep shape.eyes and shape.support for eye size and grounding. For asymmetric hand-authored forms see validateLoft and loftGeometry in [loft.mjs](loft.mjs).

For jointed bodies, runner and upright support shape.tail (brush, ringed, tuft, short, fork, fan). Check that the tail clears the face during the first action from both sides. In queue mode select cargo (auto, basket, crate, machine) and token independently. Check the job at rest, after arrival and once emptied.

Use the body for its joints, then describe the silhouette in the game plan. A short, heavy diver can have `shape: {profile:'pear', stance:'low', head:1.15, limbs:.84, face:'bevel', expression:'fierce'}`. Turn it into a narrow scouting animal by changing the torso to taper, extending the limbs and lowering the head size. Choose support independently of the action. On runner, upright or glider, set shape.legs to pair, quad or talon. Count the contacts from a side view. Check the ankle, toe and surface meet, especially with long limbs. Choose the eye construction independently with shape.gaze. Try almond for a narrow watchful look, dot for a quiet face, display for a luminous instrument, round for a wide stare. Leave it out for the natural default. Give the two jobs different tools. Each part below is created procedurally, follows a joint and participates in framing.

```js
parts: [
  {at:'temple',kind:'rod',pair:true,radius:.07,length:.65,spread:.38,bands:2},
  {at:'back',kind:'fin',radius:.3,path:[[0,.42,-.48],[0,1,-.68]]}
]
```

Each path starts inside its socket. Supply 2–5 successive xyz points optionally preceded by the origin, each coordinate within ±1.5. Use 1 for about half a head width. Keep the eye line clear. At most six designs, each supporting side (left, right or both), color and 0–4 bands. Tap one side, watch the silhouette turn, then check the opposite side and phone framing. Edit [sculpt.mjs](sculpt.mjs) for a new section function or use the startGame setup hook for a bespoke articulated prop.

Choose climate (frost, dry, temperate) for ridge, finish (paint, satin, enamel), light, detail (sparse, layered, lush) and interface independently. The automatic interface uses path flags, work tickets, timing marks or switch indicators according to the decision. Each remains projected from the 3D targets. Timing picks up moving rewards by default. Set contact to static for a fixed signal. Use accessory:false to remove the standard scarf. Short goal text (up to 24 characters) accompanies the first rule.


## Refine the shot in play

Start with `craft:"auto"` and `framing:"auto"`. Check the first action at game size. If the face disappears behind the target, inspect the pose and choose `framing:"portrait"` for a close subject or `"tableau"` to favor the board. Keep a clear gap around the active object. For character surfaces compare carved lines (`craft:"carved"`) and contrasting inserts (`"inlaid"`). Use `"plain"` if tiny detail fights the silhouette. Check how the detail follows the torso during motion. `accessory:true` adds equipment separately.

Pass a small edit to `use_part({"id":"three","refine":{"craft":"carved","framing":"portrait"}})` or `./node_modules/.bin/ga refine-game '{"craft":"carved","framing":"portrait"}'`. This rewrites only the unchanged-format generated design block, merges individual shape fields, replaces the parts list if supplied and leaves custom code below it intact. The tool replays desktop failure and recovery and tries three chapters in a phone viewport. Inspect the evidence. No check here measures artistic quality.

Alternatively edit the JSON in `const plan` and use `play_game({"chapters":true,"device":"phone"})` to play through all three chapters with ordinary keys. Inspect `chapters.wins` and the middle and final shots. Custom rules, slow cursors or long schedules may need manual steps. This checks one path. For touch placement, alternative solutions or retry use separate steps.

## Change a complete game

On an empty project call `use_part` with `{"id":"three","game":{"title":"回声","subject":"小鹿","mode":"timing","layout":"arc","scenery":"canopy","token":"leaf","light":"dawn"}}`. Play first. Tap or use the displayed numbers, arrows then Enter, or Space for timing. M toggles sound. A tap after a loss retries the same level. A win unlocks the next one.

1. **Choose the player's decision.** In `game/sketch.mjs`, route jumps one or two positions and later requires a detour. Timing asks when to commit and which reward to pursue. Switch changes which neighbors flip. Queue asks which order to process jobs on one shared station before deadlines. Each label shows work time / time left. Space waits one unit. Stack jobs with different durations and release times in rules.mjs. `mirror:true` reverses the board. `pace` sets timing speed. `seed` changes scenery. Use `goal` only as a short story caption. To change real objectives edit [rules.mjs](rules.mjs), including the instruction and win test together. Keep one state. Replay the old solution and an alternative in level two. Verify both a loss and a successful retry.
2. **Choose a distinctive silhouette.** Inspect the returned body and feature. To change subject after creation, set both back to auto in your request or explicitly update both in the sketch. Try runner + horns for antlers, crawler + shell for a beetle, glider + beak for a bird, swimmer + fins for a fish, upright + ears for a rabbit, machine + visor for a robot. With no character, use none and build the moving device in [pieces.mjs](pieces.mjs). Look at the face and feet in front and side views. Add a meaningful joint in [cast.mjs](cast.mjs) when the silhouette lacks a defining feature.
3. **Match the material and action.** Pick `coat`, `trim`, `accent` as #rrggbb. For example, warm amber against a blue harbor. Choose one environment in [habitat.mjs](habitat.mjs) and an object worth picking up. Watch how [gameplay.mjs](gameplay.mjs) projects targets and uses the actual rule event for motion. Check that a phone tap hits the visible object and its label. Keep these files local. Use the sketch below for play outside these four families.

### Direct the camera from the decision

| What must stay visible | mode | layout and count |
|---|---|---|
| Next foothold and destination | route | trail meanders, rise climbs, 5–7 |
| One moving beat | timing | arc sweeps 5, duet brings two sides and a center close, 3 |
| Which neighbors change | switch | orbit encircles a hub, bench separates rows, arc fans outward, 3–7 |
| Compare work and deadlines | queue | bench shows simultaneous jobs, arc puts them in a single sweep, 5 |

Choose the world separately with `scenery` (canopy, ridge, clouds, coast, lagoon, interior, dunes, cosmos). Frame the subject with a contrasting background. Use `side` left/right for the staging direction, `spread` 0.9–1.2 for spacing. For a route, sketch the bends yourself with `"contour":[0,-0.6,0.9,0.4,0]`, one offset from −1 to 1 per landing. Compare a portrait tap against its landscape position. A path changes direction with the screen.

For an original arrangement, change the curve in [composition.mjs](composition.mjs). Keep one world point per choice in rule order. The lens fits the travel envelope. The ground supports, actor destination, labels, hit tests and effects all use the same points. Check the highest jump and the closest pair of targets. Leave room for a face, the player's hand and the retry message. Change layers and landmarks in [habitat.mjs](habitat.mjs) if the world needs a different identity. Inspect a frame before adding small decoration.

### Write your own staging in five lines

Pass this function as `arrangeScene` to `startGame` for a climbing path that alternates between near and far ledges. In portrait the same targets zigzag across the available width. The callback runs once per layout, including rotation, and receives fresh coordinates. Return any subset of slots, hero, yaw and elevation. Keep slot order, height above the ground and enough space for a finger. Only route allows changing the height of each landing.

```js
function arrangeScene({slots,portrait}){
  return {
    slots: slots.map(([x,y,z],i)=>portrait?[i%2?1:-1,y,z]:[x,y,i%2?.72:-.72]),
    elevation: portrait?.85:.47
  };
}
```

The engine checks projected separation. Test both views with the character at the start and far end. When the path changes, read `state.route.legal` for allowed immediate landings and `minSteps` and `canFinish` on that same object for reachability. The rule transitions compute these values. A second set of lock or pickup conditions in the HUD can disagree with actual play.

### Give the player a different decision

For a shared workstation use `mode:"queue"`. Optionally pass `orders` with three lists of two to five requests, each `[work,deadline,optionalOpeningTime]`. For example `[[[2,3],[1,4]],[[2,4],[1,1]],[[2,5],[1,3,2],[2,3]]]`. Each action consumes the selected work time. Waiting costs one unit. The installer rejects an impossible schedule before creating any files. Check that the first choice really changes between levels.

Use `description` for additional shape cues such as 卷角、分叉角、羊毛、短毛、短尾、蓬松尾、叉尾. These are procedural shape controls. Arbitrary text is not a mesh generator.

### Transfer one visual idea

Give the selected item a name with `reward`, such as `花粉` for a pollinator. To make the next target anticipate a tap, pass optional functions to `startGame` in the generated sketch. Keep time in seconds and transforms relative to their parent. Build once, then update only what moves.

```js
let halo;
function setup({board}) {
  halo = new T.Mesh(new T.TorusGeometry(.42,.023,8,36),new T.MeshBasicMaterial({color:0xffe9a5}));
  halo.rotation.x = Math.PI/2;
  board.roots[0].add(halo);
}
function animate({board,state},t) {
  const i = state.selection ?? Math.round(state.cursor ?? 0);
  if (halo.parent !== board.roots[i]) board.roots[i].add(halo);
  halo.position.y = .28 + .03*Math.sin(t*4);
  halo.visible = state.outcome === 'playing';
}
// Add setup,animate to the existing startGame({T,kit,art,plan,state,canvas,setup,animate}) call.
```

For a different five-target decision, pass your own `makeRules(plan)` in the same call. Return `{state,press(index),tick(dt)}` as in [rules.mjs](rules.mjs). Keep the five slots, event, goal, hint and outcome fields in sync. Use a custom sketch for arbitrary geometry or free movement.

## A scene in one sketch

Use [first-contact.mjs](first-contact.mjs) for an articulated point of contact, [first-branch.mjs](first-branch.mjs) for a curved profile attached to a moving head, or [first-choice.mjs](first-choice.mjs) for two moving goals. Run the sketch before customizing. [Seven short exercises](lessons.md) show how to read a failure and change one thing.

- Create one `const stage=art.compose({seed:17,style:{light:'dawn',surface:'wood'},space:{setting:'workshop'},focus:['bell']})`. For short titles and controls try `title:'Night shift',controls:'← Move →',lettering:'print'` at the top level. The title and controls hide on short screens, so call say for the immediate goal. Use dawn, noon, dusk or night with a workshop, wild clearing or harbor. This handles the ground and light. Omit art.land. Customize ground, haze, foliage, tips, bloom and accent as hex colors in style. Use art.land alone for the canopy or water studies.
- Use `const bell=stage.form('bell',{profile:'round',size:[1,1,1],color:0xffbd4a})`. More profiles are wide, tall, shell (open arch), faceted. Full sizes, center at optional at, otherwise grounded. To stack, pass `support:bell.top` without at. Use `support:null` for intentional suspension. For characters call `stage.actor('host',opts)` with the actor options below. Register custom Object3D nodes with `stage.track('name',mesh)`. Builders already track their objects. Every ID is unique. Keep the supplied orthographic camera and fog. If you replace the HUD, assign `say=text=>{myLabel.textContent=text}`. A missing focus is reported in the automatic preview. Bind the object before explicit fit or repair. For a custom environment the camera sits 15 units from the origin, so distant haze must start beyond the playable space.
- `stage.chain('arm',{root:bell.top,end:'pinch',length:3})` uses two rigid links. Use pinch, hammer or pad. Keep roots uniformly scaled. Call `arm.act({target:stage.point('goal'),weight:'light',contact(tip,event){}})` on input. World Vector3 targets are snapshots. In contact compare the real tip with the current target. Inspect stage.issues if the point is unreachable. Keep rules in sketch. Use stage.fit() after placement. stage.inspect('miss') runs after rendering. In live play the host only probes on inspect_scene.
- For animals start with [first-gait.mjs](first-gait.mjs). Use `const pet=stage.creature('pet',{build:'glider',size:1,coat:0x518b95,proportions:{span:1.25}})`. Pick runner (four legs), glider (membranes) or crawler (segmented body). Length, width, leg, head and span use lowercase keys and ratios 0.6–1.6. Attach your own shapes to pet.head or pet.root (+Z front, feet at local y=0). Both actor and creature return handles with a .root group. Call pet.act(-1) or pet.act(1) to gesture. The stage ticks the pose. Move pet.root for actual travel and use your rule to resolve contact.
- For a user-owned decoration, call `stage.decorate('tuft',node)` then `stage.move('tuft',[x,y,z])` in world coordinates. `stage.revert()` reverses the last position edit unless subsequently changed. Set `{locked:true}` in the third argument of decorate to protect a placement. Keep gameplay objects separate. To test hiding an expendable decoration on a copy, register it with `{allowHide:true}` and run `const edit=stage.repair('play')` after fitting. Every descendant needs explicit decoration permission too. If edit.ok, inspect the frame and replay the same actions. Use edit.undo() to restore an unchanged subtree. The probe alone cannot verify your rules or fix HTML controls.

In press, use `if(key==='Pointer' && art.pick(x,y,[lid,button])===button)` to test a visible press. Supply Three.js groups or meshes including blockers. The helper handles the orthographic camera, Y sign and nested meshes. It checks geometry, not texture cutouts or DOM. Test on phone and desktop.

## Character in motion

Start a toy character game with the [first choice](first-choice.mjs) in `sketch`. Keep the working entry. Inspect one move before reading the implementation. Edit a single function at a time.

- `art.land({sky,ground,leaf,bloom,seed,growth,water})` generates a layered outdoor set. Colors are hex numbers. Choose canopy, spire, fan or none for growth. Water changes reflections and ripples. Floor is −1.64. For interiors build your own architecture and omit land.
- `const h=art.actor({coat,trim,accent,face,head,ears,eye,raise,spread,crest,wings,at,size,turn})` derives a toy biped from proportions. Start with size 1 and feet at [0,-1.64,0]. Use full head dimensions near [2.12,1.72,1.66]. Face takes snout, beak, smile or visor. Ears take [width,height,angle] or false. Use a small integer crest count. Change several features and sculpt a distinctive part on h.head or h.body. For a different anatomy build it directly with joint, link and art.bud. Keep h.root free to move. The sketch reserves space for the initial actor positions, then holds that framing as they move. For your own camera use kit.view(yaw, elevation, minimumWidth).
- Attach props in h.left and h.right local coordinates. Try `link(h.left,finish(0x793812),[0,0,0],[0,.7,0],.06)`. Each is an upright grip that follows a moving arm. For custom motion set h.lift[0] or h.lift[1] in radians. h.act(-1) swings left, h.act(1) swings right. h.look ranges from −1 to 1. State outcomes won and lost animate the expression. Use art.burst(mesh) at the actual impact. Check both eyes via h.eyes.
- `art.bud(parent,material,center,fullSize,angles,taper,bend)` shapes a volume by narrowing one end and curving it forward. `art.lathe(parent,material,center,[[0,0],[.4,0],[.5,.6],[.44,.6],[.33,.09],[0,.09]])` turns a hollow profile from base to rim and back. Give handheld items a visible grip and rim.
- In a custom loop import direct from ./direction.mjs after using sketch, call `const art=direct(T,kit)` where kit is the return from studio. Call art.tick(t,dt,state.outcome) before kit.view(). Read [the builders](direction.mjs) individually when changing how proportions are computed. These are source exercises, not finished game designs.

## Land one original action

In a blank project add `sketch` to the first `use_part` call below. Pass a short JS string with your own action and shape. The tool writes an editable [module](sketch.mjs) and [entry](sketch.html). Try the move with `play_game`, then edit game/sketch.mjs in place. The browser supplies T, scene, lighting, the helpers below, say(text) and state. Visible span is 6. Pointer and arrows call press(x,y,key) with x and y in [−1,1], positive right/down. A tap passes "Pointer". Other keys pass their code. Optional frame(t,dt) receives seconds before each render. The [balance exercise](balance.mjs) is a complete sketch. Replace the beam and the choice with your own.

For an existing project or a different loop, omit sketch. Call `use_part` with `{"id":"three","sculpt":true}`. This installs the core and [details.mjs](details.mjs) without a model or texture. Adapt [study.html](first-frame.html) in the response to game/index.html and test one move. Make the first patch small and confirm it landed before reading the longer example.

- Give `solid` full local width, height, depth before rotation. Even a capsule or a box with existing dimensions is fitted once. Put angles on the mesh. A wheel with a Y axle needs a quarter turn about X for a Z axle.
- Shape a casing with rounded edges. Put a contrasting seal at a joint and a brighter rim on the lit edge. Use `link` between two local socket centres. A group rotation carries both sockets only when they share a parent.
- Use `view()`, then `sight(eye)` and `sight(target)` after a render. Inspect the same pose at `view(.95,.32)`. A centre ray can catch a post hiding an eye but misses partial occlusion and transparent layers. Inspect both images. Restore `view()` before retesting input. Remove inspection controls on delivery.

## Change the subject

Read the [choice sketch](first-choice.mjs) for a moving target or the [contact sketch](first-contact.mjs) for a jointed tool. On a blank project pass the sketch source as `sketch` with `id:"three", sculpt:true`. Keep the generated loop and adapt the action.

- For a visible joint, trace the tool from its root to the moving tip. A pair of shears needs two blades sharing a pin. Move the parent and check the tip in world space.
- For readable choices, trace the target from its visible position to the decision and the landing pose. Change when the player can commit in the next round. Give a distinct failure reason if several rules can end play.
- For framing, run `inspect_scene` on `game/index.html?sculpt=left`, then `?sculpt=right` and `?sculpt=above`. Compare feet, silhouette, supports and sight lines. Return to game/index.html for play. Replay a miss, restart, then try a different move.

## What to carry to the next game

- **Mass and pose.** Use full sizes with `panel` and `oval`, and local points with `seam`. Reserve `batch` for static scenery because it removes individual mesh identities. Sketch your own subject as a dominant mass, an asymmetrical action part and a legible face or mark. A folding crab needs a wide shell with paired claws hinged at the shoulders. A long-necked bird needs a small beak far from its planted feet. Check the silhouette from the player’s camera before adding trim.
- **Light and material.** The warm key casts a common shadow. A cooler hemisphere holds detail underneath. The rear light separates the top edge. Keep metal roughness distinct from paint. A thin dark seam beside a bright rim describes two pieces better than another label. Refit the sun shadow camera to the action after changing scale.
- **Hierarchy.** Put the joint at its real pivot, then offset the moving mesh in its local coordinates. Animate the joint. For a claw, project the fingertip with `tip.getWorldPosition(point)` and use the same position for contact. The player must be able to predict the result by looking.
- **Composition and timing.** Frame the next opportunity and the current pose together. Subdue the distant scenery with fog. Trigger anticipation, impact and recovery from actual rules. Compare an idle frame, the instant of contact and a miss with all text hidden. If the result is ambiguous, change the pose before adding particles.

Keep the clock and controls of the requested game. Replace the sample actor, environment and win condition. Inspect a second camera angle to find detached parts, then restore the gameplay camera and verify input, frame cost and retry on the target viewport.

## Design mode

Pick contact points first. A short-legged quadruped still needs `runner`. A many-legged arthropod uses `crawler`. A two-legged performer uses `upright`. These three can wear a swept back covering (`mantle` equal to `quills`, `curl` or `scales`). A `glider` can combine `wing` (membrane, petal, feather) with `ear` (point, long, round), independent of its beak or other main feature. Runners and upright bodies also accept ear shapes. A `machine` vehicle takes `drive` (wheels, tracks or hover) in place of a face, crest or skeletal parts. Leave drive out for a robot. In design mode each choice is a top-level string. In a free game plan these four controls go inside `shape`. Compare a side view to the silhouette in play before adding ornaments.

For a text-only designer, use `ga design-game --prompt --lines`. Give the player request and that short contract to the model. Pass its complete text to `ga design-game --lines` on stdin. Each line is one unquoted `key=value` pair. The compiler rejects repeated fields, malformed lines and unsupported mechanics before creating files. Use the same format on both calls.

Keep the model outside the writable workspace. Give a text-only model the output of `ga design-game --prompt` and the player's request. Collect one JSON object, pass it as standard input directly to the installed CLI, and check the exit status. Never evaluate the string or splice it into a command. The CLI builds in a fresh project, runs desktop recovery and three keyboard chapters in a phone viewport, and returns the actual contact sheet, verified flag, resolved design and notes. An unsupported mechanic must be surfaced to the author.

```sh
ga design-game --check < decisions.json
ga design-game < decisions.json
```

The check validates the design without creating files. Use the same decisions for an offline build. Try changing one axis at a time. Changing dressing changes the physical set, while renderStyle changes reflection shape, roughness and light balance. The title and goal never change the real win condition. Name the visible subject separately from its support and face. Use a crest for a secondary silhouette. A broad swimmer can instead use one continuous disc with no separate skeleton. See the emitted prompt for the available values.

These commands only accept data. If your model also has independent access to a shell, give it a separate read-only session with shell and editing disabled for this workflow. Use free authoring when the rules need code.
