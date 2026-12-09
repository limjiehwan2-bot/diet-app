(() => {
  "use strict";

  /* =====================================================================
   * 상수 / 유틸
   * ===================================================================== */
  const KEY = "sikdan.v1";
  const MEALS = [
    { id: "b", name: "아침" },
    { id: "l", name: "점심" },
    { id: "d", name: "저녁" },
    { id: "s", name: "간식" },
  ];
  const ACTIVITIES = [
    [1.2, "거의 안 움직여요", "주로 앉아서 생활"],
    [1.375, "가벼운 활동", "주 1~3회 가벼운 운동"],
    [1.55, "보통 활동", "주 3~5회 운동"],
    [1.725, "활발한 활동", "주 6~7회 운동"],
    [1.9, "매우 활발", "하루 2회 운동·육체노동"],
  ];
  const GOALS = { lose: ["감량", -500], keep: ["유지", 0], gain: ["증량", 300] };
  const WEEK = ["일", "월", "화", "수", "목", "금", "토"];

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const n0 = (v) => Math.round(v).toLocaleString("ko-KR");
  const num = (v) => { const x = parseFloat(String(v).replace(",", ".")); return Number.isFinite(x) ? x : NaN; };
  const r2 = (v) => Math.round(v * 100) / 100;
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  const pad = (n) => String(n).padStart(2, "0");
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parse = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
  const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
  const today = () => iso(new Date());
  const dayLabel = (s) => { const d = parse(s); return `${d.getMonth() + 1}월 ${d.getDate()}일 (${WEEK[d.getDay()]})`; };

  /* =====================================================================
   * 저장소
   * ===================================================================== */
  const blank = () => ({ profile: null, logs: {}, custom: [], recent: [] });
  function load() {
    try {
      const r = JSON.parse(localStorage.getItem(KEY));
      if (r && typeof r === "object") return { ...blank(), ...r };
    } catch (e) { /* 손상되었거나 접근 불가 → 빈 데이터 */ }
    return blank();
  }
  let db = load();
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(db)); }
    catch (e) { toast("저장하지 못했어요. 저장 공간을 확인해 주세요."); }
  }
  try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) { /* noop */ }

  const peek = (d) => db.logs[d] || { items: [], water: [] };
  const day = (d) => db.logs[d] || (db.logs[d] = { items: [], water: [] });
  const tidy = (d) => { const l = db.logs[d]; if (l && !l.items.length && !l.water.length) delete db.logs[d]; };
  const kcalOf = (d) => peek(d).items.reduce((s, i) => s + i.kcal, 0);
  const waterOf = (d) => peek(d).water.reduce((s, v) => s + v, 0);

  /* =====================================================================
   * 권장 칼로리 / 물 계산
   *  - 기초대사량: Mifflin-St Jeor 공식
   *  - 권장 칼로리: 기초대사량 × 활동계수 ± 목표(감량 -500 / 증량 +300), 최소 여 1,200 · 남 1,500
   *  - 권장 물: 체중 × 33ml
   * ===================================================================== */
  function calc(p) {
    const bmr = 10 * p.weight + 6.25 * p.height - 5 * p.age + (p.sex === "m" ? 5 : -161);
    const tdee = bmr * p.activity;
    const floor = p.sex === "m" ? 1500 : 1200;
    const raw = Math.round((tdee + GOALS[p.goal][1]) / 10) * 10;
    const m = p.height / 100;
    const bmi = p.weight / (m * m);
    return {
      bmr, tdee, bmi, floor, floored: raw < floor,
      goal: Math.max(raw, floor),
      water: Math.round((p.weight * 33) / 50) * 50,
      std: m * m * 22,
    };
  }
  const bmiLabel = (b) => (b < 18.5 ? "저체중" : b < 23 ? "정상" : b < 25 ? "과체중" : "비만");
  const validProfile = (p) => p && p.age >= 10 && p.age <= 100 && p.height >= 100 && p.height <= 230 && p.weight >= 30 && p.weight <= 250;
  function targets() {
    const p = db.profile;
    if (!validProfile(p)) return { kcal: 2000, water: 2000, set: false };
    const c = calc(p);
    return { kcal: p.kcalOverride || c.goal, water: p.waterOverride || c.water, set: true };
  }

  /* =====================================================================
   * 화면 상태
   * ===================================================================== */
  const ui = { tab: "today", date: today(), loaded: today(), range: 7, sel: null };
  let draft = null;

  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg; t.classList.add("show");
    clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("show"), 2200);
  }

  /* =====================================================================
   * 화면: 오늘
   * ===================================================================== */
  function viewToday() {
    const t = targets(), d = ui.date, kcal = kcalOf(d), water = waterOf(d);
    const items = peek(d).items;
    const pct = kcal / t.kcal, rem = t.kcal - kcal;
    const state = pct > 1 ? "over" : pct >= 0.9 ? "near" : "ok";
    const msg = state === "over" ? `목표보다 ${n0(-rem)} kcal 초과했어요`
      : state === "near" ? `거의 다 왔어요. ${n0(rem)} kcal 남았어요`
      : `목표까지 ${n0(rem)} kcal 남았어요`;
    const wRem = Math.max(t.water - water, 0), wPct = Math.min(water / t.water, 1) * 100;
    const wl = peek(d).water;

    return `
    <div class="datebar">
      <button class="nav" data-act="date" data-n="-1" aria-label="이전 날">‹</button>
      <label class="datebtn"><span>${dayLabel(d)}</span>${d === today() ? '<i class="pill">오늘</i>' : ""}
        <input type="date" id="datepick" value="${d}" aria-label="날짜 선택"></label>
      <button class="nav" data-act="date" data-n="1" aria-label="다음 날">›</button>
    </div>
    ${d !== today() ? '<button class="link todaylink" data-act="date-today">오늘로 돌아가기</button>' : ""}

    ${t.set ? "" : `<div class="card banner"><p>키와 몸무게를 입력하면 하루 권장 칼로리와 물 섭취량을 계산해 드려요.</p><button data-act="tab" data-v="settings">입력하기</button></div>`}

    <section class="card hero ${state}" aria-label="칼로리 현황">
      <p class="label">오늘 먹은 칼로리</p>
      <p class="big"><b>${n0(kcal)}</b><span>kcal</span></p>
      <div class="meter" role="img" aria-label="권장 ${n0(t.kcal)}kcal 중 ${n0(kcal)}kcal 섭취"><i style="width:${Math.min(pct, 1) * 100}%"></i></div>
      <div class="cap"><span>${Math.round(pct * 100)}%</span><span>권장 ${n0(t.kcal)} kcal</span></div>
      <p class="headline">${msg}</p>
    </section>

    <section class="card water" aria-label="물 섭취 현황">
      <div class="row"><h2>물</h2><span class="muted">목표 ${n0(t.water)} ml</span></div>
      <p class="big amt"><b>${n0(water)}</b><span>ml</span></p>
      <div class="meter" role="img" aria-label="물 섭취 ${Math.round(wPct)}%"><i style="width:${wPct}%"></i></div>
      <div class="cap"><span>${Math.round(wPct)}%</span><span>${water >= t.water ? "목표를 달성했어요" : `${n0(wRem)} ml 남음 · 250ml 컵 약 ${Math.ceil(wRem / 250)}잔`}</span></div>
      <div class="quick">
        <button data-act="water" data-ml="150">+150</button><button data-act="water" data-ml="250">+250</button>
        <button data-act="water" data-ml="500">+500</button><button data-act="water-custom">직접</button>
      </div>
      <button class="link" data-act="water-undo" ${wl.length ? "" : "disabled"}>${wl.length ? `마지막 기록 취소 (${n0(wl[wl.length - 1])}ml)` : "기록한 물이 없어요"}</button>
    </section>

    ${MEALS.map((m) => {
      const list = items.filter((i) => i.meal === m.id), sum = list.reduce((s, i) => s + i.kcal, 0);
      return `<section class="card" aria-label="${m.name}">
        <div class="meal-head"><h2>${m.name}</h2><span class="kc">${n0(sum)} kcal</span>
          <button class="addbtn" data-act="add-food" data-meal="${m.id}">추가</button></div>
        ${list.length ? `<div class="items">${list.map(itemRow).join("")}</div>` : `<p class="empty">아직 기록이 없어요</p>`}
      </section>`;
    }).join("")}`;
  }

  const qtyStr = (q) => String(r2(q));
  function itemRow(i) {
    const detail = i.mode === "g" ? `${qtyStr(i.qty)}g` : i.qty === 1 ? i.unit : `${i.unit} × ${qtyStr(i.qty)}`;
    return `<button class="item" data-act="edit-item" data-id="${i.id}"><div class="nm"><b>${esc(i.name)}</b><span>${esc(detail)}</span></div><span class="k">${n0(i.kcal)} kcal</span></button>`;
  }

  /* =====================================================================
   * 화면: 기록
   * ===================================================================== */
  function viewHistory() {
    const t = targets(), N = ui.range, end = today();
    const days = Array.from({ length: N }, (_, i) => addDays(end, i - N + 1));
    const ks = days.map(kcalOf), ws = days.map(waterOf);
    const logged = ks.filter((v) => v > 0);
    const avgK = logged.length ? logged.reduce((a, b) => a + b, 0) / logged.length : 0;
    const wLogged = ws.filter((v) => v > 0);
    const avgW = wLogged.length ? wLogged.reduce((a, b) => a + b, 0) / wLogged.length : 0;
    const i = ui.sel ? days.indexOf(ui.sel) : -1;
    const ro = (vals, avg, unit) => i >= 0
      ? `<div class="readout">${dayLabel(days[i])}<b>${n0(vals[i])} ${unit}</b></div>`
      : `<div class="readout">기록한 날 평균<b>${avg ? n0(avg) : "-"} ${unit}</b></div>`;
    const rows = days.map((d, k) => ({ d, k: ks[k], w: ws[k] })).filter((r) => r.k || r.w).reverse();

    return `
    <h1 class="h-title">기록</h1>
    <div class="seg" role="tablist" style="margin-bottom:14px">
      <button class="${N === 7 ? "on" : ""}" data-act="range" data-v="7">최근 7일</button>
      <button class="${N === 30 ? "on" : ""}" data-act="range" data-v="30">최근 30일</button>
    </div>
    <section class="card"><div class="row chart-head"><h2>섭취 칼로리</h2>${ro(ks, avgK, "kcal")}</div>
      ${chart(days, ks, t.kcal, "")}
      <p class="muted" style="margin-top:8px">빨간 막대는 권장 칼로리를 넘은 날이에요. 막대를 누르면 수치가 보여요.</p></section>
    <section class="card"><div class="row chart-head"><h2>물 섭취</h2>${ro(ws, avgW, "ml")}</div>
      ${chart(days, ws, t.water, "w")}</section>
    <section class="card"><h2>날짜별 기록</h2>
      ${rows.length ? rows.map((r) => `
        <button class="dayrow" data-act="goto-date" data-d="${r.d}">
          <span class="d">${dayLabel(r.d)}</span>
          <span class="v ${r.k > t.kcal ? "bad" : ""}">${n0(r.k)} kcal${r.k > t.kcal ? "<em>▲ 초과</em>" : ""}</span>
          <span class="v w">${n0(r.w)} ml${r.w >= t.water ? "<em>✓</em>" : ""}</span>
        </button>`).join("") : `<p class="empty">이 기간에 기록이 없어요. 오늘 탭에서 식사를 추가해 보세요.</p>`}
    </section>`;
  }

  function chart(days, vals, goal, cls) {
    const max = Math.max(goal, ...vals) * 1.12 || 1;
    const N = days.length, td = today();
    const cols = days.map((d, k) => {
      const v = vals[k], over = v > goal;
      return `<button class="col ${v ? "" : "none"} ${ui.sel === d ? "sel" : ""}" data-act="chart-sel" data-d="${d}" aria-label="${dayLabel(d)} ${n0(v)}">
        <span class="bar ${over && !cls ? "over" : ""}" style="height:${(v / max) * 100}%"></span></button>`;
    }).join("");
    const xl = days.map((d, k) => {
      const dt = parse(d);
      const show = N === 7 || k % 5 === 0 || k === N - 1;
      return `<span class="${d === td ? "today" : ""}">${show ? (N === 7 ? `${dt.getDate()}<br>${WEEK[dt.getDay()]}` : dt.getDate()) : ""}</span>`;
    }).join("");
    return `<div class="chart r${N} ${cls}"><div class="plot">${cols}<div class="goal" style="bottom:${(goal / max) * 100}%"><span>권장 ${n0(goal)}</span></div></div><div class="xl">${xl}</div></div>`;
  }

  /* =====================================================================
   * 화면: 내 정보
   * ===================================================================== */
  function viewSettings() {
    const p = draft;
    const standalone = window.navigator.standalone || matchMedia("(display-mode: standalone)").matches;
    const val = (v) => (v == null || Number.isNaN(v) ? "" : v);
    return `
    <h1 class="h-title">내 정보</h1>
    <section class="card">
      <h2>몸 정보</h2>
      <div class="form">
        <div class="field"><span>성별</span>
          <div class="seg"><button class="${p.sex === "m" ? "on" : ""}" data-act="set" data-k="sex" data-v="m">남성</button><button class="${p.sex === "f" ? "on" : ""}" data-act="set" data-k="sex" data-v="f">여성</button></div></div>
        <div class="grid3">
          <div class="field"><span>나이(세)</span><input id="f-age" type="number" inputmode="numeric" placeholder="30" value="${val(p.age)}"></div>
          <div class="field"><span>키(cm)</span><input id="f-height" type="number" inputmode="decimal" placeholder="170" value="${val(p.height)}"></div>
          <div class="field"><span>몸무게(kg)</span><input id="f-weight" type="number" inputmode="decimal" placeholder="65" value="${val(p.weight)}"></div>
        </div>
        <div class="field"><span>평소 활동량</span>
          <select id="f-activity">${ACTIVITIES.map(([v, a, b]) => `<option value="${v}" ${p.activity === v ? "selected" : ""}>${a} (${b})</option>`).join("")}</select></div>
        <div class="field"><span>목표</span>
          <div class="seg">${Object.entries(GOALS).map(([k, [name]]) => `<button class="${p.goal === k ? "on" : ""}" data-act="set" data-k="goal" data-v="${k}">${name}</button>`).join("")}</div></div>
      </div>
      <p class="note" id="saved-note">입력하면 자동으로 저장돼요.</p>
    </section>

    <section class="card" id="calc-card"></section>

    <section class="card">
      <h2>목표 직접 정하기</h2>
      <p class="note">영양사나 의사에게 받은 목표가 있다면 입력하세요. 비워 두면 위 계산값을 써요.</p>
      <div class="form">
        <div class="field"><span>하루 칼로리 목표(kcal)</span><input id="f-kcal" type="number" inputmode="numeric" placeholder="자동 계산" value="${val(p.kcalOverride)}"></div>
        <div class="field"><span>하루 물 목표(ml)</span><input id="f-water" type="number" inputmode="numeric" placeholder="자동 계산" value="${val(p.waterOverride)}"></div>
      </div>
    </section>

    <section class="card">
      <h2>내 음식 (${db.custom.length})</h2>
      ${db.custom.length ? db.custom.map((c, i) => `<div class="custom-row"><div><b>${esc(c.n)}</b><span>${c.mode === "g" ? "100g당" : esc(c.u)} · ${n0(c.k)} kcal</span></div><button data-act="del-custom" data-i="${i}">삭제</button></div>`).join("")
        : `<p class="empty">음식 추가 화면에서 “직접 입력”으로 저장하면 여기에 모여요.</p>`}
    </section>

    <section class="card">
      <h2>AI 칼로리 검색</h2>
      <p class="note">음식 검색에서 목록에 없는 음식을 AI가 대신 찾아 줘요. ${getKey() ? `API 키가 저장돼 있어요 (끝자리 ${esc(getKey().slice(-4))}).` : "사용하려면 Anthropic API 키가 필요해요."}</p>
      <div class="form"><div class="field"><span>${getKey() ? "API 키 바꾸기" : "API 키"}</span><input id="ai-key-s" type="password" placeholder="sk-ant-..." autocomplete="off" autocapitalize="off" spellcheck="false"></div></div>
      <div class="btn-row"><button class="btn primary" data-act="ai-key-set">저장</button>${getKey() ? '<button class="btn danger" data-act="ai-key-del">키 삭제</button>' : ""}</div>
      <p class="note">키는 이 기기에만 저장되고 백업 파일에는 들어가지 않아요. 검색할 때 음식 이름이 Anthropic 서버로 전송되며, 사용량만큼 소액의 요금이 부과돼요.
        키는 <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noopener">console.anthropic.com</a>에서 만들고, 월 사용 한도를 정해 두면 안전해요.</p>
    </section>

    <section class="card">
      <h2>데이터</h2>
      <p class="note">기록은 이 기기의 이 앱 안에만 저장돼요. 기기를 바꾸거나 앱을 지우기 전에 백업해 두세요.</p>
      <div class="stack">
        <button class="btn block" data-act="export">백업 파일 저장</button>
        <button class="btn block" data-act="import">백업 파일 불러오기</button>
        <button class="btn danger block" data-act="reset">모든 데이터 삭제</button>
      </div>
    </section>

    ${standalone ? "" : `<section class="card"><h2>홈 화면에 설치</h2>
      <p class="note">iPhone Safari에서 이 페이지를 열고 하단의 <b>공유</b> 버튼 → <b>홈 화면에 추가</b>를 누르면 앱처럼 쓸 수 있어요. 설치한 뒤에는 오프라인에서도 열려요.</p></section>`}
    <p class="note" style="text-align:center">계산값은 일반적인 추정치이며 의학적 조언이 아니에요.<br>질환이 있거나 임신·수유 중이면 전문가와 상의하세요.</p>`;
  }

  function newDraft() {
    return { sex: "m", activity: 1.375, goal: "keep", kcalOverride: null, waterOverride: null, ...(db.profile || {}) };
  }
  function readDraft() {
    draft.age = num($("#f-age").value);
    draft.height = num($("#f-height").value);
    draft.weight = num($("#f-weight").value);
    draft.activity = num($("#f-activity").value);
    const k = num($("#f-kcal").value), w = num($("#f-water").value);
    draft.kcalOverride = k > 0 ? Math.round(k) : null;
    draft.waterOverride = w > 0 ? Math.round(w) : null;
  }
  function commitDraft() {
    const card = $("#calc-card");
    if (!validProfile(draft)) {
      card.innerHTML = `<h2>하루 권장량</h2><p class="empty">나이, 키, 몸무게를 입력하면 권장 칼로리와 물 섭취량을 계산해 드려요.</p>`;
      return;
    }
    db.profile = { ...draft }; save();
    const c = calc(draft), t = targets();
    card.innerHTML = `
      <h2>하루 권장량</h2>
      <div class="result" style="margin-top:6px">
        <div class="r hero"><div>하루 권장 칼로리 (${GOALS[draft.goal][0]})<span>${draft.kcalOverride ? "직접 설정한 값" : "활동 대사량 " + (GOALS[draft.goal][1] > 0 ? "+" : "") + (GOALS[draft.goal][1] || "±0") + " kcal"}</span></div><b>${n0(t.kcal)} kcal</b></div>
        <div class="r hero w"><div>하루 권장 물 섭취량<span>${draft.waterOverride ? "직접 설정한 값" : "몸무게 × 33ml"}</span></div><b>${n0(t.water)} ml</b></div>
        <div class="r"><div>기초대사량<span>가만히 있어도 쓰는 에너지</span></div><b>${n0(c.bmr)} kcal</b></div>
        <div class="r"><div>활동 대사량<span>활동량까지 반영한 하루 소비량</span></div><b>${n0(c.tdee)} kcal</b></div>
        <div class="r"><div>BMI<span>아시아·태평양 기준</span></div><b>${c.bmi.toFixed(1)} · ${bmiLabel(c.bmi)}</b></div>
        <div class="r"><div>표준 체중<span>키 기준 BMI 22</span></div><b>${c.std.toFixed(1)} kg</b></div>
      </div>
      ${c.floored && !draft.kcalOverride ? `<p class="note">계산값이 너무 낮아 건강을 위해 최소 ${n0(c.floor)} kcal로 맞췄어요.</p>` : ""}`;
    $("#saved-note").textContent = "저장됨 ✓";
  }

  /* =====================================================================
   * 렌더링
   * ===================================================================== */
  function render() {
    const v = $("#view");
    if (ui.tab === "settings" && !draft) draft = newDraft();
    v.innerHTML = ui.tab === "today" ? viewToday() : ui.tab === "history" ? viewHistory() : viewSettings();
    $$("#tabbar button").forEach((b) => { b.classList.toggle("on", b.dataset.v === ui.tab); b.setAttribute("aria-current", b.dataset.v === ui.tab ? "page" : "false"); });
    if (ui.tab === "settings") commitDraft();
  }

  /* =====================================================================
   * 바텀 시트 (음식 추가 / 수정 / 물 직접 입력)
   * ===================================================================== */
  let sheet = null;
  const root = $("#sheet-root");
  function openSheet(s) {
    sheet = s;
    root.innerHTML = `<div class="backdrop" data-act="sheet-close"></div><div class="sheet" role="dialog" aria-modal="true"><div id="sheet-body"></div></div>`;
    document.body.classList.add("modal");
    renderSheet();
  }
  function closeSheet() { sheet = null; root.innerHTML = ""; document.body.classList.remove("modal"); }
  function renderSheet() {
    if (!sheet) return;
    $("#sheet-body").innerHTML = sheet.kind === "water" ? waterSheet()
      : sheet.step === "search" ? searchSheet() : sheet.step === "ai" ? aiSheet() : detailSheet();
  }

  const calcKcal = (mode, per, qty) => Math.round(mode === "g" ? (per * qty) / 100 : per * qty);
  const keyOf = (f) => `${f.n}|${f.mode}|${f.u}`;
  const mealChips = () => `<div class="chips mealchips">${MEALS.map((m) => `<button class="${sheet.meal === m.id ? "on" : ""}" data-act="sheet-meal" data-v="${m.id}">${m.name}</button>`).join("")}</div>`;
  const defaultMeal = () => { const h = new Date().getHours(); return h < 10 ? "b" : h < 15 ? "l" : h < 21 ? "d" : "s"; };

  function startAdd(meal) {
    openSheet({ kind: "add", step: "search", meal: meal || defaultMeal(), q: "", cat: "recent", list: [] });
  }

  /* ---- 검색 ---- */
  const CHO = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
  const initials = (s) => [...s].map((ch) => { const c = ch.charCodeAt(0) - 0xac00; return c >= 0 && c < 11172 ? CHO[Math.floor(c / 588)] : ch; }).join("");
  const norm = (s) => s.toLowerCase().replace(/\s+/g, "");

  function searchSheet() {
    return `
    <div class="sheet-head"><h2>음식 추가</h2><button class="text-btn" data-act="sheet-close">닫기</button></div>
    ${mealChips()}
    <div class="field" style="margin-top:12px"><input id="q" type="search" placeholder="음식 이름 검색 (예: 김치찌개, ㄱㅊㅉㄱ)" value="${esc(sheet.q)}" autocomplete="off" enterkeyhint="search"></div>
    <div class="chips" id="cats" style="margin-top:10px" ${sheet.q.trim() ? "hidden" : ""}>
      ${["recent", ...FOOD_CATS].map((c) => `<button class="${sheet.cat === c ? "on" : ""}" data-act="sheet-cat" data-v="${c}">${c === "recent" ? "최근·내 음식" : c}</button>`).join("")}
    </div>
    <div id="results">${resultsHTML()}</div>`;
  }

  function resultsHTML() {
    const q = norm(sheet.q), customKeys = new Set(db.custom.map(keyOf));
    let list;
    if (q) {
      const pool = [...db.custom, ...db.recent, ...FOODS], seen = new Set();
      const hit = pool.filter((f) => {
        const k = keyOf(f); if (seen.has(k)) return false;
        const nm = norm(f.n), ok = nm.includes(q) || (/^[ㄱ-ㅎ]+$/.test(q) && initials(nm).includes(q));
        if (ok) seen.add(k);
        return ok;
      });
      list = hit.sort((a, b) => (norm(b.n).startsWith(q) - norm(a.n).startsWith(q)) || (customKeys.has(keyOf(b)) - customKeys.has(keyOf(a))));
    } else if (sheet.cat === "recent") {
      const seen = new Set();
      list = [...db.recent, ...db.custom].filter((f) => { const k = keyOf(f); if (seen.has(k)) return false; seen.add(k); return true; });
    } else list = FOODS.filter((f) => f.cat === sheet.cat);
    sheet.list = list;

    const body = list.map((f, i) => `<button class="res" data-act="pick" data-i="${i}"><div class="nm"><b>${esc(f.n)}</b>${customKeys.has(keyOf(f)) ? '<i class="tag">내 음식</i>' : ""}<span>${f.mode === "g" ? "100g" : esc(f.u)}</span></div><span class="k">${n0(f.k)} kcal</span></button>`).join("");
    const custom = `<button class="res cu" data-act="pick-custom">${q ? `“${esc(sheet.q.trim())}” 직접 입력하기` : "+ 목록에 없는 음식 직접 입력"}</button>`;
    const ai = q ? `<button class="res ai" data-act="ask-ai"><i class="tag">AI</i>“${esc(sheet.q.trim())}” 칼로리 AI로 알아보기</button>` : "";
    if (!list.length && !q) return `<p class="empty" style="padding:14px 4px">최근에 추가한 음식이 여기에 나타나요. 위에서 분류를 고르거나 이름으로 검색해 보세요.</p><div class="res-list">${custom}</div>`;
    if (!list.length) return `<div class="nohit"><p>“${esc(sheet.q.trim())}”을(를) 목록에서 찾지 못했어요</p><button class="btn primary block" data-act="ask-ai">AI로 칼로리 알아보기</button></div><div class="res-list">${custom}</div>`;
    return `<div class="res-list">${body}${ai}${custom}</div>`;
  }

  /* ---- 상세(수량) / 직접 입력 ---- */
  function pickFood(f) {
    Object.assign(sheet, { step: "detail", custom: false, aiNote: null, food: { n: f.n, u: f.u, mode: f.mode }, per: f.k, qty: f.mode === "g" ? 100 : 1, save: false });
    renderSheet();
  }
  function pickCustom() {
    Object.assign(sheet, { step: "detail", custom: true, aiNote: null, food: { n: sheet.q.trim(), u: "1인분", mode: "u" }, per: "", qty: 1, save: true });
    renderSheet();
  }

  /* ---- AI로 칼로리 알아보기 ----
   * 서버 없이 브라우저에서 Anthropic API를 직접 호출합니다(사용자 본인의 API 키 사용).
   * 키는 백업 파일에 섞이지 않도록 기록 데이터와 다른 저장 칸에 둡니다. */
  const AI_KEY = "sikdan.aikey";
  const AI_MODEL = "claude-haiku-5-5";
  const getKey = () => { try { return localStorage.getItem(AI_KEY) || ""; } catch (e) { return ""; } };
  const setKey = (k) => { try { k ? localStorage.setItem(AI_KEY, k) : localStorage.removeItem(AI_KEY); return true; } catch (e) { return false; } };
  const keyOk = (k) => /^sk-ant-[\w-]{20,}$/.test(k);
  const fail = (userMsg, status) => Object.assign(new Error(userMsg), { userMsg, status });

  async function askAI(name) {
    const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), 25000);
    let res;
    try {
      res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST", signal: ctrl.signal,
        headers: {
          "content-type": "application/json", "x-api-key": getKey(), "anthropic-version": "2023-06-01",
          "anthropic-dangerous-direct-browser-access": "true",
        },
        body: JSON.stringify({
          model: AI_MODEL, max_tokens: 400,
          system: "당신은 한국 식품 영양 전문가입니다. 사용자가 적은 음식의 1회 제공량 칼로리를, 한국에서 흔히 먹는 분량과 조리법 기준으로 추정해 report_food 도구로만 답하세요. 음식·음료가 아니면 is_food를 false로 하세요.",
          tools: [{
            name: "report_food", description: "음식 1회 제공량의 칼로리 추정 결과",
            input_schema: {
              type: "object",
              properties: {
                is_food: { type: "boolean", description: "음식 또는 음료이면 true" },
                name: { type: "string", description: "정리한 음식 이름(한국어, 짧게)" },
                unit: { type: "string", description: "1회 분량 표기. 예: 1인분(약 300g), 1개, 1그릇" },
                kcal: { type: "number", description: "그 1회 분량의 칼로리(kcal, 정수)" },
                note: { type: "string", description: "추정 근거 한 줄(40자 이내)" },
              },
              required: ["is_food", "name", "unit", "kcal", "note"],
            },
          }],
          tool_choice: { type: "tool", name: "report_food" },
          messages: [{ role: "user", content: `음식: ${name}` }],
        }),
      });
    } catch (e) {
      throw fail(e && e.name === "AbortError" ? "응답이 너무 늦어요. 잠시 후 다시 시도해 주세요." : "인터넷 연결을 확인해 주세요.");
    } finally { clearTimeout(timer); }

    if (!res.ok) {
      let detail = ""; try { detail = (await res.json()).error.message || ""; } catch (e) { /* noop */ }
      if (res.status === 401 || res.status === 403) throw fail("API 키가 올바르지 않아요. 키를 다시 확인해 주세요.", 401);
      if (res.status === 429) throw fail("요청이 많아요. 잠시 후 다시 시도해 주세요.", 429);
      if (/credit|billing/i.test(detail)) throw fail("API 크레딧이 부족해요. Anthropic 콘솔에서 결제 상태를 확인해 주세요.", res.status);
      throw fail(`AI 요청에 실패했어요 (오류 ${res.status})`, res.status);
    }
    const data = await res.json();
    const out = (data.content || []).find((b) => b.type === "tool_use");
    const r = out && out.input;
    if (!r) throw fail("AI 답변을 읽지 못했어요. 다시 시도해 주세요.");
    if (r.is_food === false) return { notFood: true };
    const kcal = Math.round(Number(r.kcal));
    if (!(kcal >= 0 && kcal <= 5000)) throw fail("AI가 알맞은 칼로리를 찾지 못했어요. 직접 입력해 주세요.");
    return { name: String(r.name || name).slice(0, 40), unit: String(r.unit || "1인분").slice(0, 30), kcal, note: String(r.note || "").slice(0, 80) };
  }

  async function runAI() {
    const s = sheet, name = s.q.trim();
    if (!name) return;
    if (!getKey()) { s.step = "ai"; s.ai = { status: "nokey" }; renderSheet(); return; }
    const id = (s.req = (s.req || 0) + 1);
    s.step = "ai"; s.ai = { status: "loading", name }; renderSheet();
    const stale = () => sheet !== s || s.step !== "ai" || s.req !== id;   // 닫았거나 뒤로 가면 결과를 버림
    try {
      const r = await askAI(name);
      if (stale()) return;
      if (r.notFood) { s.ai = { status: "error", msg: `“${name}”은(는) 음식으로 보이지 않아요. 이름을 다시 확인해 주세요.` }; renderSheet(); return; }
      Object.assign(s, { step: "detail", custom: true, aiNote: r.note || "AI가 추정한 값이에요", food: { n: r.name, u: r.unit, mode: "u" }, per: r.kcal, qty: 1, save: true, ai: null });
    } catch (e) {
      if (stale()) return;
      s.ai = { status: "error", msg: e.userMsg || "AI 요청에 실패했어요. 다시 시도해 주세요.", authFail: e.status === 401 };
    }
    renderSheet();
  }

  function aiSheet() {
    const a = sheet.ai || {}, name = esc(sheet.q.trim());
    const head = (t) => `<div class="sheet-head"><button class="icon-btn" data-act="sheet-back" aria-label="뒤로">‹</button><h2>${t}</h2><button class="text-btn" data-act="sheet-close">닫기</button></div>`;
    if (a.status === "loading") return `${head("AI 칼로리 검색")}<div class="ai-wait"><i class="spin" aria-hidden="true"></i><p><b>“${name}”</b>의 칼로리를<br>찾고 있어요</p></div>`;
    if (a.status === "nokey") return `${head("AI 칼로리 검색")}
      <p class="ai-lead">AI가 음식 칼로리를 대신 찾아 주려면 Anthropic API 키가 필요해요.</p>
      <div class="form"><div class="field"><span>API 키</span><input id="ai-key" type="password" placeholder="sk-ant-..." autocomplete="off" autocapitalize="off" spellcheck="false"></div></div>
      <div class="btn-row"><button class="btn primary" data-act="ai-key-save">저장하고 검색하기</button></div>
      <p class="note">키는 이 기기에만 저장되고, 검색할 때 음식 이름이 Anthropic 서버로 전송돼요. 사용한 만큼 소액의 요금이 부과돼요.
        키는 <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noopener">console.anthropic.com</a>에서 만들 수 있어요.</p>`;
    return `${head("AI 칼로리 검색")}<p class="ai-lead">${esc(a.msg || "")}</p>
      <div class="btn-row">${a.authFail ? '<button class="btn" data-act="ai-key-change">키 바꾸기</button>' : '<button class="btn" data-act="pick-custom">직접 입력</button>'}<button class="btn primary" data-act="ask-ai">다시 시도</button></div>`;
  }
  const step = () => (sheet.food.mode === "g" ? 50 : 0.5);

  function detailSheet() {
    const s = sheet, f = s.food, g = f.mode === "g", edit = s.kind === "edit";
    return `
    <div class="sheet-head">
      ${edit ? "" : '<button class="icon-btn" data-act="sheet-back" aria-label="뒤로">‹</button>'}
      <h2>${esc(s.aiNote ? "AI 추정 결과" : s.custom ? "직접 입력" : f.n)}</h2><button class="text-btn" data-act="sheet-close">닫기</button>
    </div>
    ${mealChips()}
    ${s.aiNote ? `<p class="ainote"><i class="tag">AI 추정</i>${esc(s.aiNote)}<br><span>실제와 다를 수 있어요. 칼로리가 다르면 아래에서 고쳐 주세요.</span></p>` : ""}
    <div class="form">
      ${s.custom && s.aiNote ? `
        <div class="field"><span>음식 이름</span><input id="c-name" type="text" value="${esc(f.n)}" autocomplete="off"></div>
        <p class="muted">기준: ${esc(f.u)}</p>`
      : s.custom ? `
        <div class="field"><span>음식 이름</span><input id="c-name" type="text" placeholder="예: 엄마표 김치전" value="${esc(f.n)}" autocomplete="off"></div>
        <div class="field"><span>칼로리 기준</span>
          <div class="seg"><button class="${g ? "" : "on"}" data-act="c-mode" data-v="u">1회분(개·인분)</button><button class="${g ? "on" : ""}" data-act="c-mode" data-v="g">100g당</button></div></div>
        ${g ? "" : `<div class="field"><span>1회분 단위 이름</span><input id="c-unit" type="text" placeholder="예: 1접시, 1개" value="${esc(f.u)}" autocomplete="off"></div>`}`
      : `<p class="muted">기준: ${g ? "100g" : esc(f.u)}</p>`}
      <div class="field"><span>${g ? "100g당 칼로리(kcal)" : "1회분 칼로리(kcal)"}</span><input id="per" type="number" inputmode="decimal" min="0" placeholder="예: 350" value="${s.per}"></div>
      <div class="field"><span>${g ? "먹은 양(g)" : "먹은 양"}</span>
        <div class="stepper"><button data-act="qty" data-d="-1" aria-label="줄이기">−</button><input id="qty" type="number" inputmode="decimal" min="0" value="${s.qty}"><button data-act="qty" data-d="1" aria-label="늘리기">+</button>
          ${g ? "<em>g</em>" : `<em id="unit-label">× ${esc(f.u)}</em>`}</div></div>
    </div>
    <div class="total"><span>칼로리</span><b id="total">${n0(calcKcal(f.mode, num(s.per) || 0, num(s.qty) || 0))}</b><span>kcal</span></div>
    ${s.custom ? `<label class="check"><input type="checkbox" id="c-save" ${s.save ? "checked" : ""}> 내 음식으로 저장해서 다음에 다시 쓰기</label>` : ""}
    <div class="btn-row">${edit ? '<button class="btn danger" data-act="item-del">삭제</button>' : ""}<button class="btn primary" data-act="item-save">${edit ? "저장" : "추가하기"}</button></div>`;
  }

  function updateTotal() {
    const el = $("#total"); if (!el) return;
    el.textContent = n0(calcKcal(sheet.food.mode, num(sheet.per) || 0, num(sheet.qty) || 0));
  }

  function saveItem() {
    const s = sheet, f = s.food, per = num(s.per), qty = num(s.qty);
    if (!f.n.trim()) return toast("음식 이름을 입력해 주세요");
    if (!(per >= 0)) return toast("칼로리를 입력해 주세요");
    if (!(qty > 0)) return toast("먹은 양을 입력해 주세요");
    const unit = f.mode === "g" ? "100g" : f.u.trim() || "1인분";
    const item = { id: s.id || uid(), meal: s.meal, name: f.n.trim(), mode: f.mode, unit, per, qty, kcal: calcKcal(f.mode, per, qty) };
    const log = day(ui.date);
    if (s.kind === "edit") { const i = log.items.findIndex((x) => x.id === s.id); if (i >= 0) log.items[i] = item; }
    else log.items.push(item);

    const entry = { n: item.name, u: unit, k: per, mode: item.mode };
    db.recent = [entry, ...db.recent.filter((r) => keyOf(r) !== keyOf(entry))].slice(0, 15);
    if (s.custom && s.save) db.custom = [entry, ...db.custom.filter((r) => keyOf(r) !== keyOf(entry))];
    save(); closeSheet(); render();
    toast(`${item.name} ${n0(item.kcal)} kcal ${s.kind === "edit" ? "저장했어요" : "추가했어요"}`);
  }

  function editItem(id) {
    const i = peek(ui.date).items.find((x) => x.id === id); if (!i) return;
    openSheet({ kind: "edit", step: "detail", id, meal: i.meal, custom: false, food: { n: i.name, u: i.unit, mode: i.mode }, per: i.per, qty: i.qty });
  }

  /* ---- 물 직접 입력 ---- */
  function waterSheet() {
    return `
    <div class="sheet-head"><h2>물 직접 입력</h2><button class="text-btn" data-act="sheet-close">닫기</button></div>
    <div class="field"><span>마신 양(ml)</span><input id="w-ml" type="number" inputmode="numeric" placeholder="예: 350"></div>
    <div class="presets">${[100, 200, 300, 1000].map((v) => `<button data-act="w-preset" data-ml="${v}">${v}</button>`).join("")}</div>
    <div class="btn-row"><button class="btn primary" data-act="w-save">추가하기</button></div>`;
  }
  function addWater(ml) {
    if (!(ml > 0 && ml <= 5000)) return toast("1~5000ml 사이로 입력해 주세요");
    day(ui.date).water.push(Math.round(ml)); save(); render();
  }

  /* =====================================================================
   * 데이터 백업 / 복원
   * ===================================================================== */
  async function exportData() {
    const name = `sikdan-backup-${today()}.json`;
    const blob = new Blob([JSON.stringify(db)], { type: "application/json" });
    try {
      const file = new File([blob], name, { type: "application/json" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: "식단노트 백업" }); return; }
    } catch (e) { if (e && e.name === "AbortError") return; }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  function importData(file) {
    const rd = new FileReader();
    rd.onload = () => {
      try {
        const r = JSON.parse(rd.result);
        if (!r || typeof r.logs !== "object" || Array.isArray(r.logs)) throw new Error("bad");
        if (!confirm("현재 기록을 모두 지우고 백업 파일의 내용으로 바꿀까요?")) return;
        db = { ...blank(), ...r, custom: Array.isArray(r.custom) ? r.custom : [], recent: Array.isArray(r.recent) ? r.recent : [] };
        save(); draft = null; render(); toast("백업을 불러왔어요");
      } catch (e) { toast("올바른 백업 파일이 아니에요"); }
    };
    rd.readAsText(file);
  }

  /* =====================================================================
   * 이벤트
   * ===================================================================== */
  const A = {
    tab: (el) => { ui.tab = el.dataset.v; if (ui.tab === "settings") draft = newDraft(); ui.sel = null; render(); scrollTo(0, 0); },
    date: (el) => { ui.date = addDays(ui.date, +el.dataset.n); render(); },
    "date-today": () => { ui.date = today(); render(); },
    water: (el) => addWater(+el.dataset.ml),
    "water-custom": () => openSheet({ kind: "water" }),
    "water-undo": () => { const l = peek(ui.date).water; if (!l.length) return; day(ui.date).water.pop(); tidy(ui.date); save(); render(); },
    "add-food": (el) => startAdd(el.dataset.meal),
    "edit-item": (el) => editItem(el.dataset.id),
    range: (el) => { ui.range = +el.dataset.v; ui.sel = null; render(); },
    "chart-sel": (el) => { ui.sel = ui.sel === el.dataset.d ? null : el.dataset.d; render(); },
    "goto-date": (el) => { ui.date = el.dataset.d; ui.tab = "today"; render(); scrollTo(0, 0); },
    set: (el) => { draft[el.dataset.k] = el.dataset.v; readDraft(); const y = scrollY; render(); scrollTo(0, y); },
    "del-custom": (el) => { const c = db.custom[+el.dataset.i]; if (c && confirm(`“${c.n}”을(를) 내 음식에서 삭제할까요?`)) { db.custom.splice(+el.dataset.i, 1); save(); const y = scrollY; render(); scrollTo(0, y); } },
    export: exportData,
    import: () => $("#import-file").click(),
    reset: () => { if (confirm("모든 기록과 내 정보가 삭제돼요. 계속할까요?") && confirm("정말 삭제할까요? 되돌릴 수 없어요.")) { db = blank(); save(); draft = null; ui.tab = "today"; render(); toast("모든 데이터를 삭제했어요"); } },

    "sheet-close": closeSheet,
    "sheet-back": () => { sheet.step = "search"; renderSheet(); },
    "sheet-meal": (el) => { sheet.meal = el.dataset.v; $$(".mealchips button").forEach((b) => b.classList.toggle("on", b.dataset.v === sheet.meal)); },
    "sheet-cat": (el) => { sheet.cat = el.dataset.v; renderSheet(); },
    pick: (el) => pickFood(sheet.list[+el.dataset.i]),
    "pick-custom": pickCustom,
    "ask-ai": runAI,
    "ai-key-save": () => {
      const k = $("#ai-key").value.trim();
      if (!keyOk(k)) return toast("sk-ant- 로 시작하는 API 키를 입력해 주세요");
      if (!setKey(k)) return toast("키를 저장하지 못했어요");
      runAI();
    },
    "ai-key-change": () => { sheet.ai = { status: "nokey" }; renderSheet(); },
    "ai-key-set": () => {
      const k = $("#ai-key-s").value.trim();
      if (!keyOk(k)) return toast("sk-ant- 로 시작하는 API 키를 입력해 주세요");
      if (!setKey(k)) return toast("키를 저장하지 못했어요");
      const y = scrollY; render(); scrollTo(0, y); toast("API 키를 저장했어요");
    },
    "ai-key-del": () => { if (confirm("저장된 API 키를 삭제할까요?")) { setKey(""); const y = scrollY; render(); scrollTo(0, y); toast("API 키를 삭제했어요"); } },
    "c-mode": (el) => { sheet.food.mode = el.dataset.v; sheet.qty = el.dataset.v === "g" ? 100 : 1; renderSheet(); },
    qty: (el) => {
      const q = Math.max(step(), r2((num(sheet.qty) || 0) + +el.dataset.d * step()));
      sheet.qty = q; $("#qty").value = q; updateTotal();
    },
    "item-save": saveItem,
    "item-del": () => {
      if (!confirm("이 음식을 삭제할까요?")) return;
      const log = day(ui.date); log.items = log.items.filter((x) => x.id !== sheet.id); tidy(ui.date); save(); closeSheet(); render(); toast("삭제했어요");
    },
    "w-preset": (el) => { $("#w-ml").value = el.dataset.ml; },
    "w-save": () => { const v = num($("#w-ml").value); if (v > 0 && v <= 5000) { closeSheet(); } addWater(v); },
  };

  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-act]");
    if (el && A[el.dataset.act]) A[el.dataset.act](el, e);
  });

  document.addEventListener("input", (e) => {
    const id = e.target.id;
    if (sheet) {
      if (id === "q") { sheet.q = e.target.value; $("#cats").hidden = !!sheet.q.trim(); $("#results").innerHTML = resultsHTML(); }
      else if (id === "per") { sheet.per = e.target.value; updateTotal(); }
      else if (id === "qty") { sheet.qty = e.target.value; updateTotal(); }
      else if (id === "c-name") sheet.food.n = e.target.value;
      else if (id === "c-unit") { sheet.food.u = e.target.value; const l = $("#unit-label"); if (l) l.textContent = "× " + (e.target.value || "1인분"); }
      else if (id === "c-save") sheet.save = e.target.checked;
      return;
    }
    if (ui.tab === "settings" && /^f-/.test(id)) { readDraft(); commitDraft(); }
  });

  // 검색창에서 엔터: 결과가 없으면 AI로 물어보고, 있으면 키보드만 내림
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || !sheet) return;
    if (e.target.id === "q") { e.preventDefault(); if (sheet.q.trim() && !sheet.list.length) runAI(); else e.target.blur(); }
    else if (e.target.id === "ai-key") { e.preventDefault(); A["ai-key-save"](); }
  });

  // 키보드가 올라와도 창이 보이는 영역 안에 있도록 보이는 화면 크기/위치를 CSS 변수로 전달
  const vv = window.visualViewport;
  if (vv) {
    const sync = () => {
      const st = document.documentElement.style;
      st.setProperty("--vvh", vv.height + "px"); st.setProperty("--vvt", vv.offsetTop + "px");
    };
    vv.addEventListener("resize", sync); vv.addEventListener("scroll", sync); sync();
  }

  document.addEventListener("change", (e) => {
    if (e.target.id === "datepick" && e.target.value) { ui.date = e.target.value; render(); }
    else if (e.target.id === "c-save" && sheet) sheet.save = e.target.checked;
    else if (e.target.id === "import-file") { if (e.target.files[0]) importData(e.target.files[0]); e.target.value = ""; }
  });

  // 자정이 지나 앱이 다시 보일 때, 보고 있던 날짜가 '오늘'이었다면 새 오늘로 이동
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    const t = today();
    if (t !== ui.loaded) { if (ui.date === ui.loaded) ui.date = t; ui.loaded = t; if (!sheet) render(); }
  });

  /* =====================================================================
   * 시작
   * ===================================================================== */
  render();
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
    navigator.serviceWorker.register("sw.js").catch(() => { /* 오프라인 캐시만 비활성 */ });
  }
})();
