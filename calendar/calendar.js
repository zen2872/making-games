// カテゴリごとの色とラベル定義
const CATEGORIES = {
  fun:   { label: "遊び・趣味", color: "#ec4899" },
  work:  { label: "仕事・勉強", color: "#3b82f6" },
  relax: { label: "リラックス", color: "#10b981" },
  idea:  { label: "ひらめき",   color: "#f59e0b" }
};

// 状態管理
let currentDate = new Date();
let selectedDateKey = null;
// 保存データ例: { "2026-12-16": [{ id: 1, title: "映画", category: "fun", energy: 4 }] }
let eventsData = JSON.parse(localStorage.getItem("aura_events") || "{}");

// DOM要素の取得
const calendarGrid = document.getElementById("calendarGrid");
const monthLabel = document.getElementById("monthLabel");
const balanceBar = document.getElementById("balanceBar");
const balanceLegend = document.getElementById("balanceLegend");
const totalEnergyLabel = document.getElementById("totalEnergyLabel");

const modalOverlay = document.getElementById("modalOverlay");
const modalDateTitle = document.getElementById("modalDateTitle");
const eventList = document.getElementById("eventList");
const eventForm = document.getElementById("eventForm");
const eventEnergyInput = document.getElementById("eventEnergy");
const energyValueLabel = document.getElementById("energyValue");

// 初期描画
renderAll();

// --- イベントリスナー ---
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

eventEnergyInput.addEventListener("input", (e) => {
  energyValueLabel.textContent = e.target.value;
});

// 予定追加フォーム送信
eventForm.addEventListener("submit", (e) => {
  e.preventDefault();
  if (!selectedDateKey) return;

  const title = document.getElementById("eventTitle").value.trim();
  const category = document.getElementById("eventCategory").value;
  const energy = Number(eventEnergyInput.value);

  if (!eventsData[selectedDateKey]) {
    eventsData[selectedDateKey] = [];
  }

  eventsData[selectedDateKey].push({
    id: Date.now(),
    title,
    category,
    energy
  });

  saveData();
  document.getElementById("eventTitle").value = "";
  renderModalList();
  renderAll(selectedDateKey); // 追加した日にポップアニメーションを付与
});

// ランダム予定ボタン
document.getElementById("randomBtn").addEventListener("click", () => {
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const randomDay = Math.floor(Math.random() * daysInMonth) + 1;
  const dateKey = formatDateKey(year, month, randomDay);

  const samples = [
    { title: "新しいカフェ開拓", category: "fun", energy: 4 },
    { title: "集中タスク消化", category: "work", energy: 3 },
    { title: "サウナで整う", category: "relax", energy: 5 },
    { title: "アプリのアイデア出し", category: "idea", energy: 4 }
  ];
  const sample = samples[Math.floor(Math.random() * samples.length)];

  if (!eventsData[dateKey]) eventsData[dateKey] = [];
  eventsData[dateKey].push({ id: Date.now(), ...sample });

  saveData();
  renderAll(dateKey);
});

// --- 描画関数 ---
function renderAll(popDateKey = null) {
  renderCalendar(popDateKey);
  renderBalance();
}

function renderCalendar(popDateKey) {
  calendarGrid.innerHTML = "";
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  monthLabel.textContent = `${year}年 ${month + 1}月`;

  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const todayKey = formatDateKey(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());

  // 月初の空白セル
  for (let i = 0; i < firstDay; i++) {
    const empty = document.createElement("div");
    empty.className = "day-cell empty";
    calendarGrid.appendChild(empty);
  }

  // 日付セルの生成
  for (let day = 1; day <= daysInMonth; day++) {
    const dateKey = formatDateKey(year, month, day);
    const dayEvents = eventsData[dateKey] || [];

    const cell = document.createElement("div");
    cell.className = "day-cell";
    if (dateKey === todayKey) cell.classList.add("today");
    if (dateKey === popDateKey) cell.classList.add("pulse-pop");

    // 日付数字
    const num = document.createElement("span");
    num.className = "day-number";
    num.textContent = day;
    cell.appendChild(num);

    // 予定がある場合、オーラを描画
    if (dayEvents.length > 0) {
      const totalEnergy = dayEvents.reduce((sum, ev) => sum + ev.energy, 0);
      const size = Math.min(45 + totalEnergy * 10, 115); // ワクワク度に応じてサイズ拡大
      const colors = dayEvents.map(ev => CATEGORIES[ev.category].color);

      const blob = document.createElement("div");
      blob.className = "aura-blob";
      blob.style.width = `${size}%`;
      blob.style.height = `${size}%`;
      // 複数予定がある場合はグラデーションで色を混ぜる
      blob.style.background = colors.length === 1
        ? colors[0]
        : `linear-gradient(135deg, ${colors.join(", ")})`;

      cell.appendChild(blob);

      // 下部の小さな予定ドット
      const dots = document.createElement("div");
      dots.className = "day-dots";
      dayEvents.forEach(ev => {
        const dot = document.createElement("span");
        dot.className = "mini-dot";
        dot.style.backgroundColor = CATEGORIES[ev.category].color;
        dot.style.color = CATEGORIES[ev.category].color;
        dots.appendChild(dot);
      });
      cell.appendChild(dots);
    }

    cell.addEventListener("click", () => openModal(dateKey));
    calendarGrid.appendChild(cell);
  }
}

// 今月のオーラバランスバーの計算と描画
function renderBalance() {
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const prefix = `${year}-${String(month + 1).padStart(2, "0")}-`;

  const counts = { fun: 0, work: 0, relax: 0, idea: 0 };
  let totalEvents = 0;
  let totalEnergy = 0;

  Object.entries(eventsData).forEach(([dateKey, list]) => {
    if (dateKey.startsWith(prefix)) {
      list.forEach(ev => {
        counts[ev.category] += ev.energy; // ワクワク度で重み付け
        totalEvents++;
        totalEnergy += ev.energy;
      });
    }
  });

  totalEnergyLabel.textContent = `ワクワク総量: ${totalEnergy} ⚡`;
  balanceBar.innerHTML = "";
  balanceLegend.innerHTML = "";

  if (totalEnergy === 0) {
    balanceLegend.innerHTML = `<span>まだ今月の予定がありません。日付をクリックしてオーラを灯しましょう！</span>`;
    return;
  }

  Object.entries(CATEGORIES).forEach(([key, info]) => {
    const val = counts[key];
    const percent = Math.round((val / totalEnergy) * 100);

    if (percent > 0) {
      // バーのセグメント
      const seg = document.createElement("div");
      seg.className = "balance-segment";
      seg.style.width = `${percent}%`;
      seg.style.backgroundColor = info.color;
      balanceBar.appendChild(seg);
    }

    // 凡例テキスト
    const item = document.createElement("div");
    item.className = "legend-item";
    item.innerHTML = `
      <span class="legend-dot" style="background:${info.color}"></span>
      <span>${info.label}: ${percent}%</span>
    `;
    balanceLegend.appendChild(item);
  });
}

// --- モーダル操作 ---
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
    eventList.innerHTML = `<li style="color:#64748b; font-size:0.85rem;">予定はまだありません</li>`;
    return;
  }

  list.forEach(ev => {
    const li = document.createElement("li");
    li.className = "event-item";
    li.style.borderLeft = `4px solid ${CATEGORIES[ev.category].color}`;
    li.innerHTML = `
      <span>${ev.title} <small style="color:#94a3b8;">(${"⚡".repeat(ev.energy)})</small></span>
      <button class="delete-btn" data-id="${ev.id}">削除</button>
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

function formatDateKey(year, month, day) {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function saveData() {
  localStorage.setItem("aura_events", JSON.stringify(eventsData));
}
