const CATEGORIES = {
  work:  { label: "仕事・日勤",     color: "#3b82f6", type: "work" },
  night: { label: "夜勤・三交代",   color: "#8b5cf6", type: "work" },
  fun:   { label: "遊び・趣味",     color: "#ec4899", type: "life" },
  relax: { label: "リラックス",     color: "#10b981", type: "life" },
  idea:  { label: "ひらめき・勉強", color: "#f59e0b", type: "life" }
};

const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"];

let currentDate = new Date();
let selectedDateKey = null;
let eventsData = JSON.parse(localStorage.getItem("aura_shift_events") || "{}");

// DOM
const calendarFlex = document.getElementById("calendarFlex");
const monthLabel = document.getElementById("monthLabel");
const balanceBar = document.getElementById("balanceBar");
const balanceLegend = document.getElementById("balanceLegend");
const wlbStatus = document.getElementById("wlbStatus");
const totalEnergyLabel = document.getElementById("totalEnergyLabel");
const countdownList = document.getElementById("countdownList");

const modalOverlay = document.getElementById("modalOverlay");
const modalDateTitle = document.getElementById("modalDateTitle");
const eventList = document.getElementById("eventList");
const eventForm = document.getElementById("eventForm");
const eventEnergyInput = document.getElementById("eventEnergy");
const energyValueLabel = document.getElementById("energyValue");
const eventCategorySelect = document.getElementById("eventCategory");
const eventOvernightCheck = document.getElementById("eventOvernight");

// 初期設定
applyTimeTheme("auto");
renderAll();

// 時間帯テーマ切替ボタン
document.querySelectorAll(".time-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".time-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    applyTimeTheme(btn.dataset.time);
  });
});

function applyTimeTheme(mode) {
  let target = mode;
  if (mode === "auto") {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 10) target = "morning";
    else if (hour >= 10 && hour < 16) target = "day";
    else if (hour >= 16 && hour < 19) target = "sunset";
    else target = "night";
  }
  document.body.className = `time-${target}`;
}

// カテゴリで「夜勤」を選ぶと自動で「日をまたぐ」にチェックを入れる親切設計
eventCategorySelect.addEventListener("change", (e) => {
  if (e.target.value === "night") {
    eventOvernightCheck.checked = true;
    document.getElementById("eventStartTime").value = "22:00";
    document.getElementById("eventEndTime").value = "08:00";
  }
});

eventEnergyInput.addEventListener("input", (e) => {
  energyValueLabel.textContent = e.target.value;
});

document.getElementById("prevMonthBtn").addEventListener("click", () => {
  currentDate.setMonth(currentDate.getMonth() - 1);
  renderAll();
});

document.getElementById("nextMonthBtn").addEventListener("click", () => {
  currentDate.setMonth(currentDate.getMonth() + 1);
  renderAll();
});

document.getElementById("closeModalBtn").addEventListener("click", closeModal);
modalOverlay.addEventListener("click", (e) => {
  if (e.target === modalOverlay) closeModal();
});

// サンプルデータ追加（夜勤の日またぎ・カウントダウン等をすぐ体験可能）
document.getElementById("sampleBtn").addEventListener("click", () => {
  const y = currentDate.getFullYear();
  const m = currentDate.getMonth();
  const add = (day, obj) => {
    const key = formatDateKey(y, m, day);
    if (!eventsData[key]) eventsData[key] = [];
    eventsData[key].push({ id: Date.now() + Math.random(), ...obj });
  };
  add(1, { title: "夜勤バイト", category: "night", startTime: "22:00", endTime: "08:00", overnight: true, energy: 3, countdown: false, memo: "仮眠セット持参" });
  add(12, { title: "温泉＆サウナ旅", category: "relax", startTime: "10:00", endTime: "20:00", overnight: false, energy: 5, countdown: true, memo: "タオル忘れない" });
  add(12, { title: "星空ディナー", category: "fun", startTime: "18:30", endTime: "21:00", overnight: false, energy: 5, countdown: false, memo: "予約済み" });
  add(24, { title: "年末イベント", category: "fun", startTime: "17:00", endTime: "22:00", overnight: false, energy: 5, countdown: true, memo: "楽しみ！" });
  saveData();
  renderAll();
});

// 予定追加フォーム送信
eventForm.addEventListener("submit", (e) => {
  e.preventDefault();
  if (!selectedDateKey) return;

  const newEvent = {
    id: Date.now(),
    title: document.getElementById("eventTitle").value.trim(),
    category: eventCategorySelect.value,
    energy: Number(eventEnergyInput.value),
    startTime: document.getElementById("eventStartTime").value,
    endTime: document.getElementById("eventEndTime").value,
    overnight: eventOvernightCheck.checked,
    countdown: document.getElementById("eventCountdown").checked,
    memo: document.getElementById("eventMemo").value.trim()
  };

  if (!eventsData[selectedDateKey]) eventsData[selectedDateKey] = [];
  eventsData[selectedDateKey].push(newEvent);

  saveData();
  eventForm.reset();
  energyValueLabel.textContent = "3";
  renderModalList();
  renderAll();
});

// 全体描画
function renderAll() {
  renderCalendar();
  renderDashboard();
}

function renderCalendar() {
  calendarFlex.innerHTML = "";
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const todayKey = formatDateKey(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());

  monthLabel.textContent = `${year}年 ${month + 1}月`;

  for (let day = 1; day <= daysInMonth; day++) {
    const dateObj = new Date(year, month, day);
    const dateKey = formatDateKey(year, month, day);
    const weekdayIdx = dateObj.getDay();
    const dayEvents = eventsData[dateKey] || [];

    // 前日の「日をまたぐ夜勤」を検出
    const prevDateObj = new Date(year, month, day - 1);
    const prevDateKey = formatDateKey(prevDateObj.getFullYear(), prevDateObj.getMonth(), prevDateObj.getDate());
    const overnightCarryovers = (eventsData[prevDateKey] || []).filter(ev => ev.overnight);

    const card = document.createElement("div");
    card.className = "day-card";
    if (dateKey === todayKey) card.classList.add("today");

    // 予定の量＆ワクワク度に応じてマス目の幅（flex-basis / flex-grow）を動的に拡大！
    const totalEnergy = dayEvents.reduce((sum, ev) => sum + ev.energy, 0);
    const weight = dayEvents.length + (totalEnergy / 5) + (overnightCarryovers.length * 0.3);
    if (weight > 0) {
      const basis = Math.min(130 + weight * 38, 290);
      card.style.flex = `${1 + Math.floor(weight)} 1 ${basis}px`;
    }

    // ヘッダー（日付・曜日）
    const header = document.createElement("div");
    header.className = "day-card-header";
    const wdClass = weekdayIdx === 0 ? "sun" : weekdayIdx === 6 ? "sat" : "";
    header.innerHTML = `
      <span class="day-num">${day}</span>
      <span class="day-weekday ${wdClass}">${WEEKDAYS[weekdayIdx]}</span>
    `;
    card.appendChild(header);

    // 前日からの夜勤継続バッジ（2マスをぶち抜かずにコンパクトに表示！）
    overnightCarryovers.forEach(ev => {
      const badge = document.createElement("div");
      badge.className = "carryover-badge";
      badge.innerHTML = `<span>🌅 〜${ev.endTime}</span><span>${ev.title}</span>`;
      card.appendChild(badge);
    });

    // その日の予定チップ
    dayEvents.forEach(ev => {
      const cat = CATEGORIES[ev.category];
      const chip = document.createElement("div");
      chip.className = "event-chip";
      if (ev.overnight) chip.classList.add("overnight");
      chip.style.backgroundColor = cat.color;
      chip.style.setProperty("--chip-color", cat.color);

      const timeStr = ev.overnight
        ? `🌙 ${ev.startTime} → 翌${ev.endTime}`
        : `${ev.startTime}〜${ev.endTime}`;

      chip.innerHTML = `
        <div class="event-chip-top">
          <span>${ev.title}</span>
          <span>${"⚡".repeat(ev.energy)}</span>
        </div>
        <div class="event-chip-meta">${timeStr}</div>
        ${ev.memo ? `<div class="event-chip-memo">📝 ${ev.memo}</div>` : ""}
      `;
      card.appendChild(chip);
    });

    card.addEventListener("click", () => openModal(dateKey));
    calendarFlex.appendChild(card);
  }
}

// ワークライフバランス ＆ カウントダウン描画
function renderDashboard() {
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const prefix = `${year}-${String(month + 1).padStart(2, "0")}-`;

  const counts = { work: 0, night: 0, fun: 0, relax: 0, idea: 0 };
  let totalEnergy = 0;
  let workScore = 0;
  let lifeScore = 0;

  Object.entries(eventsData).forEach(([dateKey, list]) => {
    if (dateKey.startsWith(prefix)) {
      list.forEach(ev => {
        counts[ev.category] += ev.energy;
        totalEnergy += ev.energy;
        if (CATEGORIES[ev.category].type === "work") workScore += ev.energy;
        else lifeScore += ev.energy;
      });
    }
  });

  totalEnergyLabel.textContent = `ワクワク総量: ${totalEnergy} ⚡`;
  balanceBar.innerHTML = "";
  balanceLegend.innerHTML = "";

  if (totalEnergy === 0) {
    wlbStatus.textContent = "予定なし";
    balanceLegend.innerHTML = `<span class="empty-hint">「✨ サンプル追加」か日付クリックで予定を入れてみてください</span>`;
  } else {
    const lifePct = Math.round((lifeScore / totalEnergy) * 100);
    wlbStatus.textContent = lifePct >= 50 ? `プライベート充実 (${lifePct}%)` : `仕事・シフト重視 (仕事 ${100 - lifePct}%)`;

    Object.entries(CATEGORIES).forEach(([key, info]) => {
      const pct = Math.round((counts[key] / totalEnergy) * 100);
      if (pct > 0) {
        const seg = document.createElement("div");
        seg.className = "balance-segment";
        seg.style.width = `${pct}%`;
        seg.style.backgroundColor = info.color;
        balanceBar.appendChild(seg);
      }
      const item = document.createElement("div");
      item.className = "legend-item";
      item.innerHTML = `<span class="legend-dot" style="background:${info.color}"></span><span>${info.label} ${pct}%</span>`;
      balanceLegend.appendChild(item);
    });
  }

  // カウントダウン（今日以降のカウントダウン対象を表示）
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const upcoming = [];

  Object.entries(eventsData).forEach(([dateKey, list]) => {
    const [y, m, d] = dateKey.split("-").map(Number);
    const target = new Date(y, m - 1, d);
    const diffDays = Math.ceil((target - today) / (1000 * 60 * 60 * 24));
    list.forEach(ev => {
      if (ev.countdown && diffDays >= 0) {
        upcoming.push({ title: ev.title, diffDays, color: CATEGORIES[ev.category].color });
      }
    });
  });

  upcoming.sort((a, b) => a.diffDays - b.diffDays);
  countdownList.innerHTML = "";
  if (upcoming.length === 0) {
    countdownList.innerHTML = `<span class="empty-hint">予定追加時に「カウントダウンに表示」を選ぶと並びます</span>`;
  } else {
    upcoming.slice(0, 5).forEach(item => {
      const chip = document.createElement("div");
      chip.className = "countdown-chip";
      chip.innerHTML = `<span>${item.title}</span><strong>${item.diffDays === 0 ? "今日！" : `あと ${item.diffDays}日`}</strong>`;
      countdownList.appendChild(chip);
    });
  }
}

// モーダル操作
function openModal(dateKey) {
  selectedDateKey = dateKey;
  const [y, m, d] = dateKey.split("-");
  modalDateTitle.textContent = `${y}年${Number(m)}月${Number(d)}日`;
  renderModalList();
  modalOverlay.classList.remove("hidden");
}

function closeModal() {
  modalOverlay.classList.add("hidden");
  selectedDateKey = null;
}

function renderModalList() {
  eventList.innerHTML = "";
  const list = eventsData[selectedDateKey] || [];
  if (list.length === 0) {
    eventList.innerHTML = `<li style="color:#64748b; font-size:0.82rem;">予定はまだありません</li>`;
    return;
  }
  list.forEach(ev => {
    const li = document.createElement("li");
    li.className = "event-item";
    li.style.borderLeft = `4px solid ${CATEGORIES[ev.category].color}`;
    li.innerHTML = `
      <div>
        <strong>${ev.title}</strong> (${"⚡".repeat(ev.energy)})
        <div style="font-size:0.74rem; color:#94a3b8;">${ev.overnight ? `🌙 ${ev.startTime} → 翌${ev.endTime}` : `${ev.startTime}〜${ev.endTime}`}</div>
        ${ev.memo ? `<div style="font-size:0.74rem; color:#cbd5e1;">📝 ${ev.memo}</div>` : ""}
      </div>
      <button class="delete-btn">削除</button>
    `;
    li.querySelector(".delete-btn").addEventListener("click", () => {
      eventsData[selectedDateKey] = eventsData[selectedDateKey].filter(item => item.id !== ev.id);
      if (eventsData[selectedDateKey].length === 0) delete eventsData[selectedDateKey];
      saveData();
      renderModalList();
      renderAll();
    });
    eventList.appendChild(li);
  });
}

function formatDateKey(y, m, d) {
  return `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function saveData() {
  localStorage.setItem("aura_shift_events", JSON.stringify(eventsData));
}
