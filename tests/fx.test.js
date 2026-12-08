import test from "node:test";
import assert from "node:assert/strict";
import { createFx, applyEvents, FX_CAP } from "../src/fx.js";

test("fx: emit создаёт живую частицу; update умертвляет", () => {
  const fx = createFx();
  fx.emit("spark", 0.2, 0.1);
  assert.equal(fx.particles.length, 1);
  assert.ok(fx.particles[0].life > 0);
  for (let i = 0; i < 200; i++) fx.update(0.05);
  assert.equal(fx.particles.length, 0);
});

test("fx: ring растёт, float поднимается", () => {
  const fx = createFx();
  fx.emit("ring", 0, 0);
  fx.emit("float", 0.3, 0.3);
  const ring = fx.particles[0];
  const float = fx.particles[1];
  fx.update(0.5);
  assert.ok(ring.r > 0);
  assert.ok(float.z > 0);
});

test("fx: cap — поток не переполняет память", () => {
  const fx = createFx();
  for (let i = 0; i < FX_CAP + 100; i++) fx.emit("spark", 0, 0);
  assert.equal(fx.particles.length, FX_CAP);
});

test("fx: applyEvents — hit/kill/coreHit/bossKill мапятся", () => {
  const fx = createFx();
  applyEvents(fx, [{ type: "hit", x: 0.2, y: 0, crit: false }], { perks: [] });
  assert.equal(fx.particles.filter((p) => p.kind === "beam").length, 1);
  assert.equal(fx.particles.filter((p) => p.kind === "spark").length, 4);
  applyEvents(fx, [{ type: "kill", mobType: "doom", x: 0.3, y: 0 }], { perks: [] });
  const float = fx.particles.find((p) => p.kind === "float");
  assert.ok(float, "нет всплывашки золота");
  assert.equal(float.text, "+5⚡");
  assert.equal(fx.particles.filter((p) => p.kind === "ring").length, 1, "kill даёт кольцо");
  applyEvents(fx, [{ type: "coreHit", dmg: 3, x: 0.1, y: 0 }], { perks: [] });
  assert.equal(fx.particles.filter((p) => p.kind === "ring").length, 2, "coreHit — второе кольцо");
  applyEvents(fx, [{ type: "bossKill", x: 0, y: 0 }], { perks: [] });
  assert.ok(fx.particles.filter((p) => p.kind === "burst").length >= 10);
  const n = fx.particles.length;
  applyEvents(fx, [{ type: "waveEnd", wave: 1 }], { perks: [] });
  assert.equal(fx.particles.length, n, "неизвестное событие не создаёт частиц");
});

test("fx: clear опустошает", () => {
  const fx = createFx();
  fx.emit("burst", 0, 0);
  fx.clear();
  assert.equal(fx.particles.length, 0);
});