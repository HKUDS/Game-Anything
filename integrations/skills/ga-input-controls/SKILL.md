---
name: ga-input-controls
description: Troubleshoot pointer, key, controller, touch and drag input, buffered actions, hit testing and focus loss. 操作手感、输入与命中反馈。 Not for release administration.
---

For a HUD, inventory, skill tree or gamepad menu, inspect
`ga project capabilities --all --brief "<request>" --json`. Follow the
[runtime guide](../../../harness/cli/lib/project/production/SERVICES.md)
to compose a fresh kit and exercise the selected modules. Keep server data
out of game/. Report local, simulated and device results separately.

# Track ownership through release

Distinguish a new press from a hold and a release. Retain a brief tap between simulation ticks. Consume a buffered action once and test the last permitted tick, one tick later and just after pause. A key held while closing a menu can accidentally confirm the first choice in play.

Map client coordinates through the current canvas rectangle into the backing buffer, then invert the camera transform. Test corners after resize and zoom. Capture a drag by pointer ID. On cancellation, blur or capture loss, clear the gesture without committing a drop. Release held directions on focus loss.

Try alternating keyboard and touch. Both should reach the same rule transition. One tap producing a pointer action and a synthetic click can charge twice. Count commits, including when UI overlaps the play surface.

[Drag ownership through cancellation](references/implementation.md)

[A hit feels late or a cast seems to disappear](references/response.md)

[Controls and mobile play](workflow.md)
