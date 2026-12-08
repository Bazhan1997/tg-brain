// «Импульс 2» — черновой скелет оболочки (Task 9): rAF + resize + ввод,
// для визуальной отладки рендера. Заменяется полноценной оболочкой (Task 10).

import { createGame, tap, tick, setBounds } from "./game.js?v=1";
import { draw } from "./render.js?v=1";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

let cssW = 0;
let cssH = 0;

function measure() {
  cssW = window.innerWidth;
  cssH = window.innerHeight;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
measure();
// Игра создаётся ПОСЛЕ первого measure: мир и позиция мозга зависят от
// размеров экрана (setBounds в полёте не пересчитывает gapY/flight.y).
const g = createGame({ width: cssW, height: cssH });

function resize() {
  measure();
  setBounds(g, cssW, cssH);
}
window.addEventListener("resize", resize);

let last = performance.now();
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  tick(g, dt, now);
  draw(ctx, g, { w: cssW, h: cssH });
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

canvas.addEventListener("pointerdown", () => tap(g, performance.now()));
window.__flappy2 = { game: () => g }; // отладочный хук (как ?dev у flappy)
