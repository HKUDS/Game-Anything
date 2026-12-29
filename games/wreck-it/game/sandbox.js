import { choose } from './language.js'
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
    counter.textContent = combo.count + choose(' 连破', ' combo', ' liên phá')
    const needed = 3 - (combo.count % 3)
    if (combo.charged)
      caption.textContent = choose('重锤就绪', 'Smash ready', 'Búa nặng sẵn sàng')
    else if (combo.count)
      caption.textContent = smashCount
        ? choose('重锤 ×', 'Smashed ×', 'Búa nặng ×') + smashCount
        : choose(
            '再拆 ' + needed + ' 件充能',
            needed + ' to charge',
            'Phá thêm ' + needed + ' món để nạp',
          )
    else if (combo.best)
      caption.textContent = choose(
        '最高 ' + combo.best + ' 连破',
        'Best combo · ' + combo.best,
        'Liên phá cao nhất · ' + combo.best,
      )
    else
      caption.textContent = free
        ? choose(
            '连破 3 件 · 一锤砸一片',
            '3 combo · Area smash',
            'Liên phá 3 món · Một búa phá cả vùng',
          )
        : choose('三连破 · 获得重锤', '3 combo · Power hit', 'Liên phá ba · Nhận búa nặng')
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
