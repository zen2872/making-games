const CATEGORIES = {
  fun:   { label: "遊び・趣味", color: "#ec4899" },
  work:  { label: "仕事・挑戦", color: "#38bdf8" },
  relax: { label: "リラックス", color: "#10b981" },
  idea:  { label: "ひらめき",   color: "#f59e0b" }
};

// 予定の総エネルギー量に応じた進化段階
const EVOLUTION_STAGES = [
  { min: 0,  class: "stage-1", name: "Lv.1 静寂の星雲",     stars: 15,  speed: 0.0010, sunSize: 80  },
  { min: 10, class: "stage-2", name: "Lv.2 芽吹く惑星系",   stars: 40,  speed: 0.0016, sunSize: 92  },
  { min: 25, class: "stage-3", name: "Lv.3 活気ある銀河",   stars: 80,  speed: 0.0024, sunSize: 104 },
  { min: 45, class: "stage-4", name: "Lv.4 超新星・極彩色", stars: 140, speed: 0.0035, sunSize: 116 }
];

let currentDate = new Date();
let selectedDateKey = null;
let eventsData = JSON.parse(localStorage.getItem("orbit_events") || "{}");
let orbitAngleOffset = 0;
let currentSpeed = 0.0010;
let currentStageIndex = 0;

// DOM要素
const starfield = document.getElementById("starfield");
const cosmosBadge = document.getElementById("cosmosBadge");
const sunCore = document.getElementById("sunCore");
const constellationSvg = document.getElementById("constellationSvg");
const orbitNodesContainer = document.getElementById("orbitNodes");
const monthLabel = document.getElementById("monthLabel");
const sunMonthText = document.getElementById("sunMonthText");
const sunCountText = document.getElementById("sunCountText");
const balanceBar = document.getElementById("balanceBar");
const balanceLegend = document.getElementById("balanceLegend");
const totalEnergyLabel = document.getElementById("totalEnergyLabel");
const hoverTooltip = document.getElementById("hoverTooltip");

const modalOverlay = document.getElementById("modalOverlay");
const modalDateTitle = document.getElementById("modalDateTitle");
const eventList = document.getElementById("eventList");
const eventForm = document.getElementById("eventForm");
const eventEnergyInput = document.getElementById("eventEnergy");
const energyValueLabel = document.getElementById("energyValue");

// 初期描画＆アニメーション開始
renderAll();
animateOrbit();

// --- イベント設定 ---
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

eventForm.addEventListener("submit", (e) => {
  e.preventDefault();
  if (!selectedDateKey) return;

  const title = document.getElementById("eventTitle").value.trim();
  const category = document.getElementById("eventCategory").value;
  const energy = Number(eventEnergyInput.value);

  if (!eventsData[selectedDateKey]) eventsData[selectedDateKey] = [];
  eventsData[selectedDateKey].push({ id: Date.now(), title, category, energy });

  saveData();
  document.getElementById("eventTitle").value = "";
  renderModalList();
  renderAll();
});

document.getElementById("randomBtn").addEventListener("click", () => {
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const randomDay = Math.floor(Math.random() * daysInMonth) + 1;
  const dateKey = formatDateKey(year, month, randomDay);

  const samples = [
    { title: "星空キャンプ", category: "fun", energy: 5 },
    { title: "新プロジェクト始動", category: "work", energy: 4 },
    { title: "温泉でリフレッシュ", category: "relax", energy: 4 },
    { title: "UIデザイン構想", category: "idea", energy: 3 }
  ];
  const sample = samples[Math.floor(Math.random() * samples.length)];

  if (!eventsData[dateKey]) eventsData[dateKey] = [];
  eventsData[dateKey].push({ id: Date.now(), ...sample });

  saveData();
  renderAll();
});

// --- メイン描画 ---
function renderAll() {
  const totalEnergy = calculateMonthEnergy();
  updateCosmosEvolution(totalEnergy);
  renderOrbitNodes();
  renderBalance(totalEnergy);
}

// 今月の総エネルギー量を計算
function calculateMonthEnergy() {
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const prefix = `${year}-${String(month + 1).padStart(2, "0")}-`;

  let total = 0;
  Object.entries(eventsData).forEach(([dateKey, list]) => {
    if (dateKey.startsWith(prefix)) {
      list.forEach(ev => { total += ev.energy; });
    }
  });
  return total;
}

// 予定の量に応じて宇宙の進化段階を切り替える
function updateCosmosEvolution(totalEnergy) {
  let stageIdx = 0;
  for (let i = EVOLUTION_STAGES.length - 1; i >= 0; i--) {
    if (totalEnergy >= EVOLUTION_STAGES[i].min) {
      stageIdx = i;
      break;
    }
  }

  const stage = EVOLUTION_STAGES[stageIdx];
  document.body.className = stage.class;
  cosmosBadge.textContent = stage.name;
  currentSpeed = stage.speed;
  currentStageIndex = stageIdx;

  // 太陽のサイズを成長させる
  sunCore.style.width = `${stage.sunSize}px`;
  sunCore.style.height = `${stage.sunSize}px`;

  // 背景の星屑数を調整
  renderStarfield(stage.stars);
}

function renderStarfield(targetCount) {
  const currentStars = starfield.children.length;
  if (currentStars === targetCount) return;

  starfield.innerHTML = "";
  for (let i = 0; i < targetCount; i++) {
    const star = document.createElement("div");
    star.className = "star";
    const size = Math.random() * 2.5 + 1;
    star.style.width = `${size}px`;
    star.style.height = `${size}px`;
    star.style.left = `${Math.random() * 100}%`;
    star.style.top = `${Math.random() * 100}%`;
    star.style.setProperty("--dur", `${Math.random() * 3 + 1.5}s`);
    starfield.appendChild(star);
  }
}

function renderOrbitNodes() {
  orbitNodesContainer.innerHTML = "";
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  monthLabel.textContent = `${year}年 ${month + 1}月`;
  sunMonthText.textContent = `${month + 1}月`;

  let activePlanets = 0;
  const ringRadii = [17, 27, 37, 47];

  for (let day = 1; day <= daysInMonth; day++) {
    const dateKey = formatDateKey(year, month, day);
    const dayEvents = eventsData[dateKey] || [];

    const ringIndex = Math.min(Math.floor((day - 1) / 8), 3);
    const radius = ringRadii[ringIndex];
    const slotInRing = (day - 1) % 8;
    const baseAngle = (slotInRing / 8) * Math.PI * 2 - Math.PI / 2;

    const node = document.createElement("div");
    node.className = "day-node";
    node.textContent = day;
    node.dataset.radius = radius;
    node.dataset.baseAngle = baseAngle;
    node.dataset.ringIndex = ringIndex;

    if (dayEvents.length > 0) {
      activePlanets++;
      node.classList.add("has-planet");
      const totalEnergy = dayEvents.reduce((sum, ev) => sum + ev.energy, 0);
      const size = Math.min(34 + totalEnergy * 4, 58);
      const colors = dayEvents.map(ev => CATEGORIES[ev.category].color);

      // 星座線用にメインカテゴリを記憶
      node.dataset.mainCategory = dayEvents[0].category;
      node.dataset.mainColor = colors[0];

      node.style.width = `${size}px`;
      node.style.height = `${size}px`;
      node.style.background = colors.length === 1
        ? colors[0]
        : `linear-gradient(135deg, ${colors.join(", ")})`;
      node.style.boxShadow = `0 0 ${12 + totalEnergy * 3}px ${colors[0]}`;
    }

    node.addEventListener("mouseenter", () => {
      if (dayEvents.length > 0) {
        const titles = dayEvents.map(e => `${e.title} (${"⚡".repeat(e.energy)})`).join(" / ");
        hoverTooltip.textContent = `${month + 1}月${day}日: ${titles}`;
      } else {
        hoverTooltip.textContent = `${month + 1}月${day}日: クリックして惑星を配置`;
      }
      hoverTooltip.classList.remove("hidden");
    });

    node.addEventListener("mouseleave", () => {
      hoverTooltip.classList.add("hidden");
    });

    node.addEventListener("click", () => openModal(dateKey));
    orbitNodesContainer.appendChild(node);
  }

  sunCountText.textContent = `${activePlanets} 惑星`;
  updateNodePositions();
}

// 軌道座標と「星座ライン」のリアルタイム更新
function updateNodePositions() {
  const nodes = document.querySelectorAll(".day-node");
  const planetsByCategory = { fun: [], work: [], relax: [], idea: [] };

  nodes.forEach(node => {
    const r = Number(node.dataset.radius);
    const baseAngle = Number(node.dataset.baseAngle);
    const ringIndex = Number(node.dataset.ringIndex);
    const speedFactor = 1 / (ringIndex + 1);
    const angle = baseAngle + orbitAngleOffset * speedFactor;

    const x = 50 + r * Math.cos(angle);
    const y = 50 + r * Math.sin(angle);

    node.style.left = `${x}%`;
    node.style.top = `${y}%`;

    // 惑星があるノードの座標を記録
    if (node.dataset.mainCategory) {
      planetsByCategory[node.dataset.mainCategory].push({
        x, y, color: node.dataset.mainColor
      });
    }
  });

  // Lv.2以上になったら同じカテゴリの惑星同士を光の線で結ぶ（星座化）
  constellationSvg.innerHTML = "";
  if (currentStageIndex >= 1) {
    Object.values(planetsByCategory).forEach(list => {
      for (let i = 0; i < list.length - 1; i++) {
        const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
        line.setAttribute("x1", list[i].x);
        line.setAttribute("y1", list[i].y);
        line.setAttribute("x2", list[i + 1].x);
        line.setAttribute("y2", list[i + 1].y);
        line.setAttribute("stroke", list[i].color);
        line.setAttribute("stroke-width", currentStageIndex >= 3 ? "0.45" : "0.25");
        line.setAttribute("stroke-opacity", currentStageIndex >= 2 ? "0.65" : "0.35");
        constellationSvg.appendChild(line);
      }
    });
  }
}

function animateOrbit() {
  orbitAngleOffset += currentSpeed;
  updateNodePositions();
  requestAnimationFrame(animateOrbit);
}

// --- オーラバランスバー描画 ---
function renderBalance(totalEnergy) {
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const prefix = `${year}-${String(month + 1).padStart(2, "0")}-`;

  const counts = { fun: 0, work: 0, relax: 0, idea: 0 };

  Object.entries(eventsData).forEach(([dateKey, list]) => {
    if (dateKey.startsWith(prefix)) {
      list.forEach(ev => {
        counts[ev.category] += ev.energy;
      });
    }
  });

  // 次の進化までの必要エネルギー表示
  const nextStage = EVOLUTION_STAGES[currentStageIndex + 1];
  if (nextStage) {
    const remain = nextStage.min - totalEnergy;
    totalEnergyLabel.textContent = `引力エネルギー: ${totalEnergy} ⚡（次の進化まであと ${remain} ⚡）`;
  } else {
    totalEnergyLabel.textContent = `引力エネルギー: ${totalEnergy} ⚡（MAX進化達成 ✨）`;
  }

  balanceBar.innerHTML = "";
  balanceLegend.innerHTML = "";

  if (totalEnergy === 0) {
    balanceLegend.innerHTML = `<span>「🪐 惑星を誕生させる」を押すか日付をクリックして、宇宙を進化させましょう！</span>`;
    return;
  }

  Object.entries(CATEGORIES).forEach(([key, info]) => {
    const percent = Math.round((counts[key] / totalEnergy) * 100);
    if (percent > 0) {
      const seg = document.createElement("div");
      seg.className = "balance-segment";
      seg.style.width = `${percent}%`;
      seg.style.backgroundColor = info.color;
      balanceBar.appendChild(seg);
    }

    const item = document.createElement("div");
    item.className = "legend-item";
    item.innerHTML = `
      <span class="legend-dot" style="background:${info.color}"></span>
      <span>${info.label}: ${percent}%</span>
    `;
    balanceLegend.appendChild(item);
  });
}

// --- モーダル制御 ---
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
    eventList.innerHTML = `<li style="color:#64748b; font-size:0.85rem;">この日の惑星はまだありません</li>`;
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
  localStorage.setItem("orbit_events", JSON.stringify(eventsData));
}
