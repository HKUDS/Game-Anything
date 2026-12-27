function swingBeat(job) {
  return (job.tick - (job.tempo.rapid ? 0 : job.approach)) % job.tempo.cycle
}
export { swingBeat };
