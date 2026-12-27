export const title = "双舟归港";
export const guide = "各自驾驶一艘船，一起停在黄旗旁。每次移动消耗 1 格燃料。";
function boat(x, y, color, n) {
  return `<g transform="translate(${x} ${y})" stroke="#173d48" stroke-width="3" stroke-linejoin="round">
<ellipse rx="42" ry="7" cy="13" fill="#1f877f" opacity=".4" stroke="none"/>
<path d="M-24 -6v-23h32l9 23" fill="#fff8e2"/>
<path d="M-29 -29h40v-5h-40zM-18 -23h8v9h-8z" fill="#173d48"/>
<path d="M-37 -8h47l7 -6h26l-15 25h-52z" fill="${color}"/>
<path d="M-29 4H31" stroke="#fff8e2"/>
<text x="-2" y="-12" font-size="15" font-weight="bold" fill="#163946" stroke="none">${n}</text></g>`;
}
function flag(y) {
  return `<g transform="translate(592 ${y})"><path d="M0 12V-46" stroke="#244550" stroke-width="4"/><path d="M2 -46L38 -34L2 -22Z" fill="#ffd34d"/><path d="M-44 20h82" stroke="#fce18b" stroke-width="6" stroke-linecap="round"/></g>`;
}
export function render(board, frame) {
  const { pos, fuel } = frame?.view ?? { pos: [0, 0], fuel: 8 };
  const x = (i) => Math.max(50, Math.min(695, 148 + pos[i] * 148));
  const stamp = JSON.stringify([pos, frame?.seat]);
  if (board.dataset.stamp !== stamp) {
    board.dataset.stamp = stamp;
    board.innerHTML = `<svg viewBox="0 0 740 284" role="img" aria-label="双舟航线">
 <defs><pattern id="waves" width="74" height="35" patternUnits="userSpaceOnUse"><path d="M8 12q8 7 16 0q8 7 16 0M48 29q6 6 13 0q6 6 12 0" stroke="#bbebd7" stroke-width="2" fill="none" opacity=".72"/></pattern></defs>
 <path fill="#70c5bd" d="M0 0h740v284H0z"/><path fill="url(#waves)" d="M0 0h740v284H0z"/>
 <path fill="#fae0a8" d="M740 0H636Q599 30 646 53T655 129Q643 161 690 176T682 240Q642 244 631 284H740Z"/>
 <path fill="#98b071" d="M740 0H682Q640 25 685 45T700 102Q670 136 740 145Z"/>
 <g stroke="#173d48" stroke-width="3"><path fill="#fff8df" d="M664 82l9-59h21l10 59z"/><path fill="#ee7547" d="M669 48h29l3 14h-35zM666 24l18-15 18 15z"/><path d="M661 82h46" stroke-width="5"/></g>
 ${[91, 215]
   .map(
     (
       y,
       i,
     ) => `<path d="M28 ${y}H592" stroke="#f4fbdf" stroke-width="3" stroke-dasharray="6 11"/>${[148, 296, 444, 592].map((px) => `<circle cx="${px}" cy="${y}" r="6" stroke="#217e79" fill="#fcf4d9"/>`).join("")}${flag(y)}${boat(x(i), y, i ? "#4772bc" : "#ef7449", i + 1)}
 ${frame?.seat === i ? `<path d="M${x(i) - 9} ${y - 56}h18l-9 12z" fill="#173d48"/>` : ""}
 <text x="23" y="${y + 42}" fill="#143e49" font-size="18" font-weight="bold">${i + 1} 号 · ${pos[i] === 3 ? "到港" : (pos[i] < 3 ? "前进 " : "后退 ") + Math.abs(3 - pos[i]) + " 格"}</text>`,
   )
   .join("")}
 </svg>`;
  }
  return {
    status:
      frame?.end === "dock"
        ? "两艘船都到港了！"
        : frame?.end
          ? "燃料用完了"
          : "你驾驶 " + (frame?.seat + 1) + " 号 · 燃料 " + fuel + "/8",
    actions: [
      ["← 后退", -1],
      ["前进 →", 1],
    ],
  };
}
