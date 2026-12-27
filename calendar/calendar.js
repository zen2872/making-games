const CATEGORIES = {
  work:  { label: "仕事",   color: "#60a5fa", type: "work" },
  night: { label: "夜勤",   color: "#c084fc", type: "work" },
  fun:   { label: "遊び",   color: "#f472b6", type: "life" },
  relax: { label: "休息",   color: "#34d399", type: "life" },
  idea:  { label: "閃き",   color: "#fbbf24", type: "life" }
};

let currentDate = new Date();
let selectedDateKey = null;
let eventsData = JSON.parse(localStorage.getItem("horizon_events") || "{}");

// 環境状態（自動検出＋クリックでサイクルプレビュー）
let previewStep = 0; // 0 = 完全自動
const previewPresets = [
  null,
  { time: "morning", weather: "clear" },
  { time: "day", weather: "clear" },
  { time: "sunset", weather: "clear" },
  { time: "night", weather: "rain" },
  { time: "night", weather: "snow" }
];
let detectedWeather = "clear";

// DOM
const auroraLayer = document.getElementById("auroraLayer");
const ambientLayer = document.getElementById("ambientLayer");
const topoSvg = document.getElementById("topoSvg");
const monthLabel = document.getElementById("monthLabel");
const balanceGlyph = document.getElementById("balanceGlyph");
const envCycleBtn = document.getElementById("envCycleBtn");
const hoverHud = document.getElementById("hoverHud");

const modalOverlay = document.getElementById("modalOverlay");
const modalDateTitle = document.getElementById("modalDateTitle");
const eventList = document.getElementById("eventList");
const eventForm = document.getElementById("eventForm");
const eventCategorySelect = document.getElementById("eventCategory");
const eventOvernightCheck = document.getElementById("eventOvernight");
const eventEnergyInput = document.getElementById("eventEnergy");
const energyValueLabel = document.getElementById("energyValue");

// 初期起動
updateEnvironment();
fetchLocalWeather();
renderHorizon();
window.addEventListener("resize", renderHorizon);
setInterval(() => { if (previewStep === 0) updateEnvironment(); }, 60000);

// --- 環境（時刻・季節・天気） ---
function getSeason() {
  const m = new Date().getMonth() + 1;
  if (m >= 3 && m <= 5) return { key: "spring", label: "春", particle: "sakura" };
  if (m >= 6 && m <= 8) return { key: "summer", label: "夏", particle: "summer" };
  if (m >= 9 && m <= 11) return { key: "autumn", label: "秋", particle: "autumn" };
  return { key: "winter", label: "冬", particle: "snow" };
}

function getTimeKey() {
  const h = new Date().getHours();
  if (h >= 5 && h < 10) return "morning";
  if (h >= 10 && h < 16) return "day";
  if (h >= 16 && h < 19) return "sunset";
  return "night";
}

function updateEnvironment() {
  const now = new Date();
  const season = getSeason();
  const preset = previewPresets[previewStep];
  const timeKey = preset ? preset.time : getTimeKey();
  const weather = preset ? preset.weather : detectedWeather;

  document.body.className = `time-${timeKey} season-${season.key} weather-${weather}`;

  const wMap = { clear: "晴", cloudy: "曇", rain: "雨", snow: "雪" };
  const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  envCycleBtn.textContent = preset
    ? `${season.label}・${wMap[weather]} (${timeKey})`
    : `${hhmm} / ${season.label}・${wMap[weather]}`;

  let pType = season.particle;
  if (weather === "rain") pType = "rain";
  if (weather === "snow") pType = "snow";

  ambientLayer.innerHTML = "";
  const count = pType === "rain" ? 50 : 26;
  for (let i = 0; i < count; i++) {
    const el = document.createElement("div");
    el.className = `particle ${pType}`;
    el.style.left = `${Math.random() * 100}%`;
    el.style.animationDuration = `${pType === "rain" ? Math.random() * 0.5 + 0.55 : Math.random() * 6 + 6}s`;
    el.style.animationDelay = `${Math.random() * 5}s`;
    ambientLayer.appendChild(el);
  }
}

function fetchLocalWeather() {
  if (!navigator.geolocation) return;
  navigator.geolocation.getCurrentPosition(async (pos) => {
    try {
      const { latitude, longitude } = pos.coords;
      const res = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current_weather=true`);
      const data = await res.json();
      const code = data.current_weather.weathercode;
      if (code === 0 || code === 1) detectedWeather = "clear";
      else if (code <= 3 || code === 45 || code === 48) detectedWeather = "cloudy";
      else if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95) detectedWeather = "rain";
      else if ((code >= 71 && code <= 77) || code === 85 || code === 86) detectedWeather = "snow";
      updateEnvironment();
    } catch (e) {}
  });
}

// --- HUD操作 ---
envCycleBtn.addEventListener("click", () => {
  previewStep = (previewStep + 1) % previewPresets.length;
  updateEnvironment();
});

document.getElementById("prevMonthBtn").addEventListener("click", () => {
  currentDate.setMonth(currentDate.getMonth() - 1);
  renderHorizon();
});

document.getElementById("nextMonthBtn").addEventListener("click", () => {
  currentDate.setMonth(currentDate.getMonth() + 1);
  renderHorizon();
});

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

document.getElementById("closeModalBtn").addEventListener("click", closeModal);
modalOverlay.addEventListener("click", (e) => {
  if (e.target === modalOverlay) closeModal();
});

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
  renderHorizon();
});

// --- メイン地形（SVGフルスクリーン）描画 ---
function renderHorizon() {
  const W = window.innerWidth;
  const H = window.innerHeight;
  topoSvg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  topoSvg.innerHTML = "";

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const prefix = `${year}-${String(month + 1).padStart(2, "0")}-`;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayKey = formatDateKey(today.getFullYear(), today.getMonth(), today.getDate());

  monthLabel.textContent = `${year}.${String(month + 1).padStart(2, "0")}`;

  // ワークライフバランスを計算し、オーロラの濃さに反映
  let workScore = 0;
  let lifeScore = 0;
  Object.entries(eventsData).forEach(([k, list]) => {
    if (!k.startsWith(prefix)) return;
    list.forEach(ev => {
      if (CATEGORIES[ev.category].type === "work") workScore += ev.energy;
      else lifeScore += ev.energy;
    });
  });
  const totalScore = workScore + lifeScore;
  if (totalScore === 0) {
    auroraLayer.style.opacity = "0.22";
    balanceGlyph.textContent = "";
  } else {
    const lifeRatio = lifeScore / totalScore;
    auroraLayer.style.opacity = String(0.15 + lifeRatio * 0.85);
    balanceGlyph.textContent = `LIFE ${Math.round(lifeRatio * 100)}%`;
  }

  // 各日の座標を計算
  const padX = Math.max(24, W * 0.03);
  const stepX = (W - padX * 2) / (daysInMonth - 1);
  const baseY = H * 0.88;
  const maxLift = H * 0.48;

  const points = [];
  for (let day = 1; day <= daysInMonth; day++) {
    const dateKey = formatDateKey(year, month, day);
    const list = eventsData[dateKey] || [];
    const energy = list.reduce((sum, ev) => sum + ev.energy, 0);
    const naturalUndulation = Math.sin(day * 0.65) * 14 + Math.cos(day * 0.35) * 10;
    const lift = energy === 0
      ? 24 + naturalUndulation
      : Math.min(60 + energy * (H * 0.055), maxLift);

    points.push({
      day,
      dateKey,
      x: padX + (day - 1) * stepX,
      y: baseY - lift,
      energy,
      list
    });
  }

  // 遠景の山（装飾レイヤー）
  const farPoints = points.map(p => ({ x: p.x, y: p.y - 42 - Math.sin(p.day * 0.5) * 24 }));
  drawRidge(farPoints, H, "var(--ridge-far)", null);

  // 中景の山（装飾レイヤー）
  const midPoints = points.map(p => ({ x: p.x, y: p.y - 18 + Math.cos(p.day * 0.8) * 18 }));
  drawRidge(midPoints, H, "var(--ridge-mid)", null);

  // 主役の地形（予定がそのまま標高になった山脈）
  drawRidge(points, H, "var(--ridge-main)", "var(--ridge-line)");

  // カウントダウン「光の柱（ビーコン）」を頂上から空へ伸ばす
  points.forEach(p => {
    const countdowns = p.list.filter(ev => ev.countdown);
    if (countdowns.length === 0) return;

    const [y, m, d] = p.dateKey.split("-").map(Number);
    const diffDays = Math.ceil((new Date(y, m - 1, d) - today) / 86400000);
    if (diffDays < 0) return;

    const beamTopY = Math.max(85, p.y - 170);
    topoSvg.appendChild(createSvgEl("line", {
      x1: p.x, y1: p.y, x2: p.x, y2: beamTopY,
      stroke: "#fde047",
      "stroke-width": 1.8,
      class: "beacon-beam"
    }));

    const text = createSvgEl("text", {
      x: p.x, y: beamTopY - 10,
      "text-anchor": "middle",
      fill: "#fde047",
      "font-size": "11",
      "letter-spacing": "0.1em"
    });
    text.textContent = diffDays === 0 ? "TODAY" : `D-${diffDays}`;
    topoSvg.appendChild(text);
  });

  // 夜勤・日またぎ「光のアーチ橋」を翌日の頂上へ架ける
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    p0.list.filter(ev => ev.overnight).forEach((_, idx) => {
      const midX = (p0.x + p1.x) / 2;
      const archY = Math.min(p0.y, p1.y) - (42 + idx * 18);
      topoSvg.appendChild(createSvgEl("path", {
        d: `M ${p0.x} ${p0.y} Q ${midX} ${archY} ${p1.x} ${p1.y}`,
        fill: "none",
        stroke: "#fde047",
        "stroke-width": 2.4,
        "stroke-dasharray": "5 5",
        class: "night-bridge"
      }));
    });
  }

  // 各日の頂点・日付・クリック領域
  points.forEach(p => {
    const isToday = p.dateKey === todayKey;
    const color = p.list.length > 0 ? CATEGORIES[p.list[0].category].color : "rgba(255,255,255,0.55)";

    const hit = createSvgEl("rect", {
      x: p.x - stepX / 2, y: 0, width: stepX, height: H,
      fill: "transparent", class: "peak-hit"
    });
    hit.addEventListener("mouseenter", () => {
      if (p.list.length > 0) {
        hoverHud.textContent = `${month + 1}/${p.day} — ` + p.list.map(e => `${e.title}${e.overnight ? " 🌙" : ""}`).join(" · ");
      } else {
        hoverHud.textContent = `${month + 1}/${p.day}`;
      }
      hoverHud.classList.remove("hidden");
    });
    hit.addEventListener("mouseleave", () => hoverHud.classList.add("hidden"));
    hit.addEventListener("click", () => openModal(p.dateKey));
    topoSvg.appendChild(hit);

    topoSvg.appendChild(createSvgEl("circle", {
      cx: p.x, cy: p.y,
      r: p.list.length > 0 ? Math.min(5 + p.list.length * 1.4, 10) : (isToday ? 5 : 2.5),
      fill: isToday ? "#38bdf8" : color,
      class: "peak-dot"
    }));

    const label = createSvgEl("text", {
      x: p.x, y: baseY + 28,
      "text-anchor": "middle",
      fill: isToday ? "#38bdf8" : "rgba(255,255,255,0.7)",
      "font-size": isToday ? "13" : "10",
      "font-weight": isToday ? "bold" : "normal",
      style: "pointer-events:none;"
    });
    label.textContent = p.day;
    topoSvg.appendChild(label);
  });
}

function drawRidge(pts, H, fill, stroke) {
  let d = `M 0 ${H} L 0 ${pts[0].y} L ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const midX = (pts[i].x + pts[i + 1].x) / 2;
    d += ` C ${midX} ${pts[i].y}, ${midX} ${pts[i + 1].y}, ${pts[i + 1].x} ${pts[i + 1].y}`;
  }
  d += ` L ${window.innerWidth} ${pts[pts.length - 1].y} L ${window.innerWidth} ${H} Z`;
  topoSvg.appendChild(createSvgEl("path", { d, fill }));

  if (stroke) {
    let lineD = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const midX = (pts[i].x + pts[i + 1].x) / 2;
      lineD += ` C ${midX} ${pts[i].y}, ${midX} ${pts[i + 1].y}, ${pts[i + 1].x} ${pts[i + 1].y}`;
    }
    topoSvg.appendChild(createSvgEl("path", { d: lineD, fill: "none", stroke, "stroke-width": 1.6 }));
  }
}

function createSvgEl(tag, attrs = {}) {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
  return el;
}

// --- モーダル ---
function openModal(dateKey) {
  selectedDateKey = dateKey;
  modalDateTitle.textContent = dateKey.replace(/-/g, ".");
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
  list.forEach(ev => {
    const li = document.createElement("li");
    li.className = "event-item";
    li.style.borderLeft = `3px solid ${CATEGORIES[ev.category].color}`;
    li.innerHTML = `
      <div>
        <div>${ev.title} ${ev.overnight ? "🌙" : ""} ${ev.countdown ? "✦" : ""}</div>
        <div style="font-size:0.72rem; color:#94a3b8;">${ev.startTime}–${ev.endTime} ${ev.memo ? `/ ${ev.memo}` : ""}</div>
      </div>
      <button class="delete-btn">削除</button>
    `;
    li.querySelector(".delete-btn").addEventListener("click", () => {
      eventsData[selectedDateKey] = eventsData[selectedDateKey].filter(item => item.id !== ev.id);
      if (eventsData[selectedDateKey].length === 0) delete eventsData[selectedDateKey];
      saveData();
      renderModalList();
      renderHorizon();
    });
    eventList.appendChild(li);
  });
}

function formatDateKey(y, m, d) {
  return `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function saveData() {
  localStorage.setItem("horizon_events", JSON.stringify(eventsData));
}
