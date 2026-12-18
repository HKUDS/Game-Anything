// The front edge of each miniature is the nameplate. The labels and hit
// targets stay in HTML and the artwork inherits the button's selected colors.
const shared = `
<defs>
  <linearGradient id="standWood" x2="0" y2="1">
    <stop stop-color="#fff4d5"/><stop offset="1" stop-color="#ffd898"/>
  </linearGradient>
  <linearGradient id="standGreen" x2=".15" y2="1">
    <stop stop-color="#30b598"/><stop offset="1" stop-color="#0b7769"/>
  </linearGradient>
  <linearGradient id="goldTrim" x2=".2" y2="1">
    <stop stop-color="#fffabc"/><stop offset=".42" stop-color="#ffca49"/><stop offset="1" stop-color="#db8829"/>
  </linearGradient>
  <linearGradient id="clockFace" x2=".25" y2="1">
    <stop stop-color="#fff"/><stop offset="1" stop-color="#ffefbe"/>
  </linearGradient>
  <linearGradient id="startPaint" x2=".09" y2="1">
    <stop stop-color="#ffa638"/><stop offset=".4" stop-color="#ff8734"/><stop offset=".43" stop-color="#fb792b"/><stop offset="1" stop-color="#ec5224"/>
  </linearGradient>
  <linearGradient id="steel" x2="0" y2="1">
    <stop stop-color="#92b4ae"/><stop offset=".45" stop-color="#4a716d"/><stop offset=".46" stop-color="#365553"/><stop offset="1" stop-color="#1b3d3e"/>
  </linearGradient>
  <g id="boltHead"><circle r="4.4" cy="1.4" fill="#492b183d"/><circle r="3.7" fill="#b4672a"/><circle r="3.6" cy="-.9" fill="#ffdb82"/><path d="m-1.7.7 3.4-3" stroke="#bc7839" stroke-width="1.3"/></g>
  <g id="trafficCone">
    <path fill="#c5481d" d="m-2 14 11-3 10 3v3l-11 3-10-3Z"/>
    <path fill="#ff8b40" d="m-2 14 11-3 10 3-11 3Z"/>
    <path fill="#ee5524" d="m2 14 5-14h3l5 14q-7 3-13 0Z"/>
    <path fill="#fff0cc" d="M5.3 5q3.5 1.4 6.5 0l1.5 4q-5 2-9.5 0Z"/>
    <path fill="#fff" opacity=".3" d="M7 1h1L6 14H3Z"/>
  </g>
  <path id="glint" fill="#ffb52e" d="M0-9Q1-1 7 0 1 1 0 9-1 1-7 0-1-1 0-9"/>
  <g id="pavement">
    <path fill="var(--skirt)" d="M2 88 130 88 128 121 119 131H13L4 121Z"/>
    <path fill="var(--trim)" d="m2 88 4-6h120l4 6-3 29-8 9H13l-8-9Z"/>
    <path fill="var(--paint)" d="M4 89h124l-4 27-6 6H14l-6-6Z"/>
    <path fill="#fff7cf" opacity=".29" d="M4 89h124l-1 10H6Z"/>
    <path fill="var(--lip)" d="M1 84 17 67h98l16 17v6l-6 5H7l-6-5Z"/>
    <path fill="var(--trim)" d="m1 84 16-20h98l16 20-5 6H6Z"/>
    <path fill="var(--paving)" d="m6 83 13-17h94l13 17-3 3H9Z"/>
    <path d="m8 81 116 0m-110-7h104M28 67l-8 19m26-19-4 19m24-19v19m20-19 4 19m14-19 9 19" fill="none" stroke="#946131" opacity=".2" stroke-width="1.3"/>
    <path fill="#fffbe1" opacity=".9" d="M5 87h122l-3 3H8Z"/>
    <path fill="#79472036" d="m14 79 14-9 72-1 20 11-40 5H31Z"/>
    <use href="#boltHead" transform="translate(14 108) scale(.77)"/>
    <use href="#boltHead" transform="translate(118 108) scale(.77)"/>
  </g>
  <g id="picked">
    <path d="m0-14 13 7v15L0 17-13 8V-7Z" fill="#995327"/>
    <path d="m0-16 14 8V7L0 15-14 7V-8Z" fill="url(#goldTrim)"/>
    <path d="m0-12 10.5 6V5L0 11-10.5 5V-6Z" fill="#14866b"/>
    <path d="m-5 0 3.5 3.5L5.5-4" stroke="#fff9d7" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="3.7"/>
  </g>
</defs>
  <defs>
    <g id="bumper">
      <path d="M27 19H6L1 27v46l7 8h23Z" fill="#123737"/>
      <path d="M28 14H9l-8 8v45l8 8h20Z" fill="url(#steel)"/>
      <path d="M3 20 9 14h19v4H10Z" fill="#bbdad0"/>
      <path d="M5 32h18v30H5Z" fill="#244948"/>
      <path d="M5 32h8l-8 9Zm0 17 14-17h4v6L5 58Zm8 13 10-14v10l-3 4Z" fill="#ffbd43"/>
    </g>
    <path id="switchShape" d="M36 9H411l18 14v41l-16 16H35L20 66V24Z"/>
  </defs>`

const renovation = `
  <!-- Roof and glazed corner of a shop under renovation -->
  <path fill="#a96a34" d="m17 51 59-22 25 12v32L56 83 17 74Z"/>
  <path fill="#efb164" d="m18 37 39 6v36l-39-7Z"/>
  <path fill="#ffda91" d="m57 43 39-10v38l-39 8Z"/>
  <path fill="#11615a" d="m23 49 28 5v16l-28-5Zm40 0 13-3v29l-13 3Zm17-4 12-3v18l-12 3Z"/>
  <path fill="#80c8c7" d="m25 51 10 2v11l-10-2Zm13 2 10 2v12l-10-2Zm28-1 7-2v15l-7 2Z"/>
  <path fill="#d5f5da" d="m27 62 7-10-4-1-5 7v3Zm12 2 7-10-3-.5-5 7Z"/>
  <path fill="#ca6129" d="m20 65 34 6v5l-34-6Z"/>
  <path fill="#fff2c6" d="m20 64 34 6-4 2-34-6Z"/>
  <path fill="#12594d" d="m13 34 30-21 38-1 20 20v6L55 48l-42-8Z"/>
  <path fill="#f8c072" d="m17 35 26-19 15 25Z"/>
  <path fill="#38ae91" d="m42 13 41-6 21 23-47 10Z"/>
  <path fill="#238877" d="M42 13 83 7l4 5-42 7Zm7 10 42-7 4 5-42 8Z"/>
  <path fill="#147363" d="M42 12 57 38l47-9v5L55 44 40 20 15 38l-5-3Z"/>
  <path fill="#79debb" d="m10 35 31-25 42-5 2 3-42 6-30 23Z"/>
  <path fill="#fffae1" d="m18 37 38 6-5 11-41-7Z"/>
  <path fill="#f26034" d="m18 37 6 1-7 10-7-1zm12 2 6 1-7 10-6-1zm13 2 6 1-6 10-7-1Z"/>
  <path fill="#c74523" d="M10 47q2 8 7 1l6 1q1 8 7 1l6 1q1 8 7 1l8 2 5-11v8l-5 7Z"/>
  <path fill="#fff2ca" d="M17 48q2 8 6 1Zm13 2q1 8 6 1Zm13 2q2 8 8 2Z"/>
  <!-- Curled blueprint and carpenter's pencil -->
  <g transform="rotate(12 94 56)">
    <path fill="#235a7a" d="M72 38h39v41H72Z"/><path fill="#56a9cc" d="M71 39h34v38H71Z"/>
    <path d="M76 44h24v27H76zM76 56h10v-7m0 15v7m14-18H90v9h10" fill="none" stroke="#e3fbfa" stroke-width="1.8"/>
    <rect fill="#c7eaea" x="103" y="35" width="11" height="43" rx="3"/>
    <path fill="#fffeea" d="M105 36h5v41h-5Z"/><ellipse cx="108.5" cy="36" rx="5.5" ry="3.1" fill="#81bdcf"/><ellipse cx="108" cy="36" rx="3" ry="1.7" fill="#33698b"/>
  </g>
  <g transform="translate(112 29) rotate(27)">
    <path fill="#994529" d="M0 0h10v44l-5 12-5-12Z"/><path fill="#ffae1b" d="M0 6h7v38H0Z"/>
    <path fill="#ffe46c" d="M0 6h3v38H0Z"/><rect width="10" height="7" rx="2" fill="#fc6942"/>
    <path fill="#e2e7df" d="M0 6h10v4H0Z"/><path fill="#ffd294" d="M0 44h10L5 56Z"/><path fill="#1f4c4c" d="m3 51 4 0-2 6Z"/>
  </g>
  <use href="#trafficCone" transform="translate(23 62) scale(1.1)"/>
`

const survival = `
  <!-- The storm runs behind the timer -->
  <path fill="#6e95a3" d="M18 59Q3 51 13 38q3-5 11-6 7-22 27-11l37 1q19-3 21 12 18 5 10 20l-11 6Z"/>
  <path fill="#b3d1d7" d="M14 50q-7-13 13-17 8-24 32-8h28q17-5 20 12 16 0 12 13Z"/>
  <path fill="#fff" opacity=".65" d="M17 40q0-6 10-7 6-21 26-12-18-2-22 15-9-1-14 4Z"/>
  <path fill="#708f97" d="m98 74 6-34 15 6-6 33Z"/>
  <path fill="#335d6a" d="m96 74 3-29 5-5-4 36Z"/>
  <path fill="#ffe490" d="m106 46 9 3-.7 4-9-3Zm-1 8 9 3-.7 4-9-3Z"/>
  <g transform="rotate(12 65 49)">
    <path stroke="#234855" stroke-width="8" d="M65 9v12m25 5 6-7"/>
    <rect x="53" y="2" width="24" height="11" rx="3" fill="#244454"/>
    <rect x="53" y="2" width="24" height="6" rx="3" fill="#729a9b"/>
    <path stroke="#e06132" stroke-width="9" stroke-linecap="round" d="m92 14 9 8"/>
    <circle cx="68" cy="49" r="35" fill="#aa3b22"/>
    <circle cx="62" cy="48" r="35" fill="#f75d2d"/>
    <path d="M30 48A32 32 0 0 1 81 22" fill="none" stroke="#ffb655" stroke-width="5" stroke-linecap="round"/>
    <circle cx="62" cy="48" r="28" fill="#aa4123"/>
    <circle cx="62" cy="49.5" r="25.5" fill="url(#clockFace)"/>
    <path d="M62 49V24a25 25 0 0 1 24 29Z" fill="#ffc647"/>
    <path stroke="#435e55" stroke-width="3" d="M62 26v5m0 36v5M39 49h5m36 0h5"/>
    <g class="timerHand"><path d="M62 33v16l12 7" fill="none" stroke="#1b5d57" stroke-width="5" stroke-linecap="round"/>
    <circle cx="62" cy="49" r="4.8" fill="#e4622a"/></g>
  </g>
  <path fill="#b9641b" d="M25 36 8 64l13-2-5 19 24-29-14 1 12-19Z"/>
  <path fill="#ffce38" d="M22 35 7 61l12-1-4 20 20-28-12-1 13-17Z"/>
  <path fill="#fff3a2" d="m22 35 14-1-12 4-12 18Z"/>
  <path d="M85 65h27q10 0 9-6t-9-2M79 71h25q12 0 9 8t-10-1" fill="none" stroke="#6395a3" stroke-width="5" stroke-linecap="round"/>
  <path d="M85 63h27q10 0 9-6t-9-2M79 69h25q12 0 9 8t-10-1" fill="none" stroke="#efffff" stroke-width="4" stroke-linecap="round"/>
`

const sandbox = `
  <defs>
    <g id="looseBrick">
      <path fill="#b34324" d="M0 3 22 0v11L0 14Z"/>
      <path fill="#f67740" d="M0 3h16v11H0Z"/>
      <path fill="#ffbd7a" d="M0 3 5 0h17l-6 3Z"/>
    </g>
  </defs>
  <!-- Broken masonry -->
  <path fill="#984326" d="m15 74 2-45 10-5 20 1 4 13 15 16 31-5v26Z"/>
  <path fill="#ffd5a4" d="M14 30h25v13h12v13h19v12h19v10H14Z"/>
  <path fill="#ee703e" d="M14 30h24v11H14Zm0 13h10v11H14Zm12 0h24v11H26ZM14 56h23v10H14Zm25 0h24v10H39ZM14 68h11v10H14Zm13 0h24v10H27Z"/>
  <path fill="#ffb871" d="m14 30 10-7h24l-10 7ZM39 43l9-6h10l-8 6Z"/>
  <path fill="#ffbf26" d="M58 73 32 56l20 1-7-23 22 19 23-26-3 21 27-10-19 23 28 9-42 3Z"/>
  <path fill="#fff2a1" d="m70 73-25-12 18 2-9-15 16 9 21-11-4 13 16 3-21 10Z"/>
  <use href="#looseBrick" transform="translate(19 11) rotate(-27) scale(.8)"/>
  <use href="#looseBrick" transform="translate(104 32) rotate(-33) scale(.8)"/>
  <path d="m65 14 3-10 7 6Zm48 40 8-7 5 7ZM4 40l-2-8 8 1Z" fill="#f28737"/>
  <g class="demoHammer"><g transform="translate(-7 0) rotate(30 72 49)">
    <rect x="63" y="-9" width="16" height="58" rx="5" fill="#9b4823"/>
    <rect x="63" y="-9" width="11" height="49" rx="4" fill="#f39a32"/>
    <path fill="#ffda77" d="M64-2h4v36h-4Z"/>
    <rect x="60" y="-11" width="21" height="21" rx="5" fill="#144f4c"/>
    <rect x="60" y="-11" width="14" height="21" rx="4" fill="#278a7b"/>
    <path d="M61-6h19M61 0h19m-19 6h19" stroke="#174542" opacity=".7" stroke-width="2"/>
    <path fill="#183b42" d="M43 33h57v28H43Z"/>
    <path fill="#406368" d="M43 33h57v18H43Z"/>
    <path fill="#769d9d" d="M43 33h57v5H43Z"/>
    <path fill="#fcc14c" d="M60 38h5l-5 13h-5Zm10 0h5l-5 13h-5Z"/>
    <rect x="42" y="29" width="12" height="36" rx="3" fill="#719696"/>
    <rect x="89" y="29" width="14" height="36" rx="3" fill="#719696"/>
    <path fill="#d1e1d9" d="M42 34h12v21H42Zm47 0h14v21H89Z"/>
    <path stroke="#fff8df" d="M44 33h8m39 0h10" stroke-width="4"/>
  </g></g>
  <use href="#looseBrick" transform="translate(46 67) rotate(-15)"/>
  <use href="#looseBrick" transform="translate(73 66) rotate(14)"/>
  <use href="#trafficCone" transform="translate(98 55) scale(1.28)"/>
`

const scenes = { 0: renovation, '-2': survival, 4: sandbox }

const ignition = `<svg aria-hidden="true" viewBox="0 0 450 100">
  <path fill="#183e3f" d="M33 13H417l18 20v40l-20 20H33L13 73V33Z"/>
  <use href="#bumper"/><use href="#bumper" transform="translate(450 0) scale(-1 1)"/>
  <g class="switchCap">
    <use href="#switchShape" fill="#a93f1c" y="9"/>
    <use href="#switchShape" fill="#cf491b" y="5"/>
    <use href="#switchShape" fill="url(#startPaint)"/>
    <path d="M20 24 36 9h375l18 14-19-8H38Z" fill="#ffcd65"/>
    <path d="M24 65 38 76h372l15-12-13 16H35Z" fill="#dc461b"/>
    <path d="m40 17 35 0m-28 4h12" stroke="#fff4b4" stroke-width="3" stroke-linecap="round" opacity=".86"/>
    <path d="m413 22 13 6v30l-17 14h-20Z" fill="#bb3013" opacity=".24"/>
    <path d="M291 15h19l-31 60h-19Zm29 0h7l-31 60h-7Z" fill="#ffce73" opacity=".21"/>
    <use href="#boltHead" transform="translate(40 47) scale(1.4)"/>
    <use href="#boltHead" transform="translate(407 47) scale(1.4)"/>
    <g class="goArrows" fill="#ffedb4">
      <path opacity=".55" d="M330 30h12l13 15-13 16h-12l12-16Z"/>
      <path d="M350 30h12l13 15-13 16h-12l12-16Z"/>
    </g>
    <!-- A raised enamel play switch set into a brass retaining ring. -->
    <g transform="translate(97 44)">
      <circle r="43" cy="5" fill="#923416"/>
      <circle r="43" fill="url(#goldTrim)"/>
      <circle r="37" fill="#123b3b"/>
      <circle r="33" cy="1" fill="#0c544b"/>
      <circle r="32" cy="-3" fill="url(#standGreen)"/>
      <path d="M-27-13Q-17-34 5-31" fill="none" stroke="#98ead2" stroke-width="3.5" stroke-linecap="round"/>
      <path d="M-10-16Q-10-19-7-18L18-2Q21 0 18 3L-7 19Q-10 20-10 16Z" fill="#07443b"/>
      <path d="M-10-20Q-10-23-7-22L18-6Q21-4 18-1L-7 15Q-10 16-10 12Z" fill="#fff3ca"/>
    </g>
  </g>
</svg>`.replace(/>\s+</g, '><')

export function paintMenu() {
  // Keep the switch paints available while the home panel is hidden during play.
  document.body.insertAdjacentHTML(
    'afterbegin',
    `<svg aria-hidden="true" width="0" height="0" style="position:absolute">${shared}</svg>`,
  )
  const buttons = document.querySelectorAll('#menuPanel [data-site]')
  buttons.forEach((button, index) => {
    button.insertAdjacentHTML(
      'afterbegin',
      `
      <svg class="miniature" viewBox="0 0 132 132" aria-hidden="true">
        <use href="#pavement"/>
        <g class="scene" id="modeArt${index}">${scenes[button.dataset.site]}</g>
        <g class="selection">
          <use href="#glint" x="11" y="20"/>
          <use href="#glint" transform="translate(3 33) scale(.55)"/>
          <use href="#picked" x="114" y="14"/>
        </g>
      </svg>`,
    )
  })
  for (const button of document.querySelectorAll('.playSwitch'))
    button.insertAdjacentHTML('afterbegin', ignition)
}
