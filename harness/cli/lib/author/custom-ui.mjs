// Public presentation adapter. Only use the current seat's server projection.
export const title = "好友对局";
export const guide = "在下方选择操作。";
export function render(board, frame) {
  const pre = document.createElement("pre");
  pre.textContent = frame
    ? JSON.stringify(frame.view?.observation ?? frame.view, null, 2)
    : "等待玩家加入";
  board.replaceChildren(pre);
  const actions = (frame?.view?.legal ?? []).map((a) => [
    a.label ?? a.id ?? String(a),
    a.id ?? a,
  ]);
  return {
    actions,
    status: frame?.end
      ? "本局结束 " + JSON.stringify(frame.end)
      : actions.length
        ? "请选择操作"
        : "等待下一步",
  };
}
