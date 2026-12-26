import { Player, http } from "./client.mjs";
import { title, guide, render } from "./ui.mjs";
const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.hash.slice(1));
const key = params.get("key") || "";
let target = params.get("room");
const errors = {
  room: "房间已关闭，请向朋友索取新链接。",
  identity: "席位已过期，请重新加入。",
  invite: "邀请已失效，向房主索取完整链接。",
  full: "房间已满或已开局，请朋友另开一局。",
  version: "游戏版本不同，请刷新页面。",
  illegal: "当前不能执行这个操作。",
  inactive: "请等待其他玩家。",
  stale: "进度已更新，请再试一次。",
  capacity: "房间已满，请稍后重试。",
};
const help = {
  local:
    "当前仅能在这台电脑试玩。可用另一浏览器打开邀请。和同一 Wi-Fi 下的朋友玩，请房主用 --lan 重新启动。",
  lan: "需要在同一可信网络内，允许游戏端口的入站连接。访客 Wi-Fi 可能隔离设备。异地可用 --tunnel 或虚拟组网。",
  proxy: "请房主确认 HTTPS 代理能转发整个站点和 POST 请求。",
  pinggy: "首次打开时点 Enter Site。若停在提示页，请刷新一次。",
  tunnel: "检查房主的隧道进程是否仍在运行，重启后邀请地址会变化。",
};
$("title").textContent = document.title = title;
$("guide").textContent = guide;
let player,
  settings,
  busy = false,
  offline = false,
  queued = null;
const storageKey = () => "ga-seat:" + key + ":" + target;
function save(session) {
  try {
    if (session) sessionStorage.setItem(storageKey(), JSON.stringify(session));
    else sessionStorage.removeItem(storageKey());
  } catch {}
}
function lobby(message = "") {
  player = new Player(http("/", key), settings.game);
  $("room").hidden = $("link").hidden = true;
  $("players").replaceChildren();
  $("lobby").hidden = false;
  $("join").hidden = !target;
  $("create").hidden = !!target;
  $("actions").replaceChildren();
  $("status").textContent = target
    ? "朋友邀请你一起玩"
    : "开一间房，邀请朋友一起玩";
  $("notice").textContent = message;
  render($("board"), null);
}
function clearRoom(message) {
  save(null);
  target = null;
  params.delete("room");
  history.replaceState(null, "", "/#" + params);
  lobby(message);
}
function controls(items) {
  const container = $("actions");
  const id = JSON.stringify(items);
  if (
    container.dataset.id === id &&
    container.childElementCount === items.length
  )
    return;
  container.dataset.id = id;
  container.replaceChildren(
    ...items.map(([label, value]) => {
      const b = document.createElement("button");
      b.textContent = label;
      b.onclick = () => perform("input", value);
      return b;
    }),
  );
}
function draw(frame) {
  const { seat, ready, end, round, present } = frame;
  $("lobby").hidden = true;
  $("room").hidden = false;
  $("copy").hidden = ready;
  if (ready) $("link").hidden = true;
  $("again").hidden = !end || present.includes("empty");
  $("again").disabled = frame.again;
  $("again").textContent = frame.again
    ? "等待朋友确认 " + frame.votes + "/" + present.length
    : "再来一局";
  $("players").replaceChildren(
    ...present.map((state, i) => {
      const span = document.createElement("span");
      span.dataset.state = state;
      span.textContent =
        i +
        1 +
        " 号" +
        (seat === i ? " · 你" : "") +
        " · " +
        { empty: "待加入", away: "等待重连", online: "在线" }[state];
      return span;
    }),
  );
  const { token, ...publicFrame } = frame;
  const ui = render($("board"), publicFrame);
  const status = !ready
    ? "等待朋友加入"
    : end?.left !== undefined
      ? "有玩家离开了房间"
      : ui.status;
  $("status").textContent = "第 " + round + " 局 · " + status;
  controls(ready && !end ? ui.actions : []);
  $("network").textContent =
    Math.round(frame.rtt) + " ms · " + frame.bytes + " B";
}
async function perform(op, arg) {
  if (!player) return;
  // A click during a slow poll must not disappear. Keep at most one gesture,
  // and never carry it into a new round or retry after an uncertain reply.
  if (busy) {
    if (busy === "sync" && op !== "sync")
      queued = {
        op,
        arg,
        room: player.session.room,
        round: player.state?.round,
      };
    return;
  }
  busy = op;
  if (op !== "sync") $("notice").textContent = "";
  try {
    const r =
      op === "input" ? await player.input(arg) : await player.call(op, arg);
    if (offline) {
      offline = false;
      $("notice").textContent = "已恢复连接";
    }
    if (r.left) {
      clearRoom("已离开房间");
      return;
    }
    if (r.error && !r.view) {
      clearRoom(errors[r.error] || r.error);
      return;
    }
    if (r.token) {
      target = r.room;
      params.set("room", target);
      history.replaceState(null, "", "/#" + params);
      save(player.session);
    }
    if (r.error) $("notice").textContent = errors[r.error] || r.error;
    if (r.ready && $("notice").textContent.includes("复制"))
      $("notice").textContent = "";
    try {
      draw(player.state);
    } catch (error) {
      $("status").textContent = "界面加载失败，请房主检查 online/ui.mjs";
      throw new Error("render failed", { cause: error });
    }
  } catch (error) {
    if (!(
      error instanceof TypeError ||
      error.name === "TimeoutError" ||
      error instanceof SyntaxError
    ))
      throw error;
    offline = true;
    $("network").textContent = "连接中断";
    $("notice").textContent = player.session.token
      ? "正在恢复席位，请保持页面打开。"
      : "连接失败，请检查地址并重试。";
  } finally {
    busy = false;
    const next = queued;
    queued = null;
    if (
      next &&
      !offline &&
      next.room &&
      next.room === player.session.room &&
      next.round === player.state?.round
    )
      void perform(next.op, next.arg);
  }
}
$("copy").onclick = async () => {
  const link = $("link");
  link.value = player.state?.invitation
    ? location.origin + player.state.invitation
    : location.href;
  try {
    await navigator.clipboard.writeText(link.value);
    $("notice").textContent = "已复制，发给朋友即可加入。";
  } catch {
    link.hidden = false;
    link.select();
    $("notice").textContent = document.execCommand("copy")
      ? "已复制邀请链接"
      : "请选择上方链接并复制。";
  }
};
$("create").onclick = () => perform("create", { private: true });
$("join").onclick = () => perform("join", { room: target });
$("leave").onclick = () => perform("leave");
$("again").onclick = () => perform("rematch", { round: player.state.round });
async function boot() {
  try {
    const response = await fetch("/settings", {
      headers: key ? { "x-ga-invite": key } : {},
      signal: AbortSignal.timeout(5000),
    });
    settings = await response.json();
    if (!response.ok) {
      $("status").textContent = errors[settings.error] || "地址不可用";
      $("network").textContent = "未连接";
      return;
    }
  } catch {
    $("status").textContent = "正在重新连接…";
    setTimeout(boot, 2000);
    return;
  }
  $("scope").textContent =
    {
      lan: "局域网",
      local: "仅本机试玩",
      proxy: "在线",
      tunnel: "临时隧道",
      pinggy: "异地联机",
    }[settings.scope] +
    " · " +
    settings.seats +
    " 人";
  $("help").textContent = help[settings.scope];
  $("network").textContent = "已连接";
  lobby();
  let session;
  try {
    session = JSON.parse(sessionStorage.getItem(storageKey()));
  } catch {}
  if (target && session?.room === target) {
    $("lobby").hidden = true;
    player.session = session;
    await perform("sync");
  }
  async function poll() {
    if (player.session.token && !busy) await perform("sync");
    setTimeout(
      poll,
      offline
        ? 1200
        : settings.mode === "live" && player.state?.ready && !player.state.end
          ? Math.max(50, settings.ms || 100)
          : 500,
    );
  }
  poll();
}
boot();
