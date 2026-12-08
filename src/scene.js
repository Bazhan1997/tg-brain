// Изометрический слой мира: чаша-арена, постамент с ВЕКТОРНЫМ мозгом, мобы
// (векторные неоновые полигоны, Pass 1 «герой+стиль»), дрон-орбита, частицы fx.
// Координаты — CSS-пиксели; проекция — iso.js; геометрия форм — shapes.js.

import { project, depth, arenaEllipse } from "./iso.js";
import { DRONE, dronePosition } from "./combat.js";
import { CORE_RADIUS } from "./waves.js";
import { CELLS_MAX } from "./game.js";
import { statValue } from "./economy.js";
import {
  withAlpha,
  samplePolyline,
  roundedPolyVertices,
  spikyVertices,
  spokeFlow,
  BRAIN_OUTLINE,
  BRAIN_FOLDS,
  MOB_SHAPES,
} from "./shapes.js";

const SQRT2 = Math.SQRT2;

// Время первого кадра каждого моба (spawn scale-in); чистится по Living id.
const mobFirstSeen = new Map();
// Сквош при попадании: hp каждого моба трекается по id в рендере (контракт
// событий не расширяем); падение hp → 150мс сквоша 15%.
const SQUASH = 0.15;
const SQUASH_T = 0.15;
const mobHp = new Map();
const mobHitAt = new Map();

// Фазы импульсов мозга: интегрируются по dt (без скачков при смене скорости).
const foldPhase = BRAIN_FOLDS.map((_, i) => (i * 0.37) % 1);
// Скоростной множитель каждой складки — органическая разбросанность.
const foldSpeed = BRAIN_FOLDS.map((_, i) => 0.7 + (((i * 53) % 17) / 17) * 0.6);
let lastBrainNow = -1;
// Реакция на урон ядра: падение клеток отслеживается сравнением в рендере
// (контракт событий не расширяем): damageT — остаток вспышки урона, 0.6 с.
let lastCells = null;
let damageT = 0;

function hueColor(P, hue) {
  return P[hue] ?? P.glowA;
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

// Скруглённый многоугольник: вход/выход дуги на рёбрах, квадратичные углы.
function traceRounded(ctx, v, r) {
  const n = v.length;
  const ent = [];
  const exi = [];
  for (let i = 0; i < n; i++) {
    const p = v[i];
    const prev = v[(i + n - 1) % n];
    const next = v[(i + 1) % n];
    ent.push([p[0] + (prev[0] - p[0]) * r, p[1] + (prev[1] - p[1]) * r]);
    exi.push([p[0] + (next[0] - p[0]) * r, p[1] + (next[1] - p[1]) * r]);
  }
  ctx.moveTo(ent[0][0], ent[0][1]);
  for (let i = 0; i < n; i++) {
    ctx.quadraticCurveTo(v[i][0], v[i][1], exi[i][0], exi[i][1]);
    const nxt = ent[(i + 1) % n];
    ctx.lineTo(nxt[0], nxt[1]);
  }
  ctx.closePath();
}

function tracePoly(ctx, v) {
  ctx.moveTo(v[0][0], v[0][1]);
  for (let i = 1; i < v.length; i++) ctx.lineTo(v[i][0], v[i][1]);
  ctx.closePath();
}

export function drawDish(ctx, view, P, colors) {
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
  // Биомный тон пола: мягкая подкраска текущего биома.
  ellipsePath(ctx, view, cx, cy, 1);
  ctx.fillStyle = withAlpha(colors.floor, 0.05);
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
  ctx.beginPath();
  ellipsePath(ctx, view, cx, cy, 1);
  ctx.strokeStyle = colors.rim;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 2;
  ctx.shadowColor = colors.rim;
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

// Векторный мозг: анатомический силуэт (BRAIN_OUTLINE), складки-борозды
// (BRAIN_FOLDS) с бегущими импульсами, реактивное гало (учащается от стрельбы
// excite и от урона damage), «дыхание» масштабом.
function drawBrain(ctx, cx, cy, size, tNow, P, excite, breathe, ringColor, damage, dt) {
  const s = size * 0.8 * breathe;
  ctx.save();
  ctx.translate(cx, cy + s * 0.1);
  // Реактивное гало вокруг мозга.
  const haloR = s * (1.05 + 0.04 * Math.sin(tNow * (3 + excite * 4)));
  ctx.beginPath();
  ctx.arc(0, 0, haloR, 0, Math.PI * 2);
  ctx.strokeStyle = damage > 0.05 ? P.danger : ringColor;
  ctx.globalAlpha = 0.08 + 0.10 * excite + 0.3 * damage;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.scale(s, s);
  // Путь силуэта.
  const path = new Path2D();
  path.moveTo(BRAIN_OUTLINE.start[0], BRAIN_OUTLINE.start[1]);
  for (const seg of BRAIN_OUTLINE.segments) {
    path.bezierCurveTo(seg[0], seg[1], seg[2], seg[3], seg[4], seg[5]);
  }
  path.closePath();
  // Тело: панель + внутреннее свечение сверху-слева.
  ctx.fillStyle = P.panel;
  ctx.fill(path);
  const grad = ctx.createRadialGradient(-0.2, -0.45, 0.05, -0.2, -0.45, 1.1);
  grad.addColorStop(0, withAlpha(P.glowB, 0.38 + 0.2 * excite));
  grad.addColorStop(0.55, withAlpha(P.glowB, 0.1));
  grad.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = grad;
  ctx.fill(path);
  // Контур.
  ctx.lineJoin = "round";
  ctx.strokeStyle = P.glowB;
  ctx.lineWidth = 0.06;
  ctx.stroke(path);
  if (damage > 0.05) {
    ctx.strokeStyle = P.danger;
    ctx.globalAlpha = damage * 0.8;
    ctx.stroke(path);
    ctx.globalAlpha = 1;
  }
  // Складки-борозды: тёмная канавка + светлый гребень (читаемость силуэта).
  ctx.lineCap = "round";
  for (const fold of BRAIN_FOLDS) {
    ctx.beginPath();
    ctx.moveTo(fold.points[0][0], fold.points[0][1]);
    for (let i = 1; i < fold.points.length; i++) ctx.lineTo(fold.points[i][0], fold.points[i][1]);
    ctx.strokeStyle = "rgba(0,0,0,0.45)";
    ctx.lineWidth = 0.06;
    ctx.stroke();
    ctx.strokeStyle = withAlpha(P.glowB, 0.5);
    ctx.lineWidth = 0.028;
    ctx.stroke();
  }
  ctx.lineCap = "butt";
  // Импульсы по складкам: скорость растёт от стрельбы и урона.
  const speed = 0.22 + excite * 0.5 + damage * 0.8;
  for (let i = 0; i < BRAIN_FOLDS.length; i++) {
    foldPhase[i] = (foldPhase[i] + dt * speed * foldSpeed[i]) % 1;
    const fold = BRAIN_FOLDS[i];
    const p = samplePolyline(fold.points, foldPhase[i]);
    // Хвост.
    const tail = samplePolyline(fold.points, Math.max(0, foldPhase[i] - 0.05));
    ctx.beginPath();
    ctx.moveTo(tail[0], tail[1]);
    ctx.lineTo(p[0], p[1]);
    ctx.strokeStyle = withAlpha("#ffffff", 0.35);
    ctx.lineWidth = 0.03;
    ctx.stroke();
    // Ядро импульса.
    ctx.beginPath();
    ctx.arc(p[0], p[1], 0.1, 0, Math.PI * 2);
    ctx.fillStyle = withAlpha(P.glowB, 0.4);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(p[0], p[1], 0.05, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
  }
  ctx.restore();
}

// Ток энергии по спицам пола: импульсы бегут от борта к ядру. Параметры
// потока — из статов (focus = скорость, radius = ширина/яркость): покупка
// стата видна на арене.
function drawSpokes(ctx, view, game, tNow, colors) {
  const flow = spokeFlow(game.stats.focus, game.stats.radius);
  const c = project(view, 0, 0, 0);
  ctx.lineCap = "round";
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const p1 = project(view, Math.cos(a), Math.sin(a), 0);
    for (let k = 0; k < 2; k++) {
      const pos = (tNow * flow.speed + i * 0.137 + k * 0.5) % 1;
      const r0 = 1 - pos * 0.85; // от борта (1) к постаменту (0.15)
      const r1 = Math.max(0.15, r0 - 0.07);
      ctx.beginPath();
      ctx.moveTo(c.sx + (p1.sx - c.sx) * r0, c.sy + (p1.sy - c.sy) * r0);
      ctx.lineTo(c.sx + (p1.sx - c.sx) * r1, c.sy + (p1.sy - c.sy) * r1);
      ctx.strokeStyle = withAlpha(colors.rim, flow.alpha);
      ctx.lineWidth = flow.width;
      ctx.stroke();
    }
  }
  ctx.lineCap = "butt";
}

function drawPedestal(ctx, view, game, tNow, P, excite = 0, damage = 0, dt = 0, colors = null) {
  const { cx, cy, scale } = view;
  const pedH = scale * 0.06;
  const pedR = CORE_RADIUS * 1.5;
  // Красная тревога: клетки на исходе — постамент pulsит danger-цветом.
  const frac = Math.max(0, Math.min(1, game.cells / CELLS_MAX));
  const danger = frac < 0.3;
  const ringColor = danger ? P.danger : (colors ? colors.ring : P.glowA);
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
  // Векторный мозг на постаменте: тень-эллипс на вершине + гало через
  // glow-бюджет; «дыхание» масштабом, усиленное стрельбой (excite).
  ellipsePath(ctx, view, cx, cy - pedH * 0.15, CORE_RADIUS * 0.55);
  ctx.fillStyle = "rgba(0,0,0,0.30)";
  ctx.fill();
  glowOn(ctx, ringColor, 14 + excite * 8);
  const breathe = 1 + (0.05 + excite * 0.04) * Math.sin(tNow * (2.4 + excite * 3));
  drawBrain(ctx, cx, cy - pedH * 0.85, scale * 0.23, tNow, P, excite, breathe, ringColor, damage, dt);
  glowOff(ctx);
}

function drawDrone(ctx, view, game, P, tNow) {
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
  // Векторный дрон: корпус-ромб + панели + мигающий маяк.
  const s = view.scale * 0.03;
  const bob = Math.sin(tNow * 2.2) * view.scale * 0.008;
  ctx.save();
  ctx.translate(p.sx, p.sy + bob);
  glowOn(ctx, P.accent, 8);
  ctx.beginPath();
  ctx.moveTo(0, -s);
  ctx.lineTo(s * 0.7, 0);
  ctx.lineTo(0, s);
  ctx.lineTo(-s * 0.7, 0);
  ctx.closePath();
  ctx.fillStyle = P.panel;
  ctx.fill();
  ctx.strokeStyle = P.accent;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = withAlpha(P.accent, 0.25);
  ctx.strokeStyle = withAlpha(P.accent, 0.8);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.rect(-s * 2.2, -s * 0.35, s * 1.2, s * 0.7);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.rect(s * 1.0, -s * 0.35, s * 1.2, s * 0.7);
  ctx.fill();
  ctx.stroke();
  const blink = 0.5 + 0.5 * Math.sin(tNow * 6);
  ctx.beginPath();
  ctx.arc(0, -s * 0.1, s * 0.22, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.globalAlpha = 0.4 + 0.6 * blink;
  ctx.fill();
  ctx.globalAlpha = 1;
  glowOff(ctx);
  ctx.restore();
}

function drawMob(ctx, view, m, tNow, P, appear = 1) {
  // Spawn scale-in: моб «вырастает» из портала за 0.25с.
  const shape = MOB_SHAPES[m.type] || MOB_SHAPES.doom;
  const R = shape.r * view.scale * (0.4 + 0.6 * appear);
  const rx = R;
  const ry = R * (shape.ry ?? 1);
  const hue = hueColor(P, shape.hue);
  const bob = Math.sin(tNow * (shape.bobHz || 3) + m.id) * view.scale * 0.02;
  const ground = project(view, m.x, m.y, 0);
  const core = project(view, 0, 0, 0);
  // Аура босса: золотое свечение на полу под мобом.
  if (m.type === "boss") {
    const auraR = R * (1.35 + 0.06 * Math.sin(tNow * 4));
    ctx.beginPath();
    ctx.ellipse(ground.sx, ground.sy, auraR, auraR * 0.45, 0, 0, Math.PI * 2);
    ctx.fillStyle = P.gold;
    ctx.globalAlpha = 0.1;
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  // Тень на полу арены.
  ctx.beginPath();
  ctx.ellipse(ground.sx, ground.sy, R * 0.85, R * 0.85 * 0.45, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.fill();
  // Ориентация: doom — вершиной к ядру; boss — медленное вращение.
  let rot = 0;
  if (shape.aim) {
    rot = Math.atan2(core.sy - ground.sy, core.sx - ground.sx);
  } else if (shape.spin) {
    rot = tNow * shape.spin;
  } else if (m.type === "noise") {
    rot = Math.PI / 4; // экран-«телевизор»: сторона к зрителю
  }
  // «Обмякший» sloth: тяжёлый медленный воббл-сквош.
  let sx = 1;
  let sy = 1;
  if (shape.sag) {
    const w = Math.sin(tNow * 1.3 + m.id * 2.1);
    sx = 1 + 0.05 * w;
    sy = 1 - 0.06 * w;
  }
  // Джус-сквош: сплющивание 15% за 150мс после падения hp (реестр по id).
  const hitAt = mobHitAt.get(m.id);
  if (hitAt !== undefined) {
    const age = tNow - hitAt;
    if (age >= 0 && age < SQUASH_T) {
      const k = 1 - age / SQUASH_T;
      sx *= 1 + SQUASH * k;
      sy *= 1 - SQUASH * k;
    }
  }
  const gy = ground.sy - R * 0.95 - bob;
  ctx.save();
  ctx.translate(ground.sx, gy);
  ctx.scale(sx, sy);
  ctx.beginPath();
  if (shape.kind === "star") {
    tracePoly(ctx, spikyVertices(0, 0, R, R * shape.inner, shape.spikes, rot - Math.PI / 2));
  } else {
    traceRounded(ctx, roundedPolyVertices(0, 0, rx, ry, shape.sides, rot), shape.roundness);
  }
  // Тело: панель + tint цвета типа.
  ctx.fillStyle = P.panel;
  ctx.fill();
  ctx.fillStyle = withAlpha(hue, 0.16);
  ctx.fill();
  // Неоновый контур.
  glowOn(ctx, hue, 9);
  ctx.strokeStyle = hue;
  ctx.lineWidth = 1.6;
  ctx.lineJoin = "round";
  ctx.stroke();
  glowOff(ctx);
  // Ядро-точка в центре.
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(1.2, R * 0.12), 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.globalAlpha = 0.75;
  ctx.fill();
  ctx.globalAlpha = 1;
  // Акценты типа.
  if (shape.sag) {
    // «Панцирь» танка: внутренняя линия скрошленного полигона.
    ctx.beginPath();
    traceRounded(ctx, roundedPolyVertices(0, 0, rx * 0.62, ry * 0.62, shape.sides, rot), shape.roundness);
    ctx.strokeStyle = withAlpha(hue, 0.4);
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  if (shape.tail) {
    // Мысли: пузырочки позади (от ядра).
    const away = Math.atan2(ground.sy - core.sy, ground.sx - core.sx);
    ctx.strokeStyle = withAlpha(hue, 0.6);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(Math.cos(away) * R * 1.2, Math.sin(away) * R * 1.2, R * 0.2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(Math.cos(away) * R * 1.7 + R * 0.1, Math.sin(away) * R * 1.7, R * 0.12, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (shape.scan) {
    // Шум: «строчки» экрана с фликером.
    const flick = 0.25 + 0.2 * Math.sin(tNow * 13 + m.id * 3.7);
    ctx.strokeStyle = withAlpha(hue, flick + 0.25);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-rx * 0.6, -ry * 0.32);
    ctx.lineTo(rx * 0.6, -ry * 0.32);
    ctx.moveTo(-rx * 0.6, ry * 0.32);
    ctx.lineTo(rx * 0.6, ry * 0.32);
    ctx.stroke();
  }
  if (m.type === "boss") {
    // Босс: внутреннее кольцо.
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.42, 0, Math.PI * 2);
    ctx.strokeStyle = withAlpha(hue, 0.5);
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  ctx.restore();
  // HP-бар: скруглённый трек + цветное заполнение.
  const bw = Math.max(22, R * 1.7);
  const bh = 4;
  const bx = ground.sx - bw / 2;
  const by = gy - Math.max(rx, ry) - 9;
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

export function drawScene(ctx, view, game, fx, tNow, P, colors) {
  glowBudget = GLOW_CAP;
  // dt и реакция на урон ядра (падение клеток — без новых событий).
  const dt = lastBrainNow < 0 ? 0 : Math.min(0.1, Math.max(0, tNow - lastBrainNow));
  lastBrainNow = tNow;
  if (lastCells === null || game.cells > lastCells) lastCells = game.cells;
  if (game.cells < lastCells) damageT = 0.6;
  lastCells = game.cells;
  damageT = Math.max(0, damageT - dt);
  const damage = damageT / 0.6;
  // «Возбуждение» мозга: активные лучи усиливают дыхание и гало.
  let beams = 0;
  for (const p of fx.particles) if (p.kind === "beam") beams++;
  const excite = Math.min(1, beams / 3);
  drawFireRadius(ctx, view, game, tNow, P);
  drawSpokes(ctx, view, game, tNow, colors);
  drawPedestal(ctx, view, game, tNow, P, excite, damage, dt, colors);
  drawDrone(ctx, view, game, P, tNow);
  // Мобы: сортировка по глубине — задние рисуются первыми.
  // Spawn scale-in: время первого кадра каждого id (модульный реестр).
  const nowSeen = new Set();
  const sorted = [...game.mobs].sort((a, b) => depth(a.x, a.y) - depth(b.x, b.y));
  for (const m of sorted) {
    nowSeen.add(m.id);
    if (!mobFirstSeen.has(m.id)) mobFirstSeen.set(m.id, tNow);
    // Падение hp с прошлого кадра → запуск сквоша (без событий).
    const prevHp = mobHp.get(m.id);
    if (prevHp !== undefined && m.hp < prevHp) mobHitAt.set(m.id, tNow);
    mobHp.set(m.id, m.hp);
    const age = tNow - mobFirstSeen.get(m.id);
    const appear = Math.min(1, age / 0.25);
    drawMob(ctx, view, m, tNow, P, appear);
  }
  for (const id of mobFirstSeen.keys()) {
    if (!nowSeen.has(id)) {
      mobFirstSeen.delete(id);
      mobHp.delete(id);
      mobHitAt.delete(id);
    }
  }
  drawParticles(ctx, view, fx, P);
}
