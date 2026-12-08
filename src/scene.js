// Изометрический слой мира: чаша-арена, постамент мозга, мобы с глубиной
// и тенями, дрон-орбита, частицы fx. Координаты — CSS-пиксели; проекция — iso.js.

import { THEME } from "./theme.js";
import { project, depth, arenaEllipse } from "./iso.js";
import { DRONE, dronePosition } from "./combat.js";
import { CORE_RADIUS } from "./waves.js";
import { CELLS_MAX } from "./game.js";
import { statValue } from "./economy.js";

const SQRT2 = Math.SQRT2;
const EMOJI_FONT = '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';

// Кэш эмодзи-спрайтов: глиф растеризуется один раз в offscreen-канвас
// (в device-px) и дальше копируется drawImage — быстро и без капризов
// растеризации в живом контексте. Ключ: эмодзи + физический размер.
const spriteCache = new Map();
// Время первого кадра каждого моба (spawn scale-in); чистится по Living id.
const mobFirstSeen = new Map();
function emojiSprite(emoji, phys) {
  const key = emoji + "@" + phys;
  let s = spriteCache.get(key);
  if (s) return s;
  const pad = Math.ceil(phys * 0.12);
  const size = phys + pad * 2;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const x = c.getContext("2d");
  x.font = phys + "px " + EMOJI_FONT;
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.fillText(emoji, size / 2, size / 2 + phys * 0.04);
  s = { canvas: c };
  spriteCache.set(key, s);
  if (spriteCache.size > 48) spriteCache.delete(spriteCache.keys().next().value);
  return s;
}

// Эмодзи в мировых CSS-координатах (x, y — центр глифа), px — кегль в CSS-px;
// scaleMul — масштаб отрисовки кэшированного спрайта (дыхание и т.п.).
function drawEmoji(ctx, emoji, x, y, px, scaleMul = 1) {
  const dpr = ctx.getTransform().a || 1;
  const s = emojiSprite(emoji, Math.max(8, Math.round(px * dpr)));
  const w = (s.canvas.width / dpr) * scaleMul;
  const h = (s.canvas.height / dpr) * scaleMul;
  ctx.drawImage(s.canvas, x - w / 2, y - h / 2, w, h);
}

function mobFontSize(type, scale) {
  const base = scale * 0.12;
  if (type === "sloth") return base * 1.35;
  if (type === "boss") return base * 1.7;
  return base;
}

function hueColor(P, hue) {
  if (hue === "gold") return P.gold;
  if (hue === "danger") return P.danger;
  if (hue === "accent") return P.accent;
  return P.glowA;
}

// Эллипс-«дно» мира радиуса r (в мировых единицах).
function ellipsePath(ctx, view, cx, cy, r) {
  ctx.beginPath();
  ctx.ellipse(cx, cy, r * SQRT2 * view.isoX, r * SQRT2 * view.isoY, 0, 0, Math.PI * 2);
}

// Glow-бюджет: shadowBlur точечно, кап GLOW_CAP вызовов за кадр (перф-пас).
const GLOW_CAP = 12;
let glowBudget = 0;
function glowOn(ctx, color, blur) {
  if (glowBudget <= 0) return;
  glowBudget--;
  ctx.shadowColor = color;
  ctx.shadowBlur = blur;
}
function glowOff(ctx) {
  ctx.shadowBlur = 0;
}

export function drawDish(ctx, view, P) {
  const { cx, cy, scale } = view;
  const rim = scale * 0.10; // высота выдающегося борта
  const e = arenaEllipse(view);
  // Тень-основание под чашей: арена «висит» в пространстве.
  ctx.beginPath();
  ctx.ellipse(cx, cy + rim + scale * 0.16, e.rx * 1.02, e.ry * 0.9, 0, 0, Math.PI * 2);
  const sh = ctx.createRadialGradient(cx, cy + rim + scale * 0.16, 0, cx, cy + rim + scale * 0.16, e.rx);
  sh.addColorStop(0, "rgba(0,0,0,0.35)");
  sh.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = sh;
  ctx.fill();
  // Борт: боковая полоса между нижним и верхним эллипсом.
  ctx.beginPath();
  ctx.ellipse(cx, cy + rim, e.rx, e.ry, 0, 0, Math.PI); // нижняя половина низа
  ctx.ellipse(cx, cy, e.rx, e.ry, 0, Math.PI, 0, true); // верхняя половина верха обратно
  ctx.closePath();
  ctx.fillStyle = P.panel;
  ctx.fill();
  // Бликовая кромка борта спереди: объём.
  ctx.beginPath();
  ctx.ellipse(cx, cy + rim, e.rx, e.ry, 0, 0.08 * Math.PI, 0.92 * Math.PI);
  ctx.strokeStyle = "rgba(255,255,255,0.10)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Пол арены.
  ellipsePath(ctx, view, cx, cy, 1);
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, e.rx);
  g.addColorStop(0, "rgba(255,255,255,0.06)");
  g.addColorStop(1, "rgba(255,255,255,0.01)");
  ctx.fillStyle = g;
  ctx.fill();
  // Концентрические кольца-«слои» на полу: изометрическая глубина.
  ctx.strokeStyle = "rgba(255,255,255,0.045)";
  ctx.lineWidth = 1;
  for (const rr of [0.25, 0.5, 0.75]) {
    ellipsePath(ctx, view, cx, cy, rr);
    ctx.stroke();
  }
  // Радиальные спицы от центра к борту.
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const wx = Math.cos(a) * 1;
    const wy = Math.sin(a) * 1;
    const p0 = project(view, 0, 0, 0);
    const p1 = project(view, wx, wy, 0);
    ctx.beginPath();
    ctx.moveTo(p0.sx, p0.sy);
    ctx.lineTo(p1.sx, p1.sy);
    ctx.stroke();
  }
  // Неоновая кромка (одноразовая растеризация в слое — shadowBlur не в кадре).
  ctx.strokeStyle = P.glowA;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 2;
  ctx.shadowColor = P.glowA;
  ctx.shadowBlur = 10;
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1;
}

function drawFireRadius(ctx, view, game, tNow, P) {
  const fireR = statValue("radius", game.stats.radius);
  ellipsePath(ctx, view, view.cx, view.cy, fireR);
  ctx.strokeStyle = P.accent;
  ctx.globalAlpha = 0.18 + 0.07 * Math.sin(tNow * 2);
  ctx.setLineDash([4, 6]);
  ctx.lineDashOffset = -tNow * 12; // «маршевые» пунктиры: радиус живёт
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.lineDashOffset = 0;
  ctx.globalAlpha = 1;
}

function drawPedestal(ctx, view, game, tNow, P, excite = 0) {
  const { cx, cy, scale } = view;
  const pedH = scale * 0.06;
  const pedR = CORE_RADIUS * 1.5;
  // Красная тревога: клетки на исходе — постамент pulsит danger-цветом.
  const frac = Math.max(0, Math.min(1, game.cells / CELLS_MAX));
  const danger = frac < 0.3;
  const ringColor = danger ? P.danger : P.glowA;
  // Розовое гало мозга на полу арены: мягкое свечение ядра.
  ctx.fillStyle = P.glowB;
  for (const [gr, ga] of [[2.6, 0.025], [1.8, 0.03]]) {
    ellipsePath(ctx, view, cx, cy, pedR * gr);
    ctx.globalAlpha = ga;
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Пульсирующее кольцо свечения.
  const pulse = 0.5 + 0.5 * Math.sin(tNow * (danger ? 5 : 2.4));
  ellipsePath(ctx, view, cx, cy, pedR * (1.25 + 0.15 * pulse));
  ctx.strokeStyle = ringColor;
  ctx.globalAlpha = (danger ? 0.16 + 0.16 * pulse : 0.10 + 0.10 * pulse);
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.globalAlpha = 1;
  // Цилиндр-постамент: тело + вертикальная затенка для объёма.
  ctx.beginPath();
  ctx.ellipse(cx, cy + pedH, pedR * SQRT2 * view.isoX, pedR * SQRT2 * view.isoY, 0, 0, Math.PI);
  ctx.ellipse(cx, cy, pedR * SQRT2 * view.isoX, pedR * SQRT2 * view.isoY, 0, Math.PI, 0, true);
  ctx.closePath();
  ctx.fillStyle = P.panel;
  ctx.fill();
  const sg = ctx.createLinearGradient(0, cy - pedR * 0.2, 0, cy + pedH + pedR * 0.2);
  sg.addColorStop(0, "rgba(255,255,255,0.10)");
  sg.addColorStop(1, "rgba(0,0,0,0.38)");
  ctx.fillStyle = sg;
  ctx.fill();
  ellipsePath(ctx, view, cx, cy, pedR);
  ctx.fillStyle = "rgba(255,255,255,0.08)";
  ctx.fill();
  ctx.strokeStyle = ringColor;
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 1.5;
  glowOn(ctx, ringColor, 8);
  ctx.stroke();
  glowOff(ctx);
  ctx.globalAlpha = 1;
  // 🧠 на постаменте: тень-эллипс на вершине + гало через glow-бюджет;
  // «дыхание» масштабом спрайта, усиленное стрельбой (excite).
  ellipsePath(ctx, view, cx, cy - pedH * 0.15, CORE_RADIUS * 0.55);
  ctx.fillStyle = "rgba(0,0,0,0.30)";
  ctx.fill();
  glowOn(ctx, ringColor, 14 + excite * 8);
  const breathe = 1 + (0.05 + excite * 0.04) * Math.sin(tNow * (2.4 + excite * 3));
  drawEmoji(ctx, THEME.brain, cx, cy - pedH * 0.6, scale * 0.2, breathe);
  glowOff(ctx);
}

function drawDrone(ctx, view, game, P) {
  if (!game.perks.includes("drone")) return;
  ellipsePath(ctx, view, view.cx, view.cy, DRONE.orbit);
  ctx.strokeStyle = P.accent;
  ctx.globalAlpha = 0.15;
  ctx.setLineDash([2, 6]);
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  const pos = dronePosition(game.time, DRONE.orbit, DRONE.angularSpeed);
  const p = project(view, pos.x, pos.y, 0);
  // Шлейф: затухающие точки позади дрона по орбите.
  for (let k = 4; k >= 1; k--) {
    const tp = dronePosition(game.time - k * 0.07, DRONE.orbit, DRONE.angularSpeed);
    const ts = project(view, tp.x, tp.y, 0);
    ctx.beginPath();
    ctx.arc(ts.sx, ts.sy, 2.5 - k * 0.4, 0, Math.PI * 2);
    ctx.fillStyle = P.accent;
    ctx.globalAlpha = 0.25 - k * 0.05;
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  glowOn(ctx, P.accent, 8);
  drawEmoji(ctx, "🛰️", p.sx, p.sy, view.scale * 0.09);
  glowOff(ctx);
}

function drawMob(ctx, view, m, tNow, P, appear = 1) {
  // Spawn scale-in: моб «вырастает» из портала за 0.25с.
  const size = mobFontSize(m.type, view.scale) * (0.4 + 0.6 * appear);
  const bob = Math.sin(tNow * 3 + m.id) * view.scale * 0.02;
  const ground = project(view, m.x, m.y, 0);
  // Аура босса: золотое свечение на полу под мобом.
  if (m.type === "boss") {
    const auraR = size * (0.75 + 0.05 * Math.sin(tNow * 4));
    ctx.beginPath();
    ctx.ellipse(ground.sx, ground.sy, auraR, auraR * 0.45, 0, 0, Math.PI * 2);
    ctx.fillStyle = P.gold;
    ctx.globalAlpha = 0.10;
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  // Тень на полу арены.
  ctx.beginPath();
  ctx.ellipse(ground.sx, ground.sy, size * 0.42, size * 0.42 * 0.45, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.fill();
  // Эмодзи с подъёмом по bob.
  drawEmoji(ctx, THEME.mobs[m.type].emoji, ground.sx, ground.sy - size * 0.5 - bob, size);
  // HP-бар: скруглённый трек + цветное заполнение.
  const bw = size * 1.2;
  const bh = 4;
  const bx = ground.sx - bw / 2;
  const by = ground.sy - size * 1.15 - bob;
  const frac = Math.max(0, Math.min(1, m.hp / m.maxHp));
  ctx.beginPath();
  ctx.roundRect(bx - 1, by - 1, bw + 2, bh + 2, 3);
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(bx, by, bw, bh, 2);
  ctx.fillStyle = "rgba(255,255,255,0.12)";
  ctx.fill();
  if (frac > 0) {
    ctx.beginPath();
    ctx.roundRect(bx, by, Math.max(2, bw * frac), bh, 2);
    ctx.fillStyle = frac > 0.5 ? P.success : frac > 0.25 ? P.gold : P.danger;
    ctx.fill();
  }
}

function drawParticles(ctx, view, fx, P) {
  for (const p of fx.particles) {
    const alpha = Math.max(0, p.life / p.max);
    if (p.kind === "beam") {
      const a = project(view, 0, 0, view.scale * 0.06);
      const b = project(view, p.x2 ?? 0, p.y2 ?? 0, 0);
      const mx = (a.sx + b.sx) / 2;
      const my = (a.sy + b.sy) / 2 - view.scale * 0.12;
      const hue = hueColor(P, p.hue);
      ctx.strokeStyle = hue;
      ctx.globalAlpha = alpha * 0.35;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(a.sx, a.sy);
      ctx.quadraticCurveTo(mx, my, b.sx, b.sy);
      glowOn(ctx, hue, 10);
      ctx.stroke();
      glowOff(ctx);
      // Тонкая жила: градиент от белого у мозга к цвету цели.
      const grad = ctx.createLinearGradient(a.sx, a.sy, b.sx, b.sy);
      grad.addColorStop(0, "rgba(255,255,255,0.95)");
      grad.addColorStop(1, hue);
      ctx.strokeStyle = grad;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      // Вспышки: у ствола (мозг) и в точке попадания.
      ctx.beginPath();
      ctx.arc(a.sx, a.sy, 3 + 4 * alpha, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.globalAlpha = alpha * 0.45;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(b.sx, b.sy, 2 + 3 * alpha, 0, Math.PI * 2);
      ctx.fillStyle = hue;
      ctx.globalAlpha = alpha * 0.7;
      ctx.fill();
      ctx.globalAlpha = 1;
    } else if (p.kind === "ring") {
      const s = project(view, p.x, p.y, 0);
      ctx.beginPath();
      ctx.ellipse(s.sx, s.sy, p.r * SQRT2 * view.isoX, p.r * SQRT2 * view.isoY, 0, 0, Math.PI * 2);
      ctx.strokeStyle = hueColor(P, p.hue);
      ctx.globalAlpha = alpha * 0.8;
      ctx.lineWidth = 2;
      glowOn(ctx, hueColor(P, p.hue), 8);
      ctx.stroke();
      glowOff(ctx);
      ctx.globalAlpha = 1;
    } else if (p.kind === "float") {
      const s = project(view, p.x, p.y, p.z * view.scale * 0.5);
      ctx.font = "600 12px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = p.hue ? hueColor(P, p.hue) : P.gold;
      ctx.globalAlpha = alpha;
      ctx.fillText(p.text, s.sx, s.sy);
      ctx.globalAlpha = 1;
    } else {
      // spark / burst: точки.
      const s = project(view, p.x, p.y, p.z * view.scale * 0.5);
      ctx.fillStyle = p.kind === "burst" ? P.glowB : hueColor(P, p.hue || "accent");
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(s.sx, s.sy, p.kind === "burst" ? 2.5 : 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
}

export function drawScene(ctx, view, game, fx, tNow, P) {
  glowBudget = GLOW_CAP;
  // «Возбуждение» мозга: активные лучи усиливают дыхание и гало.
  let beams = 0;
  for (const p of fx.particles) if (p.kind === "beam") beams++;
  const excite = Math.min(1, beams / 3);
  drawFireRadius(ctx, view, game, tNow, P);
  drawPedestal(ctx, view, game, tNow, P, excite);
  drawDrone(ctx, view, game, P);
  // Мобы: сортировка по глубине — задние рисуются первыми.
  // Spawn scale-in: время первого кадра каждого id (модульный реестр).
  const nowSeen = new Set();
  const sorted = [...game.mobs].sort((a, b) => depth(a.x, a.y) - depth(b.x, b.y));
  for (const m of sorted) {
    nowSeen.add(m.id);
    if (!mobFirstSeen.has(m.id)) mobFirstSeen.set(m.id, tNow);
    const age = tNow - mobFirstSeen.get(m.id);
    const appear = Math.min(1, age / 0.25);
    drawMob(ctx, view, m, tNow, P, appear);
  }
  for (const id of mobFirstSeen.keys()) {
    if (!nowSeen.has(id)) mobFirstSeen.delete(id);
  }
  drawParticles(ctx, view, fx, P);
}