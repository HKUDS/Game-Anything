# Rain and camera motion from Autumn at the Vermilion Gate

These editable modules were extracted from the MIT community source downloaded from [AGX](https://agx.cool/#/gamehub/assets/8aac5c8b4e287fb1). The original files, source and archive hashes, revision and license are included. They have no fetch, rendering loop, timers or game rules.

## Rain

```js
import {createRain} from './rain.mjs';
const rain=createRain({THREE,count:1200});
scene.add(rain.object);
// In the game's own render loop, time in seconds.
rain.update(seconds);
// On scene removal.
scene.remove(rain.object);
rain.dispose();
```

The original volume is 11 × 16 × 7 world units, centered around x=0. Its shader masks two courtyard bands. For an open area, `courtyard:false` removes both dry bands and centers the patch. Width, depth and height are local units. Following a vehicle works best on a flat road. On a steep slope or in flight the splash plane does not follow the terrain.

```js
const rain = createRain({THREE, courtyard:false, width:32, depth:48, height:16, count:2400});
scene.add(rain.object);
// Each frame. Wind is horizontal travel per drop in local X and Z units.
rain.object.position.set(vehicle.position.x, roadY, vehicle.position.z);
rain.wind.set(gustX, gustZ);
rain.update(seconds);
```

 The default 7,650 particles suits the source film. Use a lower count and measure the actual frame cost for an interactive game. Three.js is injected by the caller, so the module uses the same Three version as the game.

## Camera motion

```js
import {sampleShot} from './camera.mjs';
sampleShot({THREE,camera,progress:elapsed/duration,seconds:elapsed,sway:0,
  shot:{from:[0,3,8],to:[3,2,5],lookFrom:[0,1,0],lookTo:[0,1,0],fovFrom:44,fovTo:36}});
```

`progress` is clamped to 0..1. This samples one shot into the supplied perspective camera. It has no keyboard control, collision avoidance, autoplay or ownership of the player's camera. Choose endpoints and duration in the game. Preserve `LICENSE`, `provenance.json` and the original files when reusing or adapting.

Serve the exported kit locally and open `reuse/community/raincourt/demo.html`. The demo's controls switch particle count and move the camera using this sampling function.
