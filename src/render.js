// Оркестратор рендера: offscreen-слои (фон-параллакс + чаша) → изометрическая
// сцена (scene.js) → UI (hud.js). Только браузерные API; игровой стейт — данные
// из game.js. Палитра: paletteFor из theme.js (themeParams + fallback).

import { viewFor, project } from "./iso.js";
import { paletteFor } from "./theme.js";
import { createGate, perfStep } from "./perf.js";
import { CELLS_MAX } from "./game.js";
import { drawScene, drawDish } from "./scene.js";
import { drawHud, drawDraft, drawGameOver, drawPause } from "./hud.js";
import { BIOMES, biomeIndexFor, resolveBiome, blendBiomes } from "./biomes.js";

// #rrggbb → rgba с альфой; не-hex — безопасный белый.
function hexA(hex, a) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return "rgba(255,255,255," + a + ")";
  const n = parseInt(m[1], 16);
  return "rgba(" + ((n >> 16) & 255) + "," + ((n >> 8) & 255) + "," + (n & 255) + "," + a + ")";
}

// Детерминированный rng: дендриты одинаковы при любом resize.
function mulberry(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Статичный фон: база + глубинное свечение + дендриты + нейрон-точки + виньетка.
// Рисуется один раз на resize в offscreen-канвас с отступом pad на дрейф.
function paintBackground(x, W, H, P) {
  x.fillStyle = P.bg;
  x.fillRect(0, 0, W, H);
  const g = x.createRadialGradient(W / 2, H * 0.62, 0, W / 2, H * 0.62, Math.max(W, H) * 0.7);
  g.addColorStop(0, hexA(P.glowA, 0.06));
  g.addColorStop(1, "rgba(0,0,0,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
  // Туманности: мягкие цветные пятна глубины (неон-биосинапс).
  const rnd0 = mulberry(7);
  for (const [hue, ax] of [[P.glowA, 0.05], [P.glowB, 0.04]]) {
    for (let i = 0; i < 3; i++) {
      const nx = rnd0() * W;
      const ny = rnd0() * H;
      const nr = Math.min(W, H) * (0.18 + rnd0() * 0.22);
      const ng = x.createRadialGradient(nx, ny, 0, nx, ny, nr);
      ng.addColorStop(0, hexA(hue, ax));
      ng.addColorStop(1, "rgba(0,0,0,0)");
      x.fillStyle = ng;
      x.fillRect(nx - nr, ny - nr, nr * 2, nr * 2);
    }
  }
  // Дендриты: ветвящиеся кривые от краёв к центру.
  const rnd = mulberry(42);
  x.lineWidth = 1;
  for (let i = 0; i < 14; i++) {
    const side = rnd();
    let px = side < 0.25 ? 0 : side < 0.5 ? W : rnd() * W;
    let py = side < 0.25 ? rnd() * H : side < 0.5 ? rnd() * H : side < 0.75 ? 0 : H;
    x.strokeStyle = hexA(P.glowA, 0.04 + rnd() * 0.05);
    x.beginPath();
    x.moveTo(px, py);
    let ang = Math.atan2(H / 2 - py, W / 2 - px) + (rnd() - 0.5);
    for (let s = 0; s < 5; s++) {
      const len = 40 + rnd() * 90;
      const nx = px + Math.cos(ang) * len;
      const ny = py + Math.sin(ang) * len;
      const mx = (px + nx) / 2 + (rnd() - 0.5) * 60;
      const my = (py + ny) / 2 + (rnd() - 0.5) * 60;
      x.quadraticCurveTo(mx, my, nx, ny);
      px = nx;
      py = ny;
      ang += (rnd() - 0.5) * 1.2;
      // Боковая ветка.
      if (rnd() < 0.45) {
        const bl = 20 + rnd() * 50;
        const ba = ang + (rnd() < 0.5 ? 1 : -1) * (0.6 + rnd() * 0.8);
        x.moveTo(px, py);
        x.lineTo(px + Math.cos(ba) * bl, py + Math.sin(ba) * bl);
        x.moveTo(px, py);
      }
    }
    x.stroke();
  }
  // Нейрон-точки.
  for (let i = 0; i < 46; i++) {
    x.fillStyle = hexA(rnd() < 0.7 ? P.glowA : P.glowB, 0.04 + rnd() * 0.06);
    x.beginPath();
    x.arc(rnd() * W, rnd() * H, 0.8 + rnd() * 1.6, 0, Math.PI * 2);
    x.fill();
  }
  // Виньетка.
  const v = x.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
  v.addColorStop(0, "rgba(0,0,0,0)");
  v.addColorStop(1, "rgba(0,0,0,0.4)");
  x.fillStyle = v;
  x.fillRect(0, 0, W, H);
}

export function createRenderer(canvas, themeParams) {
  const ctx = canvas.getContext("2d");
  const P = paletteFor(themeParams);

  // Уважение к prefers-reduced-motion: без дрейфа, тряски и интро-полёта.
  const reducedMotion =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Фоновые искры: детерминированные зерна, медленно всплывающие вверх.
  const sparkRnd = mulberry(99);
  const sparks = [];
  for (let i = 0; i < 14; i++) {
    sparks.push({
      x0: sparkRnd(),
      y0: sparkRnd(),
      speed: 0.008 + sparkRnd() * 0.02,
      size: 1 + sparkRnd() * 1.6,
      tw: 0.5 + sparkRnd() * 1.5,
      hue: sparkRnd() < 0.7 ? 0 : 1,
    });
  }

  // Тряска экрана — вызывается из main на coreHit.
  let shakeT = 0;
  let flashT = 0; // белая вспышка очистки волны
  let flashColor = "white"; // "white" | "gold" (смерть босса)
  let lastDraw = performance.now();
  const startAt = performance.now(); // интро-полёт арены при загрузке

  // Перф-гейт качества (perf.js): тир 2 = спрайты+bloom, 1 = спрайты, 0 = нет.
  const gate = createGate();
  // Аддитивные спрайты свечения: кэш по цвету (радиальный градиент 48px).
  const spriteCache = new Map();
  function spriteFor(color) {
    let c = spriteCache.get(color);
    if (!c) {
      c = document.createElement("canvas");
      c.width = 48;
      c.height = 48;
      const sx = c.getContext("2d");
      const g = sx.createRadialGradient(24, 24, 0, 24, 24, 24);
      g.addColorStop(0, hexA(color, 0.55));
      g.addColorStop(0.4, hexA(color, 0.18));
      g.addColorStop(1, "rgba(0,0,0,0)");
      sx.fillStyle = g;
      sx.fillRect(0, 0, 48, 48);
      spriteCache.set(color, c);
    }
    return c;
  }
  // Даунсэмпл-bloom: канвас 1/4 разрешения, аддитивный апскейл = дешёвый блюр.
  let bloomCanvas = null;
  let bloomKey = "";

  // Статичные слои: фон — только на resize; чаша — на resize И смену биома
  // (кроссфейд квантуется в 20 шагов, после фейда слой снова «замораживается»).
  let bgLayer = null;
  let bgKey = "";
  let dishCanvas = null;
  let dishCtx = null;
  let dishSizeKey = "";
  let dishBiomeKey = "";
  // Кроссфейд биомов: волна сменилась → 2 секунды смешивания тона.
  let lastWaveSeen = -1;
  let prevIdx = 0;
  let fadeStart = -10;

  function rebuildBg(w, h, dpr) {
    const pad = 16;
    bgLayer = document.createElement("canvas");
    bgLayer.width = Math.max(1, Math.round((w + pad * 2) * dpr));
    bgLayer.height = Math.max(1, Math.round((h + pad * 2) * dpr));
    const bx = bgLayer.getContext("2d");
    bx.setTransform(dpr, 0, 0, dpr, 0, 0);
    paintBackground(bx, w + pad * 2, h + pad * 2, P);
  }

  function paintDish(w, h, dpr, colors) {
    const sizeKey = w + "x" + h + "x" + dpr;
    if (!dishCanvas || dishSizeKey !== sizeKey) {
      dishCanvas = document.createElement("canvas");
      dishCanvas.width = Math.max(1, Math.round(w * dpr));
      dishCanvas.height = Math.max(1, Math.round(h * dpr));
      dishCtx = dishCanvas.getContext("2d");
      dishSizeKey = sizeKey;
    }
    dishCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    dishCtx.clearRect(0, 0, w, h);
    drawDish(dishCtx, viewFor(w, h), P, colors);
  }

  function draw(game, layout, fx, ui = {}) {
    const now = performance.now();
    const dt = Math.min((now - lastDraw) / 1000, 0.1);
    lastDraw = now;

    const dpr = window.devicePixelRatio || 1;
    const w = canvas.width / dpr;
    const h = canvas.height / dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const t = now / 1000;

    const key = w + "x" + h + "x" + dpr;
    if (key !== bgKey) {
      bgKey = key;
      rebuildBg(w, h, dpr);
    }

    // Биомы: цикл каждые 5 волн; смена волны запускает 2-секундный кроссфейд.
    const idx = biomeIndexFor(game.wave);
    if (game.wave !== lastWaveSeen) {
      if (lastWaveSeen >= 0) {
        prevIdx = biomeIndexFor(lastWaveSeen);
        fadeStart = t;
      }
      lastWaveSeen = game.wave;
    }
    const fadeK = Math.min(1, (t - fadeStart) / 2);
    const cur = resolveBiome(BIOMES[idx], P);
    const colors =
      fadeK >= 1 ? cur : blendBiomes(resolveBiome(BIOMES[prevIdx], P), cur, fadeK);
    const biomeKey = idx + ":" + (fadeK >= 1 ? "done" : Math.round(fadeK * 20));
    if (!dishCanvas || dishSizeKey !== key || biomeKey !== dishBiomeKey) {
      dishBiomeKey = biomeKey;
      paintDish(w, h, dpr, colors);
    }

    // Фон с медленным дрейфом (параллакс-иллюзия).
    const dx = reducedMotion ? 0 : Math.sin(t * 0.05) * 8;
    const dy = reducedMotion ? 0 : Math.cos(t * 0.037) * 6;
    ctx.drawImage(bgLayer, -16 + dx, -16 + dy, w + 32, h + 32);

    // Живые искры-синапсы: всплывают и мерцают (без аллокаций в кадре).
    for (let i = 0; i < sparks.length; i++) {
      const s = sparks[i];
      const yy = (((s.y0 - t * s.speed) % 1) + 1) % 1;
      const px = s.x0 * w + Math.sin(t * 0.3 + i) * 6;
      ctx.beginPath();
      ctx.arc(px, yy * h, s.size, 0, Math.PI * 2);
      ctx.fillStyle = s.hue === 0 ? P.glowA : P.glowB;
      ctx.globalAlpha = 0.05 + 0.07 * (0.5 + 0.5 * Math.sin(t * s.tw + i));
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    shakeT = Math.max(0, shakeT - dt);

    // Изометрический слой мира: чаша из слоя + динамика из scene.
    const view = viewFor(w, h);
    ctx.save();
    if (shakeT > 0 && !reducedMotion) {
      const power = 6 * (shakeT / 0.3);
      ctx.translate((Math.random() - 0.5) * 2 * power, (Math.random() - 0.5) * 2 * power);
    }
    // Интро: арена «взлетает» — масштаб и проявление за 0.7с.
    const introK = reducedMotion ? 1 : Math.min(1, (now - startAt) / 700);
    if (introK < 1) {
      const ease = 1 - Math.pow(1 - introK, 3);
      const s = 0.88 + 0.12 * ease;
      ctx.translate(view.cx, view.cy);
      ctx.scale(s, s);
      ctx.translate(-view.cx, -view.cy);
      ctx.globalAlpha = ease;
    }
    // Перф-гейт считается раз в кадр (perf.js): тир нужен и внутри трансформа.
    const tier = perfStep(gate, dt > 0 ? 1 / dt : 60, dt);

    ctx.drawImage(dishCanvas, 0, 0, w, h);
    drawScene(ctx, view, game, fx, t, P, colors);
    // Джус-тир: аддитивные спрайты на концах лучей (тир>=1) — ВНУТРИ трансформа
    // сцены, чтобы совмещаться с лучами при тряске и интро-масштабе.
    if (tier >= 1) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (const p of fx.particles) {
        if (p.kind !== "beam") continue;
        const s = project(view, p.x2, p.y2, 0);
        const k = p.life / p.max;
        const sz = view.scale * 0.22 * (0.6 + 0.4 * k);
        ctx.globalAlpha = 0.5 * k;
        ctx.drawImage(
          spriteFor(P[p.hue] ?? P.glowA),
          s.sx - sz / 2,
          s.sy - sz / 2,
          sz,
          sz
        );
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    ctx.restore(); // конец тряски

    // Даунсэмпл-bloom всей сцены (тир 2): после restore, до UI — чтобы текст
    // не светился.
    if (tier >= 2) {
      const bw = Math.max(1, Math.round(canvas.width / 4));
      const bh = Math.max(1, Math.round(canvas.height / 4));
      const bkey = bw + "x" + bh;
      if (!bloomCanvas || bloomKey !== bkey) {
        bloomCanvas = document.createElement("canvas");
        bloomCanvas.width = bw;
        bloomCanvas.height = bh;
        bloomKey = bkey;
      }
      bloomCanvas.getContext("2d").drawImage(
        canvas,
        0,
        0,
        canvas.width,
        canvas.height,
        0,
        0,
        bw,
        bh
      );
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.3;
      ctx.drawImage(bloomCanvas, 0, 0, w, h);
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    // Пульс красной кромки на прорыве к ядру (в экранных координатах).
    if (shakeT > 0) {
      const a = (shakeT / 0.3) * 0.22;
      const g = ctx.createRadialGradient(
        w / 2, h / 2, Math.min(w, h) * 0.3,
        w / 2, h / 2, Math.max(w, h) * 0.72
      );
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(1, "rgba(255,60,80," + a.toFixed(3) + ")");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
    // Постоянная тревожная виньетка, пока клетки на исходе.
    const cellFrac = game.cells / CELLS_MAX;
    if (cellFrac < 0.3 && game.phase === "wave") {
      const escalate = 0.3 + 0.7 * (1 - cellFrac / 0.3);
      const a = (0.08 + 0.06 * Math.sin(t * 5)) * escalate;
      const g = ctx.createRadialGradient(
        w / 2, h / 2, Math.min(w, h) * 0.35,
        w / 2, h / 2, Math.max(w, h) * 0.75
      );
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(1, "rgba(255,60,80," + a.toFixed(3) + ")");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }

    // UI-слой и оверлеи (зоны — из layout, не меняются).
    drawHud(ctx, view, game, layout, ui, P);
    if (game.phase === "draft") drawDraft(ctx, view, game, layout, P, ui);
    if (game.phase === "over") drawGameOver(ctx, view, game, layout, ui, P);
    if (ui.paused) drawPause(ctx, view, P);

    // Белая вспышка очищения волны / золотая на смерти босса.
    flashT = Math.max(0, flashT - dt);
    if (flashT > 0) {
      const k = flashT / 0.3;
      ctx.fillStyle =
        flashColor === "gold"
          ? "rgba(255,209,102," + (k * 0.18).toFixed(3) + ")"
          : "rgba(255,255,255," + (k * 0.14).toFixed(3) + ")";
      ctx.fillRect(0, 0, w, h);
    }
  }

  return {
    draw,
    shake() {
      shakeT = 0.3;
    },
    flash(color = "white") {
      flashT = 0.3;
      flashColor = color;
    },
    palette: P,
  };
}