// Оркестратор рендера: фон → изометрическая сцена (scene.js) → UI (hud.js).
// Только браузерные API; игровой стейт — данные из game.js.
// Палитра: Telegram themeParams или fallback.

import { viewFor } from "./iso.js";
import { drawScene } from "./scene.js";
import { drawHud, drawDraft, drawGameOver, drawPause } from "./hud.js";

const DEFAULT_PALETTE = {
  bg: "#17212b",
  panel: "#232e3c",
  text: "#e9edf0",
  hint: "#8a99a8",
  accent: "#64b5f6",
  glowA: "#4dd7e6",
  glowB: "#e668c7",
  danger: "#ff5252",
  success: "#4caf50",
  gold: "#ffd54f",
};

// Палитра из Telegram themeParams; недостающее — из fallback-палитры.
export function paletteFromThemeParams(tp) {
  const p = tp || {};
  return {
    bg: p.bg_color ?? DEFAULT_PALETTE.bg,
    panel: p.secondary_bg_color ?? DEFAULT_PALETTE.panel,
    text: p.text_color ?? DEFAULT_PALETTE.text,
    hint: p.hint_color ?? DEFAULT_PALETTE.hint,
    accent: p.link_color ?? DEFAULT_PALETTE.accent,
    glowA: p.link_color ?? DEFAULT_PALETTE.glowA,
    glowB: DEFAULT_PALETTE.glowB,
    danger: DEFAULT_PALETTE.danger,
    success: DEFAULT_PALETTE.success,
    gold: DEFAULT_PALETTE.gold,
  };
}

export function createRenderer(canvas, themeParams) {
  const ctx = canvas.getContext("2d");
  const P = paletteFromThemeParams(themeParams);

  // Тряска экрана — вызывается из main на coreHit.
  let shakeT = 0;
  let lastDraw = performance.now();

  function draw(game, layout, fx, ui = {}) {
    const now = performance.now();
    const dt = Math.min((now - lastDraw) / 1000, 0.1);
    lastDraw = now;

    const dpr = window.devicePixelRatio || 1;
    const w = canvas.width / dpr;
    const h = canvas.height / dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Фон.
    ctx.fillStyle = P.bg;
    ctx.fillRect(0, 0, w, h);

    shakeT = Math.max(0, shakeT - dt);

    // Изометрический слой мира.
    const view = viewFor(w, h);
    ctx.save();
    if (shakeT > 0) {
      const power = 6 * (shakeT / 0.3);
      ctx.translate((Math.random() - 0.5) * 2 * power, (Math.random() - 0.5) * 2 * power);
    }
    drawScene(ctx, view, game, fx, now / 1000, P);
    ctx.restore(); // конец тряски

    // UI-слой и оверлеи (зоны — из layout, не меняются).
    drawHud(ctx, view, game, layout, ui, P);
    if (game.phase === "draft") drawDraft(ctx, view, game, layout, P);
    if (game.phase === "over") drawGameOver(ctx, view, game, layout, ui, P);
    if (ui.paused) drawPause(ctx, view, P);
  }

  return {
    draw,
    shake() {
      shakeT = 0.3;
    },
    palette: P,
  };
}