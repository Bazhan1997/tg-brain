// Система частиц: чистые данные + update(dt). Маппинг событий тика в частицы —
// applyEvents. Бюджет FX_CAP: при переполнении выбрасываются старые.
// Математика без DOM; отрисовка — дело scene.js.

import { MOB_BASE } from "./waves.js";
import { killGold } from "./combat.js";

export const FX_CAP = 300;

const LIFE = { spark: 0.4, burst: 0.7, ring: 0.8, float: 1.2, beam: 0.25 };

function rnd(a, b) {
  return a + Math.random() * (b - a);
}

export function createFx() {
  const fx = {
    particles: [],
    emit(kind, x, y, opts = {}) {
      const max = LIFE[kind] ?? 0.5;
      const p = {
        kind,
        x,
        y,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: max,
        max,
        r: kind === "ring" ? 0.05 : 0,
        text: "",
        hue: "",
        ...opts,
      };
      if (kind === "spark") {
        p.vx = rnd(-0.6, 0.6);
        p.vy = rnd(-0.6, 0.6);
        p.vz = rnd(0.1, 0.4);
      } else if (kind === "burst") {
        p.vx = rnd(-0.9, 0.9);
        p.vy = rnd(-0.9, 0.9);
        p.vz = rnd(0.3, 0.8);
      }
      fx.particles.push(p);
      while (fx.particles.length > FX_CAP) fx.particles.shift();
      return p;
    },
    update(dt) {
      const alive = [];
      for (const p of fx.particles) {
        p.life -= dt;
        if (p.life <= 0) continue;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        if (p.kind === "ring") p.r += (p.grow ?? 1.2) * dt;
        if (p.kind === "float") p.z += 0.4 * dt;
        alive.push(p);
      }
      fx.particles = alive;
    },
    clear() {
      fx.particles = [];
    },
  };
  return fx;
}

// События тика → частицы. Контракт событий не расширяется.
export function applyEvents(fx, events, game) {
  const hasGold = game.perks.includes("gold");
  for (const ev of events) {
    if (ev.type === "hit") {
      fx.emit("beam", 0, 0, { x2: ev.x, y2: ev.y, hue: ev.crit ? "gold" : "accent" });
      const n = ev.crit ? 7 : 4; // крит: плотнее искры
      for (let i = 0; i < n; i++) fx.emit("spark", ev.x, ev.y);
    } else if (ev.type === "kill") {
      fx.emit("ring", ev.x, ev.y, { hue: "accent", grow: 0.35, r: 0.02 });
      for (let i = 0; i < 6; i++) fx.emit("burst", ev.x, ev.y);
      const gold = killGold(MOB_BASE[ev.mobType].gold, { gold: hasGold });
      fx.emit("float", ev.x, ev.y, { text: "+" + Math.round(gold) + "⚡" });
    } else if (ev.type === "coreHit") {
      fx.emit("ring", 0, 0, { hue: "danger" });
      fx.emit("float", 0, -0.18, { text: "-" + ev.dmg + "❤", hue: "danger" });
    } else if (ev.type === "bossKill") {
      fx.emit("ring", ev.x, ev.y, { hue: "gold" });
      for (let i = 0; i < 10; i++) fx.emit("burst", ev.x, ev.y);
    }
  }
}