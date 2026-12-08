// Рендер «Импульс 2»: неон вселенной мозга + визуальный сок (параллакс,
// частицы, тряска, комбо-свечение). Браузерный модуль (DOM/canvas API).
// ВАЖНО: палитра фиксированная тёмная — тему Telegram (themeParams) НЕ
// читаем (баг 2026-12-08: светлая тема красила игру в белый).
// Арт-данные мозга — из ../../src/shapes.js (общие с «Обороной мозга»).

import { BRAIN_OUTLINE, BRAIN_FOLDS, withAlpha } from "../../src/shapes.js?v=3";
import { WORLD, PICKUP_R } from "./world.js?v=3";
import { POWERUPS } from "./powerups.js?v=3";

const DARK = "#10152a";
const DEFAULT_SKIN = { main: "#f472b6", glow: "#ec4899", fold: "#a855f7" };

// Цвета по kind колонны и по типу усиления (пикапы + HUD-индикаторы).
const KIND_COLOR = { static: "#22d3ee", osc: "#a78bfa", narrow: "#fbbf24" };
const POWER_COLOR = {
  shield: "#38bdf8",
  magnet: "#f472b6",
  slowmo: "#a78bfa",
  double: "#fbbf24",
  phase: "#34d399",
};
const POWER_GLYPH = { shield: "◆", magnet: "⊃", slowmo: "◐", double: "×2", phase: "○" };

// Зона клика кнопки mute (48×48 вокруг центра) — используется main.js.
export function muteHitZone(w, x, y) {
  return Math.hypot(x - (w - 34), y - 74) <= 24;
}

// Зоны кнопок ready-экрана: { skin: {x,y,w,h}, daily: {x,y,w,h} }.
// Едина для рендера и hit-теста в main.js. Две кнопки по центру,
// под заголовком; на узких экранах сжимаются, не выезжая за края.
export function readyButtons(w, h) {
  const bw = Math.min(170, (w - 48) / 2);
  const gap = 16;
  const bx = (w - (2 * bw + gap)) / 2;
  const by = h * 0.62;
  return {
    skin: { x: bx, y: by, w: bw, h: 48 },
    daily: { x: bx + bw + gap, y: by, w: bw, h: 48 },
  };
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.arcTo(x + w, y, x + w, y + rr, rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
  ctx.lineTo(x + rr, y + h);
  ctx.arcTo(x, y + h, x, y + h - rr, rr);
  ctx.lineTo(x, y + rr);
  ctx.arcTo(x, y, x + rr, y, rr);
  ctx.closePath();
}

// Фон: фиксированный тёмный градиент + два параллакс-слоя нейронов.
function drawBackground(ctx, w, h, scrollX) {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, "#0a0e1c");
  grad.addColorStop(1, "#141b30");
  ctx.fillStyle = grad;
  ctx.fillRect(-24, -24, w + 48, h + 48); // с запасом: тряска не даёт щелей
  const layers = [
    { speed: 0.25, alpha: 0.1, radius: 1.2, count: 26 },
    { speed: 0.5, alpha: 0.16, radius: 1.8, count: 18 },
  ];
  for (const [li, L] of layers.entries()) {
    const span = w + 60;
    const off = ((scrollX * L.speed) % span + span) % span;
    ctx.fillStyle = `rgba(120, 160, 255, ${L.alpha})`;
    for (let i = 0; i < L.count; i++) {
      const bx = (i * 137.5 + li * 61) % span; // детерминированная раскладка
      const by = (i * 89.7 + li * 43) % h;
      let x = bx - off;
      if (x < -30) x += span;
      ctx.beginPath();
      ctx.arc(x, by, L.radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// Колонны-дендриты: цвет по kind, скруглённые торцы у разрыва, синапсы.
function drawPipes(ctx, g, pipeW) {
  const capH = 10;
  for (const p of g.world.pipes) {
    if (p.x > g.width + 20 || p.x + pipeW < -20) continue;
    const color = KIND_COLOR[p.kind] || KIND_COLOR.static;
    const narrow = p.kind === "narrow";
    const topH = p.gapY - p.gapH / 2;
    const bottomY = p.gapY + p.gapH / 2;
    ctx.fillStyle = withAlpha(color, 0.06);
    ctx.strokeStyle = color;
    ctx.lineWidth = narrow ? 2 : 2.5;
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = 12;
    ctx.fillRect(p.x, 0, pipeW, Math.max(topH, 0));
    ctx.strokeRect(p.x, -2, pipeW, topH + 2);
    ctx.fillRect(p.x, bottomY, pipeW, Math.max(g.height - bottomY, 0));
    ctx.strokeRect(p.x, bottomY, pipeW, g.height - bottomY + 2);
    const cap = narrow ? capH - 2 : capH;
    roundRectPath(ctx, p.x - 4, topH - cap, pipeW + 8, cap, 5);
    ctx.fill();
    ctx.stroke();
    roundRectPath(ctx, p.x - 4, bottomY, pipeW + 8, cap, 5);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = withAlpha(color, 0.55);
    for (const t of [0.25, 0.5, 0.75]) {
      ctx.beginPath();
      ctx.arc(p.x + pipeW * t, topH - cap / 2, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(p.x + pipeW * t, bottomY + cap / 2, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// Пикапы: неоновый круг с глифом типа.
function drawPickups(ctx, g) {
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const pu of g.world.pickups) {
    if (pu.x < -30 || pu.x > g.width + 30) continue;
    const color = POWER_COLOR[pu.type] || "#ffffff";
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(pu.x, pu.y, PICKUP_R, 0, Math.PI * 2);
    ctx.fillStyle = withAlpha(DARK, 0.85);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = color;
    ctx.font = pu.type === "double" ? "700 11px system-ui, sans-serif" : "700 14px system-ui, sans-serif";
    ctx.fillText(POWER_GLYPH[pu.type] || "?", pu.x, pu.y + 1);
    ctx.restore();
  }
  ctx.textAlign = "start";
  ctx.textBaseline = "alphabetic";
}

// Мозг: векторный силуэт из shapes.js, цвета из скина, наклон по vy.
// В фазе dead не рисуется — его место занял взрыв частиц.
function drawBrain(ctx, g, skin) {
  if (g.phase === "dead") return;
  const S = 22; // px на единицу силуэта
  const rot = Math.max(-0.45, Math.min(1.1, Math.atan2(g.flight.vy, 400)));
  ctx.save();
  ctx.translate(g.bird.x, g.flight.y);
  ctx.rotate(rot);
  ctx.scale(S, S);

  ctx.beginPath();
  ctx.moveTo(BRAIN_OUTLINE.start[0], BRAIN_OUTLINE.start[1]);
  for (const seg of BRAIN_OUTLINE.segments) {
    ctx.bezierCurveTo(seg[0], seg[1], seg[2], seg[3], seg[4], seg[5]);
  }
  ctx.closePath();
  ctx.fillStyle = DARK;
  ctx.fill();
  ctx.fillStyle = withAlpha(skin.main, 0.14);
  ctx.fill();

  ctx.shadowColor = skin.glow;
  ctx.shadowBlur = 12; // тени не масштабируются трансформом — экранные px
  ctx.strokeStyle = skin.main;
  ctx.lineWidth = 0.12;
  ctx.lineJoin = "round";
  ctx.stroke();

  ctx.shadowBlur = 0;
  ctx.strokeStyle = withAlpha(skin.fold, 0.6);
  ctx.lineWidth = 0.06;
  ctx.lineCap = "round";
  for (const f of BRAIN_FOLDS) {
    ctx.beginPath();
    f.points.forEach((p, i) => (i === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
    ctx.stroke();
  }
  ctx.restore();
}

// Частицы: затухающие круги (alpha = life / maxLife).
function drawParticles(ctx, particles) {
  if (!particles) return;
  for (const p of particles.particles) {
    const a = Math.max(0, Math.min(1, p.life / p.maxLife));
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// Кнопка mute (правый верх, под счётом рекорда).
function drawMute(ctx, w, muted) {
  const cx = w - 34;
  const cy = 74;
  ctx.beginPath();
  ctx.arc(cx, cy, 18, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(10, 14, 28, 0.6)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = "rgba(255, 255, 255, 0.8)";
  ctx.fillRect(cx - 9, cy - 3, 5, 6);
  ctx.beginPath();
  ctx.moveTo(cx - 4, cy - 3);
  ctx.lineTo(cx + 2, cy - 9);
  ctx.lineTo(cx + 2, cy + 9);
  ctx.lineTo(cx - 4, cy + 3);
  ctx.closePath();
  ctx.fill();
  if (muted) {
    ctx.strokeStyle = "#ff5470";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 10, cy + 10);
    ctx.lineTo(cx + 10, cy - 10);
    ctx.stroke();
  } else {
    ctx.strokeStyle = "rgba(255, 255, 255, 0.7)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx + 4, cy, 6, -0.9, 0.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx + 4, cy, 10, -0.9, 0.9);
    ctx.stroke();
  }
}

// Индикаторы усилений: таймеры — иконка + дуга остатка, заряды — точки.
function drawPowerHud(ctx, g, now) {
  const ix = 30;
  let iy = 96;
  for (const t of ["magnet", "slowmo", "double"]) {
    const until = g.powers.until[t];
    if (!(until > 0 && now <= until)) continue;
    const frac = Math.min(1, Math.max(0, (until - now) / POWERUPS[t].durationMs));
    const color = POWER_COLOR[t];
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = 8;
    ctx.strokeStyle = withAlpha(color, 0.9);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ix, iy, 14, 0, Math.PI * 2);
    ctx.stroke();
    // дуга остатка
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(ix, iy, 18, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = t === "double" ? "700 11px system-ui, sans-serif" : "700 13px system-ui, sans-serif";
    ctx.fillText(POWER_GLYPH[t], ix, iy + 1);
    ctx.restore();
    ctx.textAlign = "start";
    ctx.textBaseline = "alphabetic";
    iy += 48;
  }
  // заряды щита и фазы — точки-индикаторы
  let cx = ix;
  for (let i = 0; i < g.powers.charges.shield; i++) {
    ctx.fillStyle = POWER_COLOR.shield;
    ctx.beginPath();
    ctx.arc(cx, iy, 6, 0, Math.PI * 2);
    ctx.fill();
    cx += 20;
  }
  for (let i = 0; i < g.powers.charges.phase; i++) {
    ctx.strokeStyle = POWER_COLOR.phase;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, iy, 6, 0, Math.PI * 2);
    ctx.stroke();
    cx += 20;
  }
}

function drawHud(ctx, g, { w, now, best, muted, skinName, todayBest, top3, toast }) {
  ctx.textAlign = "center";
  if (g.phase === "playing") {
    const mult = g.combo.mult;
    ctx.font = "700 42px system-ui, sans-serif";
    ctx.shadowColor = "#ffffff";
    ctx.shadowBlur = 6 + (mult - 1) * 4; // неон-пульс под комбо
    ctx.fillStyle = "#ffffff";
    ctx.fillText(String(g.score), w / 2, 64);
    ctx.shadowBlur = 0;
    if (mult > 1) {
      ctx.font = "700 20px system-ui, sans-serif";
      ctx.fillStyle = "#facc15";
      ctx.shadowColor = "#facc15";
      ctx.shadowBlur = 8;
      ctx.fillText(`×${mult}`, w / 2 + 58, 58);
      ctx.shadowBlur = 0;
    }
    if (g.daily) {
      ctx.font = "700 13px system-ui, sans-serif";
      ctx.fillStyle = "#a78bfa";
      ctx.fillText("ЕЖЕДНЕВКА", w / 2, 86);
    }
    drawPowerHud(ctx, g, now);
  } else if (g.phase === "ready") {
    ctx.font = "700 34px system-ui, sans-serif";
    ctx.fillStyle = DEFAULT_SKIN.main;
    ctx.shadowColor = DEFAULT_SKIN.glow;
    ctx.shadowBlur = 14;
    ctx.fillText("⚡ ИМПУЛЬС 2", w / 2, g.height * 0.24);
    ctx.shadowBlur = 0;
    ctx.font = "400 18px system-ui, sans-serif";
    ctx.fillStyle = "rgba(255, 255, 255, 0.8)";
    ctx.fillText("тапни — взлети", w / 2, g.height * 0.24 + 34);
    ctx.font = "400 15px system-ui, sans-serif";
    ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
    ctx.fillText(`РЕКОРД: ${best}`, w / 2, g.height * 0.24 + 60);
    if (todayBest > 0) {
      ctx.fillText(`СЕГОДНЯ: ${todayBest}`, w / 2, g.height * 0.24 + 82);
    }
    // Кнопки: скин и ежедневка (зоны — readyButtons, hit-test в main.js).
    const btns = readyButtons(w, g.height);
    drawReadyButton(ctx, btns.skin, `СКИН: ${skinName || "…"}`, "#f472b6");
    drawReadyButton(ctx, btns.daily, "ЕЖЕДНЕВКА", "#a78bfa");
  } else {
    ctx.font = "700 30px system-ui, sans-serif";
    ctx.fillStyle = "#ffffff";
    ctx.fillText(`СЧЁТ: ${g.score}`, w / 2, g.height * 0.3);
    ctx.font = "400 20px system-ui, sans-serif";
    ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
    ctx.fillText(`РЕКОРД: ${best}`, w / 2, g.height * 0.3 + 32);
    if (top3 && top3.length) {
      ctx.font = "400 16px system-ui, sans-serif";
      ctx.fillStyle = "rgba(255, 255, 255, 0.65)";
      ctx.fillText(`ТОП-3: ${top3.map((e) => e.score).join(" · ")}`, w / 2, g.height * 0.3 + 60);
    }
    ctx.font = "400 18px system-ui, sans-serif";
    ctx.fillStyle = "rgba(255, 255, 255, 0.7)";
    ctx.fillText("тап — ещё раз", w / 2, g.height * 0.3 + (top3 && top3.length ? 92 : 62));
    // Тост достижений: 3 секунды с затуханием в последнюю секунду.
    if (toast && toast.text && now < toast.until) {
      const alpha = Math.min(1, (toast.until - now) / 1000);
      ctx.font = "700 17px system-ui, sans-serif";
      ctx.fillStyle = withAlpha("#facc15", alpha);
      ctx.shadowColor = withAlpha("#facc15", alpha);
      ctx.shadowBlur = 10;
      ctx.fillText(toast.text, w / 2, g.height * 0.3 - 36);
      ctx.shadowBlur = 0;
    }
  }
  ctx.textAlign = "start";
  if (muted !== undefined) drawMute(ctx, w, muted);
}

// Кнопка ready-экрана: скруглённый прямоугольник примитивами + подпись.
function drawReadyButton(ctx, r, label, color) {
  roundRectPath(ctx, r.x, r.y, r.w, r.h, r.h / 2);
  ctx.fillStyle = withAlpha(color, 0.12);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.font = "700 14px system-ui, sans-serif";
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, r.x + r.w / 2, r.y + r.h / 2 + 1);
  ctx.textAlign = "start";
  ctx.textBaseline = "alphabetic";
}

// Кадр целиком. now — РЕАЛЬНОЕ время (мс) для дуг остатка усилений;
// shake — амплитуда тряски в px (0 — без тряски); skin — палитра мозга;
// muted !== undefined — рисовать кнопку mute; skinName/todayBest/top3/toast —
// мета-элементы ready/death-экранов (Task 15).
export function draw(ctx, g, { w, h, particles = null, shake = 0, best = 0, skin = null, muted = undefined, now = 0, skinName = "", todayBest = 0, top3 = null, toast = null }) {
  ctx.save();
  if (shake > 0) {
    ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
  }
  drawBackground(ctx, w, h, g.world.scrollX);
  drawPipes(ctx, g, WORLD.pipeW);
  drawPickups(ctx, g);
  drawBrain(ctx, g, skin || DEFAULT_SKIN);
  drawParticles(ctx, particles);
  drawHud(ctx, g, { w, now, best, muted, skinName, todayBest, top3, toast });
  ctx.restore();
}
