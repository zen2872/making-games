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
    memo:
