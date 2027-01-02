# Who's Next

From the Game-Anything checkout, run `node harness/cli/ga.mjs serve games/triage` and open the printed URL.
Add `?lang=en` or `?lang=zh-CN` to pick the language (the 中文 / EN button switches it mid-shift), and
`?seed=7` for a different night. `?fast=1` skips animation for agents.

**Challenge a friend** on the result screen makes a link to the same night with your score to beat
(`?seed=7&beat=12`). On a phone it opens the share sheet; elsewhere it copies the link.

You are the triage nurse on a night shift. Walk-ins sit in the lit chair one at a time. Tap the yellow
**Assess patient** tag to hear what is wrong and read the likely orders. Then clip a wristband with the
five-level emergency triage algorithm (ESI v5):

1. **Save now**: they need a lifesaving intervention (won't wake up, not breathing right, airway closing, shock).
2. **Can't wait**: high risk (chest pain, stroke signs, possible ectopic pregnancy, fever on chemotherapy,
   suicidal), new confusion, or severe pain from inside the body (kidney stone, sickle cell crisis).
3. **2+ kinds** of help: count resource *types*, not items. If 2+, take vitals first: heart over 100,
   breaths over 20 or oxygen under 92 makes it a 2.
4. **1 kind** of help.
5. **None**: no hospital help (pills, splints, slings, tetanus shots, simple dressings and quick bedside
   tests do not count).

Talking is free; vitals and waiting cost five minutes. Bands 1 and 2 cost ten minutes, because you walk
them back yourself. Banded patients wait on the bench for a bed in resus, acute or fast track. A patient
crashes if they wait in line too long for their true level, if the wrong band sends them to the wrong queue,
or if a level-1 patient does not get resus at once. Two crashes and the charge nurse takes the desk.
People in line show how long they have waited (a … bubble, then a red !). The families on the back seats
are scenery, not patients.

| Input | Action |
| --- | --- |
| Click the yellow tag, Enter or Space | Assess the patient in the chair |
| Take vitals button or V | Take vitals (5 min) |
| Band buttons or 1–5 | Clip that ESI band |
| Wait 5 min or W | Let the clock run |

This is a game built on a simplified version of a real triage algorithm. It is not medical advice and not
a triage training tool. Rules source: the emergency nursing association, *the triage handbook*,
5th edition (2023), Figure 2-2, Chapters 3, 5 and 6 (`design/knowledge.json` lists pages).

# 下一位

在 Game-Anything 仓库运行 `node harness/cli/ga.mjs serve games/triage`，打开终端显示的链接。网址末尾加
`?lang=zh-CN` 或 `?lang=en` 选择语言（游戏中的 中文 / EN 按钮可随时切换），`?seed=7` 换一个夜班。

结算页的「向好友发起挑战」会生成同一夜班的链接，并带上你的成绩（`?seed=7&beat=12`）。手机上打开系统分享，其他设备复制链接。

你是夜班分诊护士。来诊的人一个个坐到灯下的椅子上。点黄色的「查看患者」，听他说哪里不舒服，看预计医嘱。
然后按急诊严重度指数（ESI 第5版）夹腕带：

1. **立即抢救**：需要马上抢救（叫不醒、呼吸不对、气道肿、休克）。
2. **不能等**：高风险（胸痛、中风征象、可能宫外孕、化疗后发烧、想轻生）、新出现的意识混乱，或身体内部引起的剧痛（肾结石、镰状细胞危象）。
3. **两类以上**帮助：数的是资源的“类”，不是项目数。两类以上先测生命体征：心率超100、呼吸超20或血氧低于92，就升为2号。
4. **一类**帮助。
5. **不需要**医院的帮助（口服药、夹板、吊带、破伤风针、简单包扎和床旁快检都不算）。

问话不花时间；测生命体征、等待各花5分钟；1、2号要你亲自送进去，花10分钟。夹好腕带的人在长椅上等抢救室、急症区或快诊区的床位。
排队太久、腕带夹错进了错的队列，或者1号患者没能马上进抢救室，患者就会恶化。恶化两人，护士长接手分诊台。
排队的人头上的气泡显示等了多久（先是“…”，等太久变成红色“!”）。后排座椅上的家属只是背景，不是患者。

| 操作 | 效果 |
| --- | --- |
| 点黄色标签、Enter 或空格 | 查看椅子上的患者 |
| 「测生命体征」按钮或 V | 测生命体征（5分钟） |
| 腕带按钮或 1–5 | 夹对应的 ESI 腕带 |
| 「等5分钟」或 W | 让时间走 |

这是一款基于真实分诊算法简化版的游戏，不是医疗建议，也不是分诊培训工具。规则出处：美国急诊护士协会（the source association）
《急诊严重度指数手册》第5版（2023），图2-2及第3、5、6章（页码见 `design/knowledge.json`）。
