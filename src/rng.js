// Сеяный ГСЧ mulberry32: детерминированная последовательность [0,1) по сиду.
// Один сид → одна последовательность; используется всей игровой математикой
// (волны, криты, драфты) ради воспроизводимости ранов и резюма.
export function createRng(seed) {
  let a = seed >>> 0;

  function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  // Целое включительно [min, max].
  function int(min, max) {
    return min + Math.floor(next() * (max - min + 1));
  }

  // Случайный элемент; пустой список → undefined.
  function pick(list) {
    if (!list || list.length === 0) return undefined;
    return list[Math.floor(next() * list.length)];
  }

  function chance(p) {
    return next() < p;
  }

  return { next, int, pick, chance };
}