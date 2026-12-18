# WRECK IT!

Run `node harness/cli/ga.mjs serve games/wreck-it` from the repository root. Open the local URL in a WebGL 2 browser. Use `?lang=en` or `?lang=zh-CN`. For the standalone game without the integration layer, open `game/index.html` over HTTP.

Choose Contracts, press Play and confirm. In Corner Café remove two columns and three walls while keeping the floors stable. Tap once to hit a part, or hold until it breaks. Drag the scene to orbit. Use X for the support preview, V to walk, Z to undo, R to restart and Esc to pause. Submit the contract when both objectives are met. Replay or move to the next building.

选择「改造委托」，点「开始游戏」并确认。街角咖啡馆要求拆两根柱子和三面墙。点按挥锤，长按连续敲击，拖动空白处旋转。点透视查看受力范围，保持楼板稳定再验收。成功后可以重玩或进入下一关。限时生存和破坏沙盒保留原有操作。

Survival and Sandbox remain player modes. Agent evaluation covers Contracts. See env-card.md for the difference between the static planner and live simulation. This toy model is for play and must never guide building work.
