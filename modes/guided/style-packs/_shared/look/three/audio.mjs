export function createSceneAudio(load, playing, pausedByGame = () => document.documentElement.dataset.gaState === 'paused') {
  let mixer;
  let loading;
  let sequence = 0;
  let enabled = false;
  let paused = false;
  function sync() {
    if (!mixer) return;
    const suspended = pausedByGame() || document.hidden;
    if (!suspended && paused) void mixer.resume();
    if (suspended && !paused) mixer.pause();
    paused = suspended;
    mixer.setBed(playing() && !suspended);
  }
  addEventListener('ga:run-state', sync);
  document.addEventListener('visibilitychange', sync);

  return {
    async enable(value) {
      enabled = value;
      if (value) {
        loading ??= load();
        mixer = await loading;
      }
      await mixer?.setEnabled(enabled);
      sync();
    },
    occurrence() { return 'move-' + ++sequence; },
    emit(role, occurrence) { if (role) mixer?.emit({ role, occurrence }); },
    sync,
    reset() { mixer?.reset(); paused = false; sync(); },
  };
}
