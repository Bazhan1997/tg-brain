// «Импульс 2» — браузерная оболочка: rAF-цикл, dpr-resize, ввод, частицы,
// тряска, рекорд. Игровая логика — чистые модули (game/world/physics/...).
// ВАЖНО: тему Telegram (themeParams) НЕ читаем — палитра фиксированная
// тёмная (баг 2026-12-08: светлая тема красила игру в белый).

import { createGame, tap, setBounds, tick } from "./game.js?v=2";
import { draw, muteHitZone } from "./render.js?v=2";
import { WORLD } from "./world.js?v=2";
import { activePowers } from "./powerups.js?v=2";
import { createAudio } from "./audio.js?v=2";
import { createParticles, spawnBurst, spawnTrail, update as updateParticles } from "./particles.js?v=2";

const BEST_KEY = "flappy2_best_v1";
const MUTED_KEY = "flappy2_muted_v1";
const TRAIL_COLOR = "#22d3ee";
const DEATH_COLOR = "#ec4899";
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
// Игра создаётся ПОСЛЕ первого measure: мир и позиция мозга зависят от
// размеров экрана (setBounds в полёте не пересчитывает gapY/flight.y).
const g = createGame({ width: cssW, height: cssH });

function resize() {
  measure();
  setBounds(g, cssW, cssH);
}
window.addEventListener("resize", resize);

// Рекорд: приватный режим может запрещать localStorage — дефолт 0.
let best = 0;
try {
  best = Number(localStorage.getItem(BEST_KEY)) || 0;
} catch {
  best = 0;
}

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

let shake = 0;
const DEATH_SHAKE = 10;
const SHAKE_DECAY = DEATH_SHAKE / 0.3; // до нуля за ~300 мс

// События тика → визуальный сок + звук.
function juice(events) {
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
      spawnBurst(ps, g.bird.x, g.flight.y, {
        count: 14,
        color: PICKUP_BURST_COLOR[e.pickupType] || "#ffffff",
      });
      audio.sfx("pickup");
    } else if (e.type === "shieldBreak") {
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
      if (g.score > best) {
        best = g.score;
        try {
          localStorage.setItem(BEST_KEY, String(best));
        } catch {
          /* приватный режим — не храним */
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
  juice(events);

  if (g.phase === "playing") {
    spawnTrail(ps, g.bird.x - 14, g.flight.y, TRAIL_COLOR);
  }
  updateParticles(ps, dt * pw.timeScale);
  if (shake > 0) shake = Math.max(0, shake - SHAKE_DECAY * dt);

  draw(ctx, g, { w: cssW, h: cssH, particles: ps, shake, best, muted });
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Ввод: тап/клик и клавиатура. Тап по mute-зоне — НЕ взлёт.
canvas.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  firstGesture();
  const x = e.clientX;
  const y = e.clientY;
  if (muteHitZone(cssW, x, y)) {
    toggleMute();
    return;
  }
  const wasReady = g.phase === "ready";
  tap(g, performance.now());
  if (wasReady) {
    if (g.phase === "playing") audio.startMusic();
  } else if (g.phase === "playing") {
    audio.sfx("tap"); // взлёт в полёте
  }
});
window.addEventListener("keydown", (e) => {
  if (e.code === "KeyM") {
    toggleMute();
    return;
  }
  if (e.code === "Space" || e.code === "ArrowUp") {
    e.preventDefault();
    firstGesture();
    const wasReady = g.phase === "ready";
    tap(g, performance.now());
    if (wasReady) {
      if (g.phase === "playing") audio.startMusic();
    } else if (g.phase === "playing") {
      audio.sfx("tap");
    }
  }
});

window.__flappy2 = { game: () => g }; // отладочный хук