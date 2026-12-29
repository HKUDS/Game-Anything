import {
  bindLanguage,
  choose,
  english,
  englishHelp,
  en,
  nextLanguage,
  t,
  vi,
  vietnamese,
  vietnameseHelp,
} from './language.js'
import { waves, excite, calm, drops, revealSettlement } from './quake.js'
import { Trial, better, targetScore } from './trial.js'
import { plan } from './plans.js'
import { swingBeat, planStrike } from './strike.js'
import { sandboxEffects } from './sandbox.js'
import { counterPrank } from './prank.js'
import { endings } from './shorts.js'
import {
  ready,
  Model,
  pitch,
  dt,
  campaign,
  sites,
  missions,
  partName,
  strength,
  bearing,
  supportFloor,
} from './physics.js'
import { stage } from './stage.js'
import { icon } from './icons.js'
import { paintKey, paintPauseTools, keyFace, toolSymbol } from './tool-art.js'
import { paintMenu } from './menu-art.js'
import { enable, cue, crash, knock, strain, mix, playShort, stopShort } from './audio.js'
paintMenu()
paintPauseTools()
document.querySelectorAll('.gameKey').forEach((button) => paintKey(button))
const setLanguage = bindLanguage()
try {
  setLanguage(localStorage.getItem('wreck-language'))
} catch {
  setLanguage()
}
const pair = (zh, en, viText) => ({ zh, en, vi: viText })
const local = (value) => (typeof value === 'string' ? t(value) : choose(value.zh, value.en, value.vi))
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)')
const $ = (id) => document.getElementById(id)
const titles = []
campaign.forEach((site, n) => (titles[site] = missions[n][0]))
titles[3] = '俱乐部'
titles[4] = '实验室'
const canvas = $('world'),
  modal = $('modal')
let world
try {
  world = stage(canvas)
} catch (e) {
  $('loading').textContent = t('无法启动 3D 画面，请开启浏览器硬件加速后刷新')
  throw e
}
let m,
  site,
  phase,
  chosen,
  hover,
  pointer,
  warning,
  xray = false,
  floor = 0
let timer = 0,
  frames = [],
  movie = 0,
  recordTick = 0,
  oldY = [],
  speed = 1,
  gravity = 14,
  streak = 0,
  round = 1
let sound = true,
  music = true,
  save = {}
try {
  save = JSON.parse(localStorage.getItem('last-column-v1') || '{}')
  sound = save.sound !== false
  music = save.music ?? sound
} catch {}
function persist() {
  try {
    localStorage.setItem('last-column-v1', JSON.stringify(save))
  } catch {}
}
const walk = world.walk
const effects = sandboxEffects()
let trial,
  trialLayout = 0,
  stableTime
let labLayout = 4,
  liveTicks = 0,
  physicsClock = 0
function resumePhysics() {
  liveTicks = 1
  oldY = m.decks.map((d) => m.body(d).linvel().y)
}

const mode = () => (timed() ? 1 : sandbox() ? 2 : 0)
const levelNumber = () => campaign.indexOf(site) + 1
const count = () => m.out.length
// Opening a floor tile also removes any pieces attached to it.
const damagePercent = () =>
  (100 * m.parts.filter((i) => !m.body(i).isEnabled()).length) / m.parts.length
const points = () => m.score + streak
const timed = () => site === -2
const giantThreshold = 80
let megaEquipped = false,
  megaUpgraded = false,
  chain = null,
  freeClub = false
const challenge = () =>
  sandbox() &&
  labLayout === 3 &&
  !freeClub &&
  !m.wrecked &&
  m.out.every((id) => m.items[id].kind === 'post')
let waveTick = 0,
  roundGoal = 0,
  previousMs = 0,
  firstWeather = 1
const onTarget = () => points() >= roundGoal
const weatherId = (n = round) => (n === 3 ? 3 : n === 1 ? firstWeather : 3 - firstWeather)
const wave = (n = round) =>
  n === 3 && !m.sinkSide ? { ...waves[2], name: '神秘考验', event: '开考揭晓' } : waves[weatherId(n) - 1]
const sandbox = () => site === 4
const comboMode = () => sandbox() || timed()
const canPlay = () => phase === 'idle'
const prank = counterPrank(
  $('points'),
  () => sandbox() && !challenge() && canPlay() && !walk.active && !pointer && !atHome() && !pauseMenu.open && !modal.open,
  resetInput,
  (time) => world.drawShort(time, null, megaEquipped, megaUpgraded),
  reduceMotion,
)
const soundUI = () => {
  $('music').title = music ? t('关闭背景音乐') : t('开启背景音乐')
  $('music').setAttribute('aria-label', $('music').title)
  $('music').setAttribute('aria-pressed', music)
  $('sound').setAttribute('aria-pressed', sound)
  $('sound').title = sound ? t('关闭音效') : t('开启音效')
  $('sound').setAttribute('aria-label', $('sound').title)
}
function go(index, carry = false) {
  stopShort()
  prank.reset()
  ending = null
  delete document.body.dataset.ending
  megaEquipped = false
  megaUpgraded = false
  resetInput()
  m?.free()
  speechUntil = 0
  world.crew.waveUntil = 0
  if (index === 3) {
    labLayout = 3
    index = 4
  }
  site = index
  freeClub = false
  mix(mode(), music)
  m = new Model(
    sandbox() ? labLayout : timed() ? trialLayout : site,
    carry ? round : 1,
    timed(),
    sandbox(),
  )
  waveTick = previousMs = 0
  $('waves').hidden = !timed()
  document.body.classList.toggle('survival', timed())
  m.allowUndo = !timed()
  trial = timed() ? new Trial() : null
  roundGoal = timed() ? targetScore(m, 1) : 0
  $('quota').hidden = !timed()
  $('trial').hidden = !timed()
  document.body.classList.toggle('timed', timed())
  effects.reset(comboMode(), sandbox() && !challenge())
  liveTicks = physicsClock = acc = 0
  lastStrike = null
  risk = false
  world.load(m)
  $('scenery').dataset.building = m.site.sign
  if (!carry) {
    round = 1
    streak = 0
  }
  phase = 'idle'
  timer = 0
  chosen = hover = pointer = null
  frames = []
  floor = 0
  xray = false
  warning = false
  speed = 1
  gravity = 14
  $('result').hidden = $('prompt').hidden = $('plus').hidden = true
  $('home').classList.toggle('tall', m.site.floors >= 4)
  levelHeading()
  for (const [j, b] of [...document.querySelectorAll('nav button')].entries())
    b.setAttribute('aria-pressed', j === mode())
  update()
}
function levelHeading() {
  $('title').textContent = t(titles[m.index])
  $('level').title = comboMode() ? t('切换建筑') : t('选关')
  $('tag').textContent = comboMode() ? '' : '0' + levelNumber() + ' / 0' + campaign.length
}
function setting(id, label, value) {
  const suffix = value == null ? '' : ' ×' + value
  return `<button id="${id}" class="gameKey" aria-label="${t(label) + suffix}">
    ${keyFace(id)}${suffix ? `<b class="multiplier">${suffix}</b>` : ''}
  </button>`
}
function stageBadge(n, passed) {
  const complete = n < round || (n === round && passed)
  const event = wave(n)
  const art = n === 3 ? (m.sinkSide ? 'gravity' : 'mystery') : weatherId(n) === 1 ? 'shake' : 'wind'
  return `<span class="${complete ? 'passed' : n === round ? 'current' : ''}" aria-label="${t(event.name)} ×${n}">
    ${toolSymbol(art)}×${n}
  </span>`
}
function renderScore(score, progress, record) {
  const free = sandbox() && !challenge()
  const commission = mode() === 0
  const tallyIcon = commission ? 'coin' : free ? 'rubble' : 'star'
  const label = t(commission ? '本局金币' : free ? '已拆除' : timed() ? '累计得分' : '本局得分')
  const value = free ? count() : score
  const best = timed() ? record?.score : save[challenge() ? 3 : site] || 0
  // A first break in a large building can be less than one percent.
  const percent = progress > 0 && progress < 1 ? progress.toFixed(1) : Math.floor(progress)
  const stats = free
    ? `<small><span class="hudLabel">${t('破坏率')} </span><span class="damageMeter" aria-hidden="true"><span style="width:${progress ? `max(2px, ${progress}%)` : 0}"></span></span>${percent}%</small>`
    : `<small>${icon('prize')}<span class="hudLabel">${t('最佳')} </span>${best?.toLocaleString(choose('zh-CN', 'en-US', 'vi-VN')) ?? '—'}</small>` +
      (timed() && record
        ? `<small>${icon('clock')}${(record.centis / 100).toFixed(2)}${choose(' 秒', ' s', ' giây')}</small>`
        : '')
  const previous = $('score').querySelector('strong')?.textContent
  const formatted = value.toLocaleString(choose('zh-CN', 'en-US', 'vi-VN'))
  $('score').innerHTML =
    `<div class="tally">${icon(tallyIcon)}<span class="hudLabel">${label}</span><strong>${formatted}</strong></div>${stats}`
  if (previous && previous !== formatted && !reduceMotion.matches)
    $('points').animate([{ scale: '1.09' }, { scale: '1' }], { duration: 200, easing: 'ease-out' })
}
function goalIcon(label) {
  if (label.includes('窗')) return 'glass'
  if (label === '拆墙面') return 'wallPanel'
  return label.includes('墙') ? 'bricks' : 'wood'
}
function goal(label, n, total, leaveOne) {
  const complete = leaveOne ? n === total : n >= total
  const progress = leaveOne
    ? choose('<small>剩 </small>', '<small>Left </small>', '<small>Còn </small>') + (total + 1 - n)
    : Math.min(n, total) + '<small>/ ' + total + '</small>'
  return (
    '<div class="goal' +
    (complete ? ' complete' : '') +
    '">' +
    icon(goalIcon(label)) +
    '<div class="row"><span>' +
    t(label) +
    '</span>' +
    '<b>' +
    progress +
    '</b></div><div class="track">' +
    Array.from(
      { length: total },
      (_, i) => '<span class="' + (i < n ? 'filled' : '') + '"></span>',
    ).join('') +
    '</div></div>'
  )
}
function update() {
  const playing = canPlay(),
    done =
      (timed()
        ? trial.start !== null && onTarget()
        : challenge()
          ? count() > 0 && !liveTicks
          : m.eligible) && playing
  $('goals').innerHTML = timed()
    ? ''
    : mode() === 0
      ? m.goals.map((g, i) => goal(g.label, g.n, g.need, site === 9 && i === 0)).join('')
      : setting('gravity', '重力', gravity / 14) + setting('speed', '速度', speed)
  if (site === 9) {
    $('goals').insertAdjacentHTML(
      'beforeend',
      '<div id="floorGoals">' +
        m.upperCounts
          .map((n, i) => {
            const f = i + 1
            return `<button data-plan-floor="${f}" title="${choose(
              '查看' + m.decks[f].deck.name + '的支撑范围',
              'Show supports for ' + en(m.decks[f].deck.name),
              'Xem điểm đỡ của ' + vi(m.decks[f].deck.name),
            )}" aria-pressed="${xray && floor === f}" class="${n >= 5 ? 'complete' : ''}" ${playing ? '' : 'disabled'}>${f + 1}F ${n}/5</button>`
          })
          .join('') +
        '</div>',
    )
  }
  if (sandbox() && labLayout === 3) {
    effects.setArea(!challenge())
    $('tag').textContent = challenge() ? choose('第 ' + round + ' 轮', 'Round ' + round, 'Vòng ' + round) : ''
  }
  if (challenge()) {
    $('goals').insertAdjacentHTML(
      'beforeend',
      `<button id="jolt" class="gameKey" aria-label="${t('震一下')}"></button><small>` +
        choose(
          '剩 ' + (9 - count()) + ' 根柱 · 留一根晋级',
          9 - count() + ' left · Keep one',
          'Còn ' + (9 - count()) + ' cột · Giữ một cột để qua vòng',
        ) +
        '</small>',
    )
    paintKey($('jolt'), 'shake')
  }
  if (sandbox() && m.wrecked && playing && frames.length)
    $('goals').insertAdjacentHTML('beforeend', setting('replay', '慢放'))
  const forfeited = timed() && ['fall', 'lost', 'replay', 'missed'].includes(phase)
  const shownScore = forfeited || (challenge() && ['lost', 'replay'].includes(phase)) ? 0 : points()
  const record = save.survivalGoals?.[trialLayout]
  const progress = sandbox() ? damagePercent() : 0
  const cleanup = sandbox() && !challenge() && progress < 100 && (progress >= 60 || m.wrecked)
  if (!cleanup) megaEquipped = false
  if (progress < giantThreshold) megaUpgraded = false
  walk.reachScale = megaEquipped && megaUpgraded ? 1.5 : 1
  const upgradeReady = cleanup && progress >= giantThreshold && !megaUpgraded
  const hammer = $('mega')
  const hammerArt = upgradeReady ? 'upgrade' : megaUpgraded ? 'giant' : 'mega'
  if (hammer.dataset.art !== hammerArt) paintKey(hammer, hammerArt)
  hammer.hidden = !cleanup || !(playing || phase === 'smash')
  hammer.setAttribute('aria-label', t(upgradeReady ? '升级大锤' : megaUpgraded ? '巨型锤' : '超级大锤'))
  hammer.setAttribute('aria-pressed', megaEquipped)
  document.body.classList.toggle('equipped', megaEquipped)
  if (cleanup && playing && !walk.active)
    $('goals').insertAdjacentHTML('beforeend', setting('locate', '找目标'))
  renderScore(shownScore, progress, record)
  if (timed()) {
    $('quota').classList.toggle('met', onTarget())
    $('quotaLabel').textContent = onTarget() ? t('累计达标') : t('累计目标')
    $('quotaValue').textContent = points() + ' / ' + roundGoal
    $('quotaFill').style.transform = 'scaleX(' + Math.min(1, points() / roundGoal) + ')'
    $('pace').textContent =
      phase === 'checking'
        ? t('检查中')
        : forfeited
          ? phase === 'missed'
            ? t('未达标')
            : t('失稳')
          : phase === 'won'
            ? t('已收工')
            : walk.active
              ? shownScore + choose(' 分', ' pts', ' điểm')
              : trial.start === null
                ? t('首锤计时')
                : t('剩余时间')
    $('combo').hidden = !playing && phase !== 'smash'
    const choosing = trial.start === null
    $('weatherPick').hidden = !choosing
    $('waveStages').hidden = choosing
    for (const b of $('weatherPick').children)
      b.setAttribute('aria-pressed', Number(b.dataset.weatherId) === firstWeather)
    const passed = phase === 'next' || phase === 'won'
    $('waveStages').innerHTML = choosing ? '' : waves.map((_, j) => stageBadge(j + 1, passed)).join('')
    $('trial').hidden = forfeited || passed || phase === 'checking'
    if (phase === 'quake')
      $('pace').textContent =
        weatherId() === 3 ? t('下沉中') : weatherId() === 2 ? t('大风中') : t('震动中')
    $('pace').hidden = !walk.active && (playing || phase === 'smash')
    renderClock()
  }
  $('undo').disabled = timed() || !m.history.length || ['smash', 'won', 'replay', 'next', 'cleared'].includes(phase)
  $('view').setAttribute('aria-pressed', xray)
  $('view').disabled = ['fall', 'replay', 'lost'].includes(phase)
  $('finish').disabled = sandbox() && !challenge() ? !playing && phase !== 'lost' : !done
  const finish = $('finish')
  const label =
    sandbox() && !challenge()
      ? t('震一下')
      : timed()
        ? t('开始考验')
        : challenge()
          ? t('收工')
          : t('验收')
  const art = timed() ? 'test' : sandbox() ? (challenge() ? null : 'shake') : 'finish'
  finish.classList.toggle('gameKey', !!art)
  finish.setAttribute('aria-label', label)
  if (art) {
    if (finish.dataset.art !== art) paintKey(finish, art)
  } else {
    delete finish.dataset.art
    finish.innerHTML = icon(done ? 'check' : 'lock') + label
  }
  $('lens').hidden = !xray
  document.body.classList.toggle('walking', walk.active)
  $('overview').setAttribute('aria-pressed', !walk.active)
  $('follow').setAttribute('aria-pressed', walk.active)
  $('follow').disabled = [
    'fall',
    'replay',
    'lost',
    'cleared',
    'won',
    'next',
    'checking',
    'quake',
    'missed',
  ].includes(phase)
  $('controls').hidden = !walk.active
  $('lift').hidden = m.site.floors === 1
  $('lift').disabled = !playing
  $('lift').innerHTML = icon('lift') + (walk.f + 1) + 'F · ' + t('换层')
  $('stability').hidden = comboMode() || !count() || !['idle', 'smash', 'fall'].includes(phase)
  if (!comboMode() && phase === 'fall') showStability('楼板失稳', 'fall')
  document.body.dataset.phase = phase
  if (site === 9 && m.goals[0].n > m.goals[0].need) showStability('一楼要留 1 根，请撤回', 'risk')
}
let lastStrike,
  elapsed = 0,
  holdKey = false,
  acc = 0,
  feedback = 0,
  banked = 0
function floatText(p, text, wall = false) {
  const el = $('plus'),
    q = world.project(p)
  el.textContent = t(text)
  el.classList.toggle('wall-result', wall)
  el.style.top = (wall ? Math.max(110, Math.min(innerHeight - 140, q.y)) : q.y) + 'px'
  el.hidden = true
  void el.offsetWidth
  el.hidden = false
  const margin = Math.min(innerWidth / 2, el.offsetWidth / 2 + 12)
  el.style.left = Math.max(margin, Math.min(innerWidth - margin, q.x)) + 'px'
}
function begin(i, automatic = false, aim = pointer) {
  if (!canPlay()) return
  m.begin(i)
  if (!m.demolition) return
  chain = null
  m.demolition.automatic = automatic
  m.demolition.motion = planStrike(m.demolition, walk, world.crew.root.position, true, sandbox())
  if (megaEquipped) world.planMega(m.demolition.motion, aim?.i === i ? aim : null, megaUpgraded)
  chosen = i
  hover = null
  phase = 'smash'
  warning = false
  timer = 0

  if (!liveTicks) {
    recordTick = 0
    frames = [world.record()]
  }
  const b = m.balance(supportFloor(i), i.id)
  warning = !m.wrecked && !(timed() && round === 3) && !i.disguised && bearing(i) && b.margin < 0.1
  m.demolition.outcome = {
    brick: i.kind === 'brick',
    critical: bearing(i) && b.margin < 0,
    position: m.demolition.pos,
  }
  update()
}
function advanceSwing() {
  const job = m.demolition
  const swing = job.motion
  if (!timed()) {
    if (!m.body(job.i).isEnabled()) {
      if (sandbox()) chain = { point: job.pos, ticks: 1, tap: job.nextTap }
      else holdKey = false
      m.pause()
      phase = 'idle'
      chosen = null
      update()
      return
    }
    const here = m.body(job.i).translation()
    for (const axis of ['x', 'y', 'z']) {
      const delta = here[axis] - job.pos[axis]
      swing.contact[axis] += delta
      swing.end[axis] += delta
    }
    if (swing.mega) world.trackMega(swing)
    job.pos = here
    job.outcome.position = here
  }
  swing.tick++
  const beat = swingBeat(swing)
  if (beat < 0) return
  if (beat === swing.tempo.peak + 1) {
    if (swing.mega) cue('megaSwing', 0.87)
    else cue('swing', 0.56)
  }
  if (beat === swing.tempo.contact) {
    if (timed()) {
      const now = performance.now()
      if (expired(now)) return
      if (trial.start === null) {
        trial.startOnHit(now)
        update()
      }
    }
    const heavy = swing.mega || (comboMode() && effects.combo.charged)
    const before = timed() ? m.score : 0
    const wasShort = timed() && !onTarget()
    const sweep = swing.giant || (!swing.mega && heavy && sandbox() && (!challenge() || chosen.kind !== 'post'))
    const broken = m.strike(heavy)
    let extras = 0
    if (broken && sweep) {
      // Centre the bigger hammer's splash on the surface the player actually hit.
      const nearby = swing.giant ? nearbyParts(swing.contact, 4.5) : nearbyParts(job.pos, 2.35)
      for (const { i, p } of nearby.slice(0, 5)) {
        if (!m.body(i).isEnabled()) continue
        m.begin(i, false)
        if (m.strike(true)) {
          extras++
          world.burst(p, swing.giant ? 12 : 8, false, i)
        }
      }
    }
    if (broken && timed()) streak += (round - 1) * (m.score - before)
    if (broken) lastStrike = job.outcome
    if (broken && world.motion.focus && !m.body(world.motion.focus).isEnabled()) {
      world.motion.focus = null
      world.motion.zoom = 1
    }
    world.impact(
      swing,
      broken,
      broken && lastStrike.critical,
      heavy,
      comboMode() && effects.combo.count > 0,
    )
    if (swing.mega) {
      const material = chosen.material || chosen.kind
      const sound = ['window', 'glass', 'metal'].includes(material) ? 'megaGlass'
        : ['wood', 'post', 'partition', 'paper'].includes(material) ? 'megaWood' : 'megaStone'
      cue(sound)
    } else knock(chosen.material || chosen.kind, broken, heavy)
    if (broken && comboMode()) effects.hit(extras)
    if (broken) {
      if (timed() || (chosen.disguised && !m.wrecked && !swing.mega)) {
        const score = timed() ? '+' + (m.score - before) * round : ''
        const reveal = chosen.disguised
          ? bearing(chosen)
            ? t('承重墙 · 支撑减少')
            : t('隔墙 · 支撑不变')
          : ''
        const reached = wasShort && onTarget()
        floatText(
          job.outcome.position,
          [reveal, score, reached ? t('达标！') : ''].filter(Boolean).join('  '),
          reached || !!chosen.disguised,
        )
      }
      if (!swing.mega && !m.wrecked && bearing(chosen)) strain(lastStrike.critical, lastStrike.brick)
      if (sandbox() && !challenge() && (held() || job.nextTap)) {
        chain = { point: job.pos, ticks: job.nextTap ? 3 : swing.mega ? 6 : 8, tap: job.nextTap }
      } else holdKey = false
      phase = 'idle'
      timer = 0
      if (!comboMode()) {
        floatText(job.pos, '+' + (chosen.prop ? 25 : 100 + (m.structureCount - 1) * 50))
        updateStability(true)
      }
      chosen = hover = null
      warning = false
      resumePhysics()
      if (sandbox() && damagePercent() === 100) finishSandbox()
      update()
    }
  }
  if (beat === swing.tempo.contact) capture()
}
function capture() {
  frames.push(world.record())
  if (frames.length > 320) frames.shift()
}
function held() {
  return holdKey || (pointer?.i && !pointer.drag)
}
function nearbyParts(point, radius) {
  const list = []
  for (const i of m.parts) {
    const b = m.body(i)
    if (!b.isEnabled()) continue
    const p = b.translation()
    const distance = Math.hypot(p.x - point.x, p.y - point.y, p.z - point.z)
    if (distance <= radius) list.push({ i, p, distance })
  }
  return list.sort((a, b) => a.distance - b.distance)
}
function keepSmashing() {
  if (!chain || !canPlay() || --chain.ticks > 0) return
  const { point, tap } = chain
  chain = null
  if (!held() && !tap) return

  // Once the first hit opens a hole, continue on the closest remaining piece.
  // A new aim takes priority, and a released hold never starts another swing.
  const aim = tap || pointer
  const direct = megaEquipped && aim?.i && m.body(aim.i).isEnabled() ? aim.i : null
  let target
  if (walk.active) {
    const nearby = walk.nearby(m)
    target = nearby.includes(direct) ? direct : nearby[0]
  } else {
    const hit = megaEquipped && aim && world.pick(aim.x, aim.y, true)
    const reach = megaEquipped && megaUpgraded ? 6.5 : 4.2
    target = direct || (hit && m.body(hit).isEnabled() ? hit : nearbyParts(point, reach)[0]?.i)
  }
  if (!target) {
    holdKey = false
    return
  }
  if (walk.active) walk.target = target
  if (pointer?.i) pointer.i = target
  begin(target, !tap, aim)
}
function retreat() {
  chain = null
  if (!m.demolition) return
  m.pause()
  phase = 'idle'
  timer = 0
  chosen = null
  warning = false
  holdKey = false

  update()
}
function release() {
  if (!chain?.tap) chain = null
  holdKey = false
  const job = m.demolition
  if (!job) return
  // Let a tapped super swing play out. Releasing cancels any follow-up swing.
  if (job.motion.mega && !job.automatic) return
  // Short taps land one hit. Drag, blur and Esc use retreat directly.
  if (!job.automatic && job.hits === job.initial) {
    job.motion.tick = job.motion.tempo.contact - 1
    advanceSwing()
  }
  if (m.demolition) retreat()
}
function fall(d) {
  if (timed()) trial.stop(performance.now())
  if (timed()) calm(m)
  if (m.demolition) m.pause()
  liveTicks = 0
  holdKey = false
  walk.active = false
  walk.clear()
  phase = 'fall'
  timer = 0
  warning = false
  xray = false
  chosen = null
  const p = m.body(d).translation()
  world.burst(p, 36, true)
  crash(0.95)
  strain(true, !!lastStrike?.brick)
  update()
}
function earn() {
  cue('finish', 0.73)
  if (challenge() && count() === 8) {
    walk.active = false
    walk.clear()
    banked = points()
    showResult(
      '只剩一根！',
      { art: 'star', value: banked },
      [
        ['结算得分', win],
        [
          '继续砸',
          () => {
            freeClub = true
            phase = 'idle'
            update()
          },
        ],
        [
          '再来一轮',
          () => {
            streak = banked
            round++
            go(3, true)
          },
        ],
      ],
    )
    phase = 'next'
  }
  update()
}
// The sandbox keeps simulating while another swing starts. Slow motion
// affects rigid bodies only and never delays an input or a hammer contact.
let risk = false
function showStability(label, state) {
  const el = $('stability')
  if (el.dataset.state === state) return
  el.dataset.state = state
  el.dataset.label = label
  el.textContent = t(label)
}
// A static warning is useful on the contact frame, before gravity has
// moved anything. Live velocities then drive the independent motion cue.
function updateStability(recalculate = false) {
  if (recalculate) risk = m.decks.some((d) => m.balance(d.f).margin < 0)
  if (tipping()) showStability(risk ? '楼板晃动 · 支撑不足' : '楼板晃动', risk ? 'danger' : 'shake')
  else if (risk) showStability('支撑不足 · 有倾倒风险', 'risk')
  else showStability('楼板稳定', 'ok')
}
function playStep() {
  if (sandbox()) keepSmashing()
  if (phase === 'smash') advanceSwing()
  if (!liveTicks) return
  physicsClock += speed
  if (physicsClock < 1) return
  physicsClock--
  m.advance()
  if (++recordTick % 3 === 0) capture()
  const failure = m.failed()
  if (failure && !sandbox()) {
    fall(failure)
    return
  }
  if (sandbox()) {
    landingSounds()
    if (failure && !m.wrecked) {
      m.wrecked = true
      warning = false
      $('plus').hidden = true
      world.burst(m.body(failure).translation(), 30, true)
      crash(0.92)
      update()
    }
  }
  if (!comboMode()) {
    if (liveTicks % 4 === 1) updateStability()
    if (
      lastStrike &&
      !lastStrike.critical &&
      m.decks.some((d) => {
        const body = m.body(d),
          w = body.angvel()
        return Math.hypot(w.x, w.z) > 0.24 || body.linvel().y < -0.42
      })
    ) {
      lastStrike.critical = true
      strain(true, lastStrike.brick)
      world.burst(lastStrike.position, 14, true)
    }
  }
  if (++liveTicks >= (m.wrecked ? 310 : 135) && (liveTicks >= 540 || !tipping())) {
    liveTicks = 0
    if (!comboMode()) updateStability(true)
    if (sandbox() && !challenge()) update()
    if (challenge() && phase === 'idle') {
      if (count() === 8 && !tipping()) earn()
      else update()
    }
  }
}
function tipping() {
  return m.decks.some((i) => {
    const b = m.body(i),
      v = b.angvel()
    return b.linvel().y < -0.038 || Math.hypot(v.x, v.z) > 0.026
  })
}
function landingSounds() {
  for (let i of m.decks) {
    const b = m.body(i),
      vy = b.linvel().y
    if (vy - oldY[i.f] > 1.05 && elapsed - feedback > 0.11) {
      world.burst(b.translation(), 19, true)
      crash(Math.min(1, (vy - oldY[i.f]) * 0.16))
      feedback = elapsed
    }
    oldY[i.f] = vy
  }
}
$('mega').onclick = () => {
  if ($('mega').hidden || atHome() || pauseMenu.open || modal.open) return
  resetInput()
  if (!megaUpgraded && damagePercent() >= giantThreshold) {
    megaUpgraded = true
    megaEquipped = true
  } else megaEquipped = !megaEquipped
  $('mega').blur()
  update()
}
function finishSandbox() {
  resetInput()
  walk.active = xray = warning = false
  liveTicks = timer = 0
  $('plus').hidden = true
  phase = 'cleared'
}
function simulate() {
  if (phase === 'cleared') {
    m.advance()
    timer += dt
    if (!reduceMotion.matches) playShort('win', timer)
    if (timer < (reduceMotion.matches ? 0.72 : 1.45)) return
    phase = 'won'
    if (reduceMotion.matches) cue('finish')
    update()
    showResult('全部拆除', { art: 'rubble', value: '100%' }, [
      ['再玩一次', () => go(site)],
      ['选择建筑', changeBuilding],
    ])
    return
  }
  if (phase === 'quake') {
    quakeStep()
    return
  }
  if (phase === 'checking') {
    checkTrial()
    return
  }
  if (phase === 'idle' || phase === 'smash') {
    playStep()
    return
  }
  if (phase !== 'fall') return
  m.advance()
  if (++recordTick % 3 === 0) capture()
  timer += dt
  landingSounds()
  if (timer > 3.45) {
    capture()
    lossUI()
  }
}
function renderClock() {
  const remaining =
    phase === 'quake'
      ? Math.max(0, (wave().seconds - waveTick * dt) * 1000)
      : trial.limit - trial.elapsed(pauseMenu.open ? pauseTime : performance.now())
  const text = (Math.ceil(remaining / 100) / 10).toFixed(1)
  if ($('timeLeft').textContent !== text) $('timeLeft').textContent = text
  $('trial').classList.toggle('urgent', remaining <= 10000 && trial.duration === null)
}
function expired(now) {
  if (trial.elapsed(now) < trial.limit) return false
  finishTrial(now)
  return true
}
function finishTrial(now) {
  if (trial.duration !== null || trial.start === null) return
  trial.stop(now)
  resetInput()
  walk.active = false
  chosen = hover = null
  xray = false
  liveTicks = 0
  if (round === 3) revealSettlement(m)
  phase = 'quake'
  frames = [world.record()]
  waveTick = recordTick = 0
  world.stopImpact()
  timer = stableTime = 0
  oldY = m.decks.map((d) => m.body(d).linvel().y)
  update()
}
// Continue the simulation beyond the deadline so a late collapse cannot bank points.
function checkTrial() {
  m.advance()
  if (++recordTick % 3 === 0) capture()
  timer += dt
  const failure = m.failed()
  if (failure) {
    fall(failure)
    return
  }
  stableTime = tipping() ? 0 : stableTime + dt
  if (timer < 1.5) return
  if (stableTime < 0.5 || m.decks.some((d) => m.balance(d.f).margin < 0)) {
    if (timer < 6) return
    lossUI()
    return
  }
  passWave()
}
function quakeStep() {
  excite(m, weatherId(), waveTick, round)
  const wind = weatherId() === 2
  if (weatherId() === 3) {
    for (const { start, end } of drops) {
      if (waveTick === start) {
        const second = start > 0
        const p = { x: 0, y: 0.6, z: 0.34 + m.sinkSide * 2.6 }
        for (const x of [-4, 0, 4]) world.burst({ ...p, x }, second ? 12 : 8)
        cue('strain', second ? 0.83 : 0.54)
        floatText(p, second ? '二次下陷！' : '地基沉降！', true)
      }
      if (waveTick === end) crash(start === 0 ? 0.38 : 0.65)
    }
  } else if (waveTick % (wind ? 78 : 61) === 0) cue(wind ? 'wind' : 'quake', 0.45 + round * 0.11)
  if (weatherId() === 1 && waveTick === 48) {
    world.burst(m.body(m.delivery).translation(), 12, true)
    crash(0.75)
  }
  m.advance()
  if (++recordTick % 3 === 0) capture()
  const failure = m.failed()
  if (failure) {
    fall(failure)
    return
  }
  waveTick++
  renderClock()
  if (waveTick * dt >= wave().seconds) {
    calm(m)
    phase = 'checking'
    update()
  }
}
function passWave() {
  if (!onTarget()) {
    phase = 'missed'
    update()
    endResult('未达标', { art: 'star', value: points() + ' / ' + roundGoal, missed: true }, [
      ['选择建筑', changeBuilding],
      ['再来一次', () => go(site)],
    ])
    return
  }
  const nextGoal = round === waves.length ? 0 : targetScore(m, round + 1)
  if (!nextGoal) {
    bankWaves()
    return
  }
  phase = 'next'
  cue('finish', 0.73)
  update()
  showResult(
    pair('第 ' + round + ' 轮幸存', 'Round ' + round + ' cleared', 'Qua vòng ' + round),
    { art: 'star', value: points(), nextGoal },
    [
      ['结算得分', bankWaves],
      [
        '下一轮',
        () => {
          previousMs += trial.duration
          roundGoal = nextGoal
          round++
          phase = 'idle'
          trial = new Trial()
          trial.startOnHit(performance.now())
          effects.reset(true)
          lastStrike = null
          frames = []
          update()
        },
      ],
    ],
  )
}
function bankWaves() {
  phase = 'won'
  const run = trial.result(points(), previousMs)
  const best = better(run, save.survivalGoals?.[trialLayout])
  if (best) {
    save.survivalGoals ??= {}
    save.survivalGoals[trialLayout] = run
    persist()
  }
  if (run && reduceMotion.matches) cue('finish')
  update()
  endResult(
    !run ? '未达标' : round === 3 ? '三轮全过！' : '安全收工',
    { art: 'star', value: run?.score ?? 0, run, best, missed: !run },
    [
      ['选择建筑', changeBuilding],
      ['再来一次', () => go(site)],
    ],
  )
}
function changeBuilding() {
  go(site)
  levels()
}
const choiceIcons = {
  再玩一次: 'reset',
  再来一次: 'reset',
  撤回: 'undo',
  回到咖啡馆: 'home',
  继续砸: 'mallet',
  结算得分: 'prize',
}
let currentResult
let ending = null
const alternate = new Set()
function endResult(head, info, choices) {
  if (reduceMotion.matches) return showResult(head, info, choices)
  const key = (timed() ? 'trial' : 'job') + (info.missed ? 'Loss' : 'Win')
  const name = endings[key][alternate.has(key) ? 1 : 0]
  if (alternate.has(key)) alternate.delete(key)
  else alternate.add(key)
  resetInput()
  ending = { name, score: info.missed ? 'oops' : 'win', time: 0, result: [head, info, choices] }
  document.body.dataset.ending = name
}
function finishEnding(skipped = true) {
  if (skipped) stopShort()
  const { result } = ending
  ending = null
  delete document.body.dataset.ending
  showResult(...result)
}
function drawEnding(delta) {
  const { name, time } = ending
  ending.time += delta
  if (ending.time >= 1.46) return finishEnding(false)
  playShort(ending.score, time)
  world.drawShort(ending.time, name)
}
function showResult(head, info, choices) {
  currentResult = [head, info, choices]
  const panel = $('result')
  const missed = !!info.missed
  panel.classList.toggle('missed', missed)
  $('emblem').innerHTML = icon(missed ? 'rubble' : 'prize')
  $('outcome').textContent = local(head)
  $('reward').hidden = !info.art
  if (info.art) {
    const label = info.art === 'coin' ? '本局金币' : info.art === 'rubble' ? '破坏率' : '本局得分'
    $('rewardIcon').innerHTML = icon(info.art) + '<span class="hudLabel">' + t(label) + '</span>'
    $('rewardValue').textContent = info.value.toLocaleString(choose('zh-CN', 'en-US', 'vi-VN'))
  }
  const note = $('reason')
  note.replaceChildren()
  if (info.nextGoal) {
    const target = info.value >= info.nextGoal ? t('累计达标') : info.nextGoal.toLocaleString(choose('zh-CN', 'en-US', 'vi-VN'))
    note.innerHTML = stageBadge(round + 1, false) + icon('star')
    note.append(target)
  } else if (info.run) {
    note.innerHTML = icon('clock')
    note.append((info.run.centis / 100).toFixed(2) + choose(' 秒', ' s', ' giây'))
    if (info.best) note.insertAdjacentHTML('beforeend', '<b>' + t('新纪录') + '</b>')
  } else if (info.detail) note.textContent = local(info.detail)
  else if (info.best) note.textContent = t('新纪录')
  $('choices').replaceChildren()
  choices.forEach(([text, act], i) => {
    const b = document.createElement('button')
    const tool = text === '回放' ? 'film'
      : text === '选择建筑' ? 'building'
      : text === '再玩一次' && sandbox() ? 'restart' : null
    b.innerHTML = tool ? toolSymbol(tool) : icon(choiceIcons[text] || 'forward')
    b.append(t(text))
    if (i === choices.length - 1) b.className = 'primary'
    b.onclick = () => {
      stopShort()
      panel.hidden = true
      act()
    }
    $('choices').append(b)
  })
  panel.hidden = false
  if (!pauseMenu.open) $('choices').lastElementChild.focus({ preventScroll: true })
}
function lossUI() {
  const showLoss = phase === 'replay' ? showResult : endResult
  phase = sandbox() ? 'idle' : 'lost'
  if (timed()) {
    showLoss(
      '楼体失稳',
      { art: 'star', value: 0, missed: true },
      [
        ['回放', replay],
        ['再来一次', () => go(site)],
      ],
    )
  } else if (!sandbox())
    showLoss('楼塌了！', { missed: true, detail: '缺少承重支撑 未完成委托' }, [
      ['回放', replay],
      ['撤回', undo],
    ])
  update()
}
function replay() {
  resetInput()
  if (sandbox()) walk.active = false
  movie = 0
  phase = 'replay'
  update()
}
// A fast acceptance click must not bank a building already tipping.
// Probe the remaining simulation without blocking the next strike.
function verifyCommission() {
  if (liveTicks) {
    const snap = m.snapshot()
    let fails = false
    try {
      for (let t = liveTicks; t <= 540; t++) {
        m.advance()
        if (m.failed()) {
          fails = true
          break
        }
        if (t >= 135 && !tipping()) break
      }
    } finally {
      m.restore(snap)
    }
    if (fails) {
      showStability('正在倾倒 · 无法验收', 'fall')
      return
    }
  }
  win()
}
function win() {
  walk.active = false
  walk.clear()
  phase = 'won'
  chosen = null
  hover = null
  xray = false
  const key = challenge() ? 3 : site
  const best = save[key] || 0
  save[key] = Math.max(points(), best)
  persist()
  if (sandbox() || reduceMotion.matches) cue('finish')
  update()
  if (sandbox()) {
    showResult('收工！', { art: 'star', value: points(), best: points() > best }, [
      ['再玩一次', () => go(site)],
      ['回到咖啡馆', () => go(0)],
    ])
    return
  }
  endResult('成功', { art: 'coin', value: points() }, [
    ['再玩一次', () => go(site)],
    // The club challenge follows the final commission.
    ['下一关', () => go(campaign[levelNumber()] ?? 3)],
  ])
}
function undo() {
  if (timed() || !m.history.length || ['next', 'won'].includes(phase)) return
  if (m.demolition) retreat()
  m.undo()
  $('plus').hidden = true
  phase = !sandbox() && m.failed() ? 'lost' : 'idle'
  chain = null
  holdKey = false
  if (sandbox()) {
    m.wrecked = !!m.failed()
  }
  timer = 0
  chosen = hover = null
  frames = []
  pointer = null
  $('result').hidden = true
  if (walk.active) {
    walk.correct(m)
    walk.target = null
  }
  if (!comboMode()) {
    lastStrike = null
    world.stopImpact()
    updateStability(true)
    frames = [world.record()]
    resumePhysics()
  }
  if (sandbox()) {
    world.motion.focus = null
    m.world.gravity = { x: 0, y: -gravity, z: 0 }
    world.stopImpact()
    effects.reset(true, !challenge())
    lastStrike = null
    physicsClock = 0
    if (phase === 'idle') {
      frames = [world.record()]
      resumePhysics()
    }
  }
  cue('air')
  update()
}
function shake() {
  if (!canPlay()) return
  m.remember(m.snapshot())
  lastStrike = null
  chosen = null
  timer = 0
  phase = 'idle'
  resumePhysics()
  frames = [world.record()]
  const sign = Math.random() < 0.5 ? -1 : 1
  for (const i of m.items)
    if (i.m && m.body(i).isEnabled()) {
      const b = m.body(i),
        mass = b.mass(),
        v = (0.6 + Math.random()) * (i.f + 1)
      b.applyImpulse(
        { x: mass * v * sign, y: mass * Math.random() * 1.8, z: (Math.random() - 0.5) * mass * 3 },
        true,
      )
    }
  world.burst(m.body(m.decks[0]).translation(), 18, true)
  crash(0.7)
  update()
  if (!reduceMotion.matches)
    document.querySelector('#jolt .shakeHouse, #finish .shakeHouse')?.animate(
      [0, -11, 14, -8, 6, 0].map((angle) => ({ transform: `rotate(${angle}deg)` })),
      { duration: 340 },
    )
}
function inspect() {
  if ($('view').disabled) return
  xray = !xray
  if (chosen) floor = supportFloor(chosen)
  update()
}
function help() {
  resetInput()
  modal.removeAttribute('aria-labelledby')
  $('info').innerHTML = vietnamese
    ? vietnameseHelp(comboMode(), sandbox())
    : english
      ? englishHelp(comboMode(), sandbox())
      : `<h2>施工手册</h2>
    <b>视角与操作</b>
    <p>按 V 切换全景和第三人称。全景下，拖动空白处旋转，滚轮或双指缩放，双击空白处回正。</p>
    <p>操控阿柱时，用 WASD 和方向键移动，拖动画面转向。按 F 切换楼层，靠近构件后按 Q 切换目标，按住 E 或「长按破坏」挥锤。</p>
    <p>Esc 暂停或继续，Z 撤回，R 重来，X 透视。返回主菜单会结束本局。</p>
    <b>挥锤拆除</b><p>点按砸一锤，长按连续挥锤。${comboMode() ? '实墙和木柱都需要三锤，窗墙两锤。' : '普通隔墙和窗墙需要两锤，木柱三锤，承重砖墙四锤。'}松开停止挥锤，命中的锤数和裂痕会一直保留到本关结束。</p>
    <b>室内物品</b><p>靠近桌椅、书柜、杯子、吊灯等物品，点选或按 Q 切换目标。${sandbox() ? '物品和墙柱都计入破坏率。' : '每件加 25 分，不计入墙柱任务。'}砸掉家具后，上面的东西会掉下来。全景也能拆屋顶设备，减轻楼板负荷。</p>
    ${
      comboMode()
        ? `<b>这面墙承重吗？</b><p>限时生存和破坏沙盒中，实墙外观相同。拆开后才揭晓用途。观察楼体变化，承重墙拆掉后也可能有其他支撑托住楼板。窗墙仍然不承重。</p>
    <b>结构透视</b><p>点平面图换层。深色方块代表柱子，棕线是实墙，青线是窗墙。圆点表示当前重心的投影，只显示楼层整体的平衡状态。点阿柱可查看余量最小的一层。</p>`
        : `<b>结构透视</b><p>按 X 打开透视，点平面图换层。圆点代表重心，尽量让它留在色块内。点阿柱可查看最容易失稳的一层。</p>`
    }
    <b>见好就收</b><p>改造委托要同时满足两个目标，共8关可选择。破坏沙盒里选择「俱乐部」，只留一根柱子托住奖杯即可进入下一轮。</p>
    <b>限时生存</b><p>开局选择地震或大风。首锤命中后有 30 秒抢分。三轮共用累计积分，换轮只重置倒计时，超时自动进入考验。暂停游戏时倒计时也会暂停。</p>
    <b>破坏沙盒</b><p>试试把破坏率砸到 100%。点一下砸一锤，按住自动换到附近目标。3 秒内接着砸，连破 3 件可一锤砸碎最多 6 件。楼塌或破坏率达 60% 后，点金锤或按 G 切换，点哪砸哪。</p>
    <small>本游戏采用简化刚体模型，仅用于探索平衡与碰撞。</small>`
  modal.showModal()
}
let speechUntil = 0,
  speech = ''
function askWorker() {
  if (!canPlay()) return
  const margins = m.decks.map((d) => m.balance(d.f).margin)
  floor = margins.indexOf(Math.min(...margins))
  chosen = hover = null
  xray = true
  const margin = margins[floor]
  speech =
    margin < 0
      ? '重心越界啦！'
      : margin < 0.26
        ? '快到边了，留住两侧的支撑！'
        : margin < 0.64
          ? pair(
            '第 ' + (floor + 1) + ' 层余量不多了。',
            floor + 1 + 'F is close to tipping!',
            'Tầng ' + (floor + 1) + ' sắp đổ!',
          )
          : pair(
              '看第 ' + (floor + 1) + ' 层，圆点离边缘还挺远！',
              'Plenty of room on ' + (floor + 1) + 'F!',
              'Tầng ' + (floor + 1) + ' còn nhiều khoảng trống!',
            )
  if (m.hiddenWalls)
    speech = pair(
      '第 ' + (floor + 1) + ' 层的平衡余量最小。',
      floor + 1 + 'F has the least support margin.',
      'Tầng ' + (floor + 1) + ' có biên đỡ nhỏ nhất.',
    )
  speechUntil = elapsed + 3.2
  world.crew.waveUntil = elapsed + 0.96
  cue('air')
  update()
}
function floorPlan(f) {
  const p = plan(m.index, f)
  const kept = m.parts.filter(
    (i) =>
      i.f === f &&
      !m.out.includes(i.id) &&
      m.body(i).isEnabled() &&
      (m.hiddenWalls || i !== m.demolition?.i),
  )
  const columns = kept.filter((i) => i.kind === 'post').map((i) => [i.x, i.z])
  const partitions = kept
    .filter((i) => i.wall)
    .map((i) => ({
      ...i,
      solid: i.kind === 'brick',
      partition: i.kind === 'partition',
      length: i.side ? i.l : i.w,
    }))
  const blocks = ({ rects }, fill) =>
    rects
      .map(
        ([x, z, r, t]) => `<rect x="${x}" y="${z}" width="${r - x}" height="${t - z}" fill="${fill}"/>`,
      )
      .join('')
  const posts = columns
    .map(([x, z]) => `<rect x="${x - 0.24}" y="${z - 0.24}" width=".48" height=".48" fill="#1d4c49"/>`)
    .join('')
  const walls = partitions
    .map(({ x, z, side, solid, partition, length }) => {
      const covered = comboMode() && (solid || partition)
      const stroke = covered ? '#865638' : solid ? '#df5727' : partition ? '#79569e' : '#428d87'
      const width = covered ? 0.28 : solid ? 0.36 : partition ? 0.24 : 0.18
      return `<path d="M${x} ${z}m${side ? 0 : -length / 2} ${side ? -length / 2 : 0}l${side ? 0 : length} ${side ? length : 0}" stroke="${stroke}" stroke-width="${width}"/>`
    })
    .join('')
  return `<svg class="plan" viewBox="-4 -2.8 8 5.6" aria-hidden="true">${blocks(p, '#b1d8cb')}${walls}${posts}</svg>`
}
function siteButton(id, index) {
  const active = id === m.index
  const name = t(titles[id])
  const best = timed() ? save.survivalGoals?.[id]?.score : !sandbox() && save[id]
  const label = (comboMode() ? '' : String(index + 1).padStart(2, '0') + ' ') + name
  const record = best ? t('最佳') + ' ' + best.toLocaleString(choose('zh-CN', 'en-US', 'vi-VN')) : ''
  // The second half of the atlas never gives away which walls bear loads.
  const col = id % 5
  const row = Math.floor(id / 5) + (comboMode() ? 2 : 0)
  return `<button class="site${sites[id].floors < 3 ? ' shortSite' : ''}" aria-current="${active}" ${comboMode() ? 'data-lab' : 'data-idx'}="${id}"
    aria-label="${label}${record ? ', ' + record : ''}"${record ? ` title="${record}"` : ''}>
    <span class="lot" aria-hidden="true">
      <span class="siteModel" style="background-position:${col * 25}% ${(row * 100) / 3}%"></span>
      ${comboMode() ? '' : `<span class="lotNumber">${String(index + 1).padStart(2, '0')}</span>`}
      ${best ? icon('prize') : ''}
    </span>
    <span class="siteName">${name}</span>
    ${active ? `<span class="siteCheck">${icon('check')}</span>` : ''}
  </button>`
}
function levels() {
  resetInput()
  const ids = sandbox() ? [4, 3, ...campaign] : timed() ? [4, ...campaign] : campaign
  const heading = comboMode() ? choose('选择建筑', 'Buildings', 'Chọn tòa nhà') : choose('选择委托', 'Contracts', 'Chọn hợp đồng')
  $('info').innerHTML =
    `<div class="pickerTop">${icon('atlas')}<h2 id="pickerTitle">${heading}</h2></div>
    <div class="lots" style="--columns:${sandbox() ? 5 : timed() ? 3 : 4}">${ids.map(siteButton).join('')}</div>
    ${comboMode() ? `<div class="switchNote">${choose('切换建筑将重开本局', 'Switching buildings restarts this run.', 'Đổi tòa nhà sẽ chơi lại ván này.')}</div>` : ''}`
  modal.setAttribute('aria-labelledby', 'pickerTitle')
  modal.showModal()
  $('info').querySelector('[aria-current="true"]').scrollIntoView({ block: 'nearest' })
}
$('weatherPick').onclick = (e) => {
  const b = e.target.closest('[data-weather-id]')
  if (!b || !timed() || trial.start !== null) return
  firstWeather = Number(b.dataset.weatherId)
  update()
}
$('language').onclick = () => {
  setLanguage(nextLanguage())
  try {
    localStorage.setItem('wreck-language', document.documentElement.lang)
  } catch {}
  soundUI()
  if (!m) return
  levelHeading()
  effects.refresh()
  const state = $('stability')
  if (state.dataset.label) state.textContent = t(state.dataset.label)
  if (!$('result').hidden && currentResult) showResult(...currentResult)
  $('plus').hidden = true
  update()
}
$('help').onclick = help
$('level').onclick = levels
$('close').onclick = () => modal.close()
$('info').onclick = (e) => {
  const lab = e.target.closest('[data-lab]')
  if (lab) {
    modal.close()
    const next = Number(lab.dataset.lab)
    if (next !== m.index) {
      if (timed()) trialLayout = next
      else labLayout = next
      go(site)
    }
    return
  }
  const b = e.target.closest('[data-idx]')
  if (b) {
    modal.close()
    go(Number(b.dataset.idx))
  }
}
$('music').onclick = () => {
  music = !music
  enable(sound)
  mix(mode(), music && !pauseMenu.open)
  save.music = music
  persist()
  soundUI()
}
$('sound').onclick = () => {
  sound = !sound
  enable(sound)
  save.sound = sound
  persist()
  soundUI()
  cue('air')
}
$('restart').onclick = () => go(site)
$('undo').onclick = undo
$('view').onclick = inspect
$('floor').onclick = () => {
  floor = (floor + 1) % m.site.floors
  if (site === 9) update()
}
$('finish').onclick = () =>
  timed()
    ? finishTrial(performance.now())
    : sandbox()
      ? challenge()
        ? win()
        : shake()
      : verifyCommission()
$('goals').onclick = (e) => {
  if (site === 9 && e.target.hasAttribute('data-plan-floor') && canPlay()) {
    const f = Number(e.target.dataset.planFloor)
    xray = !xray || floor !== f
    floor = f
    speechUntil = 0
  }
  if (e.target.id === 'locate') {
    const parts = m.parts.filter((i) => m.body(i).isEnabled())
    const index = parts.indexOf(world.motion.focus)
    world.motion.focus = chosen = parts[(index + 1) % parts.length]
    hover = null
    world.motion.zoom = 1.45
    floor = supportFloor(chosen)
  }
  if (e.target.id === 'jolt') return shake()
  if (e.target.id === 'gravity') {
    gravity = gravity === 14 ? 7 : gravity === 7 ? 28 : 14
    m.world.gravity = { x: 0, y: -gravity, z: 0 }
  }
  if (e.target.id === 'speed') speed = speed === 1 ? 0.5 : speed === 0.5 ? 0.25 : 1
  if (e.target.id === 'replay') replay()
  update()
}
for (const b of document.querySelectorAll('nav button'))
  b.onclick = () => {
    const index = Number(b.dataset.site)
    if (index !== site && !(index === 0 && mode() === 0)) go(index)
  }
const touches = new Map()
let pinch = 0
const pinchLength = () => {
  const [a, b] = [...touches.values()]
  return Math.hypot(a.x - b.x, a.y - b.y)
}
function zoom(scale) {
  if (phase === 'cleared' || ending) return
  if (walk.active) {
    walk.zoom = Math.max(0.75, Math.min(1.6, walk.zoom * scale))
    return
  }
  world.motion.zoom = Math.min(2.3, Math.max(0.68, world.motion.zoom * scale))
}
function resetInput() {
  prank.cancel()
  chain = null
  pointer = null
  touches.clear()
  pinch = 0
  holdKey = false
  walk.clear()
  stickId = null
  $('stick').firstElementChild.style.transform = ''
  if (m?.demolition) retreat()
}
window.addEventListener('blur', resetInput)
window.addEventListener('resize', () => {
  if (m) world.resize()
})
for (const event of ['pointerdown', 'keydown'])
  window.addEventListener(event, () => enable(sound), { once: true })
canvas.oncontextmenu = (e) => e.preventDefault()
canvas.onpointerdown = (e) => {
  if (ending) return finishEnding()
  if (!m || holdKey || phase === 'cleared') return
  const x = e.clientX,
    y = e.clientY,
    id = e.pointerId
  canvas.setPointerCapture(id)
  touches.set(id, { x, y })
  if (touches.size >= 2) {
    if (m.demolition) retreat()
    pointer = null
    pinch = pinchLength()
    return
  }
  if (phase === 'replay') {
    lossUI()
    return
  }
  speechUntil = 0
  if (megaEquipped && e.button === 0 && (walk.active || m.demolition?.motion.mega)) {
    const i = world.pick(x, y, true)
    if (i && (!walk.active || walk.nearby(m).includes(i))) {
      pointer = { id, x, y, i, drag: false, yaw: walk.yaw, pitch: walk.tilt }
      if (m.demolition) m.demolition.nextTap = { i, x, y }
      else {
        walk.target = i
        begin(i)
      }
      return
    }
  }
  if (walk.active) {
    pointer = { id, x, y, drag: false, yaw: walk.yaw, pitch: walk.tilt }
    return
  }
  const worker =
    canPlay() && e.button === 0 && (!comboMode() || !world.pick(x, y, megaEquipped)) && world.onWorker(x, y)
  const focused = world.motion.focus
  const onFocus =
    focused && m.body(focused).isEnabled() && Math.hypot(x - innerWidth / 2, y - innerHeight / 2) < 34
  const i = !worker && canPlay() && e.button === 0 ? (onFocus ? focused : world.pick(x, y, megaEquipped)) : null
  pointer = { id, x, y, i, worker, drag: false, yaw: world.motion.yaw, pitch: world.motion.pitch }
  if (i) {
    chosen = i
    floor = supportFloor(i)
    begin(i)
  } else if (canPlay()) {
    chosen = null
    update()
  }
}
canvas.onpointermove = (e) => {
  if (!m) return
  const x = e.clientX,
    y = e.clientY
  if (touches.has(e.pointerId)) touches.set(e.pointerId, { x, y })
  if (touches.size >= 2) {
    const d = pinchLength()
    if (pinch > 0) zoom(d / pinch)
    pinch = d
    return
  }
  if (!pointer) {
    if (walk.active) {
      canvas.style.cursor = 'grab'
      return
    }
    hover = canPlay() ? world.pick(x, y, megaEquipped) : null
    canvas.style.cursor = hover || (canPlay() && world.onWorker(x, y)) ? 'pointer' : 'grab'
    return
  }
  if (pointer.id !== e.pointerId) return
  // Steer a held hammer over the scene. Starting on empty space still rotates the camera.
  if (megaEquipped && pointer.i && !walk.active) {
    pointer.x = x
    pointer.y = y
    return
  }
  const dx = x - pointer.x,
    dy = y - pointer.y,
    d = Math.hypot(dx, dy)
  if (!pointer.drag && d < 5) return
  pointer.drag = true
  if (walk.active) {
    walk.yaw = pointer.yaw - dx * 0.008
    walk.tilt = Math.max(0.03, Math.min(0.94, pointer.pitch + dy * 0.006))
    walk.target = null
  } else if (pointer.i) {
    if (d > 13 && m.demolition) retreat()
    if (!m.demolition) {
      pointer.i = null
      world.motion.yaw = pointer.yaw - dx * 0.008
    }
  } else {
    world.motion.yaw = pointer.yaw - dx * 0.008
    world.motion.pitch = Math.max(0.085, Math.min(1.22, pointer.pitch + dy * 0.006))
  }
}
canvas.onpointerup = (e) => {
  touches.delete(e.pointerId)
  if (!pointer || pointer.id !== e.pointerId) return
  if (megaEquipped && pointer.i) {
    release()
  } else if (walk.active) {
    if (!pointer.drag && canPlay()) {
      const hit = world.pick(e.clientX, e.clientY, megaEquipped)
      if (walk.nearby(m).includes(hit)) walk.target = hit
    }
  } else if (m.demolition) {
    const selected = !pointer.drag ? pointer.i : null
    release()
    if (selected && !m.out.includes(selected.id)) {
      chosen = selected
      update()
    }
  } else if (pointer.worker && !pointer.drag) askWorker()
  pointer = null
  if (!walk.active && !chain?.tap) chain = null
  if (e.pointerType === 'touch') hover = null
}
canvas.onpointercancel = resetInput
canvas.onpointerleave = () => {
  hover = null
}
canvas.ondblclick = (e) => {
  if (walk.active) {
    walk.yaw = 0
    walk.tilt = 0.295
    walk.zoom = 1
    return
  }
  if (!world.pick(e.clientX, e.clientY)) world.reset()
}
canvas.onwheel = (e) => {
  e.preventDefault()
  zoom(Math.exp(-e.deltaY * 0.0013))
}
window.onkeydown = (e) => {
  if (!m || modal.open || e.metaKey || e.ctrlKey || e.altKey) return
  if (intro.open || (!$('result').hidden && !pauseMenu.open && (e.code === 'Space' || e.code === 'Enter'))) {
    if (e.repeat && (e.code === 'Enter' || e.code === 'Space')) e.preventDefault()
    return
  }
  if (pauseMenu.open) {
    if (e.code === 'KeyP' && !e.repeat) leavePause()
    return
  }
  if (atHome()) {
    if (e.code === 'Enter' && !e.repeat && !e.target.closest('button')) {
      e.preventDefault()
      showIntro()
    }
    return
  }
  if (e.code === 'Escape' || e.code === 'KeyP') {
    e.preventDefault()
    if (!e.repeat) pauseGame()
    return
  }
  if (ending) {
    if (e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault()
      if (!e.repeat) finishEnding()
    }
    return
  }
  if (phase === 'cleared' || prank.active) return
  if (e.code === 'KeyG' && !e.repeat && !$('mega').hidden) {
    $('mega').click()
    return
  }
  if (
    walk.active &&
    [
      'KeyW',
      'KeyA',
      'KeyS',
      'KeyD',
      'ArrowLeft',
      'ArrowRight',
      'ArrowUp',
      'ArrowDown',
      'ShiftLeft',
      'ShiftRight',
    ].includes(e.code)
  ) {
    walk.keys.add(e.code)
    e.preventDefault()
    return
  }
  if (walk.active && (e.code === 'KeyE' || e.code === 'Space')) {
    e.preventDefault()
    if (!e.repeat) work()
    return
  }
  if (e.code === 'Space' && chosen) e.preventDefault()
  if (e.repeat) return
  if (e.code === 'KeyV') switchCamera(!walk.active)
  if (walk.active && e.code === 'KeyF') lift()
  if (walk.active && e.code === 'KeyQ') cycle()
  if (e.code === 'Space' && chosen && canPlay() && !pointer) {
    enable(sound)
    holdKey = true
    begin(chosen)
  }
  if (e.code === 'KeyZ' && !$('undo').disabled) undo()
  if (e.code === 'KeyX') inspect()
  if (e.code === 'KeyR') go(site)
}
window.onkeyup = (e) => {
  walk.keys.delete(e.code)
  if ((e.code === 'Space' || e.code === 'KeyE') && holdKey) release()
}
let stickId = null
function switchCamera(on) {
  if (walk.active === on || (on && $('follow').disabled)) return
  resetInput()
  walk.active = on
  hover = null
  speechUntil = 0
  if (canPlay()) chosen = null
  if (on) {
    walk.correct(m)
    walk.target = null
    floor = walk.f
    xray = false
  } else world.crew.root.position.set(walk.x, walk.y, walk.z)
  update()
}
function lift() {
  if (!canPlay() || m.site.floors === 1) return
  walk.changeFloor(m)
  floor = walk.f
  cue('air')
  update()
}
function cycle() {
  if (!canPlay()) return
  const a = walk.nearby(m)
  // Let one press cycle from the nearest floor to the nearest ceiling.
  // Keep the other tiles reachable after these two, even in a corner.
  if (sandbox()) {
    const first = a.findIndex((i) => i.tile)
    const opposite = a.findIndex((i) => i.tile && i.f !== a[first].f)
    if (opposite > first + 1) a.splice(first + 1, 0, ...a.splice(opposite, 1))
  }
  if (a.length) walk.target = a[(a.indexOf(walk.target) + 1) % a.length]
}
function work() {
  if (m.demolition?.motion.mega && !holdKey) {
    m.demolition.nextTap = { i: null }
    holdKey = true
    return
  }
  if (!canPlay() || !walk.target || !walk.nearby(m).includes(walk.target)) return
  enable(sound)
  holdKey = true
  floor = walk.f
  begin(walk.target)
}
function walkFrame(delta) {
  if (canPlay()) {
    const f = walk.f
    walk.tick(m, delta)
    if (f !== walk.f) {
      floor = walk.f
      update()
    }
  }
  const i = m.demolition?.i || walk.target
  $('use').disabled = !i || (!canPlay() && !m.demolition)
  $('cycle').disabled = !canPlay() || walk.nearby(m).length < 2
}
$('overview').onclick = () => switchCamera(false)
$('follow').onclick = () => switchCamera(true)
$('lift').onclick = lift
$('cycle').onclick = cycle
$('use').onpointerdown = (e) => {
  e.preventDefault()
  $('use').setPointerCapture(e.pointerId)
  work()
}
$('use').onpointerup = () => {
  if (holdKey) release()
}
$('use').onpointercancel = resetInput
$('use').oncontextmenu = (e) => e.preventDefault()
const stick = $('stick')
function steer(e) {
  if (stickId !== e.pointerId) return
  const r = stick.getBoundingClientRect(),
    dx = e.clientX - r.x - r.width / 2,
    dy = e.clientY - r.y - r.height / 2
  const radius = r.width * 0.31,
    len = Math.max(radius, Math.hypot(dx, dy))
  walk.pad = { x: dx / len, y: dy / len }
  stick.firstElementChild.style.transform =
    'translate(' + walk.pad.x * radius + 'px,' + walk.pad.y * radius + 'px)'
}
stick.onpointerdown = (e) => {
  stickId = e.pointerId
  stick.setPointerCapture(stickId)
  steer(e)
}
stick.onpointermove = steer
stick.onpointerup = stick.onpointercancel = (e) => {
  if (e.pointerId === stickId) {
    stickId = null
    walk.pad = { x: 0, y: 0 }
    stick.firstElementChild.style.transform = ''
  }
}

function targetName(i) {
  if (i.tile && walk.active) return walk.f === i.f ? t('天花板') : t('地板')
  return t(partName(i))
}
function targetText(i) {
  const hits = m.hits(i)
  return targetName(i) + (hits ? '　' + hits + ' / ' + strength(i) : '')
}
function overlays() {
  let svg = ''
  const pt = world.project
  if (xray) {
    const f = m.demolition ? supportFloor(chosen) : floor
    const projecting = !!m.demolition && !m.hiddenWalls
    const { center, polygon, margin } = m.balance(f, projecting ? chosen.id : -1)
    const color = margin < 0 ? '#d74121' : margin < 0.22 ? '#d78408' : '#00806f'
    const point = (p) => pt({ x: p.x, y: (f + 1) * pitch - 0.42, z: p.z })
    const line = polygon
      .map(point)
      .map((p) => p.x + ',' + p.y)
      .join(' ')
    const c = point(center)
    if (!m.hiddenWalls)
      svg +=
        '<polygon points="' +
        line +
        '" stroke="' +
        color +
        '" stroke-width="2.5" fill="' +
        color +
        '" fill-opacity=".25"/>'
    if (Number.isFinite(c.x)) {
      svg +=
        '<circle cx="' +
        c.x +
        '" cy="' +
        c.y +
        '" r="8" fill="' +
        color +
        '" stroke="white" stroke-width="3"/>'
    }
    const signature = [mode(), m.index, f, m.out.join(','), projecting ? m.demolition.i.id : null].join(
      '/',
    )
    if ($('floor').dataset.plan !== signature) {
      $('floor').dataset.plan = signature
      $('floor').innerHTML = floorPlan(f) + '<span></span>'
    }
    $('floor').lastElementChild.textContent =
      f + 1 + 'F · ' + t(m.decks[f].deck.name) + (m.site.floors > 1 ? ' ↻' : '')
    $('balance').textContent =
      (projecting ? choose('砸碎后 · ', 'After · ', 'Sau khi phá · ') : '') +
      (!polygon.length
        ? t('已无支撑')
        : margin < 0
          ? t('重心越界')
          : margin < 0.22
            ? t('重心接近边界')
            : t('重心在支撑范围内'))
    $('balance').style.color = color
  }
  const hint = $('prompt')
  hint.hidden = true
  if (phase === 'smash' && !megaEquipped) {
    const { hits, needed, motion } = m.demolition
    const p = pt({ ...motion.contact, y: motion.contact.y + 0.95 })
    const x = Math.max(80, Math.min(innerWidth - 80, p.x)),
      y = Math.max(walk.active ? 140 : 110, Math.min(innerHeight - 125, p.y - 16))
    const color = warning ? '#ff7345' : '#ffb339'
    const bars = Array.from(
      { length: needed },
      (_, k) =>
        '<rect x="' +
        (k * 26 + 3) +
        '" y="3" width="21" height="6" rx="3" fill="' +
        (k < hits ? color : '#7e8986') +
        '"/>',
    ).join('')
    svg +=
      '<g transform="translate(' +
      (x - needed * 13) +
      ',' +
      y +
      ')"><rect width="' +
      (needed * 26 + 1) +
      '" height="12" rx="6" fill="#213138"/>' +
      bars +
      '</g>'
    hint.hidden = sandbox() && m.wrecked
    hint.style.left = x + 'px'
    hint.style.top = y - 9 + 'px'
    hint.firstChild.textContent =
      (warning ? t('危险') + ' · ' : '') + targetName(chosen) + '　' + hits + ' / ' + needed
    hint.firstChild.style.color = warning ? '#c84220' : '#107e70'
  } else if (walk.active && canPlay() && walk.target) {
    const i = walk.target,
      p = m.body(i).translation(),
      q = pt({ x: p.x, y: p.y + i.h * 0.28, z: p.z })
    hint.hidden = false
    hint.style.left = Math.max(80, Math.min(innerWidth - 80, q.x)) + 'px'
    hint.style.top = Math.max(150, Math.min(innerHeight - 110, q.y)) + 'px'
    hint.firstChild.style.color = !i.disguised && i.kind === 'brick' ? '#c84220' : '#107e70'
    hint.firstChild.textContent = targetText(i)
  } else if (canPlay() && !walk.active && (chosen || hover)) {
    const target = hover || chosen
    const p = pt(m.body(target).translation())
    hint.hidden = false
    hint.style.left = Math.max(65, Math.min(innerWidth - 65, p.x)) + 'px'
    hint.style.top = p.y - 27 + 'px'
    hint.firstChild.textContent = targetText(target)
    hint.firstChild.style.color = ''
  } else if ((elapsed < speechUntil && xray && canPlay()) || phase === 'lost') {
    const a = world.crew.root.position
    const p = pt({ x: a.x, y: a.y + 1.78, z: a.z })
    hint.hidden = false
    const r = phase === 'lost' ? 61 : 116
    hint.style.left = Math.max(r, Math.min(innerWidth - r, p.x)) + 'px'
    hint.style.top = p.y + 'px'
    hint.firstChild.style.color = ''
    hint.firstChild.textContent = phase === 'lost' ? t('我没事！') : local(speech)
  }
  if (svg || $('diagram').firstChild) $('diagram').innerHTML = svg
}
const pauseMenu = $('pauseMenu')
const intro = $('intro')
const atHome = () => document.body.dataset.screen === 'home'
let pauseTime = 0
function showIntro() {
  if (!m || !atHome() || intro.open) return
  $('introArt').setAttribute('href', '#modeArt' + mode())
  $('introTitle').textContent = document.querySelector('nav [aria-pressed="true"] span').textContent
  $('introGoal').textContent = timed()
    ? choose(
        '限时施工获得目标分数，扛住灾害！',
        'Hit the target score before time runs out, then survive the hazard!',
        'Đạt điểm mục tiêu trước khi hết giờ, rồi sống sót qua thử thách!',
      )
    : challenge()
      ? choose(
          '只留一根柱子托住奖杯，就能晋级。',
          'Leave one column holding the trophy to advance.',
          'Giữ một cột đỡ cúp là qua vòng.',
        )
      : sandbox()
        ? choose('挑战 100% 破坏率！', 'Go for 100% damage!', 'Phá hủy 100%!')
        : choose('完成目标，获得金币！', 'Complete the goals to earn coins!', 'Hoàn thành mục tiêu để nhận xu!')
  intro.showModal()
}
function startGame() {
  if (!intro.open) return
  intro.close()
  document.body.dataset.screen = 'play'
  world.reset()
  prev = performance.now()
  enable(sound)
  mix(mode(), music)
  $('start').blur()
}
function pauseGame() {
  if (!m || atHome() || pauseMenu.open || modal.open) return
  pauseTime = performance.now()
  resetInput()
  hover = null
  pauseMenu.append($('settings'))
  pauseMenu.showModal()
  document.body.dataset.screen = 'pause'
  mix(mode(), false)
  enable(false)
}
function leavePause(action = 'resume') {
  if (!pauseMenu.open) return
  const now = performance.now()
  if (action === 'resume' && trial && trial.start !== null && trial.duration === null)
    trial.start += now - pauseTime
  prev = now
  pauseMenu.close()
  $('home').append($('settings'))
  document.body.dataset.screen = action === 'home' ? 'home' : 'play'
  enable(sound)
  if (action !== 'resume') go(site)
  else mix(mode(), music)
  $('pause').blur()
}
$('start').onclick = showIntro
$('confirmIntro').onclick = startGame
$('pause').onclick = pauseGame
$('resume').onclick = () => leavePause()
$('retry').onclick = () => leavePause('retry')
$('backHome').onclick = () => leavePause('home')
pauseMenu.oncancel = (e) => {
  e.preventDefault()
  leavePause()
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden && m && !atHome() && !modal.open && $('result').hidden) pauseGame()
})
let prev = 0
function loop(now) {
  const delta = Math.max(0, Math.min(0.1, (now - prev) * 0.001))
  prev = now
  if (pauseMenu.open || atHome()) {
    if (atHome() && !modal.open && !document.hidden) {
      elapsed += delta
      if (!reduceMotion.matches) world.motion.yaw = 0.55 + 0.115 * Math.sin(elapsed * 0.46)
      world.draw(delta, elapsed, { phase: 'idle', xray: false, warning: false })
    }
    requestAnimationFrame(loop)
    return
  }
  if (timed() && trial.duration === null && trial.start !== null) {
    if (!expired(performance.now())) renderClock()
  }
  if (!modal.open && !prank.tick(delta)) {
    elapsed += delta
    if (comboMode() && phase !== 'replay') effects.tick(delta)
    if (phase === 'replay') {
      movie += delta * 13
      if (movie >= frames.length) lossUI()
    } else {
      acc += delta * (sandbox() && phase !== 'fall' ? 1 : speed)
      while (acc >= dt) {
        simulate()
        acc -= dt
      }
    }
    if (ending) {
      drawEnding(delta)
      requestAnimationFrame(loop)
      return
    }
    if (walk.active) walkFrame(delta)
    world.draw(delta, elapsed, {
      chosen,
      hover: walk.active ? (canPlay() ? walk.target : null) : hover,
      phase,
      cheerTime: phase === 'cleared' || (phase === 'won' && sandbox() && !challenge()) ? timer : 0,
      megaEquipped,
      megaUpgraded,
      xray,
      warning,
      frame: phase === 'replay' ? frames[Math.floor(movie)] : null,
    })
    overlays()
  }
  requestAnimationFrame(loop)
}
async function init() {
  await ready
  soundUI()
  const routes = {
    '#gallery': 7,
    '#quake': -2,
    '#trial': -2,
    '#survival': -2,
    '#sandbox': 4,
    '#final': 9,
  }
  go(routes[location.hash] ?? 0)
  window.addEventListener('hashchange', () => {
    if (!Object.hasOwn(routes, location.hash)) return
    intro.close()
    modal.close()
    if (pauseMenu.open) leavePause()
    go(routes[location.hash])
  })
  $('loading').hidden = true
  requestAnimationFrame(loop)
}
init()
