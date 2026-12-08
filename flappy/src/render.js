// Рендер «Импульса»: неон вселенной мозга. Браузерный модуль (DOM/canvas API).
// Арт-данные мозга переиспользуются из ../../src/shapes.js (BRAIN_OUTLINE,
// BRAIN_FOLDS) — ноль дублирования с «Обороной мозга».

import { BRAIN_OUTLINE, BRAIN_FOLDS } from "../../src/shapes.js";
import { WORLD } from "./world.js";

const CYAN = "#4dd7e6";
const MAGENTA = "#ff5470";
const DARK = "#10152a";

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

function drawBackground(ctx, w, h, dots, bg) {
  if (bg) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
  } else {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, "#0a0e1c");
    grad.addColorStop(1, "#141b30");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }
  for (const p of dots) {
    ctx.fillStyle = `rgba(77, 215, 230, ${p.a})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
}

// Колонны-дендриты: циан-неон, скруглённые торцы у разрыва, синапсы на краях.
function drawPipes(ctx, g, pipeW) {
  const capH = 10;
  for (const p of g.world.pipes) {
    if (p.x > g.width + 20 || p.x + pipeW < -20) continue;
    const topH = p.gapY - p.gapH / 2;
    const bottomY = p.gapY + p.gapH / 2;
    ctx.fillStyle = "rgba(77, 215, 230, 0.06)";
    ctx.strokeStyle = CYAN;
    ctx.lineWidth = 2.5;
    ctx.save();
    ctx.shadowColor = CYAN;
    ctx.shadowBlur = 12;
    // тело колонн
    ctx.fillRect(p.x, 0, pipeW, Math.max(topH, 0));
    ctx.strokeRect(p.x, -2, pipeW, topH + 2);
    ctx.fillRect(p.x, bottomY, pipeW, Math.max(g.height - bottomY, 0));
    ctx.strokeRect(p.x, bottomY, pipeW, g.height - bottomY + 2);
    // скруглённые торцы у разрыва
    roundRectPath(ctx, p.x - 4, topH - capH, pipeW + 8, capH, 5);
    ctx.fill();
    ctx.stroke();
    roundRectPath(ctx, p.x - 4, bottomY, pipeW + 8, capH, 5);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    // синаптические точки на кромках зазора
    ctx.fillStyle = "rgba(77, 215, 230, 0.55)";
    for (const t of [0.25, 0.5, 0.75]) {
      ctx.beginPath();
      ctx.arc(p.x + pipeW * t, topH - capH / 2, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(p.x + pipeW * t, bottomY + capH / 2, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// Мозг: векторный силуэт из shapes.js, поворот по vy, след-импульсы.
function drawBrain(ctx, g, trail) {
  const S = 22; // px на единицу силуэта
  const rot = Math.max(-0.45, Math.min(1.1, Math.atan2(g.flight.vy, 400)));

  // след: затухающие белые импульсы
  for (let i = 0; i < trail.length; i++) {
    const t = trail[i];
    const a = ((i + 1) / trail.length) * 0.35;
    ctx.fillStyle = `rgba(255, 255, 255, ${a})`;
    ctx.beginPath();
    ctx.arc(t.x - 10, t.y, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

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
  ctx.fillStyle = "rgba(255, 84, 112, 0.14)";
  ctx.fill();

  ctx.shadowColor = MAGENTA;
  ctx.shadowBlur = 12; // тени не масштабируются трансформом — экранные px
  ctx.strokeStyle = MAGENTA;
  ctx.lineWidth = 0.12;
  ctx.lineJoin = "round";
  ctx.stroke();

  ctx.shadowBlur = 0;
  ctx.strokeStyle = "rgba(255, 84, 112, 0.55)";
  ctx.lineWidth = 0.06;
  ctx.lineCap = "round";
  for (const f of BRAIN_FOLDS) {
    ctx.beginPath();
    f.points.forEach((p, i) => (i === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
    ctx.stroke();
  }
  ctx.restore();
}

function drawHud(ctx, g, w, pulse, best) {
  ctx.textAlign = "center";
  if (g.phase === "playing") {
    const size = 42 * (1 + 0.25 * pulse);
    ctx.font = `700 ${size}px system-ui, sans-serif`;
    ctx.fillStyle = "#ffffff";
    ctx.fillText(String(g.score), w / 2, 64);
  } else if (g.phase === "ready") {
    ctx.font = "700 34px system-ui, sans-serif";
    ctx.fillStyle = MAGENTA;
    ctx.fillText("⚡ ИМПУЛЬС", w / 2, g.height * 0.32);
    ctx.font = "400 18px system-ui, sans-serif";
    ctx.fillStyle = "rgba(255, 255, 255, 0.8)";
    ctx.fillText("тапни — взлети", w / 2, g.height * 0.32 + 34);
  } else {
    ctx.font = "700 30px system-ui, sans-serif";
    ctx.fillStyle = "#ffffff";
    ctx.fillText(`СЧЁТ: ${g.score}`, w / 2, g.height * 0.34);
    ctx.font = "400 20px system-ui, sans-serif";
    ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
    ctx.fillText(`РЕКОРД: ${best}`, w / 2, g.height * 0.34 + 32);
    ctx.font = "400 18px system-ui, sans-serif";
    ctx.fillStyle = "rgba(255, 255, 255, 0.7)";
    ctx.fillText("тап — ещё раз", w / 2, g.height * 0.34 + 66);
  }
  ctx.textAlign = "start";
}

export function draw(ctx, g, { w, h, pulse = 0, trail = [], best = 0, dots = [], bg = null }) {
  drawBackground(ctx, w, h, dots, bg);
  drawPipes(ctx, g, WORLD.pipeW);
  drawBrain(ctx, g, trail);
  drawHud(ctx, g, w, pulse, best);
}