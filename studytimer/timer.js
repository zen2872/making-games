import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import {
    getAuth,
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    GoogleAuthProvider,
    signInWithPopup,
    signInWithRedirect,
    getRedirectResult,
    signOut,
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import {
    getFirestore,
    doc,
    setDoc,
    getDoc,
    onSnapshot
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

// === クラウド同期設定 ===
// ※ご自身の環境で動かす場合は下の firebaseConfig を設定してください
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

// ユーザー名を内部用のメールアドレス形式に変換（すでにメールアドレスの場合はそのまま使う）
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
const statusBadge = document.getElementById('statusBadge');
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
let goalMinutes = 180; // デフォルト3時間
let soundEnabled = true;
let lastChimeHour = 0;
let todos = [];
let rafId = null;
let toastTimer = null;
let wakeLock = null; // 画面スリープ防止用
let hideStudyTime = false; // 累計・今日の勉強時間を隠すフラグ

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

// === 1.5. ダイナミック背景の更新（最初は真っ白→時間経過で透明感のある色へ） ===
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

// === 1.6. 高クオリティ季節・自然・風景キャンバスアニメーション ===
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

    if (theme === 'snow') {
        // 遠近感のある3層の雪（130個）
        for (let i = 0; i < 130; i++) {
            const depth = Math.random(); // 0: 遠い, 1: 近い
            bgParticles.push({
                x: Math.random() * w,
                y: Math.random() * h,
                r: 1.0 + depth * 3.8,
                vy: 0.4 + depth * 1.8,
                vx: (Math.random() - 0.5) * 0.5,
                phase: Math.random() * Math.PI * 2,
                alpha: 0.25 + depth * 0.65,
                depth
            });
        }
    } else if (theme === 'sakura') {
        // 立体的に舞う桜の花びら（70枚）
        for (let i = 0; i < 70; i++) {
            const depth = Math.random();
            bgParticles.push({
                x: Math.random() * w,
                y: Math.random() * h,
                size: 5 + depth * 9,
                vy: 0.6 + depth * 1.2,
                vx: 0.4 + depth * 0.9,
                angle: Math.random() * Math.PI * 2,
                spin: (Math.random() - 0.5) * 0.04,
                flip: Math.random() * Math.PI * 2,
                flipSpeed: 0.02 + Math.random() * 0.04,
                phase: Math.random() * Math.PI * 2,
                color: Math.random() > 0.45 ? '#fbcfe8' : (Math.random() > 0.5 ? '#f9a8d4' : '#ffffff'),
                alpha: 0.45 + depth * 0.5
            });
        }
    } else if (theme === 'autumn') {
        // もみじといちょう（55枚）
        for (let i = 0; i < 55; i++) {
            const isGinkgo = Math.random() > 0.45;
            const depth = Math.random();
            bgParticles.push({
                type: isGinkgo ? 'ginkgo' : 'maple',
                x: Math.random() * w,
                y: Math.random() * h,
                size: 7 + depth * 11,
                vy: 0.55 + depth * 1.15,
                vx: 0.3 + Math.random() * 0.6,
                angle: Math.random() * Math.PI * 2,
                spin: (Math.random() - 0.5) * 0.035,
                flip: Math.random() * Math.PI * 2,
                flipSpeed: 0.015 + Math.random() * 0.03,
                phase: Math.random() * Math.PI * 2,
                color: isGinkgo
                    ? (Math.random() > 0.5 ? '#facc15' : '#eab308')
                    : (Math.random() > 0.5 ? '#ef4444' : (Math.random() > 0.5 ? '#f97316' : '#dc2626')),
                alpha: 0.55 + depth * 0.4
            });
        }
    } else if (theme === 'deepsea') {
        // 気泡・発光プランクトン・遠くを泳ぐ小さな魚
        for (let i = 0; i < 95; i++) {
            const isBubble = Math.random() > 0.38;
            bgParticles.push({
                kind: isBubble ? 'bubble' : 'plankton',
                x: Math.random() * w,
                y: Math.random() * h,
                r: isBubble ? Math.random() * 5 + 1.2 : Math.random() * 2.2 + 0.6,
                vy: isBubble ? -(Math.random() * 1.1 + 0.35) : -(Math.random() * 0.25 + 0.05),
                phase: Math.random() * Math.PI * 2,
                alpha: isBubble ? Math.random() * 0.35 + 0.15 : Math.random() * 0.7 + 0.2
            });
        }
        for (let i = 0; i < 10; i++) {
            bgParticles.push({
                kind: 'fish',
                x: Math.random() * w,
                y: h * (0.25 + Math.random() * 0.6),
                vx: (Math.random() > 0.5 ? 1 : -1) * (0.3 + Math.random() * 0.5),
                size: 6 + Math.random() * 7,
                phase: Math.random() * Math.PI * 2,
                alpha: 0.12 + Math.random() * 0.16
            });
        }
    } else if (theme === 'beach') {
        // 水面のきらめき
        for (let i = 0; i < 45; i++) {
            bgParticles.push({
                x: Math.random() * w,
                y: h * (0.18 + Math.random() * 0.38),
                size: 2 + Math.random() * 5,
                phase: Math.random() * Math.PI * 2,
                speed: 1.5 + Math.random() * 2.5
            });
        }
    } else if (theme === 'mountain') {
        // 流れる雲海
        for (let i = 0; i < 18; i++) {
            bgParticles.push({
                x: Math.random() * w,
                y: h * (0.55 + Math.random() * 0.32),
                rx: 90 + Math.random() * 180,
                ry: 24 + Math.random() * 42,
                vx: 0.15 + Math.random() * 0.35,
                alpha: 0.14 + Math.random() * 0.22
            });
        }
    }
}

function drawSakuraPetal(ctx, p) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    ctx.scale(Math.cos(p.flip), 1);
    ctx.fillStyle = p.color;
    ctx.globalAlpha = p.alpha;
    ctx.shadowColor = 'rgba(244, 114, 182, 0.35)';
    ctx.shadowBlur = 4;
    ctx.beginPath();
    ctx.moveTo(0, -p.size * 0.5);
    ctx.bezierCurveTo(p.size * 0.65, -p.size * 0.85, p.size * 0.85, p.size * 0.35, 0, p.size * 0.75);
    ctx.bezierCurveTo(-p.size * 0.85, p.size * 0.35, -p.size * 0.65, -p.size * 0.85, 0, -p.size * 0.5);
    ctx.fill();
    ctx.restore();
}

function drawAutumnLeaf(ctx, p) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    ctx.scale(Math.cos(p.flip), 1);
    ctx.fillStyle = p.color;
    ctx.globalAlpha = p.alpha;
    if (p.type === 'ginkgo') {
        ctx.beginPath();
        ctx.moveTo(0, p.size * 0.65);
        ctx.arc(0, 0, p.size * 0.72, Math.PI * 1.15, Math.PI * 1.85);
        ctx.closePath();
        ctx.fill();
    } else {
        ctx.beginPath();
        for (let i = 0; i < 7; i++) {
            const a = (i * Math.PI * 2) / 7 - Math.PI / 2;
            const x1 = Math.cos(a) * p.size * 0.88;
            const y1 = Math.sin(a) * p.size * 0.88;
            const x2 = Math.cos(a + Math.PI / 7) * p.size * 0.32;
            const y2 = Math.sin(a + Math.PI / 7) * p.size * 0.32;
            if (i === 0) ctx.moveTo(x1, y1);
            else ctx.lineTo(x1, y1);
            ctx.lineTo(x2, y2);
        }
        ctx.closePath();
        ctx.fill();
    }
    ctx.restore();
}

function renderBgFrame() {
    if (!bgCtx || !bgCanvas) return;
    const w = bgCanvas.width;
    const h = bgCanvas.height;
    bgTime += 0.016;
    bgCtx.clearRect(0, 0, w, h);

    if (bgTheme === 'snow') {
        // 冬の夜空
        const grad = bgCtx.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, '#020617');
        grad.addColorStop(0.5, '#0f172a');
        grad.addColorStop(1, '#334155');
        bgCtx.fillStyle = grad;
        bgCtx.fillRect(0, 0, w, h);

        // うっすら揺らぐオーロラ
        const auroraGrad = bgCtx.createRadialGradient(
            w * 0.5 + Math.sin(bgTime * 0.25) * 120, h * 0.18, 20,
            w * 0.5, h * 0.22, w * 0.65
        );
        auroraGrad.addColorStop(0, 'rgba(56, 189, 248, 0.18)');
        auroraGrad.addColorStop(0.5, 'rgba(52, 211, 153, 0.09)');
        auroraGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
        bgCtx.fillStyle = auroraGrad;
        bgCtx.fillRect(0, 0, w, h);

        bgParticles.forEach(p => {
            p.y += p.vy;
            p.x += p.vx + Math.sin(bgTime * 0.9 + p.phase) * (0.25 + p.depth * 0.35);
            if (p.y > h + 10) { p.y = -10; p.x = Math.random() * w; }
            if (p.x > w + 10) p.x = -10;
            if (p.x < -10) p.x = w + 10;

            bgCtx.save();
            bgCtx.fillStyle = `rgba(255, 255, 255, ${p.alpha})`;
            if (p.depth > 0.72) {
                bgCtx.shadowColor = 'rgba(224, 242, 254, 0.8)';
                bgCtx.shadowBlur = 8;
            }
            bgCtx.beginPath();
            bgCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            bgCtx.fill();
            bgCtx.restore();
        });
    } else if (bgTheme === 'beach') {
        // 空と水平線
        const skyGrad = bgCtx.createLinearGradient(0, 0, 0, h * 0.25);
        skyGrad.addColorStop(0, '#0284c7');
        skyGrad.addColorStop(1, '#bae6fd');
        bgCtx.fillStyle = skyGrad;
        bgCtx.fillRect(0, 0, w, h * 0.25);

        // 海のグラデーション
        const seaGrad = bgCtx.createLinearGradient(0, h * 0.22, 0, h * 0.78);
        seaGrad.addColorStop(0, '#0369a1');
        seaGrad.addColorStop(0.5, '#0ea5e9');
        seaGrad.addColorStop(1, '#38bdf8');
        bgCtx.fillStyle = seaGrad;
        bgCtx.fillRect(0, h * 0.22, w, h * 0.56);

        // 水面の太陽反射のきらめき
        bgParticles.forEach(p => {
            const twinkle = 0.25 + 0.75 * Math.abs(Math.sin(bgTime * p.speed + p.phase));
            bgCtx.fillStyle = `rgba(255, 255, 255, ${twinkle * 0.45})`;
            bgCtx.fillRect(p.x, p.y, p.size * 2.2, 2);
        });

        // 砂浜
        const sandGrad = bgCtx.createLinearGradient(0, h * 0.62, 0, h);
        sandGrad.addColorStop(0, '#f3d5a5');
        sandGrad.addColorStop(1, '#e6be8a');
        bgCtx.fillStyle = sandGrad;
        bgCtx.beginPath();
        bgCtx.moveTo(0, h);
        bgCtx.lineTo(0, h * 0.68);
        for (let x = 0; x <= w; x += 40) {
            const y = h * 0.66 + Math.sin(x * 0.004) * 18;
            bgCtx.lineTo(x, y);
        }
        bgCtx.lineTo(w, h);
        bgCtx.closePath();
        bgCtx.fill();

        // 寄せては引く波と白い泡（2層）
        for (let layer = 0; layer < 2; layer++) {
            const offset = Math.sin(bgTime * 0.85 + layer * 1.4) * 32;
            const waveY = h * (0.64 + layer * 0.03) + offset;

            bgCtx.fillStyle = layer === 0 ? 'rgba(56, 189, 248, 0.55)' : 'rgba(186, 230, 253, 0.55)';
            bgCtx.beginPath();
            bgCtx.moveTo(0, h * 0.22);
            bgCtx.lineTo(w, h * 0.22);
            for (let x = w; x >= 0; x -= 25) {
                const y = waveY + Math.sin(x * 0.008 + bgTime * 1.5 + layer) * 14;
                bgCtx.lineTo(x, y);
            }
            bgCtx.closePath();
            bgCtx.fill();

            // 白い波頭（泡）
            bgCtx.strokeStyle = `rgba(255, 255, 255, ${0.7 - layer * 0.2})`;
            bgCtx.lineWidth = layer === 0 ? 4 : 2.5;
            bgCtx.beginPath();
            for (let x = 0; x <= w; x += 25) {
                const y = waveY + Math.sin(x * 0.008 + bgTime * 1.5 + layer) * 14;
                if (x === 0) bgCtx.moveTo(x, y);
                else bgCtx.lineTo(x, y);
            }
            bgCtx.stroke();
        }
    } else if (bgTheme === 'mountain') {
        // 朝焼けの空
        const skyGrad = bgCtx.createLinearGradient(0, 0, 0, h * 0.72);
        skyGrad.addColorStop(0, '#0f172a');
        skyGrad.addColorStop(0.35, '#4c1d95');
        skyGrad.addColorStop(0.68, '#ea580c');
        skyGrad.addColorStop(1, '#fde68a');
        bgCtx.fillStyle = skyGrad;
        bgCtx.fillRect(0, 0, w, h);

        // 昇る朝日
        const sunGrad = bgCtx.createRadialGradient(w * 0.5, h * 0.48, 10, w * 0.5, h * 0.48, 200);
        sunGrad.addColorStop(0, 'rgba(255, 251, 235, 0.95)');
        sunGrad.addColorStop(0.25, 'rgba(253, 186, 116, 0.55)');
        sunGrad.addColorStop(1, 'rgba(234, 88, 12, 0)');
        bgCtx.fillStyle = sunGrad;
        bgCtx.fillRect(0, 0, w, h);

        // 奥の山脈
        bgCtx.fillStyle = '#312e81';
        bgCtx.beginPath();
        bgCtx.moveTo(0, h);
        bgCtx.lineTo(0, h * 0.52);
        bgCtx.lineTo(w * 0.18, h * 0.36);
        bgCtx.lineTo(w * 0.35, h * 0.48);
        bgCtx.lineTo(w * 0.52, h * 0.32);
        bgCtx.lineTo(w * 0.72, h * 0.47);
        bgCtx.lineTo(w * 0.88, h * 0.34);
        bgCtx.lineTo(w, h * 0.46);
        bgCtx.lineTo(w, h);
        bgCtx.closePath();
        bgCtx.fill();

        // 流れる雲海（奥）
        bgParticles.forEach(p => {
            p.x += p.vx;
            if (p.x - p.rx > w) p.x = -p.rx;
            const cGrad = bgCtx.createRadialGradient(p.x, p.y, 5, p.x, p.y, p.rx);
            cGrad.addColorStop(0, `rgba(255, 247, 237, ${p.alpha})`);
            cGrad.addColorStop(1, 'rgba(255, 247, 237, 0)');
            bgCtx.fillStyle = cGrad;
            bgCtx.beginPath();
            bgCtx.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, Math.PI * 2);
            bgCtx.fill();
        });

        // 手前の山脈
        bgCtx.fillStyle = '#0f172a';
        bgCtx.beginPath();
        bgCtx.moveTo(0, h);
        bgCtx.lineTo(0, h * 0.68);
        bgCtx.lineTo(w * 0.25, h * 0.55);
        bgCtx.lineTo(w * 0.46, h * 0.66);
        bgCtx.lineTo(w * 0.74, h * 0.52);
        bgCtx.lineTo(w, h * 0.64);
        bgCtx.lineTo(w, h);
        bgCtx.closePath();
        bgCtx.fill();
    } else if (bgTheme === 'sakura') {
        const grad = bgCtx.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, '#fdf2f8');
        grad.addColorStop(0.5, '#fce7f3');
        grad.addColorStop(1, '#f9a8d4');
        bgCtx.fillStyle = grad;
        bgCtx.fillRect(0, 0, w, h);

        // 柔らかな春の陽光
        const sunGrad = bgCtx.createRadialGradient(w * 0.8, h * 0.15, 20, w * 0.8, h * 0.15, w * 0.6);
        sunGrad.addColorStop(0, 'rgba(255, 255, 255, 0.75)');
        sunGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        bgCtx.fillStyle = sunGrad;
        bgCtx.fillRect(0, 0, w, h);

        bgParticles.forEach(p => {
            p.y += p.vy;
            p.x += p.vx + Math.sin(bgTime * 1.4 + p.phase) * 0.7;
            p.angle += p.spin;
            p.flip += p.flipSpeed;
            if (p.y > h + 20) { p.y = -20; p.x = Math.random() * w; }
            if (p.x > w + 20) p.x = -20;
            drawSakuraPetal(bgCtx, p);
        });
    } else if (bgTheme === 'autumn') {
        // 夕暮れの秋空
        const grad = bgCtx.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, '#7c2d12');
        grad.addColorStop(0.45, '#b45309');
        grad.addColorStop(1, '#451a03');
        bgCtx.fillStyle = grad;
        bgCtx.fillRect(0, 0, w, h);

        // 暖かな夕陽の光
        const glow = bgCtx.createRadialGradient(w * 0.25, h * 0.2, 10, w * 0.25, h * 0.2, w * 0.55);
        glow.addColorStop(0, 'rgba(253, 224, 71, 0.28)');
        glow.addColorStop(1, 'rgba(234, 88, 12, 0)');
        bgCtx.fillStyle = glow;
        bgCtx.fillRect(0, 0, w, h);

        bgParticles.forEach(p => {
            p.y += p.vy;
            p.x += p.vx + Math.sin(bgTime * 1.15 + p.phase) * 0.95;
            p.angle += p.spin;
            p.flip += p.flipSpeed;
            if (p.y > h + 25) { p.y = -25; p.x = Math.random() * w; }
            if (p.x > w + 25) p.x = -25;
            if (p.x < -25) p.x = w + 25;
            drawAutumnLeaf(bgCtx, p);
        });
    } else if (bgTheme === 'deepsea') {
        // 深海グラデーション
        const grad = bgCtx.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, '#0c4a6e');
        grad.addColorStop(0.32, '#082f49');
        grad.addColorStop(1, '#020617');
        bgCtx.fillStyle = grad;
        bgCtx.fillRect(0, 0, w, h);

        // 水面から差し込む複数の光の筋（ゴッドレイ）
        for (let i = 0; i < 6; i++) {
            const rayX = w * (0.1 + i * 0.17) + Math.sin(bgTime * 0.38 + i * 1.1) * 40;
            const rayGrad = bgCtx.createLinearGradient(rayX, 0, rayX + 100, h * 0.88);
            rayGrad.addColorStop(0, 'rgba(56, 189, 248, 0.16)');
            rayGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
            bgCtx.fillStyle = rayGrad;
            bgCtx.beginPath();
            bgCtx.moveTo(rayX - 38, 0);
            bgCtx.lineTo(rayX + 72, 0);
            bgCtx.lineTo(rayX + 210, h * 0.92);
            bgCtx.lineTo(rayX - 15, h * 0.92);
            bgCtx.closePath();
            bgCtx.fill();
        }

        bgParticles.forEach(p => {
            if (p.kind === 'bubble') {
                p.y += p.vy;
                p.x += Math.sin(bgTime * 1.1 + p.phase) * 0.4;
                if (p.y < -15) { p.y = h + 15; p.x = Math.random() * w; }
                bgCtx.strokeStyle = `rgba(186, 230, 253, ${p.alpha})`;
                bgCtx.lineWidth = 1.2;
                bgCtx.beginPath();
                bgCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
                bgCtx.stroke();
            } else if (p.kind === 'plankton') {
                p.y += p.vy;
                p.x += Math.sin(bgTime * 0.9 + p.phase) * 0.3;
                if (p.y < -10) { p.y = h + 10; p.x = Math.random() * w; }
                const twinkle = 0.4 + 0.6 * Math.sin(bgTime * 2.4 + p.phase);
                bgCtx.fillStyle = `rgba(34, 211, 238, ${p.alpha * twinkle})`;
                bgCtx.beginPath();
                bgCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
                bgCtx.fill();
            } else if (p.kind === 'fish') {
                p.x += p.vx;
                p.y += Math.sin(bgTime * 1.5 + p.phase) * 0.25;
                if (p.vx > 0 && p.x > w + 40) p.x = -40;
                if (p.vx < 0 && p.x < -40) p.x = w + 40;
                bgCtx.save();
                bgCtx.translate(p.x, p.y);
                if (p.vx < 0) bgCtx.scale(-1, 1);
                bgCtx.fillStyle = `rgba(125, 211, 252, ${p.alpha})`;
                bgCtx.beginPath();
                bgCtx.ellipse(0, 0, p.size, p.size * 0.45, 0, 0, Math.PI * 2);
                bgCtx.moveTo(-p.size * 0.8, 0);
                bgCtx.lineTo(-p.size * 1.55, -p.size * 0.45);
                bgCtx.lineTo(-p.size * 1.55, p.size * 0.45);
                bgCtx.closePath();
                bgCtx.fill();
                bgCtx.restore();
            }
        });
    }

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

// === 2. Web Audio API による1時間チャイム音 ===
function playChime() {
    try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const now = ctx.currentTime;
        const notes = [523.25, 659.25, 783.99]; // C5, E5, G5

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

// === 1.8. 画面スリープ防止（Screen Wake Lock API） ===
async function requestWakeLock() {
    if (!('wakeLock' in navigator)) return; // 非対応ブラウザの場合はスキップ
    try {
        if (wakeLock !== null) return;
        wakeLock = await navigator.wakeLock.request('screen');
        wakeLock.addEventListener('release', () => {
            wakeLock = null;
        });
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

// === 3.5. クラウド同期（PC・スマホ共有） ===
function getUserDataDocRef() {
    if (!db || !currentUser) return null;
    return doc(db, 'artifacts', appId, 'users', currentUser.uid, 'studytimer', 'state');
}

function scheduleCloudSync() {
    if (!currentUser || !db || isApplyingRemoteUpdate) return;
    clearTimeout(syncSaveTimer);
    syncSaveTimer = setTimeout(() => {
        pushStateToCloud();
    }, 300);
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

        // ローカルにもキャッシュ保存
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
        // PCとスマホで同じUIDか一目で確認できるように表示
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

    // 1時間ごとのチャイムチェック
    const currentHourCount = Math.floor(todayMs / (3600 * 1000));
    if (isRunning && soundEnabled && currentHourCount > lastChimeHour) {
        lastChimeHour = currentHourCount;
        try {
            localStorage.setItem(STORAGE_KEYS.LAST_CHIME_HOUR, String(lastChimeHour));
        } catch (e) {}
        playChime();
        showToast(`🎉 今日の勉強時間が ${currentHourCount}時間 に到達しました！`);
    }

    // ステータスとGlow表現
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

// === 6. ToDoリスト描画 & 保存 ===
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

// === 6.5. 「今日はなんの日？」&「今日の一言（日替わり名言）」 ===
const SPECIAL_DAYS = {
    '12-17': {
        title: '飛行機の日',
        desc: '1903年のこの日、アメリカのライト兄弟が動力飛行機の初飛行に成功しました。最初の飛行はわずか12秒・距離約36mでしたが、この瞬間が人類の空の時代を切り開きました。小さな一歩がやがて世界を変える大きな進歩につながることを教えてくれる日です。'
    },
    '12-18': {
        title: '国連加盟記念日',
        desc: '1956年のこの日、日本の国際連合への加盟が正式に承認されました。戦後の国際社会に復帰し、平和と協力に向けて新たな歩みを始めた節目の日です。'
    },
    '12-19': {
        title: '日本人初南極点到達の日',
        desc: '1968年のこの日、村山雅美率いる第9次南極地域観測隊が日本人として初めて南極点に到達しました。極寒と過酷な環境の中でチーム全員の力を合わせて成し遂げた歴史的快挙です。'
    },
    '12-21': {
        title: '遠距離恋愛の日 / バスケットボールの日',
        desc: '1891年のこの日、アメリカで世界初のバスケットボールの試合が行われました。室内で冬でもできるスポーツとして考案され、今では世界中で愛される競技になっています。'
    },
    '12-25': {
        title: 'クリスマス',
        desc: 'イエス・キリストの降誕を記念する日で、世界中で家族や大切な人と過ごす祝祭日です。冬の静かな季節に、一年間の頑張りをねぎらう温かい日でもあります。'
    },
    '01-01': {
        title: '元日',
        desc: '新しい一年の始まりを祝う国民の祝日です。今年の目標を立て、気持ち新たに学びや挑戦をスタートさせる絶好の機会です。'
    },
    '02-11': {
        title: '建国記念の日 / 発明の日（エジソンの誕生日）',
        desc: '日本の建国をしのび、国を愛する心を養う祝日です。また、1847年のこの日は「発明王」トーマス・エジソンが生まれた日でもあり、世界中の科学や技術に大きな影響を与えました。'
    },
    '03-14': {
        title: '数学の日（円周率の日） / アインシュタインの誕生日',
        desc: '円周率 π ≒ 3.14 にちなんで制定された日です。また、相対性理論で知られる物理学者アルベルト・アインシュタインの誕生日でもあり、世界中で科学や数学に親しむイベントが開かれます。'
    },
    '04-22': {
        title: 'アースデイ（地球の日）',
        desc: '地球環境について考え、自然を守る行動を広げる世界的な記念日です。1970年にアメリカで始まり、今では世界中で環境保全の取り組みが行われています。'
    },
    '07-20': {
        title: '人類初の月面着陸の日',
        desc: '1969年のこの日、アポロ11号が月面に着陸し、ニール・アームストロング船長が人類として初めて月に足跡を残しました。科学の挑戦が夢を現実にした日です。'
    },
    '10-10': {
        title: '目の愛護デー',
        desc: '数字の「10」「10」を横にすると眉と目に見えることから制定されました。勉強やスマホで疲れた目を休め、大切にすることを思い出させてくれる日です。'
    },
    '11-03': {
        title: '文化の日',
        desc: '「自由と平和を愛し、文化をすすめる」ことを趣旨とする日本の祝日です。芸術や学問、科学など、人々の知恵が育んだ文化に触れる日とされています。'
    }
};

const FALLBACK_DAYS = [
    {
        title: '学びを積み重ねる日',
        desc: '歴史上の大きな発見や偉業のほとんどは、特別な一日ではなく、毎日の地道な積み重ねの先に生まれました。今日勉強した内容も、きっと未来の自分を助ける力になります。'
    },
    {
        title: '小さな習慣を大切にする日',
        desc: '1日1%でも前に進めば、1年後には想像以上の場所へたどり着けます。今日は昨日よりほんの少しだけ集中できた時間を誇りに思ってみましょう。'
    },
    {
        title: '好奇心を育てる日',
        desc: '「なぜだろう？」という小さな疑問は、科学者や芸術家たちが世界を変えてきた原動力です。教科書の中の知識にも、一つだけ面白いポイントを見つけてみましょう。'
    }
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
        note: '数千回の失敗を重ねて電球を実用化したエジソンならではの言葉。ひらめきがあっても、形にするのは粘り強い努力だという意味が込められています。'
    },
    {
        original: 'Nothing in life is to be feared, it is only to be understood.',
        ja: '人生において恐れるべきものは何もない。ただ理解すべきものがあるだけだ。',
        author: 'マリ・キュリー',
        country: 'ポーランド / フランス',
        category: '物理学者・化学者',
        note: '史上初めて2つの分野でノーベル賞を受賞した科学者の言葉。難しい問題も、怖がらずに仕組みを理解していけば乗り越えられることを教えてくれます。'
    },
    {
        original: 'Stay hungry, stay foolish.',
        ja: 'ハングリーであれ、愚かであれ。',
        author: 'スティーブ・ジョブズ',
        country: 'アメリカ',
        category: '起業家',
        note: '現状に満足せず学び続ける姿勢と、常識にとらわれず自分の信じる道へ挑戦する大切さを語った有名なスピーチの一節です。'
    },
    {
        original: 'It always seems impossible until it is done.',
        ja: '何事も、やり遂げるまではいつも不可能に見える。',
        author: 'ネルソン・マンデラ',
        country: '南アフリカ',
        category: '政治家・平和運動家',
        note: '長い困難の末に国の未来を変えたマンデラの言葉。最初は大きすぎる目標に見えても、一歩ずつ進めば必ず達成できると勇気づけてくれます。'
    },
    {
        original: 'I have not failed. I\'ve just found 10,000 ways that won\'t work.',
        ja: '私は失敗したことがない。ただ、うまくいかない1万通りの方法を見つけただけだ。',
        author: 'トーマス・エジソン',
        country: 'アメリカ',
        category: '発明家',
        note: 'テストで間違えた問題や解けなかった課題も、弱点が見つかったという貴重な前進。失敗を肯定的に捉える名言です。'
    },
    {
        original: '知好楽（これを知る者はこれを好む者に如かず、これを好む者はこれを楽しむ者に如かず）。',
        ja: 'ただ知っているだけの人より、好きな人の方が優れ、さらに楽しんでいる人にはかなわない。',
        author: '孔子',
        country: '中国（春秋時代）',
        category: '思想家',
        note: '約2500年前の『論語』にある言葉。勉強も義務としてやるより、少しでも面白さを見つけて楽しめるようになると一気に伸びるという教えです。'
    },
    {
        original: 'Learning never exhausts the mind.',
        ja: '学びは決して心を疲れさせない。',
        author: 'レオナルド・ダ・ヴィンチ',
        country: 'イタリア',
        category: '芸術家・科学者',
        note: '絵画・解剖学・工学などあらゆる分野を究めた万能人の言葉。新しいことを知る喜びは、むしろ心にエネルギーを与えてくれます。'
    },
    {
        original: '小さなことを重ねることが、とんでもないところに行くただ一つの道。',
        ja: '（日本語の原文）',
        author: 'イチロー',
        country: '日本',
        category: '元プロ野球選手',
        note: '日米通算4367安打を達成したイチロー氏の言葉。派手な近道はなく、日々の地道なトレーニングや勉強の積み重ねこそが最強の武器になります。'
    },
    {
        original: 'If I have seen further, it is by standing on the shoulders of giants.',
        ja: '私がさらに遠くを見渡せたとすれば、それは巨人たちの肩の上に立っていたからだ。',
        author: 'アイザック・ニュートン',
        country: 'イギリス',
        category: '物理学者・数学者',
        note: '先人たちが築いた科学や知識のおかげで、今の自分はより遠くへ進めるという謙虚さと感謝が込められた名言です。'
    },
    {
        original: 'The future belongs to those who believe in the beauty of their dreams.',
        ja: '未来は、自分の夢の美しさを信じる人々のものだ。',
        author: 'エレノア・ルーズベルト',
        country: 'アメリカ',
        category: '人権活動家',
        note: '自分の目指す未来を信じて行動し続ける人こそが、新しい時代を切り開いていくという力強い言葉です。'
    },
    {
        original: 'Sapere aude.',
        ja: 'あえて賢かれ（自ら考える勇気を持て）。',
        author: 'イマヌエル・カント（引用：ホラティウス）',
        country: 'ドイツ',
        category: '哲学者',
        note: 'ラテン語の短い名言。人に言われたことをそのまま受け入れるのではなく、自分の頭で考え、学び取る勇気を称えています。'
    },
    {
        original: '成功するかどうかはわからない。でも、やってみなければ絶対に成功しない。',
        ja: '（日本語の原文）',
        author: '本田宗一郎',
        country: '日本',
        category: '実業家・技術者',
        note: '世界的な自動車メーカーを育て上げた創業者の言葉。完璧な準備を待つよりも、まずは一歩踏み出す行動力の大切さを説いています。'
    },
    {
        original: 'Education is the most powerful weapon which you can use to change the world.',
        ja: '教育とは、世界を変えるために用いることのできる最も強力な武器である。',
        author: 'ネルソン・マンデラ',
        country: '南アフリカ',
        category: '政治家・平和運動家',
        note: '学びは自分自身の人生を豊かにするだけでなく、社会や世界をより良く変えていく大きな力になることを表しています。'
    }
];

function renderDailyFunSection() {
    const now = new Date();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    const key = `${m}-${d}`;

    // 年の何日目か（日替わりインデックス用）
    const startOfYear = new Date(now.getFullYear(), 0, 0);
    const dayOfYear = Math.floor((now - startOfYear) / (1000 * 60 * 60 * 24));

    // 今日はなんの日？
    todayEventDateBadge.textContent = `${m}/${d}`;
    const event = SPECIAL_DAYS[key] || FALLBACK_DAYS[dayOfYear % FALLBACK_DAYS.length];
    todayEventTitle.textContent = event.title;
    todayEventDesc.textContent = event.desc;

    // 今日の一言（1日ごとに自動で変化）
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
        releaseWakeLock(); // 一時停止時はスリープ防止を解除
    } else {
        isRunning = true;
        lastStartTime = Date.now();
        rafId = requestAnimationFrame(tick);
        requestWakeLock(); // 計測開始時は画面ONをキープ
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
    releaseWakeLock(); // リセット時はスリープ防止を解除
    saveTimerState();
    renderHistory();
    updateTimerUI();
    showToast(`✅ ${formatTime(totalSessionMs)} を記録しました`);
});

// 目標時間設定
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

// サウンド設定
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

// ToDo & メモ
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

// === ログイン / 新規登録モーダル操作 ===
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
    if (!auth) {
        authErrorMsg.textContent = '同期機能の設定がまだ完了していません。';
        authErrorMsg.classList.remove('hidden');
        return;
    }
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
        if (err.code === 'auth/email-already-in-use') {
            authErrorMsg.textContent = 'そのメールアドレス（またはユーザー名）はすでに使われています。';
        } else if (err.code === 'auth/invalid-credential' || err.code === 'auth/wrong-password' || err.code === 'auth/user-not-found') {
            authErrorMsg.textContent = 'メールアドレス（またはユーザー名）かパスワードが違います。';
        } else if (err.code === 'auth/invalid-email') {
            authErrorMsg.textContent = 'メールアドレスの形式が正しくありません。';
        } else {
            authErrorMsg.textContent = 'ログインに失敗しました。設定を確認してください。';
        }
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
        if (!auth) {
            authErrorMsg.textContent = '同期機能の設定がまだ完了していません。';
            authErrorMsg.classList.remove('hidden');
            return;
        }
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

    // 認証状態の監視（ログイン済みなら自動でクラウド同期を開始）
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

// 別タブから戻ってきた時に計測中ならスリープ防止を再取得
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

    // 最新順に表示しつつ、元のindexで編集・削除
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
        editBtn.title = '30分巻き戻す';
        editBtn.className = 'px-1.5 py-0.5 rounded bg-amber-600/80 hover:bg-amber-500 text-white text-[10px] font-bold';
        editBtn.addEventListener('click', () => {
            history[i].durationMs = Math.max(0, history[i].durationMs - 30 * 60 * 1000);
            try {
                localStorage.setItem(STORAGE_KEYS.HISTORY, JSON.stringify(history));
            } catch (e) {}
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
            try {
                localStorage.setItem(STORAGE_KEYS.HISTORY, JSON.stringify(history));
            } catch (e) {}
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
        if (isRunning) {
            lastStartTime = Date.now();
        }
        saveTimerState();
        updateTimerUI();
        appendDevLog(`> Timer updated to ${formatTime(newMs)}`, 'text-sky-400');
        showToast(`⏱ タイマーを ${formatTime(newMs)} に変更しました`);
    });
}
