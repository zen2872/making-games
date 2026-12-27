const CATEGORIES = {
  work:  { label: "仕事・日勤",     color: "#3b82f6", type: "work" },
  night: { label: "夜勤・三交代",   color: "#a855f7", type: "work" },
  fun:   { label: "遊び・趣味",     color: "#ec4899", type: "life" },
  relax: { label: "リラックス",     color: "#10b981", type: "life" },
  idea:  { label: "ひらめき・勉強", color: "#f59e0b", type: "life" }
};

let currentDate = new Date();
let selectedDateKey = null;
let eventsData = JSON.parse(localStorage.getItem("topo_events") || "{}");

// 環境テーマ状態
let timeMode = "auto";
let detectedWeather = "clear";
let manualWeatherModes = ["auto", "clear", "rain", "snow"];
let manualWeatherIndex = 0;

// DOM
const ambientLayer = document.getElementById("ambientLayer");
const envBadge = document.getElementById("envBadge");
const weatherToggleBtn = document.getElementById("weatherToggleBtn");

const topoSvg = document.getElementById("topoSvg");
const topoTooltip = document.getElementById("topoTooltip");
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

// 初期起動
updateEnvironment();
fetchLocalWeather();
setInterval(() => { if (timeMode === "auto") updateEnvironment(); }, 60000);
renderAll();

// --- 環境（時刻・季節・天候） ---
function getCurrentSeason() {
  const month = new Date().getMonth() + 1;
  if (month >= 3 && month <= 5) return { key: "spring", label: "🌸 春", particle: "sakura" };
  if (month >= 6 && month <= 8) return { key: "summer", label: "🌻 夏", particle: "summer" };
  if (month >= 9 && month <= 11) return { key: "autumn", label: "🍁 秋", particle: "autumn" };
  return { key: "winter", label: "❄️ 冬", particle: "snow" };
}

function getTimeInfo() {
  let target = timeMode;
  const now = new Date();
  const hour = now.getHours();
  if (target === "auto") {
    if (hour >= 5 && hour < 10) target = "morning";
    else if (hour >= 10 && hour < 16) target = "day";
    else if (hour >= 16 && hour < 19) target = "sunset";
    else target = "night";
  }
  const labels = { morning: "🌅 朝", day: "☀️ 昼", sunset: "🌆 夕", night: "🌌 夜" };
  const hhmm = `${String(hour).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  return { key: target, label: labels[target], hhmm };
}

function updateEnvironment() {
  const timeInfo = getTimeInfo();
  const season = getCurrentSeason();
  const activeWeather = manualWeatherModes[manualWeatherIndex] === "auto"
    ? detectedWeather
    : manualWeatherModes[manualWeatherIndex];

  document.body.className = `time-${timeInfo.key} season-${season.key} weather-${activeWeather}`;

  const weatherLabels = { clear: "☀️ 晴れ", cloudy: "☁️ 曇り", rain: "🌧 雨", snow: "☃️ 雪" };
  envBadge.textContent = `${timeInfo.hhmm} ${timeInfo.label} / ${season.label} / ${weatherLabels[activeWeather]}`;

  let particleType = season.particle;
  if (activeWeather === "rain") particleType = "rain";
  if (activeWeather === "snow") particleType = "snow";

  ambientLayer.innerHTML = "";
  const count = particleType === "rain" ? 45 : 22;
  for (let i = 0; i < count; i++) {
    const el = document.createElement("div");
    el.className = `particle ${particleType}`;
    el.style.left = `${Math.random() * 100}%`;
    el.style.animationDuration = `${particleType === "rain" ? Math.random() * 0.6 + 0.6 : Math.random() * 6 + 6}s`;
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

// --- 操作イベント ---
document.querySelectorAll(".time-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".time-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    timeMode = btn.dataset.time;
    updateEnvironment();
  });
});

weatherToggleBtn.addEventListener("click", () => {
  manualWeatherIndex = (manualWeatherIndex + 1) % manualWeatherModes.length;
  const labels = { auto: "自動", clear: "晴れ", rain: "雨", snow: "雪" };
  weatherToggleBtn.textContent = `🌤 天候: ${labels[manualWeatherModes[manualWeatherIndex]]}`;
  updateEnvironment();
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

document.getElementById("prevMonthBtn").addEventListener("click", () => {
  currentDate.setMonth(currentDate.getMonth() - 1);
  renderAll();
});
document.getElementById("nextMonthBtn").addEventListener("click", () => {
  currentDate.setMonth(currentDate.getMonth() + 1);
  renderAll();
});
document.getElementById("closeModalBtn").addEventListener("click", closeModal);
modalOverlay.addEventListener("click", (e) => { if (e.target === modalOverlay) closeModal(); });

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

// --- メイン描画 ---
function renderAll() {
  renderTopograph();
  renderDashboard();
}

function renderTopograph() {
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const todayKey = formatDateKey(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());

  monthLabel.textContent = `${year}年 ${month + 1}月`;

  const W = 1100;
  const H = 340;
  const padX = 36;
  const baseY = 290;
  const maxPeakHeight = 220;

  topoSvg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  topoSvg.innerHTML = "";

  // グラデーション定義
  const defs = createSvgEl("defs");
  const grad = createSvgEl("linearGradient", { id: "mountainGrad", x1: "0", y1: "0", x2: "0", y2: "1" });
  grad.appendChild(createSvgEl("stop", { offset: "0%", "stop-color": "var(--mountain-top)" }));
  grad.appendChild(createSvgEl("stop", { offset: "100%", "stop-color": "var(--mountain-bottom)" }));
  defs.appendChild(grad);
  topoSvg.appendChild(defs);

  // 等高線（水平のガイドライン）
  for (let i = 1; i <= 4; i++) {
    const gy = baseY - (maxPeakHeight / 4) * i;
    topoSvg.appendChild(createSvgEl("line", {
      x1: padX, y1: gy, x2: W - padX, y2: gy,
      stroke: "var(--grid-line)", "stroke-dasharray": "4 6", "stroke-width": 1
    }));
  }

  // 各日の座標を計算
  const points = [];
  const stepX = (W - padX *
