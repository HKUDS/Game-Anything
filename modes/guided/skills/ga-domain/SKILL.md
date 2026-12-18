---
name: ga-domain
description: Source the real rules that drive a Game-Anything game, map them to player decisions and consequences, and test the shared simulation against them. Use before concept pitches, when binding a sourced content fill, and when verifying a deciding rule in play. Not for choosing the genre or grading a finished build.
---

# Domain ground truth

Start from the practitioner, verb and stakes chosen in [activity first](../ga-game-design/references/activity-first.md). Source the constraints that distinguish the concept pitches. After the owner picks, bind the rules, values, units and exception cases needed for the chosen slice. A bakery shift starts with weighing, mixing and baking under time pressure. It gives the player a counter, tools and orders to work with.

## 1. Open the sources

- Start with the source that governs the decision in this setting. Use the applicable regulation or standard for an obligation, the maker's manual for a tool, a reference text or dataset with documented methods for a physical or empirical rule, and a practitioner guide or observation for a workflow.
- Read the relevant passage and its exceptions. Record author or issuing body, title, edition or effective date when available, section or page, and URL or a retrievable local reference. For datasets, include release, variable, units and population. For observation, record the role, setting, date and observed decision without private details.
- Check which version, location and operating conditions apply. When sources disagree, resolve the difference by scope or ask the domain expert to review the competing evidence. An unresolved rule that changes an outcome stays open. Narrow the scenario to cases the available evidence supports.
- For regulated or safety-sensitive rules, record `jurisdiction` and `asOf` (YYYY-MM-DD date) and review the applicable primary source. Keep governing values and units in one sourced data table or rules module. Use synthetic scenarios and keep the scope and limits accessible in the release notes or credits.

For an external or fictional system, open the author's versioned rule pack and treat its
conditions and constraints as the source. Register it in
[`requirements.json.ruleSources`](../../../../harness/core/schemas/requirements.schema.json) with its ID, publisher,
URL or package-relative file, version or date, summary and `scope` (`public` or `private`).
Keep private tables outside the playable directory and use a private package.

### Evidence on a concept card

Use the kickoff's object and judgement goal to choose the deciding rule. Put the following in
`card.knowledge` for each concept you will offer.

| Field | What to write |
| --- | --- |
| `claim` | The part of the rule this concept uses and the conditions under which it applies. |
| `passage` | `sourceId` from `requirements.json.ruleSources`, `revision` equal to the registered version (or date if there is no version), `section` naming the original page, clause, heading or table location, `lines` with the one-based inclusive line range in the local text, and `quote` containing that exact range. |
| `normal`, `contrast` | Two cases, each with a `situation` and `outcome`. Set `contrast.kind` to `boundary` or `misconception`. Choose a contrast that changes the outcome. |
| `consequence` | The change the player can see on the game object or at the result. |
| `shape`, `fit` | A rule shape from the [structure vocabulary](../ga-game-design/structures/README.md) and why both examples fit the chosen object and judgement. Carry them into the template slot or engine rule. |

Use the registered package file for a local source. For a URL, open the cited version and save a
lawfully retained UTF-8 excerpt under `design/sources/`. Add its package-relative path as
`passage.snapshot`, and use the original document's location as `section`. Keep private sources
and excerpts outside the playable directory. Keep the concept evidence and review in the private
working package. Share the two situations, outcomes and visible consequence on the choice card.

Ask a separate reviewer to open the original source from the registration, confirm the version and
location, and explain whether it supports the claim, the ordinary case and the contrast within
their stated limits. Use a distinct `builder` and `reviewer` identity in the concept's
`sourceReview`, plus `verdict` (`supports` when supported) and a `reason`. Use the `digest` printed
by `ga next <dir>` for the reviewed inputs. The tool checks the registration, locator and text
bytes. The reviewer supplies the judgement. A URL response alone establishes no rule support.

## 2. Write the rule table

Keep the internal table in `design/knowledge.json` using the [schema](../../../../harness/core/schemas/knowledge.schema.json). Set `player` to the intended player. Write the `goal` as a decision that gets better over repeated play under a stated condition. Keep shipped `K` IDs stable across rewrites. Use one row per rule.

| Field | What to record |
| --- | --- |
| `id`, `kind`, `statement` | Stable ID such as `K1`. Use `skill` when a decision affects play and `fact` for context. State the condition and what follows in the real domain. |
| `sourceId`, `section`, `boundary`, `boundaryNote` | Cite the registered source and section, page, constraint ID or table column and choose `exact` (matches the source throughout the stated scope), `simplified` (name what was omitted and what causal relationship remains), or `fictionalised` (name the borrowed relationship and the invented value, behaviour or setting). Distinguish real parameters from game tuning. |
| `misconception`, `misconceptionSource` | Name the tempting move and the belief behind it. Prefer evidence from recurring practitioner errors, troubleshooting guides, field observations or incident reports. Write `hypothesised` until observation supports the guess. |
| `dependsOn`, `mechanic` | Reference only rules the decision needs, with `[]` for none. Describe the situation, the action on a world object, the rule's state change, the response players see and the result that state can change. |
| `verification` | For each deciding rule, name the state, replay or property test located by file and case name. |

Give players a low-cost encounter, then vary the cues or combine the rule with another constraint. Let players encounter prerequisites before a combined decision. Where the template has `design/levels.json`, link rule IDs in each relevant beat's `rules` list. Keep exact formulas and citations in design and QA. Put readable prompts and feedback at the place where they help the current action. For a larger game, assign the remaining rule families to jobs, builds, maps or encounters in the release milestones. Record the rule IDs and a representative scenario for each increment.

When adopting a compatible mechanic with an authored fill, keep title, role names, cases and rule parameters in the project content. [Material adoption](../game-anything/references/materials.md#adopt-into-the-owners-project)

Check citations and local files with `node "$(npx --no-install ga where)/modes/guided/skills/ga-domain/rule-sources.mjs" <package>`.
Add `--public` when checking a release candidate. The command reports whether it found current
independent source support. A pass on declarations alone describes only the registered references.

## 3. Review what the game does

The [domain expert](../ga-roles/roles/domain-expert.md) checks the scope and source at clarify, the deciding transitions in the greybox, and the implemented outcomes in the slice. Hand over the rule IDs, citations, claimed boundaries and the actual cases to run.

- Check the source independently. Compare the rule's conditions, exceptions, units and effective date with the implementation. Confirm that the mistake is credible and that the player can see the cues needed to avoid it.
- For each deciding rule, run the normal action path on an ordinary case, an applicable boundary or exception, and the tempting error. Assert the deciding state and the ending or other meaningful consequence. Derive the expected results from the source or independently worked cases. [Verifier pattern](references/verification.md)
- Change one deciding rule in a test copy and replay the same seed and actions. Record the changed state and outcome. Run `npx --no-install ga verify <package> --only groundTruth` for the existing internal comparison between informed play and play that makes the tagged mistake. For author-defined rules, the same seed and actions should verify the changed constraint and its consequences. The policy comparison measures decisions for games with tagged skill rules.
- Keep `qa/source-review.json` in the working package. Use `version: 1`, the current `buildDigest`
  and `runtimeDigest` from verification, and `rules` with one `{ruleId, passage, review}` row for
  every deciding or fixed rule (legacy skill rules included). The passage uses the same format as
  the concept evidence and matches the rule's registered `sourceId` and `section`. Put `builder`,
  `reviewer`, `verdict`, `reason` and `digest` inside each `review`. Run the source check again for the
  expected digest once the rest of the row is ready. If a passage is missing, disputed or unreviewed,
  report the gap at handover. Revisions to the source, rule, playable build or runtime need new review.
- Hand over the source and boundary, the current rule check result, and the scope of any measured
  human learning. For a learning claim, follow the [learning record](../../../../harness/core/schemas/rule-evidence.md#recording-a-learning-claim).
  Rule-only projects can use the same rule evidence without running a learning assessment.

Use the same shared rules in the browser and the [headless environment](../../../../harness/core/schemas/game-api.md#headless-environment-for-agent-support-version-1). State the agent capability in terms of decisions over a run. Build difficulty around those decisions, keep held-out cases separate, and expose only the evidence a player could see at that point.

See [worked rules from eight domains](references/examples.md) for bounded source claims, shortcuts and playable consequences. For a job or trade brief, [the profession map](references/professions.md) lists each role's shift, hand-offs and visible results.
