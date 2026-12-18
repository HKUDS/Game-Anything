// Original miniatures for the in-game toolbar. All faces use the same 88 × 80 grid.
const base = `
  <path fill="var(--foot)" d="M4 32Q4 19 18 18H70Q84 19 84 32L85 58Q85 71 71 74Q44 79 17 74Q3 71 3 58Z"/>
  <path fill="var(--side)" d="M4 25H84L85 54Q85 68 70 70Q44 75 18 70Q3 68 3 54Z"/>
  <path fill="var(--rim)" d="M4 26Q4 15 18 14Q44 10 70 14Q84 15 84 26V51Q84 63 71 66Q44 70 17 66Q4 63 4 51Z"/>
  <path fill="var(--cap)" d="M6 27Q6 17 19 16Q44 12 69 16Q82 17 82 27V49Q82 60 70 62Q44 66 18 62Q6 60 6 49Z"/>
  <path fill="#fff" opacity=".25" d="M7 41V27Q7 17 19 16Q44 12 69 16Q80 17 81 25Q44 22 7 41Z"/>
  <path fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".65" d="M10 28Q10 20 19 20l9-1"/>
  <path fill="#fff" opacity=".32" d="M8 64l4 2v6l-4-2Zm68 2 4-2v6l-4 2Z"/>
  <ellipse cx="44" cy="55" rx="25" ry="5.5" fill="var(--shade)" opacity=".24"/>
  <g class="indicator"><rect x="33" y="65" rx="3" width="22" height="6" fill="#094c46"/>
  <rect x="35" y="65" rx="2" width="18" height="4" fill="#ffcf48"/><path stroke="#fff3a4" stroke-linecap="round" d="M38 66h11"/></g>`

const house = `
  <path fill="#af5428" d="m18 26 32 8 19-9v23L51 58l-33-8Z"/>
  <path fill="#ffda8b" d="m18 24 32 8v23l-32-8Z"/>
  <path fill="#db8b48" d="m50 32 19-9v22L50 55Z"/>
  <path fill="#246762" d="m22 31 24 6v15l-24-6Zm32 7 11-6v11l-11 6Z"/>
  <path fill="#a5e0cd" d="m24 34 5 1v10l-5-1Zm7 2 5 1v10l-5-1Zm8 1 5 1v8l-5-1Zm17 2 3-2v7l-3 2Zm5-3 3-2v7l-3 2Z"/>
  <path fill="#fcf1c8" d="m16 23 35 8v9l-35-8Z"/>
  <path fill="#eb542e" d="m16 23 5 1v10l-5-1Zm10 2 5 1v10l-5-1Zm10 2 5 1v11l-5-1Zm10 3 5 1v10l-5-1Z"/>
  <path fill="#16544d" d="m13 19 22-12 38 8v9L51 35l-38-9Z"/>
  <path fill="#2c9683" d="M13 19 35 7l38 8-22 12Z"/>
  <path fill="#ffdb8d" d="M19 19 36 10l31 6-17 8Z"/>
  <path fill="#fb9b39" d="M13 22l38 9v2l-38-9Z"/>
  <path fill="#b94e27" d="m49 5 9 1v11l-9-2Z"/><path fill="#903d24" d="m58 6 4-2v11l-4 2Z"/>
  <path fill="#ffce89" d="m47 5 5-3 12 2-6 4Z"/>
  <path d="M14 35Q0 51 29 57" stroke="#13524c" stroke-width="6" fill="none"/>
  <path d="M14 33Q0 49 29 55" stroke="#ffcd43" stroke-width="4" fill="none"/>
  <path fill="#ffcd43" d="m25 48 11 8-13 5Z"/>
  <path d="M68 51Q83 42 74 32" stroke="#ffe174" stroke-width="4" fill="none"/>
  <path fill="#ffe174" d="m69 28 12 3-10 8Z"/>`
const worker = `
  <path fill="#973e23" d="M18 50Q18 38 42 37Q68 37 68 50L65 55Q44 65 21 55Z"/>
  <path fill="#f46b32" d="M18 49Q22 36 42 38Q64 36 68 49L59 53 44 58 28 55Z"/>
  <path fill="#294959" d="M28 43h6v6h16v-6h6v14q-14 5-28 0Z"/>
  <path d="M31 49h.1M53 49h.1" stroke="#ffc24e" stroke-width="3" stroke-linecap="round"/>
  <rect x="20" y="21" width="46" height="21" rx="10" fill="#9d502b"/>
  <rect x="24" y="16" width="38" height="31" rx="14" fill="#c57543"/>
  <rect x="24" y="16" width="36" height="29" rx="13" fill="#ffbf77"/>
  <path fill="#643c2a" d="m23 22 1 12q7-1 8-12Zm40 0v12q-7-1-8-12Z"/>
  <path d="M34 31v3m15-3v3" stroke="#402e29" stroke-width="4" stroke-linecap="round"/>
  <path d="M38 38q4 4 8 0" stroke="#8c4427" stroke-width="2" stroke-linecap="round" fill="none"/>
  <path fill="#ca660e" d="M17 23Q20 3 43 3Q65 3 69 23l-1 4q-22 5-51 0Z"/>
  <path fill="#ffb312" d="M18 21Q21 3 43 3Q64 3 67 22Z"/>
  <path fill="#ffdb49" d="M23 18Q27 5 40 5L33 18Z"/>
  <path fill="#ee8712" d="M37 4q7-6 13 0l1 14H37Z"/><path fill="#ffcf2d" d="M37 4q5-5 10 0l1 13H36Z"/>
  <path fill="#ffc731" d="M14 21q21-6 56-1q4 3-1 5q-25 4-54-1Z"/>
  <path fill="#fff1a1" d="M16 21q19-6 50-1l-43 2Z"/>
  <path stroke="#158579" stroke-width="2.8" d="M42 7v8m-4-4h8"/>
  <g transform="rotate(24 67 39)">
    <rect x="63" y="31" width="7" height="27" rx="2" fill="#844728"/>
    <rect x="64" y="31" width="3" height="27" fill="#efac5a"/>
    <rect x="55" y="25" width="23" height="12" rx="2" fill="#2b434c"/>
    <path fill="#6d979b" d="M55 25h23v6H55Z"/><path fill="#b9d5cc" d="M55 25h5v11h-5Zm19 0h4v11h-4Z"/>
  </g>
  <circle cx="62" cy="49" r="7" fill="#dac09a"/><circle cx="61" cy="47" r="6" fill="#fff4d6"/>`

const undo = `
  <path fill="#0a564e" d="M13 29 36 9q3-1 3 2v10q34 0 34 35l-4 2Q58 42 39 42v10l-4 2-22-19Z"/>
  <path fill="#24a08b" d="M13 29 35 8q3-1 3 2v8q35 0 35 36Q60 36 38 36v10q0 3-3 1Z"/>
  <path fill="#55cab0" d="M13 29 35 8q3-1 3 2v8q23 0 30 17Q52 22 29 28l-11 5Z"/>
  <path fill="none" stroke="#cbf7d6" stroke-linecap="round" stroke-width="2.7" d="m20 26 13-12m10 7q11 1 17 6"/>
  <path fill="#157b6d" d="M14 31 36 49v4L14 35Z"/>`
const restartPath = 'M14 27V3l9 9C29 5 37 3 44 3a26 26 0 1 1-25 34h13a14 14 0 1 0 0-17l8 7Z'
const restart = `
  <path fill="#a84420" transform="translate(0 5)" d="${restartPath}"/>
  <path fill="#a84420" d="M14 26h26v6H14Z"/>
  <path fill="#ee652d" d="${restartPath}"/>
  <path fill="#ffa341" d="M14 27V3l9 9Q33 1 48 3q17 3 21 20l-12 1q-8-17-25-4Z"/>
  <path d="M17 10v14m12-13q15-10 29 0" fill="none" stroke="#ffdf8e" stroke-width="2.8" stroke-linecap="round"/>`
const blueprint = `
  <g transform="rotate(-12 39 34)">
    <rect x="16" y="12" width="45" height="46" rx="4" fill="#225775"/>
    <rect x="16" y="8" width="45" height="46" rx="4" fill="#418eb1"/>
    <path stroke="#97daec" stroke-width=".9" opacity=".68" d="M22 16h39M22 24h39M22 32h39M22 40h39M22 48h39M30 9v44m8-44v44m8-44v44m8-44v44"/>
    <path stroke="#fffadc" fill="none" stroke-width="2.8" d="M29 18h22v25H29Zm0 9h9v-9m0 20v5"/>
    <path fill="#8bc9d9" d="M13 10q5-5 11-1v45H13Z"/><circle cx="18.5" cy="54" r="5.5" fill="#e0f3ef"/><circle cx="18.5" cy="54" r="3" fill="#4381a0"/>
  </g>
  <path stroke="#733f22" stroke-width="11" stroke-linecap="round" d="m62 43 11 13"/>
  <path stroke="#f89a38" stroke-width="9" stroke-linecap="round" d="m62 41 11 13"/>
  <circle cx="52" cy="35" r="18" fill="#134e51"/>
  <circle cx="52" cy="32" r="18" fill="#1d8b80"/>
  <circle cx="52" cy="32" r="14" fill="#bcf1ec"/>
  <path fill="#fff" d="M39 34q2-16 19-14L41 37Z"/>`
const shake = `
  <path fill="#793921" d="M19 53l17-4 10 3-5 4 8 4-25-2Zm32-3 17-1 5 6-20 5-6-4Z"/>
  <path fill="#ffde89" d="m18 51 8-8 20 6-8 5Zm30 4 6-6 12-4 7 7Z"/>
  <g transform="rotate(-10 44 52)"><g class="shakeHouse">
    <path fill="#96431e" d="M28 12h32v39l-10 5-22-5Z"/>
    <path fill="#ffe39b" d="M28 12l22 3v38l-22-5Z"/>
    <path fill="#e89038" d="M50 15l10-5v38l-10 5Z"/>
    <path fill="#164f51" d="m25 9 12-6 26 3v9l-13 6-25-4Z"/>
    <path fill="#39b49d" d="m25 9 12-6 26 3-13 6Z"/>
    <path fill="#177e75" d="m25 9 25 3v6l-25-4Z"/>
    <path fill="#256069" d="m31 21 6 1v7l-6-1Zm10 2 6 1v7l-6-1ZM31 32l6 1v6l-6-1Zm10 2 6 1v6l-6-1ZM53 23l5-2v7l-5 2Zm0 11 5-2v7l-5 2Z"/>
    <path fill="#88d8d1" d="m31 21 6 1v3l-6-1Zm10 2 6 1v3l-6-1ZM31 32l6 1v3l-6-1Zm10 2 6 1v3l-6-1Z"/>
    <path fill="#d34d27" d="m35 41 8 1v10l-8-2Z"/>
  </g></g>
  <path fill="none" stroke="#174c4e" stroke-linecap="round" stroke-width="4" d="M18 24q-5 9 1 16M10 20Q2 33 12 45M65 19q7 6 4 17M72 14q10 11 5 25"/>`
const clipboard = `
  <g transform="rotate(8 44 32)">
  <rect x="22" y="7" width="44" height="54" rx="6" fill="#7b4929"/>
  <rect x="22" y="5" width="44" height="52" rx="6" fill="#d58b43"/>
  <rect x="26" y="10" width="36" height="44" rx="2" fill="#fffadc"/>
  <path d="M31 45h25m-25 4h18" stroke="#dfc89e" stroke-width="2.6"/>
  <path fill="#36525a" d="M32 7h6q0-12 12 0h6v9H32Z"/>
  <rect x="32" y="6" width="24" height="7" rx="2" fill="#779aa0"/>
  <circle cx="44" cy="6" r="2" fill="#fff5d0"/>
  <path d="m33 31 8 8 15-19" fill="none" stroke="#128165" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="m33 29 8 8 15-19" fill="none" stroke="#39bd7a" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
  </g>`
const lock = `
  <g class="keyLock">
    <path d="M58 44v-5a8 8 0 0 1 16 0v5" fill="none" stroke="#5b5144" stroke-width="6"/>
    <rect x="53" y="41" width="26" height="22" rx="5" fill="#885327"/>
    <rect x="53" y="40" width="26" height="19" rx="5" fill="#ffbc39"/>
    <path fill="#ffe789" d="M54 45q0-4 4-4h16q4 0 4 4Z"/>
    <path stroke="#71431a" stroke-width="4" stroke-linecap="round" d="M66 49v5"/><circle cx="66" cy="49" r="3.5" fill="#71431a"/>
  </g>`
const wind = `
  <ellipse cx="33" cy="55" rx="17" ry="5" fill="#345253"/>
  <path stroke="#235457" stroke-width="7" d="M32 7v48"/><path stroke="#aecbc0" stroke-width="3" d="M30 7v46"/>
  <circle cx="32" cy="6" r="5" fill="#ffb831"/>
  <path fill="none" stroke="#975126" stroke-width="2.6" d="M32 15 43 8m-11 7 12 17"/>
  <path fill="#a63b20" d="M44 8q19-1 34 11l-4 13q-15-4-30 4Z"/>
  <path fill="#ff6b32" d="M44 6q19-1 34 11l-4 12q-15-4-30 4Z"/>
  <path fill="#fff7d6" d="M51 6l7 1-2 23-7 2Zm14 4 6 3-3 15-6 1Z"/>
  <ellipse cx="44" cy="20" rx="6" ry="14" fill="#ffbf5d"/><ellipse cx="44" cy="20" rx="3.5" ry="11" fill="#843728"/>
  <path fill="none" stroke="#166988" stroke-width="5" stroke-linecap="round" d="M8 23h12a5 5 0 1 0-5-7M13 34h32q12 0 9 9t-12 0M7 43h13"/>
  <path fill="none" stroke="#b0faff" stroke-width="3.5" stroke-linecap="round" d="M8 21h12a5 5 0 1 0-5-7M13 32h32q12 0 9 9t-12 0M7 41h13"/>`
const gravity = `
  <path fill="#974c27" d="M13 14 30 4 48 13V34L31 44 13 34Z"/>
  <path fill="#f09c43" d="M13 13 31 22V41L13 32Z"/><path fill="#ffdb82" d="M13 13 30 3 48 12 31 22Z"/>
  <path fill="none" d="M17 18v11l10 6V23Z" stroke="#bd682e" stroke-width="2"/>
  <path fill="#0d574e" d="M55 6h12v23h10L61 46 45 29h10Z"/>
  <path fill="#22ae92" d="M55 3h12v22h10L61 41 45 25h10Z"/>
  <path fill="#83e4bb" d="M55 3h5v26h-9l-6-4h10Z"/>
  <rect x="15" y="48" width="59" height="6" rx="3" fill="#176a66"/>`
const speed = `
  <path fill="#103f46" d="M12 35a32 32 0 1 1 64 0v9q0 9-10 9H22q-10 0-10-9Z"/>
  <path fill="#327579" d="M12 32a32 32 0 1 1 64 0v7q0 9-10 9H22q-10 0-10-9Z"/>
  <path fill="#183f47" d="M17 32a27 27 0 1 1 54 0v9H17Z"/>
  <path fill="none" stroke="#65dfc5" stroke-width="7" d="M23 36a21 21 0 0 1 14-23"/>
  <path fill="none" stroke="#ffd13d" stroke-width="7" d="M40 12q8-1 14 3"/>
  <path fill="none" stroke="#fe6139" stroke-width="7" d="M57 17q9 7 8 19"/>
  <path fill="#ff9a37" d="m38 31 25-18-14 26Z"/><circle fill="#fff9da" cx="44" cy="35" r="6"/>`
const film = `
  <g transform="rotate(-7 44 32)">
    <rect x="9" y="10" width="70" height="50" rx="9" fill="#103f43"/>
    <rect x="9" y="6" width="70" height="49" rx="9" fill="#19786e"/>
    <path fill="#49b4a3" d="M9 16Q9 6 19 6H69Q79 6 79 16Z"/>
    <rect x="14" y="16" width="60" height="29" rx="4" fill="#114e50"/>
    <path stroke="#fff5c8" stroke-width="4" stroke-dasharray="6 5" d="M19 11h50M19 50h50"/>
    <path fill="#c5621b" d="M36 24Q36 20 40 22L56 31Q59 33 56 35L40 43Q36 45 36 41Z"/>
    <path fill="#ffca38" d="M36 21Q36 17 40 19L56 28Q59 30 56 32L40 40Q36 42 36 38Z"/>
    <path fill="#fff2ac" d="M36 30V21Q36 17 40 19L54 27 40 23Z"/>
  </g>`
const replay = `
  <path fill="#115d55" d="M42 10 10 33l32 23Zm34 0L44 33l32 23Z"/>
  <path fill="#22a992" d="M42 5 10 28l32 23Zm34 0L44 28l32 23Z"/>
  <path fill="#73e0bd" d="M42 5 10 28h32Zm34 0L44 28h32Z"/>`
const locate = `
  <circle cx="44" cy="31" r="24" fill="#f16c32" stroke="#973d21" stroke-width="4"/>
  <circle cx="44" cy="29" r="16" fill="#fff2bf"/><circle cx="44" cy="29" r="8" fill="#e55327"/>
  <path stroke="#1b5e5c" stroke-linecap="round" stroke-width="6" d="M44 3v10m0 32v10M17 29h11m32 0h11"/>`
const mystery = `<circle cx="44" cy="31" r="28" fill="#405180"/><path stroke="#ffefad" fill="none" stroke-width="8" stroke-linecap="round" d="M34 22Q35 12 45 13C60 14 57 28 49 30Q44 32 44 36m0 11v.1"/>`

const mega = `
  <path fill="#fff3aa" d="M39 57 7 40l19 2L15 15l24 13 7-25 7 22 26-6-15 19 17 6-31 13Z"/>
  <g transform="rotate(35 44 30)">
    <rect x="39" y="25" width="10" height="44" rx="4" fill="#904322"/>
    <rect x="40" y="25" width="6" height="40" rx="3" fill="#f89633"/>
    <path stroke="#155450" stroke-width="12" d="M44 45v19"/>
    <path stroke="#61bca1" stroke-width="2" d="m39 49 9-3m-9 9 9-3m-9 9 9-3"/>
    <rect x="14" y="8" width="60" height="29" rx="6" fill="#113f41"/>
    <rect x="14" y="6" width="60" height="23" rx="5" fill="#14796e"/>
    <path fill="#64c9b2" d="M19 7h51l3 6H15Z"/>
    <path stroke="#c46b1b" stroke-width="9" d="M23 5v33m42-33v33M44 6v31"/>
    <path stroke="#ffcc38" stroke-width="9" d="M23 4v26M65 4v26M44 6v24"/>
    <path stroke="#fff1a0" stroke-width="9" d="M23 4v7m42-7v7M44 6v5"/>
    <path stroke="#7b979b" stroke-width="7" d="M14 9v26M74 9v26"/>
    <path stroke="#d9f2e7" stroke-width="7" d="M14 7v20M74 7v20"/>
    <circle cx="44" cy="21" r="6" fill="#91401e"/><circle cx="44" cy="20" r="4" fill="#fff0aa"/>
  </g>`

const upgrade = `${mega}
  <g class="upgradeArrows" stroke-linejoin="round">
    <path fill="#943e18" stroke="#fff6c2" stroke-width="3" d="M51 47 67 32 83 47V68L67 57 51 68Z"/>
    <path fill="#ffb317" d="M52 46 67 33 82 46V53L67 42 52 53Zm0 12 15-12 15 12v7L67 54 52 65Z"/>
    <path fill="#ffed82" d="M52 46 67 33 82 46 67 38Zm0 12 15-12 15 12-15-7Z"/>
  </g>`
const giant = `${mega}
  <g transform="rotate(35 44 30)">
    <rect fill="#ad3d1b" x="19" y="4" width="50" height="34" rx="4"/>
    <rect fill="#ef5927" x="19" y="3" width="50" height="26" rx="4"/>
    <path stroke="#ffca39" stroke-width="8" d="M19 3v34m50-34v34M33 5v29M55 5v29"/>
    <path stroke="#fff49f" stroke-width="8" d="M19 3v8M69 3v8M33 5v6M55 5v6"/>
    <circle fill="#105652" cx="44" cy="20" r="11"/>
    <circle fill="#ffca39" cx="44" cy="19" r="8"/>
    <circle fill="#fff5bb" cx="44" cy="18" r="5"/>
  </g>`

// Stopwatch and play triangle on the same moulded key as the other tools.
const test = `
  <g transform="rotate(9 44 32)">
    <path d="M44 3v10m21 2-6 6" stroke="#284e51" stroke-width="8"/>
    <rect x="34" y="0" width="20" height="8" rx="3" fill="#267769"/>
    <rect x="35" y="0" width="18" height="4" rx="2" fill="#73d3b3"/>
    <rect x="59" y="11" width="14" height="7" rx="3" transform="rotate(37 66 15)" fill="#ec5d27"/>
    <circle cx="44" cy="37" r="26" fill="#123f40"/>
    <circle cx="44" cy="33" r="26" fill="#228878"/>
    <path d="M21 32a23 23 0 0 1 31-21" fill="none" stroke="#7ee2b5" stroke-width="3" stroke-linecap="round"/>
    <circle cx="44" cy="33" r="20" fill="#134e50"/>
    <path d="M35 24Q35 20 39 22L56 32Q60 35 56 38L39 48Q35 50 35 46Z" fill="#ca621b"/>
    <path d="M35 21Q35 17 39 19L56 29Q60 32 56 35L39 45Q35 47 35 43Z" fill="#ffda54"/>
    <path d="M36 35V21Q36 19 39 20L54 29 43 25Z" fill="#fff8b7"/>
  </g>
  <path d="M7 24h18l-9 12h10L7 57l6-16H4Z" fill="#c95a1c"/>
  <path d="M9 21h17l-10 12h10L8 53l6-16H5Z" fill="#ffcc34"/>
  <path d="M10 22h12L7 34Z" fill="#fff6ba"/>`

const artwork = {
  test,
  mega,
  upgrade,
  giant,
  wind,
  gravity,
  speed,
  film,
  replay,
  locate,
  mystery,
  overview: house,
  follow: worker,
  undo,
  restart,
  view: blueprint,
  shake,
  finish: clipboard,
}

export function toolSymbol(name) {
  return `<svg viewBox="0 0 88 64" aria-hidden="true">${name === 'building' ? cottage : artwork[name]}</svg>`
}

export function keyFace(name) {
  return `<span class="keyArt"><svg viewBox="0 0 88 80" aria-hidden="true" focusable="false">
    ${base}<g class="miniTool">${artwork[name]}</g>${name === 'finish' || name === 'test' ? lock : ''}
  </svg></span>`
}

export function paintKey(button, name = button.dataset.art || button.id) {
  button.dataset.art = name
  button.innerHTML = keyFace(name)
}

// Home and pause share the same settings row.
const settingsArt = {
  language: `
    <path fill="#a44921" d="M37 18H69Q76 18 76 25V44Q76 50 70 50H66L68 60 54 50H37Z"/>
    <path fill="#ff972e" d="M37 15H69Q76 15 76 22V40Q76 46 70 46H64L66 54 55 46H37Z"/>
    <path fill="#114d4e" d="M12 16Q12 7 21 7H54Q62 7 62 16V39Q62 47 54 47H36L19 57 21 47Q12 47 12 39Z"/>
    <path fill="#188d7e" d="M12 12Q12 3 21 3H54Q62 3 62 12V35Q62 43 54 43H34L20 52 22 43Q12 43 12 35Z"/>
    <path fill="none" stroke="#70d5bb" stroke-width="3" stroke-linecap="round" d="M16 14q0-7 7-7h22"/>`,
  music: `
    <g transform="rotate(-6 44 31)">
      <path fill="#154958" d="M28 15 67 8V47H58V23L37 27V52H28Z"/>
      <ellipse fill="#154958" cx="24" cy="51" rx="13" ry="9"/><ellipse fill="#154958" cx="54" cy="46" rx="13" ry="9"/>
      <path fill="#208e95" d="M28 10 67 3V43H58V18L37 22V47H28Z"/>
      <path fill="#5bcdbf" d="M28 10 67 3V10L28 17Z"/>
      <ellipse fill="#24a89b" cx="24" cy="47" rx="13" ry="9"/><ellipse fill="#24a89b" cx="54" cy="42" rx="13" ry="9"/>
      <path fill="none" stroke="#b4fbea" stroke-linecap="round" stroke-width="3" d="M32 13 61 8M16 46q2-4 9-4m21-1q2-4 9-4"/>
    </g>`,
  sound: `
    <path fill="#94401b" d="M14 25H26L47 10Q51 8 51 13V56Q51 61 47 59L26 45H14Z"/>
    <path fill="#f98629" d="M22 23 46 6Q50 3 50 8V51Q50 56 46 54L22 39Z"/>
    <path fill="#ffbf34" d="M22 23 46 6V29H22Z"/>
    <rect x="12" y="20" width="19" height="24" rx="5" fill="#164a50"/>
    <rect x="12" y="20" width="18" height="16" rx="4" fill="#3c8588"/>
    <path stroke="#94d1bf" stroke-width="3" stroke-linecap="round" d="M16 24h9"/>
    <path fill="none" stroke="#147a74" stroke-width="6" stroke-linecap="round" d="M59 20q10 10 0 20m9-30q19 20 0 40"/>`,
  help: `
    <g transform="rotate(10 44 32)">
      <rect x="21" y="8" width="45" height="52" rx="6" fill="#244f6e"/>
      <rect x="24" y="12" width="40" height="45" rx="4" fill="#ffedba"/>
      <rect x="19" y="3" width="46" height="48" rx="5" fill="#3b8dbc"/>
      <path fill="#245f85" d="M25 3h5v48h-5Z"/>
      <path fill="#ffa032" d="M50 48h10v15l-5-4-5 4Z"/>
      <path fill="none" stroke="#9bdaee" stroke-width="2.5" d="M32 7h27"/>
      <path fill="none" stroke="#fff6cd" stroke-linecap="round" stroke-width="6" d="M38 21q1-10 11-7c8 3 6 11 0 13q-4 1-4 5m0 8v.2"/>
    </g>`,
}
const cottage = `
  <path fill="#b05829" d="M21 26 43 8 67 27V58H21Z"/>
  <path fill="#ffd37f" d="M21 25 43 7 66 26V53H21Z"/>
  <path fill="#cf733a" d="M56 10h8v19h-8Z"/>
  <path fill="#104d49" d="M12 29 41 5q3-2 6 0l29 24-5 9-27-21-27 21Z"/>
  <path fill="#1d9b87" d="M12 25 41 2q3-2 6 0l29 23-5 8-27-21-27 21Z"/>
  <path fill="none" stroke="#77dac2" stroke-linecap="round" stroke-width="3" d="M18 24 43 5l10 8"/>
  <path fill="#9b4823" d="M37 34h14v20H37Z"/>
  <path fill="#ec6d2b" d="M39 35h11v19H39Z"/>
  <circle fill="#fff2a9" cx="47" cy="44" r="1.7"/>
  <path fill="#1b625f" d="M25 34h8v10h-8Zm30 0h8v10h-8Z"/>
  <path fill="#aff2dd" d="M26 35h6v6h-6Zm30 0h6v6h-6Z"/>`

export function paintPauseTools() {
  for (const [id, art] of Object.entries(settingsArt)) {
    document.getElementById(id).insertAdjacentHTML(
      'afterbegin',
      `<span class="keyArt"><svg viewBox="0 0 88 80" aria-hidden="true">
        ${base}<g class="miniTool">${art}</g>
      </svg></span>`,
    )
  }
  for (const [id, art] of [
    ['retry', restart],
    ['backHome', cottage],
  ]) {
    document
      .getElementById(id)
      .insertAdjacentHTML('afterbegin', `<svg viewBox="6 -2 76 65" aria-hidden="true">${art}</svg>`)
  }
}
