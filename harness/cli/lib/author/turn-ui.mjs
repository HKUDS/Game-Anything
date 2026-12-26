export const title = "最后一颗";
export const guide = "轮流拿走 1 或 2 颗棋子，拿到最后一颗的人获胜。";
export function render(board, frame) {
  const { pile, turn } = frame?.view ?? { pile: 7, turn: 0 };
  board.innerHTML = `<svg viewBox="0 0 740 240" aria-label="剩余 ${pile} 颗"><path fill="#27796e" d="M0 0h740v240H0z"/>${Array.from({ length: 7 }, (_, i) => `<g transform="translate(${94 + 92 * i} 120)"><circle r="36" stroke="#87c5a5" fill="#21665d" stroke-width="2"/>${i < pile ? '<circle r="34" cy="1" fill="#bd7537"/><circle r="34" cy="-6" fill="#ffdb82"/><circle r="25" cy="-6" stroke="#e9ad52" fill="none" stroke-width="3"/>' : ""}</g>`).join("")}</svg>`;
  return {
    status: frame?.end
      ? frame.end.winner === frame.seat
        ? "你赢了！"
        : "朋友赢了！"
      : turn === frame?.seat
        ? "轮到你了"
        : "等待朋友拿棋",
    actions:
      turn === frame?.seat
        ? [
            ["拿 1 颗", 1],
            ["拿 2 颗", 2],
          ].slice(0, pile)
        : [],
  };
}
