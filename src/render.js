// Рендер на canvas: арена, мобы, эффекты, HUD, оверлеи. Только браузерные API,
// игровой стейт — данные из game.js. Палитра: Telegram themeParams или fallback.

import { THEME } from "./theme.js";
import { statValue, upgradePrice } from "./economy.js";
import { CELLS_MAX } from "./game.js";
import { viewFor } from "./iso.js";
import { createFx, applyEvents } from "./fx.js";
import { drawScene } from "./scene.js";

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

function rr(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

const EMOJI_FONT = '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';

function wrapText(ctx, text, maxWidth) {
  const words = String(text).split(" ");
  const lines = [];
  let line = "";
  for (const word of words) {
    const test = line ? line + " " + word : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function createRenderer(canvas, themeParams) {
  const ctx = canvas.getContext("2d");
  const P = paletteFromThemeParams(themeParams);

  // Частицы мира (beam/spark/burst/ring/float) — система из fx.js;
  // события тика маппятся в частицы через applyEvents. Тряска — за оркестратором.
  const fxSys = createFx();
  let shakeT = 0; // остаток времени тряски
  let lastDraw = performance.now();

  // Размер вьюпорта в CSS-пикселях (обновляется в draw; canvas.width — device px).
  let viewW = 0;
  let viewH = 0;

  function draw(game, layout, events = [], ui = {}) {
    const now = performance.now();
    const dt = Math.min((now - lastDraw) / 1000, 0.1);
    lastDraw = now;

    const dpr = window.devicePixelRatio || 1;
    const w = canvas.width / dpr;
    const h = canvas.height / dpr;
    viewW = w;
    viewH = h;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Фон.
    ctx.fillStyle = P.bg;
    ctx.fillRect(0, 0, w, h);

    // События тика → частицы; тряска — на прорыв к ядру.
    for (const ev of events) {
      if (ev.type === "coreHit") shakeT = 0.3;
    }
    applyEvents(fxSys, events, game);
    fxSys.update(dt);
    shakeT = Math.max(0, shakeT - dt);

    // Изометрический слой мира.
    const view = viewFor(w, h);
    ctx.save();
    if (shakeT > 0) {
      const power = 6 * (shakeT / 0.3);
      ctx.translate((Math.random() - 0.5) * 2 * power, (Math.random() - 0.5) * 2 * power);
    }
    drawScene(ctx, view, game, fxSys, now / 1000, P);
    ctx.restore(); // конец тряски

    drawTopHud(game, w);
    drawStatButtons(game, layout);
    drawControlButtons(layout, !!ui.paused, ui.speed ?? 1);
    if (game.phase === "draft") drawDraftOverlay(game, layout);
    if (game.phase === "over") drawGameOverOverlay(game, layout, ui);
    if (ui.paused) drawPauseOverlay(w, h);
  }

  function drawTopHud(game, w) {
    ctx.textBaseline = "middle";
    ctx.font = "600 14px system-ui, sans-serif";
    // Волна — слева, дофамин — справа, но ЛЕВЕЕ кнопок скорости/паузы.
    ctx.textAlign = "left";
    ctx.fillStyle = P.text;
    ctx.fillText("🌊 Волна " + game.wave, 10, 20);
    ctx.textAlign = "right";
    ctx.fillStyle = P.gold;
    ctx.fillText("⚡ " + Math.floor(game.dopamine), w - 116, 20);
    // Полоса клеток.
    const bw = w - 20;
    const bh = 8;
    const by = 34;
    rr(ctx, 10, by, bw, bh, 4);
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    ctx.fill();
    const frac = Math.max(0, Math.min(1, game.cells / CELLS_MAX));
    if (frac > 0) {
      rr(ctx, 10, by, bw * frac, bh, 4);
      ctx.fillStyle = frac > 0.6 ? P.success : frac > 0.3 ? P.gold : P.danger;
      ctx.fill();
    }
    ctx.textAlign = "center";
    ctx.font = "600 10px system-ui, sans-serif";
    ctx.fillStyle = P.text;
    ctx.fillText(Math.ceil(game.cells) + " / " + CELLS_MAX, w / 2, by + bh / 2 + 0.5);
  }

  function drawStatButtons(game, layout) {
    ctx.textBaseline = "middle";
    for (const s of layout.stats) {
      const meta = THEME.stats[s.id];
      const level = game.stats[s.id];
      const price = upgradePrice(s.id, level);
      const affordable = game.dopamine >= price;
      rr(ctx, s.x, s.y, s.w, s.h, 10);
      ctx.fillStyle = P.panel;
      ctx.globalAlpha = affordable ? 1 : 0.55;
      ctx.fill();
      ctx.strokeStyle = affordable ? P.accent : P.hint;
      ctx.globalAlpha = affordable ? 0.8 : 0.3;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.globalAlpha = affordable ? 1 : 0.5;
      // Строка 1: эмодзи + имя.
      ctx.textAlign = "left";
      ctx.font = "600 12px system-ui, sans-serif";
      ctx.fillStyle = P.text;
      ctx.fillText(meta.emoji + " " + meta.name, s.x + 8, s.y + 13);
      // Строка 2: пояснение слева, текущее значение справа.
      ctx.font = "400 9px system-ui, sans-serif";
      ctx.fillStyle = P.hint;
      ctx.fillText(meta.desc, s.x + 8, s.y + 28);
      ctx.textAlign = "right";
      ctx.font = "600 9px system-ui, sans-serif";
      ctx.fillStyle = P.text;
      ctx.fillText(statReadout(s.id, level), s.x + s.w - 8, s.y + 28);
      // Строка 3: уровень слева, цена справа.
      ctx.textAlign = "left";
      ctx.font = "600 10px system-ui, sans-serif";
      ctx.fillStyle = P.hint;
      ctx.fillText("ур. " + level, s.x + 8, s.y + 44);
      ctx.textAlign = "right";
      ctx.font = "600 11px system-ui, sans-serif";
      ctx.fillStyle = affordable ? P.gold : P.danger;
      ctx.fillText("⚡" + price, s.x + s.w - 8, s.y + 44);
      ctx.globalAlpha = 1;
    }
  }

  // Текущее значение стата человеческим языком: урон / выстрелы в секунду / радиус.
  function statReadout(id, level) {
    const v = statValue(id, level);
    if (id === "focus") return v.toFixed(2).replace(/0$/, "") + "/с";
    if (id === "radius") return v.toFixed(2);
    return String(Math.round(v));
  }

  function drawDraftOverlay(game, layout) {
    ctx.fillStyle = "rgba(0,0,0,0.6)";
    ctx.fillRect(0, 0, viewW, viewH);
    const w = viewW;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "700 16px system-ui, sans-serif";
    ctx.fillStyle = P.text;
    const titleY = layout.draft[0].y - 32;
    ctx.fillText("⚡ Выбор перка", w / 2, titleY);

    if (game.draftOffers.length === 0) {
      // Пул исчерпан: одна кнопка «+50⚡» на месте skip.
      const z = layout.skip;
      rr(ctx, z.x, z.y, z.w, z.h, 10);
      ctx.fillStyle = P.panel;
      ctx.fill();
      ctx.strokeStyle = P.gold;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.font = "700 14px system-ui, sans-serif";
      ctx.fillStyle = P.gold;
      ctx.fillText("Пул исчерпан · +50⚡", z.x + z.w / 2, z.y + z.h / 2);
      return;
    }

    for (let i = 0; i < layout.draft.length; i++) {
      const z = layout.draft[i];
      const perk = THEME.perks[game.draftOffers[i]];
      if (!perk) continue;
      rr(ctx, z.x, z.y, z.w, z.h, 12);
      ctx.fillStyle = P.panel;
      ctx.fill();
      ctx.strokeStyle = P.accent;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.font = Math.round(Math.min(36, z.w * 0.12)) + "px " + EMOJI_FONT;
      ctx.fillStyle = P.text;
      ctx.fillText(perk.emoji, z.x + z.w / 2, z.y + 26);
      ctx.font = "700 12px system-ui, sans-serif";
      const nameLines = wrapText(ctx, perk.name, z.w - 12);
      nameLines.slice(0, 2).forEach((line, li) => {
        ctx.fillText(line, z.x + z.w / 2, z.y + 58 + li * 14);
      });
      ctx.font = "400 10px system-ui, sans-serif";
      ctx.fillStyle = P.hint;
      const descLines = wrapText(ctx, perk.desc, z.w - 12);
      descLines.slice(0, 3).forEach((line, li) => {
        ctx.fillText(line, z.x + z.w / 2, z.y + 86 + li * 12);
      });
    }

    // Кнопка пропуска.
    const z = layout.skip;
    rr(ctx, z.x, z.y, z.w, z.h, 10);
    ctx.fillStyle = P.panel;
    ctx.fill();
    ctx.strokeStyle = P.hint;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.font = "600 13px system-ui, sans-serif";
    ctx.fillStyle = P.text;
    ctx.fillText("Пропустить · +20⚡", z.x + z.w / 2, z.y + z.h / 2);
  }

  function drawGameOverOverlay(game, layout, ui) {
    ctx.fillStyle = "rgba(0,0,0,0.7)";
    ctx.fillRect(0, 0, viewW, viewH);
    const w = viewW;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "700 20px system-ui, sans-serif";
    ctx.fillStyle = P.text;
    ctx.fillText("💀 Мозг пал", w / 2, layout.restart.y - 90);
    ctx.font = "600 14px system-ui, sans-serif";
    ctx.fillText("Ты продержался(ась) " + game.wave + " волн", w / 2, layout.restart.y - 56);
    ctx.font = "400 13px system-ui, sans-serif";
    ctx.fillStyle = P.gold;
    ctx.fillText("🏆 Рекорд: " + (ui.best ?? game.wave) + " волн", w / 2, layout.restart.y - 30);

    drawButton(layout.restart, "🔄 Заново", P.accent);
    drawButton(layout.share, "📤 Поделиться", P.hint);
  }

  function drawButton(z, label, color) {
    rr(ctx, z.x, z.y, z.w, z.h, 10);
    ctx.fillStyle = P.panel;
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.font = "700 14px system-ui, sans-serif";
    ctx.fillStyle = P.text;
    ctx.textAlign = "center";
    ctx.fillText(label, z.x + z.w / 2, z.y + z.h / 2);
  }

  function drawPauseOverlay(w, h) {
    ctx.fillStyle = "rgba(0,0,0,0.5)";
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "700 22px system-ui, sans-serif";
    ctx.fillStyle = P.text;
    ctx.fillText("⏸ Пауза", w / 2, h / 2 - 14);
    ctx.font = "400 13px system-ui, sans-serif";
    ctx.fillStyle = P.hint;
    ctx.fillText("тап — продолжить", w / 2, h / 2 + 16);
  }

  // Кнопки паузы/скорости — поверх HUD.
  function drawControlButtons(layout, paused, speed) {
    drawIconButton(layout.pause, paused ? "▶️" : "⏸");
    ctx.font = "700 13px system-ui, sans-serif";
    ctx.fillStyle = speed > 1 ? P.gold : P.text;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("×" + speed, layout.speed.x + layout.speed.w / 2, layout.speed.y + layout.speed.h / 2);
  }

  function drawIconButton(z, emoji) {
    rr(ctx, z.x, z.y, z.w, z.h, 10);
    ctx.fillStyle = P.panel;
    ctx.fill();
    ctx.strokeStyle = P.hint;
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.font = Math.round(z.h * 0.45) + "px " + EMOJI_FONT;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = P.text;
    ctx.fillText(emoji, z.x + z.w / 2, z.y + z.h / 2 + 1);
  }

  return {
    draw,
    drawControlButtons,
    palette: P,
  };
}