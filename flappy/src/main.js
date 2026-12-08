// «Импульс» — браузерная оболочка: rAF-цикл, dpr-масштаб, ввод, рекорд.
// Игровая логика — в чистых модулях physics/world/collision/game.

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

// Логика живёт в CSS-пикселях; канвас масштабируется через dpr.
let cssW = 0;
let cssH = 0;

function resize() {
  cssW = canvas.clientWidth;
  cssH = canvas.clientHeight;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

window.addEventListener("resize", resize);
resize();

let last = performance.now();

function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05); // кламп спайков (свёрнутая вкладка)
  last = now;

  ctx.fillStyle = "#0a0e1c";
  ctx.fillRect(0, 0, cssW, cssH);

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);