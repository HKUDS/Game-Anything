# Design from the player's point of view

Read the original brief. Keep deliberate decisions such as quizzes, turn-based choices or accessible tap alternatives. Choose whichever exercises below help. Work in the game itself. No form, plan file or approval step is required.

## What does the player change?

Imagine one action before writing its UI. Which object responds? What stays changed after the animation? What can the player do differently next? A change of score can be useful feedback, but it rarely explains a physical rule.

For example, when routing trains, let a switch change the connected track. Show the new route before the train arrives. An incorrectly routed train can end up at a siding where the player can reverse or redirect it. The same track state should drive the switch, train motion and outcome.

## Work through one risky interaction

Pick the action whose implementation could most easily miss the brief. Compare two attempts from the same starting position. Predict what the player can see and do after each. Use those differences to decide which values belong in game state.

For example, a courier has two empty cargo spaces and a stop with three parcels. Loading a parcel takes it off the platform and occupies a space. After two loads the last parcel stays visible. The player can unload one to change the delivery order. At the destination, look up the parcels actually on board. If dragging a parcel merely enables a submit button, the loading decision is missing.

Derive the scene and outcome from the same data. Here each parcel has one location. Drag and tap can both call the same move operation. A cancelled drag leaves the parcel where it was. Try dropping outside the truck, filling it and unloading twice. Check that every parcel is still visible exactly once.

For an intentional quiz, preserve the answer choices. A wrong prediction can still show why it fails. For example, run the selected route up to the blocked track and let the player change the switch. Where the brief asks for immediate marking or a later retry, keep that timing.

## Does the interaction survive a change of labels?

For a multi-scene brief, imagine swapping the instructions between two scenes. If they still play identically, check whether a requested operation got lost. A shared shell for progress and sound is useful. Individual scenes can keep different inputs, state transitions and recovery paths. A drag target that only grades a label has the same limitation as a row of buttons.

## Try to disprove your design

Use your host's browser or the [game tools](../game-tools/cli.md). Try a near miss, a different order, a repeated input and a retry. Inspect what a first-time player can see before and after each action. If a mistake only flashes red, reveal the specific cause in the scene. Recheck the interaction after the change. Distinguish paths actually played from those inspected only in code.

For tuning response and input forgiveness use [game feel](references/feel.md). For an observation that can guide a revision use [play review](../ga-playtest-research/references/play-review.md).
