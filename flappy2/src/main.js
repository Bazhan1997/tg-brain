// «Импульс 2» — браузерная оболочка: rAF-цикл, dpr-resize, ввод, частицы,
// тряска, мета (рекорд/топ/достижения/скины/дейлик). Игровая логика —
// чистые модули (game/world/physics/...).
// ВАЖНО: тему Telegram (themeParams) НЕ читаем — палитра фиксированная
// тёмная (баг 2026-12-08: светлая тема красила игру в белый).

import { createGame, tap, setBounds, tick } from "./game.js?v=3";
import { draw, muteHitZone, readyButtons } from "./render.js?v=3";
import { WORLD } from "./world.js?v=3";
import { activePowers } from "./powerups.js?v=3";
import { createAudio } from "./audio.js?v=3";
import { createParticles, spawnBurst, spawnTrail, update as updateParticles } from "./particles.js?v=3";
import {
  createMeta,
  recordRun,
  unlockedSkins,
  currentSkinId,
  setSkin,
  dailySeed,
  mulberry32,
  dailyBest,
  submitDaily,
  SKINS,
  ACHIEVEMENTS,
} from "./meta.js?v=3";

const MUTED_KEY = "flappy2_muted_v1";
const TRAIL_COLOR = "#22d3ee";
const DEATH_COLOR = "#ec4899";
const TOAST_MS = 3000;
const PICKUP_BURST_COLOR = {
  shield: "#38bdf8",
  magnet: "#f472b6",
  slowmo: "#a78bfa",
  double: "#fbbf24",
  phase: "#34d399",
};

// Telegram: готовность и разворот. themeParams не трогаем.
const tg = window.Telegram && window.Telegram.WebApp;
if (tg) {
  tg.ready();
  tg.expand();
}

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const ps = createParticles();

let cssW = 0;
let cssH = 0;

function measure() {
  cssW = window.innerWidth;
  cssH = window.innerHeight;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
measure();

// Мета: рекорд/топ/достижения/скины/дейлик. localStorage-адаптер; отказ
// хранилища meta переживает (живёт в памяти).
const meta = createMeta({
  storage: {
    getItem: (k) => localStorage.getItem(k),
    setItem: (k, v) => localStorage.setItem(k, v),
  },
});

// Игра создаётся ПОСЛЕ первого measure: мир и позиция мозга зависят от
// размеров экрана (setBounds в полёте не пересчитывает gapY/flight.y).
let g = createGame({ width: cssW, height: cssH });

function resize() {
  measure();
  setBounds(g, cssW, cssH);
}
window.addEventListener("resize", resize);

// Звук: создаём сразу, разблокировка — на первом user gesture.
const audio = createAudio();
let audioUnlocked = false;
let muted = false;
try {
  muted = localStorage.getItem(MUTED_KEY) === "1";
} catch {
  muted = false;
}
audio.setMuted(muted);

function toggleMute() {
  muted = !muted;
  audio.setMuted(muted);
  try {
    localStorage.setItem(MUTED_KEY, muted ? "1" : "0");
  } catch {
    /* приватный режим — не персистим */
  }
}

// Первый жест: разблокировать AudioContext и запустить музыку (если playing).
function firstGesture() {
  if (audioUnlocked) return;
  audioUnlocked = true;
  audio.unlock();
  if (g.phase === "playing") audio.startMusic();
}

const todayISO = () => new Date().toISOString().slice(0, 10);

// Статистика текущего ранда (для recordRun при смерти).
let runPickups = 0;
let runShieldBreaks = 0;
function resetRunStats() {
  runPickups = 0;
  runShieldBreaks = 0;
}

let shake = 0;
const DEATH_SHAKE = 10;
const SHAKE_DECAY = DEATH_SHAKE / 0.3; // до нуля за ~300 мс
let toast = null; // { text, until } — тост достижений на death-экране

function skinColors() {
  const id = currentSkinId(meta);
  const sk = SKINS.find((s) => s.id === id) || SKINS[0];
  return { id: sk.id, name: sk.name, colors: sk.colors };
}

// События тика → визуальный сок + звук + мета.
function juice(events, now) {
  let scoredThisTick = false;
  let comboLeveled = false;
  for (const e of events) {
    if (e.type === "scored") {
      scoredThisTick = true;
      if (e.leveled) comboLeveled = true;
      spawnBurst(ps, g.bird.x + WORLD.pipeW / 2, g.flight.y, {
        count: 8,
        color: "#22d3ee",
        life: 0.5,
      });
      audio.setIntensity(Math.min(g.score / 100, 1));
    } else if (e.type === "picked") {
      runPickups++;
      spawnBurst(ps, g.bird.x, g.flight.y, {
        count: 14,
        color: PICKUP_BURST_COLOR[e.pickupType] || "#ffffff",
      });
      audio.sfx("pickup");
    } else if (e.type === "shieldBreak") {
      runShieldBreaks++;
      spawnBurst(ps, g.bird.x, g.flight.y, { count: 18, color: "#ffffff" });
      audio.sfx("shieldBreak");
    } else if (e.type === "phaseUsed") {
      spawnBurst(ps, g.bird.x, g.flight.y, { count: 14, color: "#34d399" });
      audio.sfx("phaseUsed");
    } else if (e.type === "died") {
      spawnBurst(ps, g.bird.x, g.flight.y, {
        count: 40,
        color: DEATH_COLOR,
        speed: 260,
        life: 0.9,
      });
      shake = DEATH_SHAKE;
      audio.sfx("death");
      // Мета: один проход — best/top/stats/достижения; дейлик отдельно.
      const res = recordRun(meta, {
        score: g.score,
        mult: g.combo.mult,
        pickups: runPickups,
        shieldBreaks: runShieldBreaks,
      });
      if (g.daily) submitDaily(meta, todayISO(), g.score);
      if (res.newAchievements.length) {
        const titles = res.newAchievements
          .map((id) => (ACHIEVEMENTS.find((a) => a.id === id) || {}).title)
          .filter(Boolean);
        if (titles.length) {
          // на узких экранах длинный список не влезает — не более двух + счётчик
          const shown = titles.slice(0, 2).join(" · ");
          const extra = titles.length > 2 ? ` +${titles.length - 2}` : "";
          toast = { text: `🏆 ${shown}${extra}`, until: now + TOAST_MS };
        }
      }
    }
  }
  // leveled приоритетнее score в одном тике: комбо-аккорд вместо «очки».
  if (scoredThisTick) audio.sfx(comboLeveled ? "comboUp" : "score");
}

let last = performance.now();
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05); // кламп: свитч вкладок и лаги
  last = now;

  // Slow-mo замедляет ТОЛЬКО dt; таймеры усилений получают РЕАЛЬНОЕ время.
  const pw = activePowers(g.powers, now);
  const events = tick(g, dt * pw.timeScale, now);
  juice(events, now);

  if (g.phase === "playing") {
    spawnTrail(ps, g.bird.x - 14, g.flight.y, TRAIL_COLOR);
  }
  updateParticles(ps, dt * pw.timeScale);
  if (shake > 0) shake = Math.max(0, shake - SHAKE_DECAY * dt);

  const sk = skinColors();
  draw(ctx, g, {
    w: cssW,
    h: cssH,
    particles: ps,
    shake,
    best: meta.best,
    skin: sk.colors,
    muted,
    now,
    skinName: sk.name,
    todayBest: dailyBest(meta, todayISO()),
    top3: meta.top.slice(0, 3),
    toast,
  });
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Тап по кнопке ready-экрана (скин/дейлик) — НЕ взлёт.
function hitReadyButton(x, y) {
  if (g.phase !== "ready") return null;
  const btns = readyButtons(cssW, cssH);
  for (const name of ["skin", "daily"]) {
    const r = btns[name];
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return name;
  }
  return null;
}

function cycleSkin() {
  const unlocked = unlockedSkins(meta);
  if (unlocked.length < 2) return;
  const cur = currentSkinId(meta);
  const next = unlocked[(unlocked.indexOf(cur) + 1) % unlocked.length];
  setSkin(meta, next);
}

function startDaily() {
  // Детерминированный ранд дня: один день → одинаковые колонны.
  g = createGame({ width: cssW, height: cssH, rand: mulberry32(dailySeed(todayISO())) });
  g.daily = true;
  resetRunStats();
  toast = null;
  tap(g, performance.now()); // старт полёта
  audio.startMusic();
}

// Тап-взлёт с учётом фаз: dead→ready пересоздаёт игру ЧИСТО (без daily-флага
// и продвинутого дейлик-ранда — game.tap делает Object.assign поверх старого).
function handleFlap() {
  const wasDead = g.phase === "dead";
  const wasReady = g.phase === "ready";
  tap(g, performance.now());
  if (wasDead) {
    if (g.phase === "ready") {
      g = createGame({ width: cssW, height: cssH });
      resetRunStats();
      toast = null;
    }
    return;
  }
  if (wasReady) {
    resetRunStats();
    toast = null;
    if (g.phase === "playing") audio.startMusic();
  } else if (g.phase === "playing") {
    audio.sfx("tap"); // взлёт в полёте
  }
}

// Ввод: тап/клик и клавиатура. Зоны кнопок проверяются ПЕРЕД тапом-как-flap.
canvas.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  firstGesture();
  const x = e.clientX;
  const y = e.clientY;
  if (muteHitZone(cssW, x, y)) {
    toggleMute();
    return;
  }
  const btn = hitReadyButton(x, y);
  if (btn === "skin") {
    cycleSkin();
    return;
  }
  if (btn === "daily") {
    startDaily();
    return;
  }
  handleFlap();
});
window.addEventListener("keydown", (e) => {
  if (e.code === "KeyM") {
    toggleMute();
    return;
  }
  if (e.code === "Space" || e.code === "ArrowUp") {
    e.preventDefault();
    firstGesture();
    handleFlap();
  }
});

window.__flappy2 = { game: () => g, meta, toast: () => toast }; // отладочный хук