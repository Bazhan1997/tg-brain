// UI-слой: верхняя панель, кнопки статов, пауза/скорость, драфт, game over,
// пауза. Координаты — CSS-пиксели (dpr уже в трансформе оркестратора);
// зоны — из input.js (layout), контракт зон не меняется.
// Рамки панелей — изометрически-согласованные: фаска-тень снизу,
// подсветка сверху, неоновая обводка.

import { THEME } from "./theme.js";
import { statValue, upgradePrice } from "./economy.js";
import { CELLS_MAX } from "./game.js";
import { isBossWave } from "./waves.js";

const EMOJI_FONT = '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';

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

// Панель с фаской: тень-грань снизу (+3px), тело, неоновая обводка,
// тонкая подсветка верхней кромки.
function panel3d(ctx, P, x, y, w, h, r, opts = {}) {
  const { fill, border, borderAlpha = 0.8, alpha = 1 } = opts;
  ctx.globalAlpha = alpha;
  rr(ctx, x, y + 3, w, h, r);
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.fill();
  rr(ctx, x, y, w, h, r);
  ctx.fillStyle = fill ?? P.panel;
  ctx.fill();
  if (border) {
    ctx.strokeStyle = border;
    ctx.globalAlpha = alpha * borderAlpha;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.globalAlpha = alpha;
  }
  ctx.strokeStyle = "rgba(255,255,255,0.10)";
  ctx.beginPath();
  ctx.moveTo(x + r, y + 1);
  ctx.lineTo(x + w - r, y + 1);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

// Текущее значение стата человеческим языком: урон / выстрелы в секунду / радиус.
function statReadout(id, level) {
  const v = statValue(id, level);
  if (id === "focus") return v.toFixed(2).replace(/0$/, "") + "/с";
  if (id === "radius") return v.toFixed(2);
  return String(Math.round(v));
}

// Состояние juice-эффектов HUD (модульное: одна игровая сессия на страницу).
let lastPhase = "";
let draftShownAt = 0;
let prevDopamine = 0;
let goldFlashAt = -10;
const statFlashAt = { clarity: -10, focus: -10, radius: -10 };
let prevStats = null;

export function drawHud(ctx, view, game, layout, ui, P) {
  const t = ui.t ?? 0;
  const w = view.w;
  // Переход фаз: таймер появления драфта.
  if (game.phase !== lastPhase) {
    if (game.phase === "draft") draftShownAt = t;
    lastPhase = game.phase;
  }
  // Верхняя панель: волна, дофамин, полоса клеток — в неоновой рамке.
  panel3d(ctx, P, 6, 6, w - 12, 44, 10, {
    border: P.glowA,
    borderAlpha: 0.25,
    alpha: 0.85,
  });
  ctx.textBaseline = "middle";
  ctx.font = "600 14px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillStyle = P.text;
  ctx.fillText("🌊 Волна " + game.wave, 16, 20);
  // Дофамин — справа, но ЛЕВЕЕ кнопок скорости/паузы; вспышка при приросте.
  if (game.dopamine > prevDopamine + 0.5) goldFlashAt = t;
  prevDopamine = game.dopamine;
  const goldPop = 1 + 0.25 * Math.max(0, 1 - (t - goldFlashAt) / 0.3);
  ctx.textAlign = "right";
  ctx.font = "600 " + Math.round(14 * goldPop) + "px system-ui, sans-serif";
  ctx.fillStyle = P.gold;
  ctx.fillText("⚡ " + Math.floor(game.dopamine), w - 116, 20);
  // Полоса клеток.
  const bw = w - 32;
  const bh = 7;
  const by = 33;
  rr(ctx, 16, by, bw, bh, 4);
  ctx.fillStyle = "rgba(255,255,255,0.12)";
  ctx.fill();
  const frac = Math.max(0, Math.min(1, game.cells / CELLS_MAX));
  if (frac > 0) {
    rr(ctx, 16, by, bw * frac, bh, 4);
    ctx.fillStyle = frac > 0.6 ? P.success : frac > 0.3 ? P.gold : P.danger;
    ctx.fill();
  }
  ctx.textAlign = "center";
  ctx.font = "600 10px system-ui, sans-serif";
  ctx.fillStyle = P.text;
  ctx.fillText(Math.ceil(game.cells) + " / " + CELLS_MAX, w / 2, by + bh / 2 + 0.5);

  // Кнопки статов: имя → пояснение+значение → уровень+цена, в фаске.
  // Вспышка панели при покупке уровня.
  if (!prevStats) prevStats = { ...game.stats };
  for (const s of layout.stats) {
    const meta = THEME.stats[s.id];
    const level = game.stats[s.id];
    if (level > (prevStats[s.id] ?? level)) statFlashAt[s.id] = t;
    prevStats[s.id] = level;
    const price = upgradePrice(s.id, level);
    const affordable = game.dopamine >= price;
    const flash = Math.max(0, 1 - (t - statFlashAt[s.id]) / 0.5);
    panel3d(ctx, P, s.x, s.y, s.w, s.h, 10, {
      border: flash > 0 ? P.gold : affordable ? P.accent : P.hint,
      borderAlpha: flash > 0 ? 0.5 + 0.5 * flash : affordable ? 0.8 : 0.3,
      alpha: affordable ? 1 : 0.75,
    });
    if (flash > 0) {
      rr(ctx, s.x, s.y, s.w, s.h, 10);
      ctx.fillStyle = P.gold;
      ctx.globalAlpha = flash * 0.15;
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.globalAlpha = affordable ? 1 : 0.55;
    ctx.textAlign = "left";
    ctx.font = "600 12px system-ui, sans-serif";
    ctx.fillStyle = P.text;
    ctx.fillText(meta.emoji + " " + meta.name, s.x + 8, s.y + 13);
    ctx.font = "400 9px system-ui, sans-serif";
    ctx.fillStyle = P.hint;
    ctx.fillText(meta.desc, s.x + 8, s.y + 28);
    ctx.textAlign = "right";
    ctx.font = "600 9px system-ui, sans-serif";
    ctx.fillStyle = P.text;
    ctx.fillText(statReadout(s.id, level), s.x + s.w - 8, s.y + 28);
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

  // Кнопки паузы/скорости — поверх HUD.
  drawIconButton(ctx, P, layout.pause, ui.paused ? "▶️" : "⏸");
  panel3d(ctx, P, layout.speed.x, layout.speed.y, layout.speed.w, layout.speed.h, 10, {
    border: P.hint,
    borderAlpha: 0.4,
  });
  ctx.font = "700 13px system-ui, sans-serif";
  ctx.fillStyle = (ui.speed ?? 1) > 1 ? P.gold : P.text;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(
    "×" + (ui.speed ?? 1),
    layout.speed.x + layout.speed.w / 2,
    layout.speed.y + layout.speed.h / 2
  );

  // Баннер волны: появляется на старте волны, затемняет за 1.8 сек.
  // Босс-волна — янтарный текст с предупреждением.
  const age = ui.bannerAge ?? -10;
  if (age >= 0 && age < 1.8) {
    const a = Math.min(age / 0.25, 1) * Math.min(Math.max(1.8 - age, 0) / 0.5, 1);
    const pop = 1 + 0.12 * Math.max(0, 1 - age / 0.25);
    const boss = isBossWave(game.wave);
    ctx.globalAlpha = a;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "700 " + Math.round(26 * pop) + "px system-ui, sans-serif";
    ctx.fillStyle = boss ? P.gold : P.text;
    ctx.shadowColor = boss ? P.gold : P.glowA;
    ctx.shadowBlur = 12;
    ctx.fillText(
      (boss ? "⚠️ Волна " + game.wave + " — БОСС" : "🌊 Волна " + game.wave),
      view.w / 2,
      view.h * 0.3
    );
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
  }
}

function drawIconButton(ctx, P, z, emoji) {
  panel3d(ctx, P, z.x, z.y, z.w, z.h, 10, { border: P.hint, borderAlpha: 0.5 });
  ctx.font = Math.round(z.h * 0.45) + "px " + EMOJI_FONT;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = P.text;
  ctx.fillText(emoji, z.x + z.w / 2, z.y + z.h / 2 + 1);
}

export function drawDraft(ctx, view, game, layout, P, ui = {}) {
  const t = ui.t ?? 0;
  ctx.fillStyle = "rgba(0,0,0,0.6)";
  ctx.fillRect(0, 0, view.w, view.h);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  // Появление: затемнение + карточки всплывают со стаггером.
  const appear = Math.min(1, Math.max(0, (t - draftShownAt) / 0.3));
  ctx.globalAlpha = appear;
  ctx.font = "700 16px system-ui, sans-serif";
  ctx.fillStyle = P.text;
  const titleY = layout.draft[0].y - 32;
  ctx.fillText("⚡ Выбор перка", view.w / 2, titleY);
  ctx.globalAlpha = 1;

  const ease = (i, delay) => {
    const k = Math.min(1, Math.max(0, (t - draftShownAt - delay - i * 0.07) / 0.25));
    return 1 - Math.pow(1 - k, 3);
  };

  if (game.draftOffers.length === 0) {
    // Пул исчерпан: одна кнопка «+50⚡» на месте skip.
    const k = ease(0, 0.15);
    const z = layout.skip;
    ctx.save();
    ctx.globalAlpha = k;
    ctx.translate(0, (1 - k) * 24);
    panel3d(ctx, P, z.x, z.y, z.w, z.h, 10, { border: P.gold, borderAlpha: 0.9 });
    ctx.font = "700 14px system-ui, sans-serif";
    ctx.fillStyle = P.gold;
    ctx.fillText("Пул исчерпан · +50⚡", z.x + z.w / 2, z.y + z.h / 2);
    ctx.restore();
    return;
  }

  for (let i = 0; i < layout.draft.length; i++) {
    const k = ease(i, 0.05);
    if (k <= 0) continue;
    const z = layout.draft[i];
    const perk = THEME.perks[game.draftOffers[i]];
    if (!perk) continue;
    ctx.save();
    ctx.globalAlpha = k;
    ctx.translate(0, (1 - k) * 28);
    panel3d(ctx, P, z.x, z.y, z.w, z.h, 12, { border: P.accent, borderAlpha: 0.7 });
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
    ctx.restore();
  }

  // Кнопка пропуска.
  const ks = ease(0, 0.3);
  if (ks > 0) {
    const z = layout.skip;
    ctx.save();
    ctx.globalAlpha = ks;
    ctx.translate(0, (1 - ks) * 20);
    panel3d(ctx, P, z.x, z.y, z.w, z.h, 10, { border: P.hint, borderAlpha: 0.6 });
    ctx.font = "600 13px system-ui, sans-serif";
    ctx.fillStyle = P.text;
    ctx.fillText("Пропустить · +20⚡", z.x + z.w / 2, z.y + z.h / 2);
    ctx.restore();
  }
}

export function drawGameOver(ctx, view, game, layout, ui, P) {
  ctx.fillStyle = "rgba(0,0,0,0.7)";
  ctx.fillRect(0, 0, view.w, view.h);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const isRecord = ui.recordBeat === true;
  ctx.font = "700 20px system-ui, sans-serif";
  ctx.fillStyle = P.text;
  ctx.fillText("💀 Мозг пал", view.w / 2, layout.restart.y - 90);
  ctx.font = "600 14px system-ui, sans-serif";
  ctx.fillText("Ты продержался(ась) " + game.wave + " волн", view.w / 2, layout.restart.y - 56);
  ctx.font = "400 13px system-ui, sans-serif";
  if (isRecord) {
    ctx.fillStyle = P.gold;
    ctx.shadowColor = P.gold;
    ctx.shadowBlur = 10;
    ctx.fillText("🎉 Новый рекорд: " + game.wave + " волн", view.w / 2, layout.restart.y - 30);
    ctx.shadowBlur = 0;
  } else {
    ctx.fillStyle = P.gold;
    ctx.fillText("🏆 Рекорд: " + (ui.best ?? game.wave) + " волн", view.w / 2, layout.restart.y - 30);
  }

  drawButton(ctx, P, layout.restart, "🔄 Заново", P.accent);
  drawButton(ctx, P, layout.share, "📤 Поделиться", P.hint);
}

function drawButton(ctx, P, z, label, color) {
  panel3d(ctx, P, z.x, z.y, z.w, z.h, 10, { border: color, borderAlpha: 0.9 });
  ctx.font = "700 14px system-ui, sans-serif";
  ctx.fillStyle = P.text;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, z.x + z.w / 2, z.y + z.h / 2);
}

export function drawPause(ctx, view, P) {
  ctx.fillStyle = "rgba(0,0,0,0.5)";
  ctx.fillRect(0, 0, view.w, view.h);
  const w = 260;
  const h = 96;
  const x = view.w / 2 - w / 2;
  const y = view.h / 2 - h / 2;
  panel3d(ctx, P, x, y, w, h, 12, { border: P.glowA, borderAlpha: 0.5 });
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "700 22px system-ui, sans-serif";
  ctx.fillStyle = P.text;
  ctx.fillText("⏸ Пауза", view.w / 2, view.h / 2 - 14);
  ctx.font = "400 13px system-ui, sans-serif";
  ctx.fillStyle = P.hint;
  ctx.fillText("тап — продолжить", view.w / 2, view.h / 2 + 16);
}