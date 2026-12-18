import { icon } from './icons.js'
import { playShort } from './audio.js'

// The six outlines meet at the same impact point as the two crack decals.
const shards = [
  ['0 0,32% 0,38% 30%,32% 35%,53% 61%,20% 50%,0 56%', -92, -45],
  ['32% 0,78% 0,67% 32%,69% 44%,53% 61%,32% 35%,38% 30%', -12, -73],
  ['78% 0,100% 0,100% 53%,82% 60%,71% 53%,53% 61%,69% 44%,67% 32%', 67, -32],
  ['100% 53%,100% 100%,66% 100%,68% 85%,53% 61%,71% 53%,82% 60%', 88, 35],
  ['66% 100%,24% 100%,43% 74%,53% 61%,68% 85%', -24, 51],
  ['24% 100%,0 100%,0 56%,20% 50%,53% 61%,43% 74%', -104, 30],
]
export function counterPrank(panel, available, onBreak, draw, reduced) {
  const card = panel.querySelector('#score')
  const cracks = document.createElement('div')
  cracks.className = 'cracks'
  cracks.setAttribute('aria-hidden', 'true')
  cracks.innerHTML =
    `<svg viewBox="0 0 100 100" preserveAspectRatio="none" fill="none" stroke="#4a3627" stroke-width="2">
    <path d="M32 0 38 30 32 35 53 61 43 74 24 100M53 61 69 44 67 32 78 0"/>
    <path d="M0 56 20 50 53 61 71 53 82 60 100 53M53 61 68 85 66 100"/>
  </svg>` + icon('mallet')
  let hold = null,
    time = 0,
    fragments = []
  function cancel() {
    hold = null
    cracks.remove()
  }
  function reset() {
    cancel()
    time = 0
    delete document.body.dataset.prank
    for (const { piece } of fragments) piece.remove()
    fragments = []
  }
  panel.onpointerdown = (e) => {
    if (e.button !== 0 || hold || time || !available()) return
    e.preventDefault()
    panel.setPointerCapture(e.pointerId)
    hold = { id: e.pointerId, seconds: 0 }
  }
  panel.onpointerup =
    panel.onpointercancel =
    panel.onlostpointercapture =
      (e) => {
        if (hold?.id === e.pointerId) cancel()
      }
  panel.oncontextmenu = (e) => {
    if (available()) e.preventDefault()
  }
  function split() {
    cancel()
    onBreak()
    document.body.dataset.prank = 'break'
    if (reduced.matches) return
    fragments = shards.map(([shape, dx, dy]) => {
      const piece = card.cloneNode(true)
      piece.removeAttribute('id')
      piece.classList.add('shard')
      piece.setAttribute('aria-hidden', 'true')
      piece.style.clipPath = 'polygon(' + shape + ')'
      panel.append(piece)
      return { piece, dx, dy }
    })
  }
  function tick(dt) {
    if (hold) {
      if (!available()) {
        cancel()
        return false
      }
      const before = hold.seconds
      const t = (hold.seconds += dt)
      if (t < 0.73) {
        for (const beat of [0.19, 0.46]) {
          if (before < beat && t >= beat) {
            cracks.classList.toggle('split', beat > 0.2)
            panel.append(cracks)
            if (!reduced.matches) {
              card.animate(
                [{ transform: 'translateY(3px) rotate(3deg)' }, { transform: 'none' }],
                145,
              )
              cracks.lastChild.animate(
                [{ rotate: '20deg' }, { rotate: '-56deg' }, { rotate: '20deg' }],
                270,
              )
            }
          }
        }
        return false
      }
      split()
    } else if (!time) return false
    time += dt
    const u = Math.min(1, time / 0.44)
    for (const { piece, dx, dy } of fragments) {
      piece.style.transform =
        'translate(' + dx * u + 'px,' + (dy * u + 180 * u * u) + 'px) rotate(' + dx * u + 'deg)'
      piece.style.opacity = Math.min(1, (1 - u) * 3)
    }
    const shot = time - 0.29
    playShort('run', time)
    if (shot >= 1.88) {
      reset()
      if (!reduced.matches) card.animate([{ scale: '.7' }, { scale: '1.06' }, { scale: '1' }], 210)
      return false
    }
    if (shot >= 0) {
      document.body.dataset.prank = 'escape'
      draw(shot)
    }
    return true
  }
  return {
    tick,
    reset,
    cancel,
    get active() {
      return time > 0
    },
  }
}
