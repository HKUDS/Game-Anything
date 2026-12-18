// Wall-clock time, independent of frame rate, slow motion and physics settling.
export const limitMs = 30_000
export class Trial {
  constructor(limit = limitMs) {
    this.limit = limit
  }
  start = null
  duration = null
  startOnHit(now) {
    this.start ??= now
  }
  elapsed(now) {
    return (
      this.duration ?? (this.start === null ? 0 : Math.min(this.limit, Math.max(0, now - this.start)))
    )
  }
  stop(now) {
    this.duration = this.elapsed(now)
  }
  result(score, previousMs = 0) {
    if (!score || this.duration === null) return null
    return { score, centis: Math.ceil((previousMs + this.duration) / 10) }
  }
}

export function better(run, record) {
  return (
    !!run &&
    (!record || run.score > record.score || (run.score === record.score && run.centis < record.centis))
  )
}

export function describe(run) {
  return run.score.toLocaleString('en-US') + ' 分 · ' + (run.centis / 100).toFixed(2) + ' 秒'
}

// Reference number of NEW wall/post breaks per round. Price each chunk at
// that round's multiplier, keeping the actual targets fixed even after overscoring.
const budgets = {
  0: [4, 3, 4],
  1: [5, 3, 3],
  5: [4, 3, 3],
  2: [6, 4, 4],
  6: [6, 4, 4],
  7: [6, 4, 4],
  8: [7, 5, 5],
  9: [9, 6, 7],
  4: [7, 5, 5],
}
export function targetScore(model, stage) {
  let total = 0,
    n = 0
  for (let k = 0; k < stage; k++)
    for (let j = 0; j < budgets[model.index][k]; j++) total += (100 + 50 * n++) * (k + 1)
  return total
}
export function wallsNeeded(model, gap, stage) {
  let n = 0
  const count = model.structureCount
  while (gap > 0) gap -= stage * (100 + 50 * (count + n++))
  return n
}
