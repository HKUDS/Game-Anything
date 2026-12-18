import { english } from './language.js'
const windowSeconds = 3
// Charge survives a gap between chains. The next successful impact consumes it.
export class Combo {
  constructor() {
    this.reset()
  }
  reset() {
    this.count = 0
    this.best = 0
    this.remaining = 0
    this.charged = false
  }
  tick(delta) {
    this.remaining = Math.max(0, this.remaining - delta)
    if (!this.remaining) this.count = 0
  }
  breakItem() {
    this.count++
    this.best = Math.max(this.best, this.count)
    this.remaining = windowSeconds
    this.charged = this.count % 3 === 0
  }
}
export function sandboxEffects() {
  const combo = new Combo()
  const badge = document.getElementById('combo')
  const caption = badge.querySelector('b')
  const bar = badge.querySelector('i')
  const counter = badge.querySelector('strong')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let smashCount = 0
  const button = document.getElementById('use')
  let free = false
  function refresh() {
    badge.classList.toggle('hot', combo.charged)
    badge.dataset.charge = combo.charged ? 3 : combo.count % 3
    badge.classList.toggle('smashResult', !!smashCount)
    button.classList.toggle('hot', combo.charged)
    counter.hidden = !combo.count
    counter.textContent = combo.count + (english ? ' combo' : ' 连破')
    const needed = 3 - (combo.count % 3)
    if (combo.charged) caption.textContent = english ? 'Smash ready' : '重锤就绪'
    else if (combo.count)
      caption.textContent = smashCount
        ? (english ? 'Smashed ×' : '重锤 ×') + smashCount
        : english
          ? needed + ' to charge'
          : '再拆 ' + needed + ' 件充能'
    else if (combo.best)
      caption.textContent = english ? 'Best combo · ' + combo.best : '最高 ' + combo.best + ' 连破'
    else
      caption.textContent = free
        ? english
          ? '3 combo · Area smash'
          : '连破 3 件 · 一锤砸一片'
        : english
          ? '3 combo · Power hit'
          : '三连破 · 获得重锤'
    bar.style.transform = 'scaleX(' + combo.remaining / windowSeconds + ')'
  }
  function reset(active, sandbox = false) {
    free = sandbox
    combo.reset()
    badge.hidden = !active
    smashCount = 0
    refresh()
  }
  function tick(delta) {
    if (!combo.remaining) return
    combo.tick(delta)
    if (smashCount && combo.remaining < windowSeconds - 1.1) {
      smashCount = 0
      refresh()
    } else if (!combo.remaining) refresh()
    else bar.style.transform = 'scaleX(' + combo.remaining / windowSeconds + ')'
  }
  function hit(extras) {
    combo.breakItem()
    smashCount = extras ? extras + 1 : 0
    refresh()
    if (!reduced.matches)
      counter.animate(
        [
          { transform: 'translateY(2px) scale(.92)' },
          { transform: 'translateY(-2px) scale(1.16)', offset: 0.38 },
          { transform: 'none' },
        ],
        { duration: 235, easing: 'ease-out' },
      )
  }
  function setArea(active) {
    if (active !== free) {
      free = active
      refresh()
    }
  }
  return { reset, tick, hit, combo, setArea, refresh }
}
