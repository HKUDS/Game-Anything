# Pencil Line Express

Run `npx --no-install ga serve .` from the package directory and open the printed URL. Any static
server serving `game/index.html` works. Add `?lang=en` or `?lang=zh-CN` to choose the language,
`?seed=N` to reproduce a line.

Drag the pencil tip (or click a dot) to set the train's speed four seconds ahead. The train moves
exactly the area under your speed line: one grid square is 4 s × 2 m/s = 8 m. Stop on the chalk
mark before the timetable runs out. Speed limits apply on hatched stretches of track, red signals
clear at a printed second, and a line steeper than the service brake spills the tea. Overrunning,
speeding, passing a red signal or running late each tear out a ticket; tear all three on one leg
and the run ends. Every station issues three fresh tickets, but the Clocktower only honours the run
with 9 stars from precise stops (gold 3, silver 2, bronze 1). Keyboard: ↑/↓ choose the next speed, Enter commits, Space holds the current speed, Esc pauses.

# 铅笔快车

在游戏包目录运行 `npx --no-install ga serve .`，打开终端显示的链接。网址末尾加 `?lang=zh-CN`
或 `?lang=en` 切换语言，加 `?seed=N` 重现同一条线路。

拖动笔尖（或点圆点）设定火车四秒后的速度。火车走的距离正好是速度线下面的面积：一格是
4 秒 × 2 米/秒 = 8 米。在时刻表到点前停在粉笔记号上。斜线路段有限速，红灯在标出的秒数转绿，
比常用刹车更陡的线会把茶洒出来。冲出站台、超速、闯红灯或晚点都会撕掉一张车票，同一段撕光三张就结束；每站发三张新车票，
但钟楼站要 9 颗星（金 3、银 2、铜 1）才算跑完全线。
键盘：↑/↓ 选下一个速度，Enter 确认，空格保持速度，Esc 暂停。
