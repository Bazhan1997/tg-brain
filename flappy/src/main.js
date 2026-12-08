// «Импульс» — браузерная оболочка: rAF-цикл, dpr-масштаб, ввод, рекорд, тема.
// Игровая логика — в чистых модулях physics/world/collision/game.

import { createGame, tap, tick, setBounds } from "./game.js?v=2";
import { draw } from "./render.js?v=2";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

// Telegram Mini App: спрятать спиннер и развернуть на весь экран.
// ВАЖНО: фон игры всегда тёмный (неон-вселенная «Импульса») — тему
// Telegram (themeParams.bg_color) НЕ подхватываем: при светлой теме
// клиента игра становилась белоснежной (баг 2026-12-08).
const tg = window.Telegram?.WebApp;
if (tg) {
  tg.ready();
  tg.expand();
}

const BEST_KEY = "flappy_best_v1";
const PULSE_MS = 150;
const TRAIL_MAX = 8;

// Логика живёт в CSS-пикселях; канвас масштабируется через dpr.
let cssW = 0;
let cssH = 0;
let dots = [];

function loadBest() {
  try {
    return parseInt(localStorage.getItem(BEST_KEY), 10) || 0;
  } catch {
    return 0; // приватный режим и прочие отказы хранилища
  }
}

function saveBest(v) {
  try {
    localStorage.setItem(BEST_KEY, String(v));
  } catch {
    /* не критично */
  }
}

let best = loadBest();
let game = createGame({ width: 1, height: 1, rand: Math.random });
let trail = [];
let pulseStart = -Infinity;

// Тема Telegram не используется: палитра игры фиксированная (см. ready/expand выше).

function resize() {
  cssW = canvas.clientWidth;
  cssH = canvas.clientHeight;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  dots = makeDots(cssW, cssH);
  if (game) setBounds(game, cssW, cssH);
}

function makeDots(w, h) {
  const pts = [];
  for (let i = 0; i < 26; i++) {
    const fx = Math.abs(Math.sin(i * 127.1 + 311.7) * 43758.5453) % 1;
    const fy = Math.abs(Math.sin(i * 269.5 + 183.3) * 43758.5453) % 1;
    const fa = Math.abs(Math.sin(i * 419.2 + 371.9) * 43758.5453) % 1;
    pts.push({ x: fx * w, y: fy * h, a: 0.05 + fa * 0.07 });
  }
  return pts;
}

// Пересоздать мир под реальные размеры (стартовый кадр 1×1 заменён).
function resetGame() {
  game = createGame({ width: cssW, height: cssH, rand: Math.random });
  trail = [];
}

window.addEventListener("resize", () => {
  resize();
  // при первом реальном resize с 1×1 — пересоздать мир корректно
  if (game.width <= 1 && cssW > 1) resetGame();
});
resize();
resetGame();

function onInput(e) {
  if (e.type === "keydown" && e.code !== "Space" && e.code !== "ArrowUp") return;
  e.preventDefault?.();
  tap(game, performance.now());
}

window.addEventListener("pointerdown", onInput);
window.addEventListener("keydown", onInput);

let last = performance.now();

function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05); // кламп спайков (свёрнутая вкладка)
  last = now;

  const events = tick(game, dt, now);
  for (const ev of events) {
    if (ev.type === "scored") pulseStart = now;
    if (ev.type === "died") {
      if (game.score > best) {
        best = game.score;
        saveBest(best);
      }
      trail = [];
    }
  }
  if (game.phase === "playing") {
    trail.push({ x: game.bird.x, y: game.flight.y });
    if (trail.length > TRAIL_MAX) trail.shift();
  }

  const pulse = Math.max(0, 1 - (now - pulseStart) / PULSE_MS);
  draw(ctx, game, { w: cssW, h: cssH, pulse, trail, best, dots });

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);

// Отладка: ?dev — доступ к игре из консоли/скриншотов.
if (new URLSearchParams(location.search).has("dev")) {
  window.__flappy = {
    game: () => game,
    tap: (now) => tap(game, now ?? performance.now()),
    tick: (dt, now) => tick(game, dt, now ?? performance.now()),
  };
}