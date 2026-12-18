# Native workflow

Run `ga start <dir> "<request>" --mode native`. The directory contains only the
request, manifest and workflow state. Implement the game directly. Resume with
`ga next <dir>`. Start another round with the owner's exact change after delivery.

For new projects share the unverified `ga serve <dir> --json` link as soon as
the first loop works. Skip verification for local play unless requested.
Continue building the remaining content. Use `ga next <dir> --all` for formal delivery.

- Set title, genre, entry (for example game/index.html), knowledgeGoal and look in
  ga.json. [Game API](../../harness/core/schemas/game-api.md) describes the browser
  and replay contract. Publish window.__GA_READY__ = false before exposing the
  API during asynchronous startup. Set it true after painting and enabling controls.
- Preserve userWords in requirements.json. Add requirements with id R1, R2, text,
  source, exact quote for user requirements and check.kind (play, visual or state).
  Set frozen to true. Source the deciding rules in design/knowledge.json.
- For formal delivery check `ga serve`, `ga shots --opening`, `ga record --losing` and
  `ga verify --only launch,render,input` with the project directory after the command.
  Keep local assets and their licences. Document qa/audio-route.json including
  a quiet route for deliberate silence. Check performance against the target device.
- For trainable games implement the [environment contract](../../harness/agent-api/docs/RL_STANDARD.md).
  Record capability, task, publicInputs, legalActions, shortcut, terminalWitness, limits
  and caseFamilies with measured samples in qa/environment.json. Run
  `ga verify <dir> --only env --details` to derive the environment card.
- For a requested score set ga.json audio.music to true. Enable loudness in the route,
  supply design/music-cues.json, qa/ceremonies.json and a representative 60 second mix.
  Compare a recording with sound and a muted replay. Check anticipation, impact, camera,
  cue alignment, silence and recovery. Preserve the reviewer's observations.
- Run `ga session review <dir> --host manual` and `ga session blind <dir> --host manual`.
  Follow each independent ticket and import with --finish. Run `ga verify <dir>`
  and `ga next <dir>` after changes. Share a preview only as a preview. Preserve the
  disclosure at handover and record the delivered link or file.
