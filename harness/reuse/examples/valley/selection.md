# 下架源码筛选

核对了原目录中 44 个 MIT 条目。37 个提取包按原 SHA-256 校验，7 个独立示例检查的是公开入口文件。20 个条目用于当前片段，另 24 个保留在原备份。仅复用某个函数时不重复计入它所属的整作模拟器。

18 个回合包用原 turn.mjs 和 mechanic.mjs，在默认种子 1000 下逐个重新开局，执行每一个合法首步，记录动作数与去除 log、_rng 后的不同快照数。此项检验只覆盖首步。单一首步可能是教程。取舍另看能否抽出独立决策、玩家是否看得到后果，以及是否已由同源组件覆盖。

| 原始包 | 首步 / 快照 | 使用位置或保留理由 |
| --- | --- | --- |
| play-scheduler | — | [已用](../../community/playcraft/scheduler.mjs) 茶屋，插单保留制作进度 |
| motion-glider | — | [已用](../../community/hub-glider/glider.mjs) 飞行，转弯时损失高度 |
| stage-rain | — | 保留原包 · 雨滴和溅水依赖 Three.js 着色器，适合有地面的雨景 |
| stage-camera | — | 保留原包 · 需要透视相机和明确的前后机位 |
| stage-mist | — | 保留原包 · 输出三维密度纹理，仍需体渲染才能看见雾 |
| sound-chiptune | — | [已用](parts/music.mjs) 开局短乐句 |
| sound-cues | — | [已用](parts/cues.mjs) 选择、警报和结算提示音 |
| auto-os-clinic-c44340af1bdd | 2 / 2 | 保留原包 · 完整诊所流程与插单重合，保留其并发和挂起规则 |
| auto-os-clinic-390551000e88 | — | 保留原包 · 屏幕外目标投影，此处目标都在画面内 |
| auto-ai-under-the-hood-65ec34822c4d | 1 / 1 | 保留原包 · 需要卡牌内容和工具回合，引导期只有一个选择 |
| auto-bridge-9da1ee323140 | 4 / 4 | [已用](parts/truss.mjs) 渡河，桁架求解与失效位置 |
| auto-bridge-5559ae59176e | — | [已用](../../community/hub-truck-loads/behavior.mjs) 渡河，前后轴分别压在相邻节点上 |
| auto-circuits-009694e97574 | 3 / 3 | [已用](parts/lamps.mjs) 点灯，支路电流和电压 |
| auto-ecology-f03b80fe47b3 | 4 / 4 | 保留原包 · 种群变化跨季节，适合长期生态抉择 |
| auto-genetics-48def375e1ad | 3 / 3 | 保留原包 · 遗传订单需连续保留多代花株与亲本 |
| auto-glider-67b093d0d446 | 4 / 4 | 保留原包 · 长航程和对手策略，短关只复用独立飞行模块 |
| auto-glider-59e616b70184 | — | 保留原包 · 角度插值，仅在跨越角度边界时需要 |
| auto-glider-0ca771045188 | — | 保留原包 · 速度优化适合能控制空速的关卡 |
| auto-glider-84a965c2e84e | — | [已用](../../community/hub-thermal-climbs/behavior.mjs) 飞行，统计独立爬升段 |
| auto-glider-79dad2e75e96 | — | [已用](../../community/hub-strength/behavior.mjs) 飞行，暖流生命周期和黄昏衰减 |
| auto-glider-acc79357a73d | — | [已用](../../community/hub-ground/behavior.mjs) 飞行，跑道和山脊高度 |
| auto-hanzi-366a6c4ba5ad | 4 / 4 | [已用](parts/type.mjs) 活字，原题架、干扰项与错误反馈 |
| auto-harmony-debd5045714a | 4 / 4 | 保留原包 · 和声判分需要玩家能试听并修改声部 |
| auto-monetary-d416dc17e727 | 3 / 3 | 保留原包 · 政策反馈需展示跨月滞后 |
| auto-monetary-fe3e7aa2f72c | — | 保留原包 · 坐标写死在原地图 |
| auto-objection-1c3e04e6386d | 1 / 1 | 保留原包 · 依赖整套证据和证词，开局只有一个选择 |
| auto-orbit-eae33452ac00 | 4 / 4 | 保留原包 · 多段变轨与燃料规划，短关只取两个独立轨道函数 |
| auto-orbit-525e967b5549 | — | [已用](parts/transfer.mjs) 入轨，转移耗时 |
| auto-orbit-8f4624622085 | — | [已用](../../community/hub-solve-kepler/behavior.mjs) 入轨，椭圆上的位置 |
| auto-pharma-d981c1bee797 | 4 / 4 | 保留原包 · 依赖原作的病例与剂量语境 |
| auto-reaction-3931f87f3d0b | 4 / 4 | 保留原包 · 反应订单需展示物料和产率 |
| auto-sorter-6a96f17f91ce | 4 / 4 | 保留原包 · 分拣成本需展示多轮队列与缓冲区 |
| auto-traffic-25c5a7e2486e | 4 / 4 | 保留原包 · 路网流量模型与单路口车道更新的时间尺度不同 |
| adapt-traffic-2176422ce330 | — | [已用](../../community/hub-camera-kick/behavior.mjs) 断梁时镜头震动 |
| adapt-traffic-cc80c90b6b70 | — | [已用](../../community/hub-drive-lane/behavior.mjs) 路口，跟车与停车 |
| auto-traffic-8cce8520b3ff | — | [已用](../../community/hub-greens/behavior.mjs) 路口，分配绿灯时间 |
| adapt-traffic-9dbcf8e3400b | — | [已用](../../community/hub-spark-burst/behavior.mjs) 断裂时溅出的火花 |
| auto-triage-1350ab7a5ee1 | 2 / 2 | 保留原包 · 分诊依赖病床、候诊与诊疗事件 |
| auto-weather-a61b753cc56e | 3 / 3 | 保留原包 · 天气推断需要连续多日的线索 |
| auto-wreck-it-97e4649ca29c | — | 保留原包 · 位移系数绑定原动作时长 |
| auto-wreck-it-5c9550fa72a8 | — | [已用](../../community/hub-smootherstep/behavior.mjs) 活字，合拢两枚字模 |
| auto-wreck-it-edfb2f37169e | — | [已用](../../community/hub-contains/behavior.mjs) 点选商铺与暖流 |
| auto-wreck-it-6f03bf8efa17 | — | [已用](../../community/hub-ease-at/behavior.mjs) 渡河，失效后的桥面下沉 |
| auto-wreck-it-eebd88441829 | — | 保留原包 · 攻击节拍需配合具体动作与接触时刻 |
