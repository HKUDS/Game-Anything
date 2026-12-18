const paths = {
  wind: 'M3 8h10a3 3 0 1 0-3-3M2 12h17a3 3 0 1 0-3-3M5 16h10a3 3 0 1 1-3 3',
  quake: 'M2 13h4l3-10 4 18 3-13 2 5h4',
  clock: 'M10 2h4m-2 0v3m6 2 2-2m-8 4v5l3 2M21 14a9 9 0 1 1-18 0 9 9 0 0 1 18 0',
  lift: 'M4 10l4-5 4 5M8 5v14m5-5 4 5 4-5m-4 5V5',
  wall: 'M2 4h20v16H2ZM2 9h20M2 15h20M8 4v5m8 0v6M8 15v5',
  cup: 'M6 3h12v6a6 6 0 1 1-12 0ZM6 5H2v2q0 5 5 5m11-7h4v2q0 5-5 5m-5 3v6m-5 0h10',
  check: 'M4 12l5 5L20 6',
  lock: 'M5 10h14v11H5ZM8 10V7a4 4 0 1 1 8 0v3m-4 5v2',
  close: 'M5 5l14 14M5 19 19 5',
  down: 'M5 9l7 7 7-7',
  home: 'M3 11 12 3l9 8M5 9v12h5v-7h4v7h5V9',
  play: 'M6 4l13 8-13 8z',
  pause: 'M8 4v16m8-16v16',
}
// Material samples for the commission goals.
const swatches = {
  wood: `<path fill="#e8a45e" d="M8 5 16 2l8 3v22l-8 3-8-3Z"/><path fill="#ad6236" d="m16 8 8-3v22l-8 3Z"/><path fill="#ffdc95" d="M8 5l8-3 8 3-8 3Z"/><path stroke="#f4bf78" d="M11 10v13"/>`,
  glass: `<path fill="#106a65" d="M2 7h24v22H2zM26 7l4-3v22l-4 3Z"/><path fill="#54ada4" d="m2 7 4-3h24l-4 3Z"/><path fill="#bce0d8" d="M4 9h9v16H4zm11 0h9v16h-9Z"/><path fill="#ecfaf1" d="m4 20 9-10v4l-9 10Zm11-2 8-9h-4l-4 5Z"/>`,
  bricks: `<path fill="#d67d51" d="M3 9h22v18H3z"/><path fill="#ac5936" d="m25 9 4-3v18l-4 3Z"/><path fill="#f3ad78" d="m3 9 4-3h22l-4 3Z"/>
    <path fill="none" stroke="#ffe7bd" stroke-width="1.4" d="M3 15h22M3 21h22M14 9v6m0 6v6M8 15v6m11-6v6"/>`,
  done: `<circle cx="16" cy="16" r="13" fill="#137e70"/><path stroke="#fff" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="m9 16 5 5 9-10"/>`,
}
swatches.wallPanel =
  '<g transform="translate(11,1) scale(.68 .96)">' +
  swatches.bricks +
  '</g><g transform="translate(0,4) scale(.59 .84)">' +
  swatches.glass +
  '</g>'
// Tiny architectural models for the mode selector. Use solid faces and shaded edges.
const pieces = {
  reset: `<path fill="#aa4e25" d="M8 8v25h25l-9-9a15 15 0 1 1-5 18H8a25 25 0 1 0 9-26Z"/>
    <path fill="#f57a38" d="M8 5v24h25l-9-9a15 15 0 1 1-5 18H8a25 25 0 1 0 9-26Z"/><path fill="#fec074" d="M8 5v24h4V9Z"/>`,
  undo: `<path fill="#105b54" d="M5 32 30 9v13q32 0 29 37-8-16-29-15v11Z"/><path fill="#239583" d="M5 28 30 5v13q32 0 29 37-8-16-29-15v11Z"/><path fill="#75c3a5" d="M5 28 30 5v5L9 31Z"/>`,
  atlas: `
    <g transform="rotate(-9 32 34)" stroke-linejoin="round">
      <path fill="#ab5c2c" stroke="#ab5c2c" stroke-width="4" d="M5 26 22 19 40 26 58 19V53L40 60 22 54 5 60Z"/>
      <path fill="#fff0b1" stroke="#fff2bf" stroke-width="4" d="M5 23 22 16 40 23 58 16V49L40 56 22 50 5 56Z"/>
      <path fill="#91ce8a" d="M6 24 22 18V48L6 54Zm34 1 17-7v30l-17 6Z"/>
      <path fill="#dbb868" d="M22 18 40 25V54L22 48Z"/>
      <path fill="#ffdc7b" d="m22 18 18 7v29l-18-6Z" opacity=".64"/>
      <path fill="none" stroke="#fffbce" stroke-width="5" d="m5 31 17 2 18 13 17-15M14 33l-4 20m32-10 12 6"/>
      <path fill="#4bb2bd" d="M5 46 22 39 40 49V54L22 44 5 52Z"/>
    </g>
    <ellipse cx="33" cy="42" rx="10" ry="3.5" fill="#824627" opacity=".47"/>
    <path fill="#97321c" d="M33 44Q16 28 16 18a17 17 0 1 1 34 0q0 10-17 26"/>
    <path fill="#f7592d" d="M32 40Q16 26 16 17a16 16 0 1 1 32 0q0 9-16 23"/>
    <path fill="none" stroke="#ffab5e" stroke-width="3.5" stroke-linecap="round" d="M20 14Q23 5 33 5"/>
    <circle cx="32" cy="18" r="7.8" fill="#be401e"/><circle cx="32" cy="16" r="7" fill="#fff8ce"/>`,
  forward: `<path fill="#ffca48" d="M2 11h17l17 21-17 21H2l17-21Z"/><path fill="#fffad6" d="M27 11h17l17 21-17 21H27l17-21Z"/>`,
  coin: `
    <g transform="rotate(-12 32 32)">
      <ellipse cx="33" cy="35" rx="28" ry="28" fill="#a95115"/>
      <ellipse cx="33" cy="33" rx="28" ry="28" fill="#ec8912"/>
      <path fill="none" stroke="#b95b0c" stroke-width="3" d="m12 44 1 6m7 1 1 7m9-5 1 8m9-9 1 8m7-13 2 7m5-14 2 6"/>
      <circle cx="31" cy="29" r="28" fill="#ffbf16"/>
      <path fill="#ffe75b" d="M4 36A28 28 0 0 1 52 10L15 52Q7 46 4 36Z"/>
      <circle cx="31" cy="30" r="22" fill="#fff082"/>
      <circle cx="31" cy="28" r="22" fill="#d6780e"/>
      <circle cx="31" cy="30" r="20" fill="#ffa913"/>
      <path fill="#ffca26" d="M12 36A20 20 0 0 1 45 16L19 46Q14 42 12 36Z"/>
      <path fill="#bd6510" d="M16 23h7l2 12 4-10h5l3 10 3-12h7l-6 20h-7l-3-9-3 9h-7Z"/>
      <path fill="#fff29a" d="M16 20h7l2 12 4-10h5l3 10 3-12h7l-6 20h-7l-3-9-3 9h-7Z"/>
      <path fill="none" stroke="#fffbd2" stroke-linecap="round" stroke-width="4" d="M10 15Q17 4 32 4"/>
    </g>`,
  star: `
    <g transform="rotate(-10 32 32)" stroke-linejoin="round" stroke-width="6">
      <path stroke="#b05719" fill="#b05719" d="M32 8 40 24 58 27 45 40 48 58 32 50 16 58 19 40 6 27 24 24Z"/>
      <path stroke="#ffb219" fill="#ffdf42" d="M32 3 40 20 58 23 45 36 48 54 32 46 16 54 19 36 6 23 24 20Z"/>
      <path fill="#fff292" d="M32 3 32 31 6 23 24 20Z"/>
      <path fill="#f6961d" d="m32 31 26-8-13 13 3 18Zm0 0v15l-16 8Z"/>
      <path fill="none" stroke="#fffbc1" stroke-linecap="round" stroke-width="3" d="m11 23 13-2 7-13"/>
    </g>`,
  prize: `
    <path fill="none" stroke="#d57617" stroke-width="6" d="M17 13H5q0 20 20 20m22-20h12q0 20-20 20"/>
    <path fill="#d1721a" d="M14 7h36v13q0 16-14 21v8l10 5v5H18v-5l10-5v-8Q14 36 14 20Z"/>
    <path fill="#ffbd18" d="M14 7h33v13c0 22-33 21-33 0ZM22 53h20v3H22Z"/>
    <path fill="#ffe681" d="M19 10h7v21q-7-4-7-13Z"/>
    <rect x="11" y="4" width="42" height="7" rx="3" fill="#f79c21"/>
    <path fill="#ffda61" d="M14 5h32v3H14Z"/>`,
  rubble: `
    <path fill="#943f23" d="M4 43 35 33 60 42v11L27 61 4 54Z"/>
    <path fill="#f57c38" d="m4 42 22 4 34-5v10l-34 7-22-7Z"/>
    <path fill="#ffc274" d="M4 42 33 32 60 41 26 48Z"/>
    <path fill="#bb4820" d="m26 48 34-7v10l-34 7Z"/>
    <g transform="rotate(-40 30 28)">
      <rect x="25" y="10" width="12" height="51" rx="4" fill="#854322"/>
      <rect x="26" y="15" width="8" height="43" rx="3" fill="#ffbc4c"/>
      <rect x="8" y="9" width="46" height="24" rx="3" fill="#243d49"/>
      <path fill="#608d96" d="M10 9h42v16H10Z"/>
      <path fill="#d5eee9" d="M8 8h9v23H8Zm37 0h9v23h-9Z"/>
      <path fill="#85a8ac" d="M8 25h9v6H8Zm37 0h9v6h-9Z"/>
    </g>
    <path fill="#ffdb47" d="m43 32 7-15 6 5Zm5 2 12-6 2 6Z"/>`,
  walk: `<path fill="none" stroke="#294955" stroke-width="8" stroke-linecap="round" d="m29 34-8 14-12 6m20-20 9 9 5 15"/><path fill="none" stroke="#df6232" stroke-width="7" stroke-linecap="round" d="m12 34 7-12 14-2 9 11h10"/><path fill="#e96c2d" d="m26 18 12 4-5 18-13-3Z"/><circle fill="#a76432" cx="37" cy="11" r="9"/><path fill="#ffbd30" d="M26 10a11 10 0 0 1 22 0h4v4H25Z"/>`,

  model: `<path fill="#ba7034" d="m5 19 27 12 26-12v27L32 59 5 46Z"/>
  <path fill="#ffd58b" d="M5 19 32 6l26 13-26 14Z"/>
  <path fill="#eb9b4a" d="m5 19 27 14v26L5 46Z"/>
  <path fill="#16796b" d="m13 15 8-4 27 13v11l-8 4V29Z"/>
  <path stroke="#ffe3a2" stroke-width="3" d="m10 38 12 6"/>`,
  mallet: `<g transform="rotate(39 32 32)"><rect x="27" y="17" width="11" height="45" rx="3" fill="#7e4229"/><rect x="27" y="17" width="7" height="43" rx="2" fill="#ffcd75"/><rect x="8" y="5" width="48" height="21" rx="4" fill="#274752"/><path fill="#4b7277" d="M10 7h41v13H10Z"/><rect x="6" y="5" width="9" height="21" rx="2" fill="#bad3cb"/><rect x="48" y="5" width="9" height="21" rx="2" fill="#dbe7d9"/><path fill="#86a7a7" d="M6 20h9v6H6zm42 0h9v6h-9z"/><path fill="#f7ffff" d="M6 6h9v4H6zm42 0h9v4h-9z"/></g>`,
}
export const icon = (id) =>
  pieces[id]
    ? '<i class="piece"><svg viewBox="0 0 64 64" aria-hidden="true">' + pieces[id] + '</svg></i>'
    : swatches[id]
      ? '<i class="badge"><svg viewBox="0 0 32 32" aria-hidden="true">' + swatches[id] + '</svg></i>'
      : '<i><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
        paths[id] +
        '"/></svg></i>'
document.querySelectorAll('[data-icon]').forEach((i) => (i.outerHTML = icon(i.dataset.icon)))
