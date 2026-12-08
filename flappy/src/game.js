// Чистая стейт-машина «Импульса»: ready → playing → dead → (тап) → ready.
// Без DOM. Вертикальная позиция мозга — единственная: flight.y.
// bird хранит только x и r; для коллизий собирается view {x, y: flight.y, r}.

import { createFlight, flapFlight, stepFlight } from "./physics.js";
import { createWorld, stepWorld, WORLD } from "./world.js";
import { checkDeath } from "./collision.js";

const READY_Y = 0.45; // стартовая высота (доля высоты экрана)
const BIRD_R = 16;
const DEAD_TAP_DEBOUNCE_MS = 400;

export function createGame({ width, height, rand = Math.random }) {
  const g = {
    phase: "ready",
    score: 0,
    deadAt: 0,
    width,
    height,
    rand,
    bird: { x: width * 0.3, r: BIRD_R },
    flight: createFlight(),
    world: createWorld({ width, height, rand }),
  };
  g.flight.y = height * READY_Y;
  return g;
}

export function tap(g, now) {
  if (g.phase === "ready") {
    g.phase = "playing";
  } else if (g.phase === "playing") {
    // полёт: тап = взлёт
  } else {
    if (now - g.deadAt < DEAD_TAP_DEBOUNCE_MS) return; // тап-спам по трупам
    const { width, height, rand } = g;
    const fresh = createGame({ width, height, rand });
    Object.assign(g, fresh);
    return;
  }
  flapFlight(g.flight);
}

// Шаг игры. Возвращает события [{ type: "scored" | "died" }].
export function tick(g, dt, now) {
  if (g.phase !== "playing") return [];
  stepFlight(g.flight, dt, g.bird.r);
  const events = stepWorld(g.world, g.bird.x, dt);
  g.score = g.world.score;
  const view = { x: g.bird.x, y: g.flight.y, r: g.bird.r };
  if (checkDeath(view, g.world.pipes, WORLD.pipeW, g.height)) {
    g.phase = "dead";
    g.deadAt = now;
    events.push({ type: "died" });
  }
  return events;
}

// Resize: границы обновляются на месте, ран не сбрасывается.
export function setBounds(g, width, height) {
  g.width = width;
  g.height = height;
  g.bird.x = width * 0.3;
  g.world.width = width;
  g.world.height = height;
}