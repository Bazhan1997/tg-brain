// Обвязка браузера: Telegram WebApp, canvas, rAF-цикл, ввод, сейв, шеринг.
// Игровая логика — в game.js/combat.js/...; здесь только браузерные API.

import { THEME } from "./theme.js";
import { createRenderer } from "./render.js";
import { createFx, applyEvents } from "./fx.js";
import { layoutFor, hitZone } from "./input.js";
import { createGame, tick, buyStat, chooseDraft, snapshot } from "./game.js";
import { SAVE_KEY, BEST_KEY, encodeSave, decodeSave, encodeBest, decodeBest } from "./save.js";

const tg = window.Telegram?.WebApp;
tg?.ready();
tg?.expand();

const canvas = document.getElementById("game");
const renderer = createRenderer(canvas, tg?.themeParams);

// --- Хэптик-гарды: HapticFeedback может отсутствовать. ---
function hapticImpact(style) {
  try {
    tg?.HapticFeedback?.impactOccurred(style);
  } catch {}
}
function hapticNotify(type) {
  try {
    tg?.HapticFeedback?.notificationOccurred(type);
  } catch {}
}

// --- Состояние. ---
let game = null;
let best = 0;
let recordBeat = false; // «новый рекорд» для оверлея game over
try {
  best = decodeBest(localStorage.getItem(BEST_KEY)) ?? 0;
  const saved = decodeSave(localStorage.getItem(SAVE_KEY));
  if (saved) game = createGame({ save: saved });
} catch {}
if (!game) game = createGame({});

let paused = false;
let speed = 1;
let layout = null;
const fx = createFx();
let seenMobIds = new Set(); // diff ids для порталов спавна

function resize() {
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth || window.innerWidth;
  const h = canvas.clientHeight || window.innerHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  layout = layoutFor(w, h);
}
window.addEventListener("resize", resize);
resize();

// --- Сейв и рекорд. ---
function saveGame() {
  try {
    localStorage.setItem(SAVE_KEY, encodeSave(snapshot(game)));
  } catch {}
}
function finishRun() {
  // Флаг «новый рекорд» для оверлея: волна beaten сохранённый рекорд.
  const prevBest = Math.max(best, decodeBest(localStorage.getItem(BEST_KEY)) ?? 0);
  recordBeat = game.wave > prevBest && game.wave > 1;
  try {
    best = Math.max(best, decodeBest(localStorage.getItem(BEST_KEY)) ?? 0, game.wave);
    localStorage.setItem(BEST_KEY, encodeBest(best));
    localStorage.removeItem(SAVE_KEY);
  } catch {}
  hapticNotify("error");
}

// --- События тика → хаптика. ---
function handleEvents(events) {
  for (const ev of events) {
    if (ev.type === "coreHit") hapticImpact("heavy");
    else if (ev.type === "bossKill") hapticNotify("success");
    else if (ev.type === "gameOver") finishRun();
  }
}

// --- rAF-цикл. ---
let last = performance.now();
let lastWave = game.wave;
let bannerAge = -10; // возраст баннера «Волна N», сек
let lastPhaseMain = game.phase;
// Хит-стоп (джус): момент окончания заморозки тика, мс performance.now().
// Рендер продолжается, rng не потребляется (tick не вызывается).
let hitstopUntil = 0;
function frame(now) {
  const rawDt = Math.min((now - last) / 1000, 0.1);
  last = now;
  // Переход в драфт: белая вспышка «волна очищена».
  if (game.phase !== lastPhaseMain) {
    if (game.phase === "draft") renderer.flash();
    lastPhaseMain = game.phase;
  }
  if (!paused && game.phase === "wave") {
    if (game.wave !== lastWave) {
      lastWave = game.wave;
      bannerAge = 0;
    }
    bannerAge += rawDt;
    const frozen = now < hitstopUntil; // хит-стоп: тик заморожен, рендер жив
    const events = frozen ? [] : tick(game, rawDt * speed);
    handleEvents(events);
    for (const ev of events) {
      if (ev.type === "coreHit") renderer.shake();
      if (ev.type === "bossKill") renderer.flash("gold");
      if (ev.type === "hit") {
        // Хит-стоп градуированный: 35мс моб / 60мс босс. В событии нет типа
        // (контракт не расширяем) — ближайший моб находится по координатам.
        let nearest = null;
        let bestD = 0.0225; // 0.15²
        for (const m of game.mobs) {
          const dx = m.x - ev.x;
          const dy = m.y - ev.y;
          const d = dx * dx + dy * dy;
          if (d <= bestD) {
            bestD = d;
            nearest = m;
          }
        }
        hitstopUntil = Math.max(
          hitstopUntil,
          now + (nearest && nearest.type === "boss" ? 60 : 35)
        );
      }
    }
    applyEvents(fx, events, game);
    // Порталы спавна: каждый новый id моба — кольцо-портал на обоге;
    // босс входит с золотым кольцом и вспышкой.
    const seen = new Set();
    for (const m of game.mobs) {
      if (!seenMobIds.has(m.id)) {
        if (m.type === "boss") {
          fx.emit("ring", m.x, m.y, { hue: "gold", grow: 0.35, r: 0.04 });
          for (let i = 0; i < 6; i++) fx.emit("burst", m.x, m.y);
        } else {
          fx.emit("ring", m.x, m.y, { hue: "accent", grow: 0.2, r: 0.03 });
          for (let i = 0; i < 3; i++) fx.emit("spark", m.x, m.y);
        }
      }
      seen.add(m.id);
    }
    seenMobIds = seen;
  }
  fx.update(rawDt);
  renderer.draw(game, layout, fx, { paused, speed, best, bannerAge, recordBeat, t: now / 1000 });
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// --- Автопауза при потере фокуса (плюс сейв). ---
function autoPause() {
  if (!paused && game.phase === "wave") {
    paused = true;
    saveGame();
  }
}
window.addEventListener("blur", autoPause);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) autoPause();
});

// --- Шеринг. ---
function share() {
  const url =
    "https://t.me/share/url?url=" +
    encodeURIComponent(location.href) +
    "&text=" +
    encodeURIComponent(THEME.shareText(game.wave));
  if (tg?.openTelegramLink) {
    try {
      tg.openTelegramLink(url);
      return;
    } catch {}
  }
  location.href = url;
}

// --- Ввод: тап/клик → зона → действие. ---
function handleZone(zone) {
  if (zone === null) {
    if (paused) paused = false;
    return;
  }
  if (zone === "pause") {
    // Пауза осмысленна только в бою: в драфте время и так не течёт.
    if (game.phase !== "wave") return;
    if (paused) {
      paused = false;
    } else {
      paused = true;
      saveGame();
    }
    return;
  }
  if (zone === "speed") {
    speed = speed === 1 ? 2 : 1;
    return;
  }
  if (zone.startsWith("stat:")) {
    if (buyStat(game, zone.slice(5))) hapticImpact("light");
    return;
  }
  if (game.phase === "draft") {
    if (zone.startsWith("draft:")) {
      const offer = game.draftOffers[Number(zone.slice(6))];
      if (offer && chooseDraft(game, offer)) {
        saveGame();
        hapticImpact("light");
      }
    } else if (zone === "skip") {
      // Пустой пул перков — кнопка становится «+50⚡».
      const choice = game.draftOffers.length > 0 ? "skip" : "gold";
      if (chooseDraft(game, choice)) {
        saveGame();
        hapticImpact("light");
      }
    }
    return;
  }
  if (game.phase === "over") {
    if (zone === "restart") {
      game = createGame({});
      fx.clear();
      seenMobIds = new Set();
      lastWave = game.wave;
      bannerAge = 0; // баннер «Волна 1» сразу на рестарте
      recordBeat = false;
      paused = false;
      hitstopUntil = 0;
    } else if (zone === "share") {
      share();
    }
  }
}

canvas.addEventListener("pointerdown", (e) => {
  const rect = canvas.getBoundingClientRect();
  const zone = hitZone(layout, e.clientX - rect.left, e.clientY - rect.top);
  handleZone(zone);
});

// Дев-хук живой приёмки (драфт-скриншоты, game over): только при ?dev в URL.
if (new URLSearchParams(location.search).has("dev")) {
  window.__brain = {
    get game() {
      return game;
    },
  };
}