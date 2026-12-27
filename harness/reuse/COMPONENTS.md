# Components for your game

Choose a component by reading its implementation and API. Use your host's file search, shell and browser to inspect these indexes. Each part is optional. The game owns its rules, visuals and outcomes.

The [community index](community/index.json) lists editable source files, dependencies, demos and licenses. Follow an entry from this directory or use the exported kit’s `catalog.txt`. Serve the kit locally and open the listed demo before copying or adapting code. Keep the license, source attribution and any required dependencies with the files you use.

In the installed creation host, search with `find_parts`. Pass a result’s `tryPreview` to `preview_part` for a sample input in an isolated browser. Follow `resolve` and paste the static `import` into `game/index.html` or its sibling entry module. On `play_game` or `inspect_scene`, the host copies matching bundled code and notices into `game/part-<id>/` if absent. Three.js parts still require `use_part` with `three` or `scene`. See [Frostline](examples/frostline/README.md) for a playable combination and replay checks. [Last Post](examples/salvage/README.md) combines procedural shops, a rigged actor, breakable supports, a tilt-shift shader, risk and reward contracts and synthesized jazz.

[Valley Notes / 山谷手记](examples/valley/README.md) has seven playable rule comparisons and an expandable solution browser for level design. Start with a bridge repair, a peak load puzzle or a character printing lesson.

For original hand-modelled Three.js art, look up [ramen stall](community/ember-ramen/index.mjs), [jewel beetle](community/iris-beetle/index.mjs), [observatory](community/pocket-orbit/index.mjs), [whale airship](community/cloud-liner/index.mjs), [koi pond](community/lotus-koi/index.mjs), [mushroom cottage](community/moss-house/index.mjs), [fox mask](community/fennec-mask/index.mjs), [film camera](community/mint-camera/index.mjs), [terrarium](community/glass-garden/index.mjs) or [shrine waterfall](community/spring-gate/index.mjs). Each factory accepts the local Three.js namespace. Retain the [shared modelling helpers](community/atelier/sculpt.mjs). The separate studio viewer is optional.

[Ten interactive art scenes](community/printroom/README.md) combine live drawing, vertex geometry, shader effects, audio and input. Each example exposes its own game state and a sample objective.

| Need | Entry | What it provides |
| --- | --- | --- |
| Tear a hanging fabric | [silk-lab](community/silk-lab/index.mjs) | Wind, sphere collision, link failure and updated mesh indices |
| Steer dye around obstacles | [vortex-ink](community/vortex-ink/index.mjs) | Face velocities, pressure projection, vorticity and three dye channels |
| Race on uneven ground | [rally-rig](community/rally-rig/index.mjs) | Pitch, unsprung wheels, suspension, slip and brake torque |
| Plant feet on a ridge | [ridge-walker](community/ridge-walker/index.mjs) | Tripod gait, terrain following and six two-link IK chains |
| Trigger a progressive collapse | [fault-frame](community/fault-frame/index.mjs) | Damaged braces, redistribution and secondary fractures |
| Predict a deadline before committing | [turn-ledger](community/turn-ledger/index.mjs) | Compare cloned transitions and render the change in remaining resources |
| Distinguish arrivals and hazards | [harbor-bells](community/harbor-bells/index.mjs) | Gesture-unlocked stereo signals with separate bronze and horn timbres |
| Show the direction of a landmark | [watchtower](community/watchtower/index.mjs) | [Blender generator](community/watchtower/build.py), GLB, moving beam and blackout |
| Communicate changing water depth | [tidal-docks](community/tidal-docks/index.mjs) | Floating hulls and a physical gate for each berth |
| Make a tow line break under load | [rescue-line](community/rescue-line/index.mjs) | Wind, spool controls and a split drawing path with two free ends |
| Movable objects and bounded storage | [object-storage](components/storage/index.mjs) | One location per object, capacity checks, reversible moves, detached state snapshots |
| Divisible resources | [object-storage](components/storage/index.mjs) | Transfer quantities between reservoirs, preserve the total, stop at empty or full |
| Dragging, target snapping and tap controls | [pointer-drag](components/pointer-drag/index.mjs) | Pointer capture, target selection, cancel, source-then-target activation |
| Water transfer puzzle rules | [garden-transfer](rules/garden-transfer/index.mjs) | Three-container integer transfer, solvability and shortest-path hints |
| Movement and navigation rules | [relay-navigation](pure/relay-navigation/index.mjs) | Walking, orientation, drift correction and seeded navigation state |
| Actors and animation | [reviewed index](index.json) | Inspect actor entries such as relay-polar-crew and traffic-pedestrian, including update and disposal APIs |
| Scenes, cameras and lighting | [reviewed index](index.json) | Inspect stage, environment and lighting entries and their coordinate limits |
| Sound and effects | [reviewed index](index.json) | Inspect audio and effect entries such as traffic-cues and sorter-pixel-tools |

[Tool component index](components/index.json) contains the two general-purpose implementation modules. [Reviewed library index](index.json) contains the existing game-derived components with their provenance, fingerprints and API descriptions. The JSON entries describe code, so use your host to read or filter them. They do not choose a design for you.

For simple sphere contacts, gravity and impulse response, inspect [the spatial implementation](../cli/lib/creation/spatial.mjs) and request the optional spatial opening. For a Three.js scene and raycasting, inspect [the scene runtime](../cli/lib/creation/scene-runtime.mjs). The game-derived simulation modules implement particular rule systems. Check which one fits the interaction before choosing it.

## Optional 3D setup for existing CLI projects

Run `ga kit my-game scene` after `ga start`. This installs Three.js locally with its license and asset records. Put the following in a new `game/index.html` or integrate the module in an existing page. Set the entry in ga.json. The scene needs no code from another game.

```html
<canvas style="width:100%;height:65vh"></canvas>
<script type="module">
  import { createScene, THREE } from './ga-scene.mjs';
  const canvas = document.querySelector('canvas');
  const view = createScene(canvas);
  const box = new THREE.Mesh(new THREE.BoxGeometry(3, 3, 3), new THREE.MeshNormalMaterial());
  view.scene.add(box);
  function draw() { view.render(); }
  canvas.onpointerdown = event => {
    if (view.ray(event).intersectObject(box).length) box.rotation.y += 0.4;
    draw();
  };
  new ResizeObserver(draw).observe(canvas);
  draw();
</script>
```

Click the cube to turn it. For a running game call `view.render()` after updating the scene. Dispose of geometry, materials and observers when removing the scene, then call `view.dispose()`.

## Use general-purpose components

For existing CLI projects, use `ga kit my-game object-storage` or `ga kit my-game pointer-drag`. Local edits are preserved.

From a script beside your game's index.html, import the chosen tool by its vendor ID. The resource loader can supply the module and license when it encounters the explicit import. Existing local copies remain yours to edit.

```js
import { create as storage } from './vendor/object-storage/index.mjs';
import { create as dragging } from './vendor/pointer-drag/index.mjs';

const inventory = storage({
  containers: [{ id: 'platform', capacity: 3 }, { id: 'truck', capacity: 2 }],
  items: ['a', 'b', 'c'].map(id => ({ id, location: 'platform' })),
});

const board = document.querySelector('#board');
function render() {
  const state = inventory.snapshot();
  board.replaceChildren();
  for (const place of state.containers) {
    const area = document.createElement('section');
    const target = document.createElement('button');
    target.dataset.dropId = place.id;
    target.textContent = `${place.id} ${place.used}/${place.capacity}`;
    area.append(target);
    for (const item of state.items.filter(item => item.location === place.id)) {
      const button = document.createElement('button');
      button.dataset.dragId = item.id;
      button.textContent = `Parcel ${item.id}`;
      button.style.touchAction = 'none';
      area.append(button);
    }
    board.append(area);
  }
}
const controls = dragging({
  root: board,
  onDrop({ id, target }) {
    const result = inventory.move(id, target);
    render();
    document.querySelector('#feedback').textContent = result.reason === 'full'
      ? 'The truck is full. Unload a parcel to make room.' : '';
  },
});
render();
// On scene teardown call controls.dispose().
```

Provide `<div id="board"></div><p id="feedback" aria-live="polite"></p>` in your page and style its buttons and areas. Dragging chooses a destination. The move updates object location and the render snaps it into that location. A full destination preserves the previous state. The same buttons support tap or keyboard activation of the object and destination. Use onPreview to show a drag ghost or highlight a target, and onCancel to remove it. Keep the root element stable across redraws.

For a quantity-based interaction, use reservoirs with consistent units. Derive every fill level from the returned state.

```js
import { createReservoirs } from './vendor/object-storage/index.mjs';
const tanks = createReservoirs([
  { id: 'supply', capacity: 8, amount: 8 },
  { id: 'receiver', capacity: 3 },
]);
tanks.transfer('supply', 'receiver', 2);
console.log(tanks.snapshot()); // amounts 6 and 2
tanks.transfer('receiver', 'supply'); // move all that fits
```

For a standalone copy, copy components/storage/ to game/vendor/object-storage/ and components/pointer-drag/ to game/vendor/pointer-drag/. Include each LICENSE. These modules have no external imports. They work in an ordinary browser ES module and the storage module also works in Node.

## Use game-derived components

Read the exact `api` and entry in index.json. To adopt one explicitly, use `ga reuse <dir> --use <id>` after inspecting `ga reuse --help` for the installed command. Imported reviewed modules live under game/reuse and retain source receipts and licenses. Read their create function before connecting your own state. A stage may control the camera, an audio module may require an AudioContext created after a user gesture, and an actor may expect Three.js and a particular frame-time unit.

Test a successful move, a full destination, a drop outside any target and a retry. Observe the scene and the data after each. Play on the requested input device. If you change a local copy, rerun the affected interaction. Component reuse by itself does not establish game quality.

For an editable offline shelf, run `node scripts/component-kit.mjs NEW_DIRECTORY` from the installed package root. Serve the new directory locally, open `demo.html`, then inspect `catalog.txt`. Copy only the modules you want and their dependencies, licenses and provenance.

### Optional online components

Run `game-anything agx-parts search "camera"` or omit the query to browse available components. The AGX service supplies the matches. Read the entry, dependencies, limitations, example and license before choosing. To use a specific result, run `game-anything agx-parts get ID game/parts/NAME` with its current ID and a new folder. The client checks the archive and static module references. Inspect the example and adapt its relative imports. Keep the license and provenance with the source. Confirm your game renders and responds offline. Download alone does not demonstrate use.

The host may set `AGX_PARTS_ENDPOINT` to the service's full assets API URL. Credentials belong only on the trusted host.

For local results plus remote components in one lookup, use `game-anything find-parts "material" --agx`. Without the flag this stays local. Check the separate AGX status before interpreting an empty remote result. For offline use, export a kit with `node scripts/component-kit.mjs NEW_DIRECTORY` and run its `copy.mjs` to copy a selected entry and its dependencies into a fresh directory.

When a live query has no matches, `total:0` and `items:[]` retain that meaning. A separate `browse` section may show up to three unfiltered entries from AGX with their APIs and limitations. These are optional starting points for inspection, and may not suit your game. An unavailable browse page does not invalidate the completed query. Download receipts include a local preview root and entry. Serve that directory over HTTP, read the example, then adapt only the useful code with its bundled dependencies. Where a component accepts `THREE`, pass your engine instance. Render and interact offline before claiming the component is in use.

The [installed creation host](../../integrations/HOSTS.md) offers find_parts and use_part. The receipt includes relative import paths and retained licenses. Read the component with ordinary host editing tools. play_game records execution separately from installation.

For compatibility with standalone resource clients, register `game-anything community-host` with the project as its working directory. Discover with find_parts or agx_search, then use agx_get with the selected component ID. Files go under game/agx-ID. Local paths in search results refer to the editable kit. Ordinary media and whole-game source inspection remain separate.

## Offline GameHub exports

The water surface, lighting rig, procedural materials and modular buildings come from Lanterns on the Canal. Each can be used separately with the shared Three.js distribution. The flight model from Glide Home has no rendering dependency. Each directory includes the original MIT notice and a provenance file identifying the GameHub release, archive digest and unmodified source files. The examples use local imports. Keep the entry and imported modules together. The water reflection adds a separate render pass. Compare frame time with and without it on the target device.

The renderer's sample sheet is a static capture of [six scene studies](community/looks.html) in the exported kit. The panels render the listed MIT building, lighting, material and water examples and the rain and camera adapters. The lighting study also serves as a backdrop for rain, and the camera samples an inn. Load the page with ?alt for alternate settings. No example or its dependencies are automatically added to a game.

### Scene and animation examples

The offline catalog includes a local addition to the public 48-component snapshot. The scene and character exports use the same Three.js r187 instance as the host. Each folder contains its own license, exact source receipt and an interactive example. Look at the preview for framing and lighting. Its postprocessing and controls belong to the example.

| Export | What changes on input | Integration boundary |
|---|---|---|
| [createTown](community/hub-town/town.mjs) | Change green time and observe traffic braking and releasing at three junctions. | Fixed streets. Use snapshot coordinates for your own rules or collisions. |
| [createTroupe](community/hub-troupe/troupe.mjs) | Move each actor, cue gestures, or replace the default route. | The game owns pathfinding, physical contact and input. |
| [createFlight](community/hub-flight/flight.mjs) | Bank, gain lift, or trade altitude for speed along a valley. | A side-on route with an animated sailplane. The caller supplies a camera, landing tests and scoring. |

Use the smaller behavior functions when existing art and motion already fit. A scene includes assets and support modules, so internal helpers are not additional adoption events.

### Reading local reuse evidence

A call during input may come from a continuous animation. Check the actual effect against the same input. If a previously called export is absent after an edit on that route, a later project can see a replay note. The earlier call remains in the history and loses its ranking bonus. The note records no reason or judgment. A preview, an uncalled import and a different route do not establish this change.
