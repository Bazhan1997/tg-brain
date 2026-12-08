// Чистая геометрия векторных форм (Pass 1 «герой+стиль»): без DOM и canvas —
// только массивы точек и данные силуэта. Рендер в scene.js, тесты в
// tests/shapes.test.js. Нормализованные координаты мозга: x,y ∈ [-1, 1],
// y вниз (как в canvas).

// hex "#rrggbb" (или без #) → "rgba(r,g,b,a)"; alpha зажимается в [0, 1];
// не-hex — безопасный белый (та же политика, что hexA в render.js).
export function withAlpha(hex, a) {
  const al = Math.max(0, Math.min(1, a));
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return `rgba(255,255,255,${al})`;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${al})`;
}

// Кубическая кривая Безье: n отрезков → n+1 точек (включая концы).
export function cubicPoints(p0, c1, c2, p1, n) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const u = 1 - t;
    const x =
      u * u * u * p0[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * p1[0];
    const y =
      u * u * u * p0[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * p1[1];
    pts.push([x, y]);
  }
  return pts;
}

// Точка на ломаной по доле пути t ∈ [0, 1] (сегменты взвешены по длине).
export function samplePolyline(points, t) {
  const n = points.length;
  if (n === 0) return [0, 0];
  if (n === 1) return points[0].slice();
  let total = 0;
  const seg = [];
  for (let i = 1; i < n; i++) {
    const d = Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
    seg.push(d);
    total += d;
  }
  if (total === 0) return points[0].slice();
  let want = Math.max(0, Math.min(1, t)) * total;
  for (let i = 0; i < seg.length; i++) {
    if (want <= seg[i] || i === seg.length - 1) {
      const k = seg[i] === 0 ? 0 : want / seg[i];
      return [
        points[i][0] + (points[i + 1][0] - points[i][0]) * k,
        points[i][1] + (points[i + 1][1] - points[i][1]) * k,
      ];
    }
    want -= seg[i];
  }
  return points[n - 1].slice();
}

// Вершины правильного n-угольника на эллипсе (rx, ry — полуоси).
export function roundedPolyVertices(cx, cy, rx, ry, sides, rotation = 0) {
  const v = [];
  for (let i = 0; i < sides; i++) {
    const a = rotation + (i / sides) * Math.PI * 2;
    v.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]);
  }
  return v;
}

// Вершины «звезды»: 2*spikes точек, чередование наружного/внутреннего радиуса.
export function spikyVertices(cx, cy, rOut, rIn, spikes, rotation = 0) {
  const v = [];
  for (let k = 0; k < spikes * 2; k++) {
    const a = rotation + (k / (spikes * 2)) * Math.PI * 2;
    const r = k % 2 === 0 ? rOut : rIn;
    v.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return v;
}

// Силуэт мозга (вид сбоку, «лицом» вправо): замкнутый путь из кубических
// Безье. start — точка старта; каждая segment = [c1x, c1y, c2x, c2y, ex, ey];
// конец последней сегментации совпадает со start (замкнутость).
export const BRAIN_OUTLINE = {
  start: [0.2, 0.66],
  segments: [
    [0.14, 0.6, 0.1, 0.56, 0.02, 0.52], // ствол, левая сторона вверх
    [-0.15, 0.56, -0.3, 0.56, -0.45, 0.48], // низ назад (височная область)
    [-0.68, 0.42, -0.86, 0.24, -0.86, -0.02], // затылок
    [-0.86, -0.3, -0.72, -0.56, -0.46, -0.7], // задне-верх
    [-0.2, -0.84, 0.14, -0.86, 0.4, -0.74], // темек (теменная область)
    [0.64, -0.62, 0.8, -0.42, 0.82, -0.16], // лоб
    [0.84, 0.04, 0.74, 0.2, 0.56, 0.3], // спуск брови
    [0.44, 0.38, 0.36, 0.44, 0.32, 0.54], // перед-низ → правый край ствола
    [0.3, 0.62, 0.26, 0.68, 0.2, 0.66], // ствол → замыкание
  ],
};

// Складки (извилистые борозды) — ломаные для обводки и для импульсов.
function fold(p0, c1, c2, p1, n = 12) {
  return { points: cubicPoints(p0, c1, c2, p1, n) };
}

export const BRAIN_FOLDS = [
  fold([0.55, 0.1], [0.25, 0.18], [-0.05, 0.1], [-0.35, -0.05]), // латеральная
  fold([0.05, -0.7], [-0.05, -0.55], [-0.18, -0.35], [-0.15, -0.15]), // центральная
  fold([0.6, -0.3], [0.45, -0.18], [0.32, -0.3], [0.2, -0.45]), // лобная завитка
  fold([-0.55, -0.35], [-0.5, -0.48], [-0.42, -0.52], [-0.3, -0.5]), // теменная
  fold([0.3, 0.32], [0.12, 0.4], [-0.02, 0.36], [-0.12, 0.26]), // височная
  fold([-0.7, 0.1], [-0.6, 0.2], [-0.5, 0.24], [-0.4, 0.26]), // мозжечок 1
  fold([-0.66, 0.24], [-0.57, 0.32], [-0.49, 0.35], [-0.39, 0.37]), // мозжечок 2
  fold([-0.58, 0.37], [-0.51, 0.43], [-0.45, 0.44], [-0.37, 0.45]), // мозжечок 3
  fold([-0.42, 0.5], [-0.6, 0.38], [-0.72, 0.28], [-0.78, 0.12]), // граница мозжечка
  fold([-0.6, -0.15], [-0.45, -0.25], [-0.55, -0.35], [-0.4, -0.45]), // затылочная завитка
];

// Векторные формы мобов: единый язык (скруглённые неоновые полигоны),
// различия — оттенок (hue = канал палитры) и акценты. r — радиус в долях
// view.scale; ry — аспект (доля rx). aim — ориентация вершины к ядру;
// spin — вращение (рад/с); tail/scan/sag — акценты отрисовки.
export const MOB_SHAPES = {
  doom: { kind: "poly", r: 0.085, sides: 3, roundness: 0.15, ry: 1.0, hue: "glowA", aim: true, bobHz: 3.4 },
  thought: { kind: "poly", r: 0.07, sides: 6, roundness: 0.45, ry: 0.88, hue: "glowB", tail: true, bobHz: 3.0 },
  sloth: { kind: "poly", r: 0.13, sides: 6, roundness: 0.48, ry: 0.68, hue: "hint", sag: true, bobHz: 1.1 },
  noise: { kind: "poly", r: 0.095, sides: 4, roundness: 0.3, ry: 0.82, hue: "success", scan: true, bobHz: 2.2 },
  boss: { kind: "star", r: 0.17, spikes: 9, inner: 0.62, ry: 1.0, hue: "gold", spin: 0.35 },
};

// Ток энергии по спицам пола: статы → параметры потока. focus задаёт
// скорость импульсов (кругов/с от борта к ядру), radius — ширину и яркость.
export function spokeFlow(focusLv, radiusLv) {
  return {
    speed: 0.25 + focusLv * 0.06,
    width: 1 + radiusLv * 0.35,
    alpha: Math.min(0.4, 0.1 + radiusLv * 0.03),
  };
}
