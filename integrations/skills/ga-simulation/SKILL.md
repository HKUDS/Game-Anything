---
name: ga-simulation
description: Build and test interactive simulation mechanics with cloth, fluid advection, articulated locomotion, suspension and structural failure. 布料、流场、多足 IK、赛车、结构坍塌。 Not for engineering or safety predictions.
---

# Make a player action propagate

Start with the decision. Does cutting a sail change which side catches the wind? Can a driver keep both axles loaded through a dip? Prototype the changed outcome before choosing a solver.

Use `find_parts` for the missing behavior. Preview a candidate with `preview_part` and its `tryPreview`. Try the same action twice at different settings. After `use_part`, open the returned HTML example locally and edit the supplied source inside the game. Keep one time base and one renderer. Compare the unassisted route, then review a fresh player's choices if authorized.

| Search | Part and first interaction | Connect the result to a rule |
| --- | --- | --- |
| 布料撕裂 | `silk-lab` · drag across the silk or press Slash, then vary gust and break strain | Update vertex positions and indices when links tear. In a sail race compute intact triangle area for propulsion. In a platformer count supports left above the opening. |
| 流体涡旋 | `vortex-ink` · inject dye by dragging, reverse circulation, then move the barrier | Measure dye entering a receiver over multiple ticks. For stealth use local concentration for sight range. Keep pressure iterations constant when comparing routes. |
| 独立悬挂 | `rally-rig` · launch, then brake at the crest with two grip values | Evaluate wheel loads on touchdown in a rally or protect cargo by penalizing abrupt suspension movements. The terrain callback takes metres, with Y up. |
| 多足越障 | `ridge-walker` · click the far slope and change stride lift | Draw the six chains from returned hip, knee and ankle points. Count planted supports for a survey shot or anchor a mining drill while stationary. This height field uses Y down. |
| 桁架爆破 | `fault-frame` · click a brace or drop foundations, then vary wind or roof load | Monitor intact supports for a rescue route or use remaining roof height for a demolition target. Wait for secondary failures before scoring. |

For a deterministic comparison, supply the same time increments and replay the same intervention. Check the simulation state as well as the pixels. Keep late frames bounded. If joints extend, inspect reachable distances before changing the art. If fluid leaks, inspect obstacle faces and pressure residuals. If a tower falls untouched, check load and timestep before lowering the failure threshold. In Chromium, compare frame times on the same device with controls active. The examples illustrate game mechanics and carry no structural, vehicle or physical safety rating.
