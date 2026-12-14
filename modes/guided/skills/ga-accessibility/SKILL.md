---
name: ga-accessibility
description: Review and build accessible controls, cues and settings for Game-Anything. Use at the style review, greybox, playable slice and release when checking the design and the real play loop across devices and languages. Not for formal assistive technology certification.
---

# Accessibility by default

Use this toolkit with the [accessibility reviewer role](../ga-roles/roles/accessibility-reviewer.md). The findings support **A newcomer knows what to do** and **Looks good in the chosen style**. Run the loop on the current build and give the designer the first barrier the player hits.

| Stage | Play or inspect |
| --- | --- |
| Approve the style | Check the goal, first action, current selection and warning at 1280×800 and 390×844 in zh-CN and en. Inspect the pack's color simulations. Identify each essential cue by shape, text or pattern as well as color. |
| Greybox | Complete a run and retry using only the keyboard, then with one thumb on the phone. Remap an action in play. Pause during the busiest moment and resume. Repeat the important warning with sound off. |
| Slice and release | Replay the same seed with normal and reduced motion, at default and 200% text size, and with each supported control preset. Check win and loss, the loudest cue with sound off, and the hardest screen to read. Compare each assist and difficulty with the rules evidence below. |

## Read the scene

| Layout | Essential text floor | Contrast for text | Targets |
| --- | --- | --- | --- |
| Desktop at 1280×800 | 16 CSS px | 4.5:1 | Visible keyboard focus and a clear pointer activation area |
| Full HD at 1920×1080 | 18 CSS px | 4.5:1 | Visible keyboard focus and a clear pointer activation area |
| Phone at 390×844 or declared supported portrait size | 16 CSS px | 4.5:1 | 44×44 CSS px for primary and auxiliary touch controls |
| Supported landscape | 16 CSS px | 4.5:1 | 44×44 CSS px for primary and auxiliary touch controls |

Apply 3:1 to essential non-text control boundaries, focus indicators, icon marks and their adjacent surfaces. The text floors and 44 px touch area are Game-Anything design targets. Use responsive layouts and allow 200% text enlargement without covering the main action, controls or results. Check the longest prompt, caption and button in each locale at the narrowest supported size. Give text that crosses busy art a solid backing in its own pack. Review canvas text and foreground effects directly in the rendered frame. [web accessibility criteria 2.2](https://www.w3.org/TR/WCAG22/)

Use the [pack palette guide](references/palettes.md) to check the source colors and rendered screenshots in protan, deutan and tritan simulations. Use an outline and distinct symbol for an urgent state, and a different silhouette or pattern for success or selection. Carry those marks to map pins, world objects, meters and the end screen. Test whether a player can still answer “what changed?” at a glance when colors are close.

## Operate the world

- Bind devices to stable game action IDs. Make every essential action remappable, including pause, confirm and back. Surface conflicts before applying a change. Support cancel, restore defaults and reload persistence. Update every prompt when the active device or binding changes.
- Use focusable native controls for browser overlays, and map canvas/world targets to equivalent focusable controls with localized names. Keep focus visible above the scene, limit tab order to the active dialog while it is open, and restore focus to the control that opened it. Try Tab, Shift+Tab, Enter, Space and Escape along the complete path.
- Offer left- and right-hand layouts. Put frequent controls within one thumb's reach, respect safe areas, and mirror the controls without mirroring the world or labels. Provide single-input or sequential alternatives to simultaneous keys, multitouch chords, precision dragging, rapid taps and long holds. Test after a rotation and when a pointer or key is released during an interruption.
- Make pause reachable throughout single-player play by the remappable key and a visible control, including during dialogue, countdowns, transitions and ceremonies. Stop simulation time, countdowns, delayed transitions and any input buffers that could fire while paused. Resume explicitly, clear held inputs, and reset the frame-time baseline so the paused interval never advances the world. Check by pausing through a deadline and comparing state and legal actions. In synchronous shared play, show the actual pause agreement or safe suspension behavior and explain what continues for other seats.

## Hear it, see it

- Map each consequential audio event to a localized caption and, where useful, a visible world cue. Name the source and location when they matter (for example, “Hissing valve on the left”). Keep captions independent of mute and volume. Leave them visible long enough to read, keep them clear of the action, and let the player set size and backing. Review dialogue, off-screen alarms and the result with sound off.
- Respect `prefers-reduced-motion` on launch and when it changes. Provide an in-game preference that starts at system settings. Replace shake, parallax, bursts and sweeping transitions with a steady local mark and clear feedback timing. Keep traversal and contacts legible. Replay the same seed and action IDs and compare rules snapshots and results. Run the existing `anim` diagnostic for its action and idle probes. [Animation verification](../ga-animation/references/verification.md)

## Make the challenge adjustable

Allow text scaling, one-hand layouts, captioning, timing accommodations and slower presentation where feasible. Give the player an opportunity to use the same information and make the same decisions. Show settings in every shipped locale and preserve them on retry. Keep ordinary presentation and input settings out of the agent observations and rules state.

Use difficulty to change scenario conditions a practitioner could actually encounter. A fishing assist can make the same bite visible for longer while habitat, bait, depth and fish behavior still decide the catch. An easier retail scenario can start with more cash or predictable demand while costs, spoilage and stock still apply. For presentation-only options, compare the same seed and action sequence through the verifier. When settings change scenario parameters, record them in the replay/task and compare each level against the same rule invariants, including a plausible bad choice with the assist active. Report assisted and unassisted runs against their own conditions and keep the verifier shared.

## Gather evidence

- Regular `ga verify` includes `a11y` under **Opens and plays**. To inspect it on its own, run `npx --no-install ga verify <package> --only a11y --json`. Layout samples cover visible DOM text and 44 px touch targets, including auxiliary controls, at opening and after a rules action on each sampled profile. The report identifies each issue and each text sample whose contrast needs review.
- On a separate fresh load at normal speed, the suite uses browser keys on the desktop profile (or first supported profile). For each shipped locale it records key and focus targets, rules-state changes after a legal DOM action and a newly available follow-up when present, both directions of Tab in Pause, focus return on resume, and retry. Use the run-control markers in the [UX DOM contract](../../../../harness/core/schemas/ux-contract.md#start-pause-and-reset框架默认) and keep focus visible after play changes the controls. The route samples up to twelve choices. If the game has not ended, a keyboard reset from Pause can witness a new run and result-screen retry remains pending.
- Read `details.manual` even when the measurements pass. It tracks actual assistive technology, 200% enlargement, composited contrast, captions, and equivalents for Canvas content. Canvas-only packages report the DOM check as inapplicable and retain the manual review. Play the complete route yourself, including alternate input modes, reduced motion and assist settings.
- Record each repro with its input, locale, viewport, seed, action or step, affected player, observed behavior and evidence path. Retest the same step after repair. Mark manual evidence still pending in the role hand-off.
- Give the visual reviewer current first screens for the shipped locales and supported layouts, a mid-play frame and a result frame. For catalogue review include English and Simplified Chinese at desktop and phone sizes. For a pack review, put the sample beside the cited reference and keep the simulated frames with the originals.

[Paired replay checks](references/sources.md)
