# 取石对弈

从仓库根目录启动下方命令，打开输出的网址。可在网址末尾添加 `?lang=zh-CN` 或 `?lang=en`。

默认四行各有 3、4、5、7 颗石头，由玩家先手。每次从一行中取至少一颗，取走最后一颗即胜。点击一颗石头可选中它及该行右侧所有石头，确认取走后电脑会自动应战。换行会替换选择，点击原先的起始石可以取消。

“新对局”可设置 2 至 6 行，每行 1 至 9 颗，并可选择先手。悔棋会回到玩家上次出手前，包括撤销电脑的应手。复盘可重试错过必胜机会的那一步。

电脑按普通尼姆博弈的规则计算。若各行数量的异或和 x 非零，选择能把 n 减到 n XOR x 的行，保证应手后异或和为零。x 为零时，任何合法走法都会给对手必胜机会，电脑选择使对手必胜走法最少的一步，同等条件下优先少取。

项目代码采用 MIT 许可。山水背景由 OpenAI 图像生成工具绘制，人物与石头用 SVG 和 Canvas 绘制。书法字形为 Ma Shan Zheng 的子集，使用 SIL OFL 1.1，随附于 game/OFL.txt。

## Riverstone Nim

From the repository root run `node harness/cli/ga.mjs serve games/stone-nim`. Open the printed URL. Append `?lang=en` for English or `?lang=zh-CN` for Chinese.

Remove any positive number from one row. Take the last stone to win. Tap a stone to select it and the stones to its right, then confirm with Take. Undo restores the position before your last move, including the CPU response.

New game lets you choose 2–6 rows, 1–9 stones per row and the first player. The CPU plays optimal normal Nim. A review after a loss lets you retry the first missed winning move when one exists.
