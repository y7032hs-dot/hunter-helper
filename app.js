// Hunter Helper — 게임 사냥 도우미
// 모든 데이터는 브라우저의 localStorage에 저장됩니다.

const $ = (id) => document.getElementById(id);
const CURRENT_KEY = "hh.current";
const HISTORY_KEY = "hh.history";
const SETTINGS_KEY = "hh.settings";

// ----- 상태 -----
let session = load(CURRENT_KEY) || newSession();
let tick = null;

function newSession() {
  return { running: false, startedAt: null, elapsedMs: 0, kills: 0, drops: [] };
}

function load(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}
function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* 저장 불가 시 무시 */ }
}

// 페이지 안에서 띄우는 확인 창 (브라우저 기본 confirm 대신)
function ask(message, onYes) {
  $("askText").textContent = message;
  $("askBox").hidden = false;
  $("askYes").focus();
  $("askYes").onclick = () => { $("askBox").hidden = true; onYes(); };
  $("askNo").onclick = () => { $("askBox").hidden = true; };
}

// ----- 설정 -----
const settingInputs = ["spot", "expPerKill", "expGoal"];
const savedSettings = load(SETTINGS_KEY) || {};
settingInputs.forEach((id) => {
  if (savedSettings[id] !== undefined) $(id).value = savedSettings[id];
  $(id).addEventListener("input", () => {
    const s = {};
    settingInputs.forEach((k) => (s[k] = $(k).value));
    save(SETTINGS_KEY, s);
    render();
  });
});
const num = (id) => Math.max(0, Number($(id).value) || 0);

// ----- 시간 -----
function elapsed() {
  return session.elapsedMs + (session.running ? Date.now() - session.startedAt : 0);
}
function fmtTime(ms) {
  const s = Math.floor(ms / 1000);
  const p = (n) => String(n).padStart(2, "0");
  return `${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`;
}
function fmtNum(n) { return Math.round(n).toLocaleString("ko-KR"); }

// ----- 화면 갱신 -----
function render() {
  const ms = elapsed();
  const hours = ms / 3600000;
  const exp = session.kills * num("expPerKill");
  const goal = num("expGoal");
  const expPerHour = hours > 0 ? exp / hours : 0;

  $("timer").textContent = fmtTime(ms);
  $("kills").textContent = fmtNum(session.kills);
  $("exp").textContent = fmtNum(exp);
  $("killsPerHour").textContent = fmtNum(hours > 0 ? session.kills / hours : 0);
  $("expPerHour").textContent = fmtNum(expPerHour);

  const pct = goal > 0 ? Math.min(100, (exp / goal) * 100) : 0;
  $("progressPct").textContent = `${pct.toFixed(1)}%`;
  $("progressBar").style.width = `${pct}%`;

  if (goal > 0 && exp >= goal) $("eta").textContent = "레벨업! 🎉";
  else if (expPerHour > 0) $("eta").textContent = fmtTime(((goal - exp) / expPerHour) * 3600000);
  else $("eta").textContent = "-";

  const active = session.running || session.elapsedMs > 0;
  $("startBtn").disabled = session.running;
  $("startBtn").textContent = active && !session.running ? "계속하기" : "시작";
  $("pauseBtn").disabled = !session.running;
  $("endBtn").disabled = !active;
  $("killBtn").disabled = !session.running;
  $("kill10Btn").disabled = !session.running;
  $("undoBtn").disabled = !session.running || session.kills === 0;
}

function renderDrops() {
  const list = $("dropList");
  list.innerHTML = "";
  if (session.drops.length === 0) {
    list.innerHTML = '<li class="empty">아직 획득한 아이템이 없어요</li>';
    return;
  }
  session.drops.forEach((d, i) => {
    const li = document.createElement("li");
    li.innerHTML = `<span></span><span class="meta">x${d.count}</span>`;
    li.firstChild.textContent = d.name;
    const del = document.createElement("button");
    del.textContent = "삭제";
    del.onclick = () => { session.drops.splice(i, 1); persist(); renderDrops(); };
    li.appendChild(del);
    list.appendChild(li);
  });
}

function renderHistory() {
  const list = $("historyList");
  const history = load(HISTORY_KEY) || [];
  list.innerHTML = "";
  if (history.length === 0) {
    list.innerHTML = '<li class="empty">끝낸 사냥이 여기에 쌓여요</li>';
    return;
  }
  history.forEach((h) => {
    const li = document.createElement("li");
    const left = document.createElement("div");
    const title = document.createElement("div");
    title.textContent = `${h.spot || "이름 없는 사냥터"} · ${fmtTime(h.elapsedMs)}`;
    const meta = document.createElement("div");
    meta.className = "meta";
    const drops = h.drops.map((d) => `${d.name} x${d.count}`).join(", ");
    meta.textContent = `${new Date(h.endedAt).toLocaleString("ko-KR")} · 처치 ${fmtNum(h.kills)} · 경험치 ${fmtNum(h.exp)} (시간당 ${fmtNum(h.expPerHour)})` + (drops ? ` · ${drops}` : "");
    left.append(title, meta);
    li.appendChild(left);
    list.appendChild(li);
  });
}

function persist() { save(CURRENT_KEY, session); }

// ----- 버튼 동작 -----
function startTick() {
  clearInterval(tick);
  tick = setInterval(render, 1000);
}

$("startBtn").onclick = () => {
  session.running = true;
  session.startedAt = Date.now();
  persist(); startTick(); render();
};

$("pauseBtn").onclick = () => {
  session.elapsedMs = elapsed();
  session.running = false;
  clearInterval(tick);
  persist(); render();
};

$("endBtn").onclick = () => ask("이번 사냥을 끝내고 기록에 저장할까요?", endSession);

function endSession() {
  const ms = elapsed();
  const exp = session.kills * num("expPerKill");
  const history = load(HISTORY_KEY) || [];
  history.unshift({
    spot: $("spot").value.trim(),
    endedAt: Date.now(),
    elapsedMs: ms,
    kills: session.kills,
    exp,
    expPerHour: ms > 0 ? exp / (ms / 3600000) : 0,
    drops: session.drops,
  });
  save(HISTORY_KEY, history.slice(0, 50));
  session = newSession();
  clearInterval(tick);
  persist(); render(); renderDrops(); renderHistory();
}

function addKills(n) {
  session.kills = Math.max(0, session.kills + n);
  persist(); render();
}
$("killBtn").onclick = () => addKills(1);
$("kill10Btn").onclick = () => addKills(10);
$("undoBtn").onclick = () => addKills(-1);

// 스페이스바로도 처치 +1
document.addEventListener("keydown", (e) => {
  if (e.code === "Space" && session.running && e.target.tagName !== "INPUT" && e.target.tagName !== "BUTTON" && $("askBox").hidden) {
    e.preventDefault();
    addKills(1);
  }
});

$("dropForm").onsubmit = (e) => {
  e.preventDefault();
  const name = $("dropName").value.trim();
  const count = Math.max(1, Number($("dropCount").value) || 1);
  if (!name) return;
  const existing = session.drops.find((d) => d.name === name);
  if (existing) existing.count += count;
  else session.drops.push({ name, count });
  $("dropName").value = "";
  $("dropCount").value = 1;
  persist(); renderDrops();
};

$("clearHistoryBtn").onclick = () => ask("지난 사냥 기록을 모두 삭제할까요?", () => {
  save(HISTORY_KEY, []);
  renderHistory();
});

// ----- 시작 -----
if (session.running) startTick();
render(); renderDrops(); renderHistory();
