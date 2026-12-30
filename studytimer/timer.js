import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import {
    getAuth,
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    GoogleAuthProvider,
    signInWithPopup,
    signOut,
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import {
    getFirestore,
    doc,
    setDoc,
    onSnapshot
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

// === クラウド同期設定 ===
const appId = typeof __app_id !== 'undefined' ? __app_id : 'study-timer-default';
const firebaseConfig = typeof __firebase_config !== 'undefined'
    ? JSON.parse(__firebase_config)
    : {
        apiKey: "AIzaSyBtIMUvtAKs9hE4G7NntAn1AlQjL_pG9sM",
        authDomain: "studytimer-2bbdc.firebaseapp.com",
        projectId: "studytimer-2bbdc",
        storageBucket: "studytimer-2bbdc.firebasestorage.app",
        messagingSenderId: "137646356764",
        appId: "1:137646356764:web:5b0508ef96e2ce8c3c22d9",
        measurementId: "G-SZQVGM3BSN"
    };

let app = null;
let auth = null;
let db = null;
let currentUser = null;
let unsubscribeUserDoc = null;
let isApplyingRemoteUpdate = false;
let isRegisterMode = false;
let syncSaveTimer = null;

try {
    app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    db = getFirestore(app);
} catch (e) {
    console.error('Firebaseの初期化に失敗:', e);
}

function usernameToEmail(input) {
    const clean = input.trim().toLowerCase();
    if (clean.includes('@') && clean.includes('.')) {
        return clean;
    }
    const encoded = Array.from(new TextEncoder().encode(clean))
        .map(b => b.toString(16).padStart(2, '0'))
        .join('');
    return `u_${encoded}@studytimer.app`;
}

// === LocalStorage キー ===
const STORAGE_KEYS = {
    THEME: 'study_timer_theme_v3',
    HISTORY: 'study_timer_history_v3',
    ELAPSED_MS: 'study_timer_elapsed_ms_v3',
    IS_RUNNING: 'study_timer_is_running_v3',
    LAST_START: 'study_timer_last_start_v3',
    GOAL_MINUTES: 'study_timer_goal_minutes_v3',
    SOUND_ENABLED: 'study_timer_sound_enabled_v3',
    LAST_CHIME_HOUR: 'study_timer_last_chime_hour_v3',
    TODOS: 'study_timer_todos_v3',
    MEMO: 'study_timer_memo_v3',
    HIDE_TIME: 'study_timer_hide_time_v3'
};

const VALID_THEMES = ['black', 'navy', 'white', 'forest', 'warm', 'amethyst', 'dynamic', 'snow', 'beach', 'mountain', 'sakura', 'autumn', 'deepsea'];

// === DOM 要素 ===
const htmlEl = document.documentElement;
const themeButtons = document.querySelectorAll('[data-theme-set]');
const totalAllTimeDisplay = document.getElementById('totalAllTimeDisplay');
const totalTodayDisplay = document.getElementById('totalTodayDisplay');
const todayDateLabel = document.getElementById('todayDateLabel');
const currentDateEl = document.getElementById('currentDate');
const currentClockEl = document.getElementById('currentClock');

const timerCard = document.getElementById('timerCard');
const timerDisplay = document.getElementById('timerDisplay');
const timerMsDisplay = document.getElementById('timerMsDisplay');
const statusDot = document.getElementById('statusDot');
const statusText = document.getElementById('statusText');
const startPauseBtn = document.getElementById('startPauseBtn');
const startIcon = document.getElementById('startIcon');
const pauseIcon = document.getElementById('pauseIcon');
const startPauseText = document.getElementById('startPauseText');
const saveResetBtn = document.getElementById('saveResetBtn');

const meterContainer = document.getElementById('meterContainer');
const meterFill = document.getElementById('meterFill');
const goalPercentText = document.getElementById('goalPercentText');
const goalLabelText = document.getElementById('goalLabelText');
const goalRemainingText = document.getElementById('goalRemainingText');
const goalAchievedBadge = document.getElementById('goalAchievedBadge');

const goalHoursInput = document.getElementById('goalHoursInput');
const goalMinutesInput = document.getElementById('goalMinutesInput');
const applyGoalBtn = document.getElementById('applyGoalBtn');
const goalPresetBtns = document.querySelectorAll('[data-goal-preset]');

const toggleSoundBtn = document.getElementById('toggleSoundBtn');
const testSoundBtn = document.getElementById('testSoundBtn');

const historyList = document.getElementById('historyList');
const emptyHistoryMsg = document.getElementById('emptyHistoryMsg');
const clearHistoryBtn = document.getElementById('clearHistoryBtn');

const confirmModal = document.getElementById('confirmModal');
const cancelModalBtn = document.getElementById('cancelModalBtn');
const confirmResetBtn = document.getElementById('confirmResetBtn');

const todayEventDateBadge = document.getElementById('todayEventDateBadge');
const todayEventTitle = document.getElementById('todayEventTitle');
const todayEventDesc = document.getElementById('todayEventDesc');
const quoteMetaBadge = document.getElementById('quoteMetaBadge');
const quoteOriginal = document.getElementById('quoteOriginal');
const quoteJapanese = document.getElementById('quoteJapanese');
const quoteAuthor = document.getElementById('quoteAuthor');
const quoteCountry = document.getElementById('quoteCountry');
const quoteNote = document.getElementById('quoteNote');

const todoForm = document.getElementById('todoForm');
const todoInput = document.getElementById('todoInput');
const todoList = document.getElementById('todoList');
const todoCountBadge = document.getElementById('todoCountBadge');
const freeMemo = document.getElementById('freeMemo');

const authOpenBtn = document.getElementById('authOpenBtn');
const authStatusDot = document.getElementById('authStatusDot');
const authBtnText = document.getElementById('authBtnText');
const authModal = document.getElementById('authModal');
const authModalTitle = document.getElementById('authModalTitle');
const authCloseBtn = document.getElementById('authCloseBtn');
const authLoggedInPanel = document.getElementById('authLoggedInPanel');
const authCurrentUser = document.getElementById('authCurrentUser');
const authForcePushBtn = document.getElementById('authForcePushBtn');
const authLogoutBtn = document.getElementById('authLogoutBtn');
const authForm = document.getElementById('authForm');
const authUsername = document.getElementById('authUsername');
const authPassword = document.getElementById('authPassword');
const authErrorMsg = document.getElementById('authErrorMsg');
const authSubmitBtn = document.getElementById('authSubmitBtn');
const authSwitchModeBtn = document.getElementById('authSwitchModeBtn');
const authGoogleBtn = document.getElementById('authGoogleBtn');

const toast = document.getElementById('toast');
const toastMsg = document.getElementById('toastMsg');

const togglePrivacyBtn = document.getElementById('togglePrivacyBtn');
const togglePrivacyTodayBtn = document.getElementById('togglePrivacyTodayBtn');
const eyeOpenIcon = document.getElementById('eyeOpenIcon');
const eyeClosedIcon = document.getElementById('eyeClosedIcon');
const eyeOpenIconToday = document.getElementById('eyeOpenIconToday');
const eyeClosedIconToday = document.getElementById('eyeClosedIconToday');

const devConsoleOpenBtn = document.getElementById('devConsoleOpenBtn');
const devConsoleModal = document.getElementById('devConsoleModal');
const devConsoleCloseBtn = document.getElementById('devConsoleCloseBtn');
const devConsoleLog = document.getElementById('devConsoleLog');
const devConsoleForm = document.getElementById('devConsoleForm');
const devConsoleInput = document.getElementById('devConsoleInput');
const devCheatPanel = document.getElementById('devCheatPanel');
const cheatTimerH = document.getElementById('cheatTimerH');
const cheatTimerM = document.getElementById('cheatTimerM');
const cheatTimerS = document.getElementById('cheatTimerS');
const cheatApplyTimerBtn = document.getElementById('cheatApplyTimerBtn');
const cheatHistoryList = document.getElementById('cheatHistoryList');

// === 状態変数 ===
let history = [];
let elapsedMs = 0;
let isRunning = false;
let lastStartTime = null;
let goalMinutes = 180;
let soundEnabled = true;
let lastChimeHour = 0;
let todos = [];
let rafId = null;
let toastTimer = null;
let wakeLock = null;
let hideStudyTime = false;

// === ユーティリティ ===
function getTodayKey() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function formatTime(ms) {
    const totalSec = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function showToast(message) {
    toastMsg.textContent = message;
    toast.classList.remove('opacity-0');
    toast.classList.add('opacity-100');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
        toast.classList.remove('opacity-100');
        toast.classList.add('opacity-0');
    }, 2400);
}

// === 1. テーマ切り替え管理 ===
function applyTheme(theme) {
    const safeTheme = VALID_THEMES.includes(theme) ? theme : 'navy';
    htmlEl.setAttribute('data-theme', safeTheme);
    themeButtons.forEach(btn => {
        btn.classList.toggle('active', btn.dataset.themeSet === safeTheme);
    });
    try {
        localStorage.setItem(STORAGE_KEYS.THEME, safeTheme);
    } catch (e) {
        console.error('テーマの保存に失敗:', e);
    }
    if (safeTheme !== 'dynamic') {
        document.body.style.background = '';
    }
    startBgAnimation(safeTheme);
    updateTimerUI();
}

function updateDynamicBackground(todayMs) {
    if (htmlEl.getAttribute('data-theme') !== 'dynamic') {
        document.body.style.background = '';
        return;
    }
    const goalMs = Math.max(goalMinutes * 60 * 1000, 60 * 1000);
    const progress = Math.min(todayMs / goalMs, 1);

    if (progress <= 0.001) {
        document.body.style.background = '#ffffff';
        return;
    }

    const alpha = Math.min(0.08 + progress * 0.27, 0.35).toFixed(3);
    const hue1 = Math.round(195 + progress * 140) % 360;
    const hue2 = (hue1 + 55) % 360;
    const hue3 = (hue1 + 115) % 360;

    document.body.style.background =
        `linear-gradient(135deg, hsla(${hue1}, 85%, 80%, ${alpha}) 0%, hsla(${hue2}, 80%, 82%, ${alpha}) 50%, hsla(${hue3}, 80%, 84%, ${alpha}) 100%), #ffffff`;
}

// === 1.6. 季節・自然・風景キャンバスアニメーション ===
const bgCanvas = document.getElementById('bgCanvas');
const bgCtx = bgCanvas ? bgCanvas.getContext('2d') : null;
let bgAnimId = null;
let bgParticles = [];
let bgTheme = null;
let bgTime = 0;

function resizeBgCanvas() {
    if (!bgCanvas) return;
    bgCanvas.width = window.innerWidth;
    bgCanvas.height = window.innerHeight;
}
window.addEventListener('resize', resizeBgCanvas);
resizeBgCanvas();

function initBgParticles(theme) {
    const w = bgCanvas ? bgCanvas.width : window.innerWidth;
    const h = bgCanvas ? bgCanvas.height : window.innerHeight;
    bgParticles = [];

    if (theme === 'sakura') {
        for (let i = 0; i < 48; i++) {
            const depth = Math.random();
            bgParticles.push({
                kind: 'sakura',
                x: Math.random() * w,
                y: Math.random() * h,
                size: 5 + depth * 11,
                speedY: 0.7 + depth * 1.1,
                speedX: -0.6 - depth * 0.9,
                swayAmp: 0.8 + Math.random() * 1.2,
                angle: Math.random() * Math.PI * 2,
                spin: (Math.random() - 0.5) * 0.04,
                tilt: Math.random() * Math.PI,
                tiltSpeed: 0.02 + Math.random() * 0.03,
                phase: Math.random() * Math.PI * 2,
                alpha: 0.35 + depth * 0.55,
                blur: depth > 0.78
            });
        }
        return;
    }

    if (theme === 'autumn') {
        const leafColors = [
            ['#ef4444', '#b91c1c'],
            ['#f97316', '#c2410c'],
            ['#fbbf24', '#d97706'],
            ['#facc15', '#ca8a04']
        ];
        for (let i = 0; i < 42; i++) {
            const depth = Math.random();
            const isGinkgo = Math.random() > 0.5;
            const pal = isGinkgo
                ? leafColors[2 + Math.floor(Math.random() * 2)]
                : leafColors[Math.floor(Math.random() * 2)];
            bgParticles.push({
                kind: 'leaf',
                leafType: isGinkgo ? 'ginkgo' : 'maple',
                colorMain: pal[0],
                colorEdge: pal[1],
                x: Math.random() * w,
                y: Math.random() * h,
                size: 7 + depth * 12,
                speedY: 0.65 + depth * 1.0,
                speedX: -0.4 - depth * 0.8,
                swayAmp: 1.0 + Math.random() * 1.5,
                angle: Math.random() * Math.PI * 2,
                spin: (Math.random() - 0.5) * 0.035,
                tilt: Math.random() * Math.PI,
                tiltSpeed: 0.018 + Math.random() * 0.025,
                phase: Math.random() * Math.PI * 2,
                alpha: 0.4 + depth * 0.55,
                blur: depth > 0.78
            });
        }
        return;
    }

    const configs = {
        snow:     { count: 55, orbs: 4, dir: 1,  speed: 0.35, color: '226, 232, 240' },
        beach:    { count: 40, orbs: 5, dir: -1, speed: 0.25, color: '186, 230, 253' },
        mountain: { count: 45, orbs: 4, dir: 0,  speed: 0.2,  color: '254, 215, 170' },
        deepsea:  { count: 60, orbs: 5, dir: -1, speed: 0.22, color: '103, 232, 249' }
    };
    const cfg = configs[theme] || configs.snow;

    for (let i = 0; i < cfg.orbs; i++) {
        bgParticles.push({
            kind: 'orb',
            x: Math.random() * w,
            y: Math.random() * h,
            r: Math.max(w, h) * (0.28 + Math.random() * 0.22),
            vx: (Math.random() - 0.5) * 0.18,
            vy: (Math.random() - 0.5) * 0.18,
            phase: Math.random() * Math.PI * 2
        });
    }

    for (let i = 0; i < cfg.count; i++) {
        const depth = Math.random();
        bgParticles.push({
            kind: 'dust',
            x: Math.random() * w,
            y: Math.random() * h,
            r: 0.8 + depth * 2.8,
            vy: cfg.dir === 0 ? (Math.random() - 0.5) * 0.2 : cfg.dir * (cfg.speed * (0.5 + depth)),
            vx: (Math.random() - 0.5) * 0.22,
            phase: Math.random() * Math.PI * 2,
            alpha: 0.12 + depth * 0.42,
            rgb: cfg.color,
            blur: depth > 0.7
        });
    }
}

function renderBgFrame() {
    if (!bgCtx || !bgCanvas) return;
    const w = bgCanvas.width;
    const h = bgCanvas.height;
    bgTime += 0.008;

    if (bgTheme === 'sakura') {
        const sky = bgCtx.createLinearGradient(0, 0, w, h);
        sky.addColorStop(0, '#2b1830');
        sky.addColorStop(0.45, '#59294c');
        sky.addColorStop(1, '#1e1021');
        bgCtx.fillStyle = sky;
        bgCtx.fillRect(0, 0, w, h);

        const sun = bgCtx.createRadialGradient(w * 0.82, h * 0.12, 10, w * 0.82, h * 0.12, Math.max(w, h) * 0.65);
        sun.addColorStop(0, 'rgba(255, 228, 240, 0.32)');
        sun.addColorStop(0.35, 'rgba(244, 114, 182, 0.16)');
        sun.addColorStop(1, 'rgba(0, 0, 0, 0)');
        bgCtx.fillStyle = sun;
        bgCtx.fillRect(0, 0, w, h);

        bgParticles.forEach(p => {
            p.y += p.speedY;
            p.x += p.speedX + Math.sin(bgTime * 2 + p.phase) * p.swayAmp;
            p.angle += p.spin;
            p.tilt += p.tiltSpeed;

            if (p.y > h + 30) { p.y = -25; p.x = Math.random() * (w + 150); }
            if (p.x < -30) { p.x = w + 25; p.y = Math.random() * h; }

            const scaleY = 0.35 + Math.abs(Math.cos(p.tilt)) * 0.65;
            bgCtx.save();
            bgCtx.translate(p.x, p.y);
            bgCtx.rotate(p.angle);
            bgCtx.scale(1, scaleY);
            bgCtx.globalAlpha = p.alpha;
            if (p.blur) {
                bgCtx.shadowColor = 'rgba(251, 207, 232, 0.8)';
                bgCtx.shadowBlur = 10;
            }
            const s = p.size;
            const g = bgCtx.createLinearGradient(0, -s, 0, s);
            g.addColorStop(0, '#fff1f2');
            g.addColorStop(0.55, '#fbcfe8');
            g.addColorStop(1, '#f472b6');
            bgCtx.fillStyle = g;
            bgCtx.beginPath();
            bgCtx.moveTo(0, s * 0.8);
            bgCtx.bezierCurveTo(-s * 0.9, s * 0.2, -s * 0.75, -s * 0.8, -s * 0.18, -s * 0.85);
            bgCtx.lineTo(0, -s * 0.55);
            bgCtx.lineTo(s * 0.18, -s * 0.85);
            bgCtx.bezierCurveTo(s * 0.75, -s * 0.8, s * 0.9, s * 0.2, 0, s * 0.8);
            bgCtx.closePath();
            bgCtx.fill();
            bgCtx.restore();
        });

        bgAnimId = requestAnimationFrame(renderBgFrame);
        return;
    }

    if (bgTheme === 'autumn') {
        const sky = bgCtx.createLinearGradient(0, 0, w, h);
        sky.addColorStop(0, '#2a1015');
        sky.addColorStop(0.5, '#6b2313');
        sky.addColorStop(1, '#1a0a06');
        bgCtx.fillStyle = sky;
        bgCtx.fillRect(0, 0, w, h);

        const sunset = bgCtx.createRadialGradient(w * 0.18, h * 0.85, 10, w * 0.18, h * 0.85, Math.max(w, h) * 0.7);
        sunset.addColorStop(0, 'rgba(254, 215, 170, 0.35)');
        sunset.addColorStop(0.3, 'rgba(249, 115, 22, 0.18)');
        sunset.addColorStop(1, 'rgba(0, 0, 0, 0)');
        bgCtx.fillStyle = sunset;
        bgCtx.fillRect(0, 0, w, h);

        bgParticles.forEach(p => {
            p.y += p.speedY;
            p.x += p.speedX + Math.sin(bgTime * 1.8 + p.phase) * p.swayAmp;
            p.angle += p.spin;
            p.tilt += p.tiltSpeed;

            if (p.y > h + 35) { p.y = -30; p.x = Math.random() * (w + 180); }
            if (p.x < -35) { p.x = w + 30; p.y = Math.random() * h; }

            const scaleX = 0.4 + Math.abs(Math.cos(p.tilt)) * 0.6;
            bgCtx.save();
            bgCtx.translate(p.x, p.y);
            bgCtx.rotate(p.angle);
            bgCtx.scale(scaleX, 1);
            bgCtx.globalAlpha = p.alpha;
            if (p.blur) {
                bgCtx.shadowColor = p.colorMain;
                bgCtx.shadowBlur = 10;
            }

            const s = p.size;
            const g = bgCtx.createLinearGradient(0, -s, 0, s);
            g.addColorStop(0, p.colorMain);
            g.addColorStop(1, p.colorEdge);
            bgCtx.fillStyle = g;

            if (p.leafType === 'ginkgo') {
                bgCtx.beginPath();
                bgCtx.moveTo(0, s * 0.7);
                bgCtx.lineTo(-s * 0.95, -s * 0.2);
                bgCtx.quadraticCurveTo(-s * 0.6, -s * 0.95, -s * 0.1, -s * 0.85);
                bgCtx.lineTo(0, -s * 0.4);
                bgCtx.lineTo(s * 0.1, -s * 0.85);
                bgCtx.quadraticCurveTo(s * 0.6, -s * 0.95, s * 0.95, -s * 0.2);
                bgCtx.closePath();
                bgCtx.fill();
            } else {
                bgCtx.beginPath();
                const lobes = 5;
                for (let i = 0; i < lobes * 2; i++) {
                    const rad = (i % 2 === 0 ? s : s * 0.42);
                    const a = -Math.PI / 2 + (i - lobes) * 0.34;
                    const x = Math.cos(a) * rad;
                    const y = Math.sin(a) * rad;
                    if (i === 0) bgCtx.moveTo(x, y);
                    else bgCtx.lineTo(x, y);
                }
                bgCtx.lineTo(0, s * 0.65);
                bgCtx.closePath();
                bgCtx.fill();
            }
            bgCtx.restore();
        });

        bgAnimId = requestAnimationFrame(renderBgFrame);
        return;
    }

    const palettes = {
        snow: {
            bg: ['#020617', '#0f172a', '#1e293b'],
            orbs: ['rgba(148, 163, 184, 0.14)', 'rgba(56, 189, 248, 0.10)', 'rgba(226, 232, 240, 0.08)']
        },
        beach: {
            bg: ['#0c4a6e', '#0369a1', '#082f49'],
            orbs: ['rgba(56, 189, 248, 0.18)', 'rgba(45, 212, 191, 0.14)', 'rgba(254, 243, 199, 0.09)']
        },
        mountain: {
            bg: ['#1e1b4b', '#312e81', '#0f172a'],
            orbs: ['rgba(251, 146, 60, 0.16)', 'rgba(244, 114, 182, 0.12)', 'rgba(253, 224, 71, 0.08)']
        },
        deepsea: {
            bg: ['#020617', '#041e2f', '#010409'],
            orbs: ['rgba(6, 182, 212, 0.14)', 'rgba(30, 64, 175, 0.16)', 'rgba(45, 212, 191, 0.09)']
        }
    };

    const pal = palettes[bgTheme] || palettes.snow;

    const baseGrad = bgCtx.createLinearGradient(0, 0, w, h);
    baseGrad.addColorStop(0, pal.bg[0]);
    baseGrad.addColorStop(0.5, pal.bg[1]);
    baseGrad.addColorStop(1, pal.bg[2]);
    bgCtx.fillStyle = baseGrad;
    bgCtx.fillRect(0, 0, w, h);

    let orbIdx = 0;
    bgParticles.forEach(p => {
        if (p.kind !== 'orb') return;
        p.x += p.vx + Math.sin(bgTime * 0.6 + p.phase) * 0.15;
        p.y += p.vy + Math.cos(bgTime * 0.5 + p.phase) * 0.15;
        if (p.x < -p.r * 0.5) p.x = w + p.r * 0.4;
        if (p.x > w + p.r * 0.5) p.x = -p.r * 0.4;
        if (p.y < -p.r * 0.5) p.y = h + p.r * 0.4;
        if (p.y > h + p.r * 0.5) p.y = -p.r * 0.4;

        const g = bgCtx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
        g.addColorStop(0, pal.orbs[orbIdx % pal.orbs.length]);
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
        bgCtx.fillStyle = g;
        bgCtx.beginPath();
        bgCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        bgCtx.fill();
        orbIdx++;
    });

    bgParticles.forEach(p => {
        if (p.kind !== 'dust') return;
        p.y += p.vy;
        p.x += p.vx + Math.sin(bgTime * 1.4 + p.phase) * 0.18;
        if (p.y > h + 10) { p.y = -10; p.x = Math.random() * w; }
        if (p.y < -10) { p.y = h + 10; p.x = Math.random() * w; }
        if (p.x > w + 10) p.x = -10;
        if (p.x < -10) p.x = w + 10;

        const twinkle = 0.65 + 0.35 * Math.sin(bgTime * 2.5 + p.phase);
        bgCtx.save();
        bgCtx.fillStyle = `rgba(${p.rgb}, ${(p.alpha * twinkle).toFixed(3)})`;
        if (p.blur) {
            bgCtx.shadowColor = `rgba(${p.rgb}, 0.8)`;
            bgCtx.shadowBlur = 10;
        }
        bgCtx.beginPath();
        bgCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        bgCtx.fill();
        bgCtx.restore();
    });

    bgAnimId = requestAnimationFrame(renderBgFrame);
}

function startBgAnimation(theme) {
    if (bgAnimId) {
        cancelAnimationFrame(bgAnimId);
        bgAnimId = null;
    }
    bgTheme = theme;
    if (!['snow', 'beach', 'mountain', 'sakura', 'autumn', 'deepsea'].includes(theme)) {
        if (bgCtx && bgCanvas) bgCtx.clearRect(0, 0, bgCanvas.width, bgCanvas.height);
        return;
    }
    resizeBgCanvas();
    initBgParticles(theme);
    renderBgFrame();
}

// === 2. Web Audio API チャイム音 ===
function playChime() {
    try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const now = ctx.currentTime;
        const notes = [523.25, 659.25, 783.99];

        notes.forEach((freq, i) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, now + i * 0.18);

            gain.gain.setValueAtTime(0.001, now + i * 0.18);
            gain.gain.exponentialRampToValueAtTime(0.18, now + i * 0.18 + 0.04);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.18 + 1.2);

            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now + i * 0.18);
            osc.stop(now + i * 0.18 + 1.25);
        });
    } catch (e) {
        console.error('チャイム再生エラー:', e);
    }
}

// === 画面スリープ防止 ===
async function requestWakeLock() {
    if (!('wakeLock' in navigator)) return;
    try {
        if (wakeLock !== null) return;
        wakeLock = await navigator.wakeLock.request('screen');
        wakeLock.addEventListener('release', () => { wakeLock = null; });
    } catch (e) {
        console.warn('Wake Lockの取得に失敗:', e);
    }
}

function releaseWakeLock() {
    if (wakeLock !== null) {
        wakeLock.release().catch(() => {});
        wakeLock = null;
    }
}

// === 3. データの読み込み・保存 ===
function loadState() {
    try {
        const savedTheme = localStorage.getItem(STORAGE_KEYS.THEME) || 'navy';
        const savedHistory = localStorage.getItem(STORAGE_KEYS.HISTORY);
        history = savedHistory ? JSON.parse(savedHistory) : [];

        elapsedMs = Number(localStorage.getItem(STORAGE_KEYS.ELAPSED_MS) || 0);
        isRunning = localStorage.getItem(STORAGE_KEYS.IS_RUNNING) === 'true';
        const savedStart = localStorage.getItem(STORAGE_KEYS.LAST_START);
        lastStartTime = savedStart ? Number(savedStart) : null;

        const savedGoal = Number(localStorage.getItem(STORAGE_KEYS.GOAL_MINUTES));
        goalMinutes = savedGoal > 0 ? savedGoal : 180;
        goalHoursInput.value = Math.floor(goalMinutes / 60);
        goalMinutesInput.value = goalMinutes % 60;

        const savedSound = localStorage.getItem(STORAGE_KEYS.SOUND_ENABLED);
        soundEnabled = savedSound === null ? true : savedSound === 'true';
        updateSoundButtonUI();

        const savedChimeHour = localStorage.getItem(STORAGE_KEYS.LAST_CHIME_HOUR);
        lastChimeHour = savedChimeHour ? Number(savedChimeHour) : 0;

        const savedTodos = localStorage.getItem(STORAGE_KEYS.TODOS);
        todos = savedTodos ? JSON.parse(savedTodos) : [];
        freeMemo.value = localStorage.getItem(STORAGE_KEYS.MEMO) || '';
        hideStudyTime = localStorage.getItem(STORAGE_KEYS.HIDE_TIME) === 'true';
        updatePrivacyIcons();

        applyTheme(savedTheme);
    } catch (e) {
        console.error('状態読み込みエラー:', e);
        applyTheme('navy');
    }
}

function updateSoundButtonUI() {
    toggleSoundBtn.textContent = soundEnabled ? 'ON' : 'OFF';
    if (soundEnabled) {
        toggleSoundBtn.classList.add('theme-accent-btn');
        toggleSoundBtn.classList.remove('theme-subtle');
    } else {
        toggleSoundBtn.classList.remove('theme-accent-btn');
        toggleSoundBtn.classList.add('theme-subtle');
    }
}

function saveTimerState() {
    try {
        localStorage.setItem(STORAGE_KEYS.ELAPSED_MS, String(elapsedMs));
        localStorage.setItem(STORAGE_KEYS.IS_RUNNING, String(isRunning));
        if (lastStartTime !== null) {
            localStorage.setItem(STORAGE_KEYS.LAST_START, String(lastStartTime));
        } else {
            localStorage.removeItem(STORAGE_KEYS.LAST_START);
        }
    } catch (e) {
        console.error('タイマー保存エラー:', e);
    }
    scheduleCloudSync();
}

// === 3.5. クラウド同期 ===
function getUserDataDocRef() {
    if (!db || !currentUser) return null;
    return doc(db, 'artifacts', appId, 'users', currentUser.uid, 'studytimer', 'state');
}

function scheduleCloudSync() {
    if (!currentUser || !db || isApplyingRemoteUpdate) return;
    clearTimeout(syncSaveTimer);
    syncSaveTimer = setTimeout(() => { pushStateToCloud(); }, 300);
}

async function pushStateToCloud() {
    const ref = getUserDataDocRef();
    if (!ref) return;
    try {
        await setDoc(ref, {
            username: localStorage.getItem('study_timer_username_v3') || '',
            theme: htmlEl.getAttribute('data-theme') || 'navy',
            history,
            elapsedMs,
            isRunning,
            lastStartTime,
            goalMinutes,
            soundEnabled,
            lastChimeHour,
            todos,
            memo: freeMemo.value,
            updatedAt: Date.now()
        }, { merge: true });
        showToast('☁️ クラウドに保存しました');
    } catch (e) {
        console.error('クラウド保存エラー:', e);
        showToast('⚠️ クラウド保存エラー: ' + (e.code || e.message));
    }
}

function applyRemoteState(data) {
    if (!data) return;
    isApplyingRemoteUpdate = true;
    try {
        if (Array.isArray(data.history)) history = data.history;
        if (typeof data.elapsedMs === 'number') elapsedMs = data.elapsedMs;
        if (typeof data.isRunning === 'boolean') isRunning = data.isRunning;
        lastStartTime = typeof data.lastStartTime === 'number' ? data.lastStartTime : null;
        if (typeof data.goalMinutes === 'number' && data.goalMinutes > 0) {
            goalMinutes = data.goalMinutes;
            goalHoursInput.value = Math.floor(goalMinutes / 60);
            goalMinutesInput.value = goalMinutes % 60;
        }
        if (typeof data.soundEnabled === 'boolean') {
            soundEnabled = data.soundEnabled;
            updateSoundButtonUI();
        }
        if (typeof data.lastChimeHour === 'number') lastChimeHour = data.lastChimeHour;
        if (Array.isArray(data.todos)) todos = data.todos;
        if (typeof data.memo === 'string' && document.activeElement !== freeMemo) {
            freeMemo.value = data.memo;
        }
        if (data.theme && VALID_THEMES.includes(data.theme)) {
            htmlEl.setAttribute('data-theme', data.theme);
            themeButtons.forEach(btn => {
                btn.classList.toggle('active', btn.dataset.themeSet === data.theme);
            });
            startBgAnimation(data.theme);
        }

        localStorage.setItem(STORAGE_KEYS.HISTORY, JSON.stringify(history));
        localStorage.setItem(STORAGE_KEYS.TODOS, JSON.stringify(todos));
        localStorage.setItem(STORAGE_KEYS.MEMO, freeMemo.value);
        localStorage.setItem(STORAGE_KEYS.GOAL_MINUTES, String(goalMinutes));
        localStorage.setItem(STORAGE_KEYS.ELAPSED_MS, String(elapsedMs));
        localStorage.setItem(STORAGE_KEYS.IS_RUNNING, String(isRunning));
        if (lastStartTime !== null) {
            localStorage.setItem(STORAGE_KEYS.LAST_START, String(lastStartTime));
        } else {
            localStorage.removeItem(STORAGE_KEYS.LAST_START);
        }

        renderHistory();
        renderTodos();
        updateTimerUI();

        if (isRunning && rafId === null) {
            rafId = requestAnimationFrame(tick);
        }
    } finally {
        isApplyingRemoteUpdate = false;
    }
}

function startListeningCloud() {
    const ref = getUserDataDocRef();
    if (!ref) return;
    if (unsubscribeUserDoc) unsubscribeUserDoc();
    unsubscribeUserDoc = onSnapshot(ref, (snap) => {
        if (snap.exists()) {
            applyRemoteState(snap.data());
            showToast('🔄 クラウドから同期しました');
        } else {
            pushStateToCloud();
        }
    }, (error) => {
        console.error('クラウド同期エラー:', error);
        showToast('⚠️ 同期エラー: ' + (error.code || error.message));
    });
}

function updateAuthUI() {
    if (currentUser) {
        const savedName = localStorage.getItem('study_timer_username_v3') || '同期中';
        authStatusDot.className = 'w-2 h-2 rounded-full bg-emerald-400 animate-soft-pulse';
        authBtnText.textContent = savedName;
        authCurrentUser.textContent = `${savedName} (ID: ${currentUser.uid.slice(0, 6)})`;
        authLoggedInPanel.classList.remove('hidden');
        authForm.classList.add('hidden');
        authModalTitle.textContent = 'アカウント同期中';
    } else {
        authStatusDot.className = 'w-2 h-2 rounded-full bg-slate-400';
        authBtnText.textContent = 'ログイン / 同期';
        authLoggedInPanel.classList.add('hidden');
        authForm.classList.remove('hidden');
        authModalTitle.textContent = isRegisterMode ? '新規登録して同期' : 'ログインして同期';
        authSubmitBtn.textContent = isRegisterMode ? 'アカウントを作成' : 'ログイン';
        authSwitchModeBtn.textContent = isRegisterMode
            ? 'すでにアカウントをお持ちの方（ログイン）'
            : 'はじめての方はこちら（新規登録）';
    }
}

// === 4. 時計とタイマーUI更新 ===
function updateClock() {
    const now = new Date();
    const days = ['日', '月', '火', '水', '木', '金', '土'];
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    currentDateEl.textContent = `${y}/${m}/${d} (${days[now.getDay()]})`;
    todayDateLabel.textContent = `${m}/${d} (${days[now.getDay()]})`;

    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const ss = String(now.getSeconds()).padStart(2, '0');
    currentClockEl.textContent = `${hh}:${mm}:${ss}`;
}

function getCurrentElapsed() {
    if (isRunning && lastStartTime !== null) {
        return elapsedMs + (Date.now() - lastStartTime);
    }
    return elapsedMs;
}

function getHistoryTotals() {
    const todayKey = getTodayKey();
    let allTime = 0;
    let today = 0;
    for (const item of history) {
        allTime += item.durationMs;
        if (item.dateKey === todayKey) {
            today += item.durationMs;
        }
    }
    return { allTime, today };
}

function updateMeterUI(todayMs) {
    const goalMs = Math.max(goalMinutes * 60 * 1000, 60 * 1000);
    const rawPercent = (todayMs / goalMs) * 100;
    const displayPercent = Math.min(Math.floor(rawPercent), 999);
    const fillHeight = Math.min(rawPercent, 100);

    meterFill.style.height = `${fillHeight}%`;
    goalPercentText.textContent = `${displayPercent}%`;

    const gh = Math.floor(goalMinutes / 60);
    const gm = String(goalMinutes % 60).padStart(2, '0');
    goalLabelText.textContent = `${gh}時間${gm}分`;

    if (todayMs >= goalMs) {
        goalAchievedBadge.classList.remove('hidden');
        meterContainer.classList.add('meter-achieved');
        goalRemainingText.textContent = '目標を達成しました！';
    } else {
        goalAchievedBadge.classList.add('hidden');
        meterContainer.classList.remove('meter-achieved');
        goalRemainingText.textContent = `あと ${formatTime(goalMs - todayMs)}`;
    }
}

function updateTimerUI() {
    const currentMs = getCurrentElapsed();
    timerDisplay.textContent = formatTime(currentMs);
    timerMsDisplay.textContent = '.' + String(Math.floor((currentMs % 1000) / 10)).padStart(2, '0');

    const totals = getHistoryTotals();
    const allTimeMs = totals.allTime + currentMs;
    const todayMs = totals.today + currentMs;

    if (hideStudyTime) {
        totalAllTimeDisplay.textContent = '**:**:**';
        totalTodayDisplay.textContent = '**:**:**';
    } else {
        totalAllTimeDisplay.textContent = formatTime(allTimeMs);
        totalTodayDisplay.textContent = formatTime(todayMs);
    }

    const currentHourCount = Math.floor(todayMs / (3600 * 1000));
    if (isRunning && soundEnabled && currentHourCount > lastChimeHour) {
        lastChimeHour = currentHourCount;
        try {
            localStorage.setItem(STORAGE_KEYS.LAST_CHIME_HOUR, String(lastChimeHour));
        } catch (e) {}
        playChime();
        showToast(`🎉 今日の勉強時間が ${currentHourCount}時間 に到達しました！`);
    }

    if (isRunning) {
        timerCard.classList.add('timer-card-running');
        timerDisplay.classList.add('timer-digits-running');
        statusDot.className = 'w-2 h-2 rounded-full bg-emerald-400 animate-soft-pulse';
        statusText.textContent = '計測中';
        startIcon.classList.add('hidden');
        pauseIcon.classList.remove('hidden');
        startPauseText.textContent = '一時停止';
    } else {
        timerCard.classList.remove('timer-card-running');
        timerDisplay.classList.remove('timer-digits-running');
        if (elapsedMs > 0) {
            statusDot.className = 'w-2 h-2 rounded-full bg-amber-400';
            statusText.textContent = '一時停止中';
        } else {
            statusDot.className = 'w-2 h-2 rounded-full bg-slate-400';
            statusText.textContent = '待機中';
        }
        startIcon.classList.remove('hidden');
        pauseIcon.classList.add('hidden');
        startPauseText.textContent = elapsedMs > 0 ? '再開' : 'スタート';
    }

    updateMeterUI(todayMs);
    updateDynamicBackground(todayMs);
}

function tick() {
    updateTimerUI();
    if (isRunning) {
        rafId = requestAnimationFrame(tick);
    }
}

// === 5. 履歴描画 ===
function renderHistory() {
    historyList.innerHTML = '';
    if (history.length === 0) {
        emptyHistoryMsg.classList.remove('hidden');
        return;
    }
    emptyHistoryMsg.classList.add('hidden');

    history.slice().reverse().forEach(item => {
        const li = document.createElement('li');
        li.className = 'flex items-center justify-between px-3.5 py-2.5 rounded-xl theme-subtle text-xs sm:text-sm';
        li.innerHTML = `
            <div class="flex flex-col">
                <span class="font-medium theme-text-secondary">${item.dateStr}</span>
                <span class="text-[11px] theme-text-muted">${item.timeStr} に記録</span>
            </div>
            <span class="font-mono-num font-bold theme-accent-text">${formatTime(item.durationMs)}</span>
        `;
        historyList.appendChild(li);
    });
}

// === 6. ToDoリスト ===
function saveTodos() {
    try {
        localStorage.setItem(STORAGE_KEYS.TODOS, JSON.stringify(todos));
    } catch (e) {
        console.error('ToDo保存エラー:', e);
    }
    scheduleCloudSync();
}

function renderTodos() {
    todoList.innerHTML = '';
    const doneCount = todos.filter(t => t.done).length;
    todoCountBadge.textContent = `${doneCount}/${todos.length} 完了`;

    todos.forEach((todo, index) => {
        const li = document.createElement('li');
        li.className = 'flex items-center gap-2.5 px-3 py-2 rounded-xl theme-subtle group';

        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.checked = todo.done;
        checkbox.className = 'w-4 h-4 rounded accent-blue-500 cursor-pointer shrink-0';
        checkbox.addEventListener('change', () => {
            todos[index].done = checkbox.checked;
            saveTodos();
            renderTodos();
        });

        const span = document.createElement('span');
        span.textContent = todo.text;
        span.className = `flex-1 text-xs sm:text-sm break-words ${todo.done ? 'line-through opacity-50' : ''}`;

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.textContent = '×';
        delBtn.title = '削除';
        delBtn.className = 'text-sm theme-text-muted hover:text-rose-400 px-1 transition-colors shrink-0';
        delBtn.addEventListener('click', () => {
            todos.splice(index, 1);
            saveTodos();
            renderTodos();
        });

        li.appendChild(checkbox);
        li.appendChild(span);
        li.appendChild(delBtn);
        todoList.appendChild(li);
    });
}

// === 6.5. 今日はなんの日？ & 今日の一言 ===
const SPECIAL_DAYS = {
    '12-17': { title: '飛行機の日', desc: '1903年のこの日、アメリカのライト兄弟が動力飛行機の初飛行に成功しました。最初の飛行はわずか12秒・距離約36mでしたが、この瞬間が人類の空の時代を切り開きました。' },
    '12-25': { title: 'クリスマス', desc: 'イエス・キリストの降誕を記念する日で、世界中で家族や大切な人と過ごす祝祭日です。' },
    '01-01': { title: '元日', desc: '新しい一年の始まりを祝う国民の祝日です。今年の目標を立て、気持ち新たに学びや挑戦をスタートさせる絶好の機会です。' }
};

const FALLBACK_DAYS = [
    { title: '学びを積み重ねる日', desc: '歴史上の大きな発見や偉業のほとんどは、毎日の地道な積み重ねの先に生まれました。今日勉強した内容も、きっと未来の自分を助ける力になります。' },
    { title: '小さな習慣を大切にする日', desc: '1日1%でも前に進めば、1年後には想像以上の場所へたどり着けます。今日は昨日よりほんの少しだけ集中できた時間を誇りに思ってみましょう。' },
    { title: '好奇心を育てる日', desc: '「なぜだろう？」という小さな疑問は、世界を変えてきた原動力です。教科書の中の知識にも、一つだけ面白いポイントを見つけてみましょう。' }
];

const QUOTES = [
    {
        original: 'Imagination is more important than knowledge.',
        ja: '想像力は知識よりも重要である。',
        author: 'アルベルト・アインシュタイン',
        country: 'ドイツ / アメリカ',
        category: '物理学者',
        note: '知識は今あるものに限られますが、想像力は世界を包み込み、新しい未来や発見を生み出す力になるというメッセージです。'
    },
    {
        original: 'Genius is one percent inspiration and ninety-nine percent perspiration.',
        ja: '天才とは、1%のひらめきと99%の努力である。',
        author: 'トーマス・エジソン',
        country: 'アメリカ',
        category: '発明家',
        note: 'ひらめきがあっても、形にするのは粘り強い努力だという意味が込められています。'
    },
    {
        original: 'It always seems impossible until it is done.',
        ja: '何事も、やり遂げるまではいつも不可能に見える。',
        author: 'ネルソン・マンデラ',
        country: '南アフリカ',
        category: '政治家・平和運動家',
        note: '最初は大きすぎる目標に見えても、一歩ずつ進めば必ず達成できると勇気づけてくれます。'
    },
    {
        original: '小さなことを重ねることが、とんでもないところに行くただ一つの道。',
        ja: '（日本語の原文）',
        author: 'イチロー',
        country: '日本',
        category: '元プロ野球選手',
        note: '派手な近道はなく、日々の地道なトレーニングや勉強の積み重ねこそが最強の武器になります。'
    }
];

function renderDailyFunSection() {
    const now = new Date();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    const key = `${m}-${d}`;
    const startOfYear = new Date(now.getFullYear(), 0, 0);
    const dayOfYear = Math.floor((now - startOfYear) / (1000 * 60 * 60 * 24));

    todayEventDateBadge.textContent = `${m}/${d}`;
    const event = SPECIAL_DAYS[key] || FALLBACK_DAYS[dayOfYear % FALLBACK_DAYS.length];
    todayEventTitle.textContent = event.title;
    todayEventDesc.textContent = event.desc;

    const quote = QUOTES[dayOfYear % QUOTES.length];
    quoteMetaBadge.textContent = quote.category;
    quoteOriginal.textContent = `“${quote.original}”`;
    if (quote.ja === '（日本語の原文）') {
        quoteJapanese.classList.add('hidden');
    } else {
        quoteJapanese.classList.remove('hidden');
        quoteJapanese.textContent = `訳：${quote.ja}`;
    }
    quoteAuthor.textContent = quote.author;
    quoteCountry.textContent = `（${quote.country}）`;
    quoteNote.textContent = quote.note;
}

// === 7. イベントリスナー ===
themeButtons.forEach(btn => {
    btn.addEventListener('click', () => applyTheme(btn.dataset.themeSet));
});

startPauseBtn.addEventListener('click', () => {
    if (isRunning) {
        elapsedMs = getCurrentElapsed();
        isRunning = false;
        lastStartTime = null;
        cancelAnimationFrame(rafId);
        releaseWakeLock();
    } else {
        isRunning = true;
        lastStartTime = Date.now();
        rafId = requestAnimationFrame(tick);
        requestWakeLock();
    }
    saveTimerState();
    updateTimerUI();
});

saveResetBtn.addEventListener('click', () => {
    const totalSessionMs = getCurrentElapsed();
    if (totalSessionMs < 1000) {
        showToast('1秒以上計測してから記録してください');
        return;
    }
    const now = new Date();
    const entry = {
        dateKey: getTodayKey(),
        dateStr: `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}/${String(now.getDate()).padStart(2, '0')}`,
        timeStr: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
        durationMs: totalSessionMs
    };
    history.push(entry);
    try {
        localStorage.setItem(STORAGE_KEYS.HISTORY, JSON.stringify(history));
    } catch (e) {}

    elapsedMs = 0;
    isRunning = false;
    lastStartTime = null;
    cancelAnimationFrame(rafId);
    releaseWakeLock();
    saveTimerState();
    renderHistory();
    updateTimerUI();
    showToast(`✅ ${formatTime(totalSessionMs)} を記録しました`);
});

goalPresetBtns.forEach(btn => {
    btn.addEventListener('click', () => {
        goalMinutes = Number(btn.dataset.goalPreset);
        goalHoursInput.value = Math.floor(goalMinutes / 60);
        goalMinutesInput.value = goalMinutes % 60;
        try {
            localStorage.setItem(STORAGE_KEYS.GOAL_MINUTES, String(goalMinutes));
        } catch (e) {}
        updateTimerUI();
        showToast(`目標を ${Math.floor(goalMinutes / 60)}時間${goalMinutes % 60}分 に設定しました`);
    });
});

applyGoalBtn.addEventListener('click', () => {
    const h = Math.max(0, Math.min(23, Number(goalHoursInput.value) || 0));
    const m = Math.max(0, Math.min(59, Number(goalMinutesInput.value) || 0));
    const total = h * 60 + m;
    if (total < 1) {
        showToast('1分以上に設定してください');
        return;
    }
    goalMinutes = total;
    try {
        localStorage.setItem(STORAGE_KEYS.GOAL_MINUTES, String(goalMinutes));
    } catch (e) {}
    updateTimerUI();
    showToast(`目標を ${h}時間${String(m).padStart(2, '0')}分 に設定しました`);
});

toggleSoundBtn.addEventListener('click', () => {
    soundEnabled = !soundEnabled;
    try {
        localStorage.setItem(STORAGE_KEYS.SOUND_ENABLED, String(soundEnabled));
    } catch (e) {}
    updateSoundButtonUI();
    showToast(soundEnabled ? '1時間チャイムを ON にしました' : '1時間チャイムを OFF にしました');
});

testSoundBtn.addEventListener('click', () => {
    playChime();
    showToast('♪ チャイム音をテスト再生しました');
});

todoForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = todoInput.value.trim();
    if (!text) return;
    todos.push({ text, done: false });
    todoInput.value = '';
    saveTodos();
    renderTodos();
});

freeMemo.addEventListener('input', () => {
    try {
        localStorage.setItem(STORAGE_KEYS.MEMO, freeMemo.value);
    } catch (e) {}
    scheduleCloudSync();
});

// === ログイン / 新規登録モーダル ===
authOpenBtn.addEventListener('click', () => {
    authErrorMsg.classList.add('hidden');
    updateAuthUI();
    authModal.classList.remove('hidden');
    authModal.classList.add('flex');
});

authCloseBtn.addEventListener('click', () => {
    authModal.classList.add('hidden');
    authModal.classList.remove('flex');
});

authSwitchModeBtn.addEventListener('click', () => {
    isRegisterMode = !isRegisterMode;
    authErrorMsg.classList.add('hidden');
    updateAuthUI();
});

authForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!auth) return;
    const username = authUsername.value.trim();
    const password = authPassword.value;
    if (!username || password.length < 6) {
        authErrorMsg.textContent = 'メールアドレス（またはユーザー名）と6文字以上のパスワードを入力してください。';
        authErrorMsg.classList.remove('hidden');
        return;
    }
    authErrorMsg.classList.add('hidden');
    const email = usernameToEmail(username);
    try {
        if (isRegisterMode) {
            await createUserWithEmailAndPassword(auth, email, password);
            localStorage.setItem('study_timer_username_v3', username);
            showToast(`✅ ${username} で新規登録しました！`);
        } else {
            await signInWithEmailAndPassword(auth, email, password);
            localStorage.setItem('study_timer_username_v3', username);
            showToast(`✅ ${username} でログインしました！`);
        }
        authPassword.value = '';
        authModal.classList.add('hidden');
        authModal.classList.remove('flex');
    } catch (err) {
        console.error('認証エラー:', err);
        authErrorMsg.textContent = 'ログインに失敗しました: ' + (err.code || err.message);
        authErrorMsg.classList.remove('hidden');
    }
});

authLogoutBtn.addEventListener('click', async () => {
    if (!auth) return;
    if (unsubscribeUserDoc) {
        unsubscribeUserDoc();
        unsubscribeUserDoc = null;
    }
    await signOut(auth);
    localStorage.removeItem('study_timer_username_v3');
    authModal.classList.add('hidden');
    authModal.classList.remove('flex');
    showToast('ログアウトしました');
});

if (authForcePushBtn) {
    authForcePushBtn.addEventListener('click', async () => {
        if (!currentUser || !db) {
            showToast('⚠️ ログインしていません');
            return;
        }
        await pushStateToCloud();
    });
}

if (authGoogleBtn) {
    authGoogleBtn.addEventListener('click', async () => {
        if (!auth) return;
        authErrorMsg.classList.add('hidden');
        const provider = new GoogleAuthProvider();
        try {
            const result = await signInWithPopup(auth, provider);
            if (result.user) {
                const displayName = result.user.email || result.user.displayName || 'Googleユーザー';
                localStorage.setItem('study_timer_username_v3', displayName);
                showToast(`✅ ${displayName} でログインしました！`);
            }
            authModal.classList.add('hidden');
            authModal.classList.remove('flex');
        } catch (err) {
            console.error('Googleログインエラー:', err);
            authErrorMsg.textContent = 'Googleログインに失敗しました: ' + (err.code || err.message);
            authErrorMsg.classList.remove('hidden');
        }
    });
}

// 全データリセットモーダル
clearHistoryBtn.addEventListener('click', () => {
    confirmModal.classList.remove('hidden');
    confirmModal.classList.add('flex');
});

cancelModalBtn.addEventListener('click', () => {
    confirmModal.classList.add('hidden');
    confirmModal.classList.remove('flex');
});

confirmResetBtn.addEventListener('click', () => {
    history = [];
    elapsedMs = 0;
    isRunning = false;
    lastStartTime = null;
    lastChimeHour = 0;
    cancelAnimationFrame(rafId);
    releaseWakeLock();
    try {
        localStorage.removeItem(STORAGE_KEYS.HISTORY);
        localStorage.setItem(STORAGE_KEYS.LAST_CHIME_HOUR, '0');
    } catch (e) {}
    saveTimerState();
    renderHistory();
    updateTimerUI();
    confirmModal.classList.add('hidden');
    confirmModal.classList.remove('flex');
    showToast('すべての勉強データをリセットしました');
});

// === 初期化 ===
window.addEventListener('load', () => {
    loadState();
    updateClock();
    setInterval(updateClock, 1000);
    renderHistory();
    renderTodos();
    renderDailyFunSection();
    updateTimerUI();
    if (isRunning) {
        rafId = requestAnimationFrame(tick);
        requestWakeLock();
    }

    if (auth) {
        onAuthStateChanged(auth, (user) => {
            currentUser = user;
            updateAuthUI();
            if (user) {
                startListeningCloud();
            } else if (unsubscribeUserDoc) {
                unsubscribeUserDoc();
                unsubscribeUserDoc = null;
            }
        });
    }
});

document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && isRunning) {
        requestWakeLock();
    }
});

// === 8. 勉強時間の非表示（目玉アイコン） ===
function updatePrivacyIcons() {
    if (eyeOpenIcon && eyeClosedIcon) {
        eyeOpenIcon.classList.toggle('hidden', hideStudyTime);
        eyeClosedIcon.classList.toggle('hidden', !hideStudyTime);
    }
    if (eyeOpenIconToday && eyeClosedIconToday) {
        eyeOpenIconToday.classList.toggle('hidden', hideStudyTime);
        eyeClosedIconToday.classList.toggle('hidden', !hideStudyTime);
    }
}

function toggleStudyTimeVisibility() {
    hideStudyTime = !hideStudyTime;
    try {
        localStorage.setItem(STORAGE_KEYS.HIDE_TIME, String(hideStudyTime));
    } catch (e) {}
    updatePrivacyIcons();
    updateTimerUI();
}

if (togglePrivacyBtn) togglePrivacyBtn.addEventListener('click', toggleStudyTimeVisibility);
if (togglePrivacyTodayBtn) togglePrivacyTodayBtn.addEventListener('click', toggleStudyTimeVisibility);

// === 9. 開発者向けコマンドコンソール（/cheat） ===
function appendDevLog(text, colorClass = 'text-slate-400') {
    if (!devConsoleLog) return;
    const div = document.createElement('div');
    div.className = colorClass;
    div.textContent = text;
    devConsoleLog.appendChild(div);
    devConsoleLog.scrollTop = devConsoleLog.scrollHeight;
}

function syncCheatPanelValues() {
    const currentMs = getCurrentElapsed();
    const totalSec = Math.max(0, Math.floor(currentMs / 1000));
    cheatTimerH.value = Math.floor(totalSec / 3600);
    cheatTimerM.value = Math.floor((totalSec % 3600) / 60);
    cheatTimerS.value = totalSec % 60;

    cheatHistoryList.innerHTML = '';
    if (history.length === 0) {
        cheatHistoryList.innerHTML = '<li class="text-slate-500 text-[11px]">履歴はありません</li>';
        return;
    }

    for (let i = history.length - 1; i >= 0; i--) {
        const item = history[i];
        const li = document.createElement('li');
        li.className = 'flex items-center justify-between gap-2 bg-slate-950 border border-slate-800 rounded-lg px-2 py-1.5';

        const info = document.createElement('div');
        info.className = 'truncate text-[11px]';
        info.textContent = `${item.dateStr} ${item.timeStr} (${formatTime(item.durationMs)})`;

        const actions = document.createElement('div');
        actions.className = 'flex items-center gap-1 shrink-0';

        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.textContent = '-30m';
        editBtn.className = 'px-1.5 py-0.5 rounded bg-amber-600/80 hover:bg-amber-500 text-white text-[10px] font-bold';
        editBtn.addEventListener('click', () => {
            history[i].durationMs = Math.max(0, history[i].durationMs - 30 * 60 * 1000);
            try { localStorage.setItem(STORAGE_KEYS.HISTORY, JSON.stringify(history)); } catch (e) {}
            scheduleCloudSync();
            renderHistory();
            updateTimerUI();
            syncCheatPanelValues();
            appendDevLog(`> [${item.dateStr}] を30分巻き戻しました`, 'text-amber-400');
        });

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.textContent = '削除';
        delBtn.className = 'px-1.5 py-0.5 rounded bg-rose-600/80 hover:bg-rose-500 text-white text-[10px] font-bold';
        delBtn.addEventListener('click', () => {
            history.splice(i, 1);
            try { localStorage.setItem(STORAGE_KEYS.HISTORY, JSON.stringify(history)); } catch (e) {}
            scheduleCloudSync();
            renderHistory();
            updateTimerUI();
            syncCheatPanelValues();
            appendDevLog(`> 履歴 [${item.dateStr} ${item.timeStr}] を削除しました`, 'text-rose-400');
        });

        actions.appendChild(editBtn);
        actions.appendChild(delBtn);
        li.appendChild(info);
        li.appendChild(actions);
        cheatHistoryList.appendChild(li);
    }
}

if (devConsoleOpenBtn) {
    devConsoleOpenBtn.addEventListener('click', () => {
        devConsoleModal.classList.remove('hidden');
        devConsoleModal.classList.add('flex');
        devConsoleInput.focus();
    });
}

if (devConsoleCloseBtn) {
    devConsoleCloseBtn.addEventListener('click', () => {
        devConsoleModal.classList.add('hidden');
        devConsoleModal.classList.remove('flex');
    });
}

if (devConsoleForm) {
    devConsoleForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const cmd = devConsoleInput.value.trim();
        devConsoleInput.value = '';
        if (!cmd) return;

        appendDevLog(`> ${cmd}`, 'text-slate-200');
        if (cmd === '/cheat') {
            devCheatPanel.classList.remove('hidden');
            syncCheatPanelValues();
            appendDevLog('> Cheat mode unlocked. Edit timer or history below.', 'text-emerald-400');
        } else if (cmd === '/clear') {
            devConsoleLog.innerHTML = '<div>&gt; Log cleared.</div>';
        } else {
            appendDevLog(`> Unknown command: ${cmd}`, 'text-rose-400');
        }
    });
}

if (cheatApplyTimerBtn) {
    cheatApplyTimerBtn.addEventListener('click', () => {
        const h = Math.max(0, Number(cheatTimerH.value) || 0);
        const m = Math.max(0, Math.min(59, Number(cheatTimerM.value) || 0));
        const s = Math.max(0, Math.min(59, Number(cheatTimerS.value) || 0));
        const newMs = (h * 3600 + m * 60 + s) * 1000;

        elapsedMs = newMs;
        if (isRunning) lastStartTime = Date.now();
        saveTimerState();
        updateTimerUI();
        appendDevLog(`> Timer updated to ${formatTime(newMs)}`, 'text-sky-400');
        showToast(`⏱ タイマーを ${formatTime(newMs)} に変更しました`);
    });
}
