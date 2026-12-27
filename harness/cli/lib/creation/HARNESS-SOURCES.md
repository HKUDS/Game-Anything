# Browser development references

These are design references. The implementation and test cases are local. No upstream game assets, templates, prompts or scripts are redistributed.

- [OpenGame](https://github.com/leigest519/OpenGame/tree/c9bea37786af524bf3bbe802f2b67d23816fa5c0/agent-test/debug-skill) (Apache-2.0). Preserve a failure signature, cause, correction and regression case. As in OpenGame-Bench, separate technical execution, visual inspection and player judgment. No upstream score is computed.
- [Claude-Code-Game-Studios](https://github.com/Donchitos/Claude-Code-Game-Studios/blob/abc0de79d6ceb0b5d7aa693945849b3937afbe6a/.claude/skills/prototype/SKILL.md) (MIT). A single HTML folder can be played and captured before metadata exists.
- [awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills/tree/4a1a306d4edd3b7668012d3f5a2849246ed5be10/skills) (Apache-2.0). Use physical inputs, trace and screenshot together. Preserve each run separately.
- [novel-to-game](https://github.com/zenstory-ai/novel-to-game/blob/214d8baa97a5a0ae16a054d56ada3d7834a5cb93/skills/game-qa/references/blind-playtest-method.md) (MIT). Give a new player a private build, physical controls and pictures. Return evidence to the author for replay.
- [godogen](https://github.com/htdt/godogen/blob/07eaa1d11e82dc15bfdee1fcda994ec09cb6d965/skills/engine-guide/threejs.md) (MIT). Inspect browser rendering, recognize engine resources and capture the displayed viewport. Only the browser adapter is covered here.

## Design and review methods

The same five revisions above were reviewed for the optional craft references. Game-Anything's questions, printmaking exercise and code are original. The following paths document the source of the methods for maintainers.

| Repository | Material examined | Application |
| --- | --- | --- |
| OpenGame | agent-test/template-skill classifier, example level manager and game-over scene, debug recorder | Match reusable behavior to the interaction and exercise restart transitions. |
| Claude-Code-Game-Studios | design-review, balance-check, playtest-report, cut, ux-review, vertical-slice, design document guide, review receipts | Compare a risky assumption against player behavior. Isolate omissions and costs before removing features. |
| awesome-gamedev-agent-skills | camera-systems, game-feel, input-systems, game-ui-ux, level-design, game-loop playtesting, platformer and tower-defense tuning scripts | Check the sightline before commitment, challenge a simple rule with a different situation and retest an unfamiliar case. |
| novel-to-game | game-design concept, world and narrative references, game-qa, sample design and minimal evidence verification | Carry a witnessed action into a later response and distinguish first understanding from learned behavior. |
| godogen | engine-guide, asset-gen motion guidance and frame loop detection | Examine adjacent frames, contact and recovery at game speed. |
