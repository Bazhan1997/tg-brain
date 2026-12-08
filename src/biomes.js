// Чистая математика биомов тона арены (Pass 2 «мир»): цикл из трёх биомов
// каждые 5 волн (холодный → тёплый → багровый), кроссфейд смешиванием hex.
// Без DOM; рисует scene.js через переданные цвета.

export const BIOMES = [
  { name: "cold", rim: null, floor: "#4dd7e6", ring: "#4dd7e6" }, // null = канал темы P.glowA
  { name: "warm", rim: "#ffb454", floor: "#ff9e42", ring: "#ffd166" },
  { name: "crimson", rim: "#ff5470", floor: "#ff3d6e", ring: "#ff7a8a" },
];

// Индекс биома по номеру волны: цикл из трёх каждые 5 волн.
export function biomeIndexFor(wave) {
  return Math.floor((Math.max(1, Math.floor(wave)) - 1) / 5) % BIOMES.length;
}

export function hexToRgb(hex) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return [255, 255, 255];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex(rgb) {
  return (
    "#" +
    rgb
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0"))
      .join("")
  );
}

// Линейное смешивание двух hex; k зажимается в [0, 1].
export function mixHex(a, b, k) {
  const t = Math.max(0, Math.min(1, k));
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  return rgbToHex([
    A[0] + (B[0] - A[0]) * t,
    A[1] + (B[1] - A[1]) * t,
    A[2] + (B[2] - A[2]) * t,
  ]);
}

// Биом с разрешённой темой: rim null → P.glowA.
export function resolveBiome(b, P) {
  return { rim: b.rim ?? P.glowA, floor: b.floor, ring: b.ring };
}

// Кроссфейд между двумя биомами.
export function blendBiomes(A, B, k) {
  return {
    rim: mixHex(A.rim, B.rim, k),
    floor: mixHex(A.floor, B.floor, k),
    ring: mixHex(A.ring, B.ring, k),
  };
}
