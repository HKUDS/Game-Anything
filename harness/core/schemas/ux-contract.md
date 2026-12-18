# Game-Anything UX DOM contract

Place these attributes on the rendered game DOM alongside the [Game API](game-api.md).
Use the same state paths and action IDs in every layout. The attributes describe the
screen a player can see before making a choice.

| Attribute | Placement and meaning |
| --- | --- |
| `data-ga-action="<id>"` | Pointer target for an action. The ID matches an item in `legalActions()`. |
| `data-ga-preview` | Consequence text inside an action or in an element referenced by its `aria-describedby`. Show it without hover. Include a number or a qualitative band such as Low, Medium, High, 低, 中, or 高. |
| `data-ga-delta="<meterKey>" data-ga-value="-15"` | A numeric claim inside a preview. The key matches `data-ga-meter`. Use a signed number or an inclusive interval such as `-20..-10`. The rendered text includes the same number or both bounds. A qualitative band can explain the choice, but substantial changes to a tagged numeric meter also require a numeric claim. |
| `data-ga-limit="1/1"` | On the action or a child. Uses remaining / maximum in the current turn, using nonnegative integers and a positive maximum. Show the ratio or equivalent player-facing text such as “1 left today” before use. |
| `data-ga-turn="<stateKey>"` | On `<html>`. Dot path to the current turn identifier in `state()`, a finite number or a nonempty string that changes when the turn advances. Games with intra-turn limits also expose `phase()`. |
| `data-ga-meter="<stateKey>"` | Meter element. A dot path to a finite number in `state()`, for example `resources.confidence`. The path still resolves after an action hides or replaces the meter. |
| `data-ga-min`, `data-ga-max` | Finite numeric endpoints of the meter's scale, with min < max. Supply both for delta checking. |
| `data-ga-threshold`, `data-ga-fail="below\|above"` | In-range numeric threshold and the direction that loses the game. `below` includes equality at the low end and `above` includes equality at the high end. Only use these on meters that can end the episode. |
| `data-ga-level="ok\|caution\|danger"` | Current warning state on a losing meter. Show a visible text or icon cue when warning. A colour change or the numeric value changing alone does not count. |
| `data-ga-warning` | Optional child of a meter containing the visible warning text or icon. When absent, the check compares the meter's nonnumeric text and icons with an observed `ok` state. |
| `data-ga-meter-label` | Optional child containing the meter's visible name. Use it when the meter's rendered text includes other copy such as units or warnings. |
| `data-ga-cause` | Visible line on the loss screen naming a meter that crossed onto its losing side, using its player-facing label. |
| `data-ga-risk="heavy\|fatal"` | On the action. Routine actions omit it. A visible caution cue can satisfy U9 for a fatal action when its actual click opens a confirmation before committing. |
| `data-ga-ui="<name>"` | Non-rule control. Use `start`, `pause`, `resume`, `reset` for the run controls below, and `confirm` for the control that commits a confirmed action. |
| `data-ga-hud="critical\|status\|reference"` | HUD role. Mark goals or other always-visible readouts that deserve critical layout checks as `critical`. All tagged meters get layout checks. |
| `data-ga-world` | World region or canvas. Mark a readable canvas directly, or put it inside the marked region, for latency sampling. |
| `data-ga-feedback` | Visible view that changes when input is acknowledged, such as a status line. Useful for animated or unreadable canvases, or when feedback lives outside actions, meters and the HUD. |

```html
<html lang="en" data-ga-turn="day">
  <body>
    <p data-ga-hud="critical">Keep the bank open.</p>
    <div data-ga-meter="resources.confidence" data-ga-min="0" data-ga-max="100"
         data-ga-threshold="0" data-ga-fail="below" data-ga-level="danger">
      <span data-ga-meter-label>Confidence</span>
      <span>15 / 100</span>
      <strong data-ga-warning>Confidence is about to run out</strong>
    </div>
    <button data-ga-action="sell-bond" data-ga-limit="1/1">
      Sell bond
      <span data-ga-preview>
        <span data-ga-delta="resources.confidence" data-ga-value="-15">−15 confidence</span>
      </span>
      <span>1 left today</span>
    </button>
    <canvas data-ga-world></canvas>
    <p data-ga-feedback role="status"></p>
    <!-- On loss, show: <p data-ga-cause>Confidence ran out.</p> -->
  </body>
</html>
```

## Opening targets, shared budgets and event results

- Keep the opening goal and localized confirmation visible. For a visual opening, put a stable, painted child with `data-ga-first-cue="<action-id-or-type>"` inside the actionable button. Give the button its localized name through `aria-label` or `aria-labelledby`. Retire the mark after the accepted move. The acted timeline uses mouse or touch on the real target, and its inactive control must show neither that confirmation nor the next cue. A visible prompt anchored to a labelled action or family is also valid.
- A shared budget is one always-visible element with an ID and `data-ga-limit="remaining/max"`. Link each action it governs to the ID in `aria-describedby`. For intra-turn charges, add `data-ga-limit-state` and `data-ga-limit-max` pointing to the numeric remaining and maximum fields in `state()`. Each same-turn use consumes one charge and linked choices become unavailable when it runs out. A one-action turn still advances by exactly one and displays 1/1 before use. Keep the separate consequence preview and numeric delta claims.
- For `ux.loss: "event"`, place `data-ga-loss-event="<state path>"` on the root element when the rules expose the terminal event. The string at that path must come from a replayed event and remain available at the loss. Render the matching value in `data-ga-cause="<event id>"` on the localized, readable explanation. Replays compare the fast and normal event IDs and inspect a second distinct cause when the sampled seeds expose one.
- To provide local constraint evidence, render an element with `data-ga-constraint="<current state path>"`, `data-ga-constraint-limit="<limit state path>"`, and `data-ga-constraint-for="<world object id>"`. Put it on or near the visible `data-ga-world-object="<world object id>"`. Show the current value and limit in readable copy and update them after the move. The reviewer trace identifies the seed, prefix and the sampled action.

## Start, pause and reset（框架默认）

`ga init` includes the shared kernel in `game/ga-kernel.js`. When the game publishes
`window.__GA__`, the kernel adds a `[data-ga-flow-controls]` container with Start, Pause,
Resume and Reset buttons and sets `data-ga-state` on `<html>`. New games get these controls
and their keyboard shortcuts automatically.

The player flow is `ready → playing ⇄ paused → ended`. Play starts on Start, can be
paused and resumed, and ends when the rules report a result. Reset restores the starting
values and returns the player to `ready`.
If the result screen also offers a separate Play Again button, it can begin a new run immediately.

| State on `<html>` | Shows | Framework controls |
| --- | --- | --- |
| `ready` | Goal in one sentence, the 2–3 rules that decide it, and the start control | `data-ga-ui="start"` |
| `playing` | The world and HUD described above | `data-ga-ui="pause"`, always visible and reachable |
| `paused` | A pause panel over the frozen world | `data-ga-ui="resume"`, `data-ga-ui="reset"` |
| `ended` | The game's result screen | `data-ga-ui="reset"` (the game may also offer its own `data-ga-ui="restart"` to play again) |

- The `data-ga-state` attribute tracks what the player sees. The rules engine may already
  report `playing` while the player is on the ready screen.
- The `ready` screen does not teach every action. It states the goal and the rules that decide
  the run; the first action is taught in play, as `ga-ux-flow` already requires.
- Keyboard: Enter or Space starts from `ready`; Escape toggles `playing`/`paused`; R resets
  while `paused` or `ended`. Every control also works by click or touch.
- The framework's Reset (and R) always returns to `ready`. A `reset()` called by the game itself or
  through the Game API keeps the run live: from `playing` or `ended` it starts a fresh round in
  `playing`, so a game's own Play or Retry button works; from `ready` or `paused` it returns to `ready`.
- **Nothing advances outside `playing`.** In `ready` and `paused`, simulated time, meters,
  idle costs, turn counters and fades stay exactly where they were. A game that charges for
  idling must not charge before the start control or while paused.
- A pointer press on a gameplay action cannot start the run. The public Game API can still step
  from `ready` for automated play. Use `GAPlayTime()` with framework-managed controls when input or
  rendering needs timestamps on the same clock as the frame callbacks.

**Custom controls.** If your game provides the whole flow, set `data-ga-flow="off"` on
`<html>` or include a `[data-ga-ui="start"]` control in the DOM, as sorter does. If either
marker is present when the game first publishes `window.__GA__`, the kernel skips the entire
control set. Your game supplies the tagged controls and shortcuts, updates `data-ga-state` on
`<html>`, and keeps the simulation frozen in `ready` and `paused`.

**Native menus.** Games with an existing menu can declare `controlWitness` in `ga.json`
for the controls check. Set `ready`, `playing` and `paused` to CSS selectors so that
exactly one state is visible at a time. If present, `data-ga-state` must agree.
Set `start`, `pause`, `resume` and `reset` to ordered lists of one to eight button IDs
without a leading `#`. For example, `"start": ["start", "confirmIntro"]` opens and
confirms a dialog. The verifier clicks or taps each control. On desktop it also uses
Tab and Enter for start and reset, and Escape for pause and resume. The full live
`state()` must stay fixed at ready and during pause, and reset must restore it.
See [WRECK IT!](https://github.com/HKUDS/Game-Anything/blob/HEAD/games/wreck-it/ga.json) for a working declaration.

Run the U27 controls check with your game's directory name in place of `<id>`.

```sh
node harness/cli/ga.mjs verify games/<id> --only controls
```

## Result history

New games using the shared browser kernel show the five most recent runs in completion
order. Each win, loss or draw is saved with its timestamp for display. A directory URL
and its `index.html` share one history. `ga serve` and local `ga hub` each reuse their own
preview addresses so history survives a restart within that launcher. If browser storage
is unavailable, results stay in the current page session.

Resetting an unfinished run, restoring a snapshot and probing rules with
`withoutNotifications` do not add a result. Place the history in the game's result layout
using a hidden `data-ga-history-container`, or supply an ordered list with `data-ga-history`
and an optional sibling heading with `data-ga-history-label`.

## What the runner measures

- U8 checks horizontal document overflow and probes the bounds and hit testing of visible actions,
  meters, and critical HUD at 1920×1080, 1280×720, and 390×844. U7 checks visible action rectangles
  at 390×844 and 844×390 for a width and height of at least 44 CSS px and a gap of at least 8 px.
- U3 and U4 use visible, enabled, non-idle actions from sampled decisions. U4 forks each action
  from a snapshot, measures declared meter values via `state()`, then restores the snapshot. A
  change of at least max(0.5, 2% of scale) needs a visible claim. A point claim must be within
  max(0.5, 5% of the observed change). An interval must contain the observed change. The check also
  compares claims on meters that did not move substantially.
- U6 checks a used non-idle action when its last legal family member disappears while the phase
  and declared turn remain unchanged. Family is the action's `type` or its ID without a trailing
  number suffix such as `-12`. The disclosure must be visible before use. Plain visible text such
  as “once per turn” also counts if there is no structured limit on the action.
- U28 looks at every sampled decision at the layout sizes. A decision is a choice menu when it
  offers two or more enabled moves and every one is a worded button (at least four CJK
  characters or eight letters, with no picture inside) stacked in one column or one row of
  equal-sized boxes. Cards (`.ga-card` or `[data-ga-card]`) and pictured targets are objects,
  not menu entries. U28 fails when at least four decisions were sampled and three quarters or
  more of them are choice menus: put the moves on things in the play space instead.
  U28 separately flags repeated banks of panel controls, including short labels and pictures. Review
  the sampled action outcomes and the affected world objects before crediting an illustrated menu.
- U9 and U20 replay losing episodes at normal render speed. U9 checks the final pre-loss decision
  for visible warnings on every meter that crosses its threshold. U20 checks that the loss names
  at least one crossed meter. A meter's name comes from its label child when present, or from its
  rendered text with numbers and marked warning copy removed.
- U18 measures actual pointer input at 1920×1080 without `fast=1`. It observes a visible response
  in tagged UI or a readable, stable world canvas. An animated canvas can expose a DOM
  acknowledgement with `data-ga-feedback`. The budget is p95 ≤ 100 ms.
- U27 checks the run controls and the clock. The game loads with `data-ga-state="ready"`; no
  `[data-ga-action]` starts play; the declared turn path and every `[data-ga-meter]` value are
  unchanged after 2 s without input. `[data-ga-ui=start]` moves to `playing`; `[data-ga-ui=pause]`
  moves to `paused` and freezes the same values for 2 s; `[data-ga-ui=resume]` returns without a
  jump in those values; `[data-ga-ui=reset]` returns to `ready` with the same starting values.
  Enter or Space from `ready` and Escape from `playing` must do the same as their controls.

Legacy games can omit these attributes. A check reports **NOT_RUN** when its required declarations
or measurable samples are absent, with the missing evidence identified. When enough of the
contract is present to measure a defect, the check reports **FAIL**. A passing result describes
the sampled states and actions.

### Timed compound loss

For a deadline with a minimum target, put `data-ga-deadline` (the numeric clock path in
`state()`), `data-ga-due` (the deadline value) and `data-ga-target` (the minimum required
result) on the meter for the actual result. For example, a meter with `data-ga-meter="homes"`,
`data-ga-deadline="month"`, `data-ga-due="12"` and `data-ga-target="40"` describes a charter
that expires at month 12 with fewer than 40 homes.

Before the decisive action, display the deadline, actual and target values and a readable
warning cue on the meter. Use the existing danger or caution-with-confirmation behavior. Mark
the terminal reason with `data-ga-cause="homes"` and include the visible player-facing meter
name in that message. The gate samples the clock crossing the deadline and the target being
unmet at the deadline. Numeric collapse meters still use the threshold attributes.
