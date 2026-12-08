// «Импульс 2» — браузерная оболочка: rAF-цикл, dpr-resize, ввод, частицы,
// тряска, рекорд. Игровая логика — чистые модули (game/world/physics/...).
// ВАЖНО: тему Telegram (themeParams) НЕ читаем — палитра фиксированная
// тёмная (баг 2026-12-08: светлая тема красила игру в белый).

import { createGame, tap, tick, setBounds } from "./game.js?v=1";
import { draw } from "./render.js?v=1";
import { WORLD } from "./world.js?v=1";
import { activePowers } from "./powerups.js?v=1";
import { createParticles, spawnBurst, spawnTrail, update as updateParticles } from "./particles.js?v=1";

const BEST_KEY = "flappy2_best_v1";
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

let shake = 0;
const DEATH_SHAKE = 10;
const SHAKE_DECAY = DEATH_SHAKE / 0.3; // до нуля за ~300 мс

// События тика → визуальный сок. Звук — Фаза 2 (заглушка: ничего не играть).
function juice(events) {
  for (const e of events) {
    if (e.type === "scored") {
      spawnBurst(ps, g.bird.x + WORLD.pipeW / 2, g.flight.y, {
        count: 8,
        color: "#22d3ee",
        life: 0.5,
      });
    } else if (e.type === "picked") {
      spawnBurst(ps, g.bird.x, g.flight.y, {
        count: 14,
        color: PICKUP_BURST_COLOR[e.pickupType] || "#ffffff",
      });
    } else if (e.type === "shieldBreak") {
      spawnBurst(ps, g.bird.x, g.flight.y, { count: 18, color: "#ffffff" });
    } else if (e.type === "phaseUsed") {
      spawnBurst(ps, g.bird.x, g.flight.y, { count: 14, color: "#34d399" });
    } else if (e.type === "died") {
      spawnBurst(ps, g.bird.x, g.flight.y, {
        count: 40,
        color: DEATH_COLOR,
        speed: 260,
        life: 0.9,
      });
      shake = DEATH_SHAKE;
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

  draw(ctx, g, { w: cssW, h: cssH, particles: ps, shake, best });
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Ввод: тап/клик и клавиатура.
canvas.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  tap(g, performance.now());
});
window.addEventListener("keydown", (e) => {
  if (e.code === "Space" || e.code === "ArrowUp") {
    e.preventDefault();
    tap(g, performance.now());
  }
});

window.__flappy2 = { game: () => g }; // отладочный хук