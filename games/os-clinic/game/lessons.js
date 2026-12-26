// Each entry pairs a clinic decision with the corresponding scheduling concept.
// The prompts describe this simulation, not medical instructions.
(() => {
  const lessons = [
    ['admit', ['挂号后去哪儿？', '挂号给病人一个就诊号，方便追踪。进了候诊厅，还要等医生叫号。', '创建进程时，系统用进程控制块（PCB）记录编号和进度。就绪表示可以运行，还没轮到它。'],
      ['After check-in', 'A visit number links a patient to a chart. Checking in gets them in line, not into an exam room.', 'The system creates a process control block (PCB) to track a task. A ready process still needs time on the CPU.'],
      ['Po rejestracji', 'Numer wizyty łączy pacjenta z kartą. Po rejestracji pacjent czeka na swoją kolej.', 'System tworzy blok kontroli procesu (PCB), aby śledzić zadanie. Proces gotowy nadal czeka na czas procesora.']],
    ['dispatch', ['谁先看病？', '有人在等，诊室也空着，就可以叫号了。这里先叫急诊，再看谁快等不及了。', '调度器从就绪队列挑一个进程交给 CPU。拿到 CPU，进程才从就绪变成运行。'],
      ['Who goes next?', 'Call someone in when a room is free. This clinic picks urgent cases first, then those closest to leaving.', 'The scheduler picks a ready process. Only when it gets a CPU does it start running.'],
      ['Kto idzie następny?', 'Gdy gabinet jest wolny, zawołaj kogoś z kolejki. Ta przychodnia najpierw obsługuje przypadki pilne, potem osoby bliskie odejścia.', 'Planista wybiera proces z kolejki procesów gotowych. Dopiero po przydzieleniu procesora zaczyna on działać.']],
    ['io-block', ['等报告，要留着诊室吗？', '病人去化验，医生可以先看别人。等报告和看诊就能交错进行。', '进程等待读写结果时会阻塞。一个 CPU 也能切换任务，让多个任务交替向前推进，这叫并发。'],
      ['Keep the room free', 'While the lab works, the doctor can see another patient. One doctor can make progress on several visits.', 'A process waiting for input or output is blocked. One CPU can switch to another task. This is concurrency.'],
      ['Zwolnić gabinet?', 'Podczas badania lekarz może przyjąć inną osobę. Jeden lekarz może na zmianę zajmować się kilkoma pacjentami.', 'Proces oczekujący na zakończenie operacji wejścia-wyjścia jest zablokowany. Jeden procesor może przełączać zadania. To współbieżność.']],
    ['io-wake', ['拿到报告就能进诊室吗？', '拿到报告后要等医生叫号复诊。医生还在忙，就先排队。', '读写完成后，阻塞的进程回到就绪队列。只有再次被调度，才会运行。'],
      ['Results are in', 'The patient can now return for follow-up. They still need to wait for a doctor.', 'Completed I/O makes a process ready again. It runs when the scheduler selects it.'],
      ['Wyniki są gotowe', 'Pacjent może wrócić na kontrolę, ale nadal musi czekać na lekarza.', 'Po zakończeniu operacji wejścia-wyjścia zablokowany proces wraca do kolejki procesów gotowych. Ruszy, gdy wybierze go planista.']],
    ['parallel', ['两间诊室一起忙', '两位医生同时看不同的病人。多开一间空房不够，还要有人接诊。', '两个核心在同一时刻各执行一个任务，这叫并行。它和一位医生交替看病不同。'],
      ['Two visits at once', 'Two doctors see different patients at the same time. An empty second room alone would not help.', 'Two cores executing tasks at the same time is parallelism. Compare that with one doctor switching between visits.'],
      ['Dwie wizyty naraz', 'Dwóch lekarzy jednocześnie przyjmuje różne osoby. Sam wolny drugi gabinet nie wystarczy — potrzebny jest też lekarz.', 'Równoległość oznacza wykonywanie zadań w tym samym czasie przez dwa rdzenie. Porównaj to z jednym lekarzem, który na zmianę zajmuje się kilkoma osobami.']],
    ['preempt', ['急诊来了怎么办？', '游戏里，医生先记下普通病人的看诊进度，再接急诊。记得回来接着看。', '高优先级任务可以抢占 CPU。系统保存原进程的运行现场，下次从停下的地方继续。'],
      ['An urgent arrival', 'In the game a routine visit pauses for an urgent one. Its chart preserves the progress. Remember to resume it.', 'A higher-priority task can preempt a running process. The system saves its context so it can resume later.'],
      ['Pojawia się pilny przypadek', 'W grze zwykła wizyta zostaje wstrzymana, aby przyjąć pilnego pacjenta. Karta zachowuje postęp — pamiętaj, by wrócić do wizyty.', 'Gdy pojawia się zadanie o wyższym priorytecie, system może wywłaszczyć bieżący proces. Zapisuje jego kontekst, aby później wznowić pracę.']],
    ['outside', ['座位满了怎么办？', '去院外等可以让出座位，挂号记录还在。要分清谁在等报告，谁只等叫号。', '这里用座位代表内存。进程挂起后可以腾出内存，仍要区分等待事件和已经就绪两种状态。'],
      ['A full waiting room', 'Waiting outside frees a seat without losing the chart. Some people still need results. Others just need a doctor.', 'Seats represent memory. A suspended process can free memory. It may still be blocked or already ready.'],
      ['Pełna poczekalnia', 'Czekanie na zewnątrz zwalnia miejsce, a karta pozostaje. Jedni czekają na wyniki, inni tylko na lekarza.', 'Miejsca oznaczają pamięć. Zawieszony proces może zwolnić pamięć, ale nadal może być zablokowany albo gotowy.']],
    ['return', ['回来后该去哪儿？', '把病人叫回来前先看报告。报告已出就可以候诊，还没出就继续等化验。', '调回内存叫激活。等待的事件已完成就回到就绪状态，否则仍然阻塞。'],
      ['Coming back inside', 'Check the chart. Someone with results can queue for a doctor. Someone without results still waits for the lab.', 'Reactivating a suspended process returns it to memory. It is ready only if the event it needed has happened.'],
      ['Powrót do środka', 'Sprawdź kartę. Osoba z wynikami może czekać na lekarza, a osoba bez wyników nadal czeka na laboratorium.', 'Aktywacja przywraca zawieszony proces do pamięci. Jest gotowy tylko wtedy, gdy zaszło oczekiwane zdarzenie.']],
    ['done', ['看完一位病人', '这次就诊结束，医生和座位都能留给下一位。留意还有谁在院外。', '进程结束后，系统回收它占用的资源。完成与暂时等待是两件事。'],
      ['A completed visit', 'The doctor and the seat are free for another patient. Check who is waiting outside.', 'When a process terminates, the system reclaims resources. Finishing is different from waiting.'],
      ['Wizyta zakończona', 'Lekarz i miejsce są wolne dla kolejnej osoby. Sprawdź, kto czeka na zewnątrz.', 'Po zakończeniu procesu system odzyskuje zajmowane zasoby. Proces oczekujący na zdarzenie nadal może ich potrzebować.']],
  ];
  const topics = Object.fromEntries(lessons.map(([key, zh, en, pl]) => [key, { 'zh-CN': zh, en, pl }]));
  window.ClinicLessons = topics;
})();
