// Изометрическая проекция игрового плана (юнит-круг радиуса 1) в экран.
// Чистые функции: без DOM и состояния. 2:1-изометрия: isoY = isoX / 2.

export function viewFor(width, height) {
  const scale = Math.min(width, height) * 0.33;
  return {
    cx: width / 2,
    cy: height / 2 + Math.min(width, height) * 0.05,
    isoX: scale,
    isoY: scale / 2,
    scale,
    w: width,
    h: height,
  };
}

export function project(view, x, y, z = 0) {
  return {
    sx: view.cx + (x - y) * view.isoX,
    sy: view.cy + (x + y) * view.isoY - z,
  };
}

// Больнее = ближе к камере (рисовать позже).
export function depth(x, y) {
  return x + y;
}

// Габариты эллипса, куда проецируется круг радиуса 1 в плане.
export function arenaEllipse(view) {
  return { rx: Math.SQRT2 * view.isoX, ry: Math.SQRT2 * view.isoY };
}