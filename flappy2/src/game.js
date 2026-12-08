// Чистая стейт-машина «Импульс 2»: ready → playing → dead → (тап) → ready.
// Без DOM. Позиция мозга — flight.y; bird хранит x и r.
// Очки = комбо-множитель × двойник; щит/фаза спасают от удара с инвульном.

import { createFlight, flapFlight, stepFlight, PHYS } from "./physics.js?v=1";
import { createWorld, stepWorld, WORLD } from "./world.js?v=1";
import { checkHit } from "./collision.js?v=1";
import { createPowers, applyPowerup, activePowers } from "./powerups.js?v=1";
import { createCombo, registerPass, registerPickup } from "./combo.js?v=1";

const READY_Y = 0.45; // стартовая высота (доля высоты экрана)
const BIRD_R = 16;
const DEAD_TAP_DEBOUNCE_MS = 400; // тап-спам по трупам
const INVULN_MS = 500; // неуязвимость после спасения щитом/фазой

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
    powers: createPowers(),
    combo: createCombo(),
    invulnUntil: 0,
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
    Object.assign(g, fresh); // комбо/усиления сбрасываются вместе с миром
    return;
  }
  flapFlight(g.flight);
}

// Шаг игры. `now` — РЕАЛЬНОЕ время (мс): таймеры усилений и invuln не
// замедляются slow-mo'ом (dt домножается оболочкой отдельно).
// Возвращает события: scored{points,mult,leveled} | picked{pickupType} |
// shieldBreak | phaseUsed | died.
export function tick(g, dt, now) {
  if (g.phase !== "playing") return [];
  const pw = activePowers(g.powers, now);
  stepFlight(g.flight, dt, g.bird.r);
  const raw = stepWorld(g.world, { x: g.bird.x, y: g.flight.y }, dt, { magnet: pw.magnet });

  const events = [];
  for (const e of raw) {
    if (e.type === "scored") {
      const c = registerPass(g.combo);
      const points = c.mult * (pw.double ? 2 : 1);
      g.score += points;
      events.push({ type: "scored", points, mult: c.mult, leveled: c.leveled });
    } else if (e.type === "picked") {
      registerPickup(g.combo);
      applyPowerup(g.powers, e.pickupType, now);
      events.push({ type: "picked", pickupType: e.pickupType });
    }
  }

  if (now >= g.invulnUntil) {
    const view = { x: g.bird.x, y: g.flight.y, r: g.bird.r };
    const hit = checkHit(view, g.world.pipes, WORLD.pipeW, g.height);
    if (hit) {
      if (g.powers.charges.shield > 0) {
        g.powers.charges.shield -= 1;
        g.invulnUntil = now + INVULN_MS;
        if (hit.kind === "ground") g.flight.vy = PHYS.flapV; // отскок от пола
        events.push({ type: "shieldBreak" });
      } else if (g.powers.charges.phase > 0) {
        g.powers.charges.phase -= 1;
        g.invulnUntil = now + INVULN_MS;
        events.push({ type: "phaseUsed" });
      } else {
        g.phase = "dead";
        g.deadAt = now;
        events.push({ type: "died" });
      }
    }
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
