# Clinic Scheduler · Ages 16+

From the repository root, run `node harness/cli/ga.mjs serve games/os-clinic`. Open the printed link with `?lang=en&seed=1000`. The first shift starts at level 1 with ten patients. A second walkout or a single urgent walkout ends it. Win to unlock the next level, or add `&tier=3` to try a busier shift directly.

1. Choose **Start → Check in → Room 1 → Check in**. The first patient goes to the lab. Call another patient while the room is free. A process waiting for input can also yield the CPU.
2. Use both rooms when the second doctor arrives. If both doctors are busy, **Urgent first** can pause a routine visit. Remember to resume it. Compare parallel work and preemption in **Review**.
3. When seats fill up, someone can wait outside for results. Call them back when there is space. Getting results and getting a room are separate events, just as being ready and running are different states.

Each move advances time. Choose **Wait a turn** if everyone is busy. Click a patient to track their chart, or open **Review** at the bottom left. Neither costs a turn. Review records the first time each event occurs, with a clinic explanation and its computing counterpart. You can also read it after the shift. Use Tab and Enter to choose actions and Esc to pause. This simplified model teaches queue management, not clinical triage.

# 门诊调度室 · 建议 16 岁以上

在仓库根目录运行 `node harness/cli/ga.mjs serve games/os-clinic`，打开打印的网址并加上 `?lang=zh-CN&seed=1000`。首局从第 1 档开始，共 10 人，第 2 人超时离开或任一急诊超时离开时失败。通关后可以进阶，也可以加上 `&tier=3` 直接试试繁忙班次。

1. 依次点「开始 → 挂号 → 进1号诊室 → 挂号」。第一位病人去化验了，趁诊室空出来叫下一位。电脑里的进程等数据时，CPU 也能先处理其他任务。
2. 第二位医生到岗后，试试让两间诊室同时看病。两边都忙时，可以让急诊先看，记得回来接着看原来的病人。点开「复盘」比较并行和抢占。
3. 座位满了，可以安排病人到院外等报告，有空位时再叫回来。拿到报告和轮到看诊是两件事，正如就绪和运行是两种状态。

每次安排都走一步。大家都在忙时点「等一会儿」。点病人看病历，点左下角「复盘」对照门诊流程和计算机原理，都不消耗步数。每种事件第一次发生时会记入复盘，结算时也能回看。用 Tab 和回车选操作，Esc 暂停。这是简化的排队模拟，不能用来判断真实病情的轻重缓急。

# Dyżur w przychodni · od 16 lat

W katalogu głównym uruchom `node harness/cli/ga.mjs serve games/os-clinic`, otwórz adres podany w terminalu i dodaj `?lang=pl&seed=1000`. Pierwszy dyżur zaczyna się na poziomie 1 i obejmuje 10 pacjentów. Dyżur kończy się porażką, gdy odejdzie dwóch zwykłych pacjentów lub jeden z pilnym przypadkiem. Po wygranej możesz przejść wyżej lub dodać `&tier=3`, aby od razu zagrać na trudniejszym poziomie.

1. Wybierz **Rozpocznij → Zarejestruj → Gabinet 1 → Zarejestruj**. Pierwszy pacjent idzie do laboratorium, więc gdy gabinet się zwolni, zawołaj następną osobę. Proces oczekujący na wejście-wyjście może oddać procesor innemu zadaniu.
2. Gdy pojawi się drugi lekarz, użyj obu gabinetów jednocześnie. Jeśli oba są zajęte, opcja **Najpierw pilny** wstrzyma zwykłą wizytę. Pamiętaj, aby ją później wznowić. Otwórz **Powtórkę**, aby porównać równoległość z wywłaszczeniem.
3. Gdy zabraknie miejsc, wyślij pacjenta na zewnątrz. Zawołaj go z powrotem, gdy miejsce się zwolni. Otrzymanie wyniku i przydzielenie gabinetu to osobne zdarzenia — tak jak stan gotowy i wykonywanie procesu.

Każdy ruch przesuwa czas o jeden krok. Gdy wszyscy są zajęci, wybierz **Poczekaj turę**. Kliknięcie pacjenta pokazuje jego kartę procesu, a **Powtórka** porównuje przebieg w przychodni z działaniem systemu operacyjnego. Możesz to zrobić bez straty tury. Tab i Enter wybierają akcje, Esc wstrzymuje grę. Symulacja służy wyłącznie do nauki planowania procesów.
