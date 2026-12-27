<!-- package-only -->
# The kickoff interview

Send one message in the owner's language with at most four questions, at the very start,
before any design work (step 1 of `ga next`). It is the only time requirements are asked, so ask
everything that would change the game. In the domain question, settle the object or situation
the player works with, the judgement they make during play, and whether a human learning claim
needs assessment. Also settle who plays and for how long, the look, and the must-haves or limits. Every other decision below becomes a stated default. Each question offers two or three
concrete options with one marked recommendation, so a reply of letters is complete. Wait for one
reply and freeze the contract. Later the owner only chooses and approves what you show: two or
three concept cards, the key art, the first playable and the hand-over; none of those reopen
the requirements.

If the owner says to decide, or answers only part, use the recommendations for the rest and
mark them `assumed: true`.

## 1. Settle the decisions that shape the game

Read the prompt and any supplied references. Extract the owner's words and preserve them in
`brief.md`. Reuse decisions the owner already made. If an open decision has a cheap, reversible
answer, state it as a default. Ask when a reasonable alternative would change the build.

| Decision | What to settle | Default when inexpensive to assume |
|---|---|---|
| Domain scope | Record the object under `chosen.domainObject`, the in-game judgement under `chosen.focus`, and the scope of the rule. | Keep the requested scope. Use a representative area in the first slice of a full game. |
| Learning assessment, in the domain question | Record `chosen.learningEvidence` as `rules-only` or `assess-learning`. For the latter, put the claimed improvement in `requirements.json.learningClaim`. | Recommend rule fidelity alone unless the owner asks for a measured claim. |
| Players and age | Age band, solo or shared play, genre familiarity where it matters. | Solo general genre audience, adult unless the request implies another age band. |
| Experience and refusals | The experience the player should feel, said as a moment, and genres or mechanics to avoid. The role, verb and template follow from the concept stage. | Propose one experience target from [experience first](../../ga-game-design/references/mda.md); never a step-by-step walk through the topic's procedure. |
| Reference and feel | Describe the genre, mechanism, decision and payoff that will anchor acceptance. Discuss any separate look or feel references the owner supplied. | Recommend a playable game from the matching genre teardown and keep shipped assets and layouts original. |
| Scale and time | Full release versus a self-contained small game, slice scope, and minutes per session. | One complete genre-appropriate loop in the slice. For a large domain, expand by playable content milestones. |
| Look | Offer two or three directions from the topic's own world that `ga art tier <dir>` says this machine can make, and the option to bring an image. | Recommend the direction the best reachable art route makes well. |
| Build and review | Identify who delivers the playable build, who reviews it through play, and how the owner approves it. Surface a tool or hand-off only when it affects delivery. | The builder delivers, a separate reviewer plays, and the owner gives the approval verdict. |
| Languages | Default language, additional locales, and where original-language content belongs. | Ship complete `zh-CN` and `en`, pick the initial language from the owner's brief, and support switching with `?lang=`. |
| Platform and input | Target device and viewport, required mouse, keyboard, touch, or controller support, and accessibility needs. | Desktop browser with mouse and keyboard, unless the genre or brief suggests another target. |
| Delivery, in the device question | Play it myself, send a file to the class offline, or send students a reachable link. Include the devices, school network constraints and oldest browser version in the same reply. | Recommend the route that fits the brief. Record unknown network or browser details as `unknown`. |
| RL capability | One named strategy skill an agent should improve through playing the same world. Ask which decision it should make better over an episode. | Name the skill implied by the central verb and identify an outcome that can measure it on held-out tasks. |

Do not offer concepts in this message: the concept stage comes after the reply and designs for
it, and its passing concepts go to the owner as cards in a later message. Phrase the scope question in the player's terms. For fish, the default is fishing. The player picks water, depth and
bait, casts, feels the bite, and reels in the catch. An agent could improve at inferring habitat
from bites and missed casts under a limited bait budget. A source with the domain’s actual rules can anchor a larger game. Players discover those rules in the world and the strategies that work.

## 2. Choose and phrase the questions

Prioritize constraints that would invalidate a build. For incompatible instructions, quote both
and ask which to prioritize with a feasible recommended default. For accuracy-sensitive law, tax,
finance, medicine or safety, ask for jurisdiction, date and trusted sources. Confirm the version or jurisdiction of a named source when it changes the rules. When a reference
is attached, ask which aspect to carry over. When the audience or input needs are explicit, use
them to focus the question on what is still open.

For each remaining decision, give impact and uncertainty a score of 0–3. Ask about decisions with
impact × uncertainty ≥ 4 and break ties by cost to reverse. Within the four-question cap, start
from audience, core play, session/device and look. Ask about the background references, languages and RL
capability when a default would change the result. Every other open slot gets a stated default.
**Always state the domain boundary.** Even when you ask nothing about it, state it as a `默认：` /
`Default:` line that names what is in and what is out (which species, which techniques, which
processes, which era), because the boundary decides the rules. A vague request ("石头", "a food
truck") gets the boundary as a question with 2–3 concrete options.

Use a numbered line for each question, with one question mark, followed by two or three concrete options.
Put the recommendation first and mark it `（默认）` or `(default)`. Give an own-words escape once
for the whole message. Put assumptions that need no reply on separate `默认：` or `Default:`
lines. Combine details only when they describe the same decision, such as touchscreen input on
a phone. The owner can answer in their own words or use the letters in the order printed by `ga next`.
Keep the object, judgement and learning choices together in the single kickoff message.

Before sending, check each decision against the prompt and the message. Write out the
remaining defaults as decisions, including the names of any excluded genres or a statement that
there are no extra exclusions. For a small fishing request, a suitable scope and time line is
`默认：范围只做两处淡水钓点，交付小体量完整游戏，每趟约 8 分钟。`

Useful question shapes, adapted to the actual brief:

- **Genre.** “哪种玩法最想反复玩，有哪个类型一定避开？” Recommend a concrete activity with
  a role, action and stake. Where the owner already committed to a genre, ask which moment or
  subgenre should carry the loop and what to avoid.
- **Look.** Run `ga art tier <dir>` before writing the message. Offer two or three looks from
  the topic's own world (its materials, crafts, documents and light) that the reported art route
  can really make, the recommended one first, plus “Use my reference image”. If the user already
  described a look, reuse it and ask only about unresolved decisions. For an image, confirm the
  visible properties in this same message. Describe framing, silhouettes, materials or colour
  roles that can be seen.
- **Locales.** “哪种语言先显示？” Offer Simplified Chinese first or English first, both with
  full switching. Additional locales or original-language dialogue can be specified here.
- **Play and hand-offs.** In the same message, settle the first device and input when they
  affect the build. Carry any requested specialist work into the brief and revisit it after
  the concept pick. Use a [full team plan](../../../roles/README.md#team-plan) for multiple
  contributors with hand-offs or a confirmed engine or tool need.
- **RL.** “What should the headless agent get better at over repeated runs?” Offer two decisions
  grounded in the core play. E.g. `(default) infer likely fish depth from bites and missed casts`
  or `choose where to move before the remaining bait runs out`. Keep the chosen measure in QA and
  the capability card, leaving the player HUD focused on fishing.

## 3. Freeze and trace the owner's reply

1. Record the original prompt in `brief.md` and `requirements.json.userWords` verbatim. Append
   `[clarify reply]` and the owner's reply verbatim. For option-letter answers, append
   `[options chosen]` and expand each selected option exactly as sent. Keep these blocks in the brief too.
2. Make each distinct owner answer traceable to one or more stable `R…` IDs with `source: "user"`,
   the precise `quote`, and testable `text`. This applies to restrictions and production constraints
   such as the slice scope as well as features. If a constraint cannot be met, preserve it and
   record the consequence and reason for the owner. Use `state` with a reproducible check,
   `visual` for what the review must see, and `play` for experienced behaviour.
3. Use the announced default for choices the owner omits in an actual reply or delegates
   with “你定 / you decide”. Keep the owner's words in the brief and write each chosen default
   as a `source: "user"` requirement with `"assumed": true` in place of `quote`.
   If accuracy cannot be confirmed, record the uncertainty and use a clearly fictionalized rule
   set when appropriate. Record unresolved conflicts and the assumption used. Ask no second
   kickoff round.
4. Save the look exactly as the owner said it in `design/kickoff.json` (`chosen.look`); a
   delegated look is the recommended one, listed in `assumed`. For an image, record the observed
   framing, silhouettes, materials and colours by role. The look feeds the art bible at step 4
   (`ga art bible <dir>`); `ga init` takes no `--style`.
   Tie the reference and art family to the art bible and asset provenance. Tie the locale
   requirement to locale tables and layout checks. Tie the RL capability to the capability card,
   tasks across difficulties, train and held-out splits, and a rules-based verifier. Describe
   the observable outcome for each. Use requirement source `domain` for rules that decide
   outcomes. Link their rule IDs to internal ablation. Record the delivery answer in
   `chosen.deliveryMode` (`self`, `offline-file`, or `classroom-link`) and `chosen.deliveryTarget`
   (`devices`, `network`, `browserFloor`). Include `primaryDevice` among `devices` and put
   the delivery choices in `optionMap`.
5. Record the reference genre, mechanism, teardown path and comparison moment in
   `brief.md` under the [acceptance protocol](acceptance.md#agree-on-what-to-compare).
   Set `frozen: true`, run `npx --no-install ga spec-check <dir> --lint`, and summarize the pitch and consequential
   assumptions before proceeding. When feedback changes the agreement, preserve the previous
   contract, append the owner's exact words under a new heading such as `[round 01]`, and link
   changed or added requirements to that round.

For example, `两处淡水钓点；8 分钟一趟；不要卡牌` yields three traceable requirements: two
freshwater locations, a complete run in eight minutes, and fishing through actions on the water
and tackle. The genre refusal stays in the third requirement's text and exact quote. A kickoff
can pass the text benchmark and still need owner review of whether its questions were worth asking.
See [session acceptance](acceptance.md) and the
[interview benchmark](../../../../eval/interview/README.md).
