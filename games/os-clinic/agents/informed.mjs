// Informed OS clinic scheduler baseline — uses only public observation and legal actions.
export function act({ observation: obs, legal }) {
  const has = (id) => legal.some((a) => a.id === id);

  // 1. Preempt routine consultations when an urgent or critical patient waits in Active Ready (K6).
  if (has('preempt')) return 'preempt';

  // 2. If a critical-patience urgent job is at the gate and RAM allows, admit before routine dispatch!
  const urgentJobCritical = obs.jobs.some((j) => j.urgent && j.patience <= 3);
  const readyUrgent = obs.ready.some((r) => r.urgent);
  if (urgentJobCritical && !readyUrgent && has('admit')) return 'admit';

  // 3. Dispatch immediately into any free clinic room (K2, K3).
  if (has('dispatch-0')) return 'dispatch-0';
  if (has('dispatch-1')) return 'dispatch-1';

  // 4. Memory full while patients wait outside -> swap out Active Blocked lab processes first (K4).
  const someoneWaitingOut = obs.jobs.length > 0 || obs.suspReady.length > 0;
  if (obs.resident >= obs.memCap && someoneWaitingOut && has('suspend-blocked')) {
    return 'suspend-blocked';
  }

  // 5. Memory has free slot -> prioritize Activate Ready Suspended vs. urgent Job admission (K1, K5).
  if (obs.resident < obs.memCap) {
    const topSusp = obs.suspReady[0];
    const topJob = obs.jobs[0];

    if (topSusp && has('activate-ready')) {
      const jobMoreUrgent = topJob && topJob.urgent && !topSusp.urgent && topJob.patience < topSusp.patience;
      if (!jobMoreUrgent) return 'activate-ready';
    }
    if (has('admit')) return 'admit';
    if (has('activate-ready')) return 'activate-ready';
  }

  // 6. Emergency swap of routine Active Ready only when RAM full, no Blocked exists, and an urgent job is critical.
  if (
    obs.resident >= obs.memCap &&
    obs.blocked.length === 0 &&
    obs.jobs.some((j) => j.urgent && j.patience <= 4) &&
    has('suspend-ready')
  ) {
    return 'suspend-ready';
  }

  return 'tick';
}
