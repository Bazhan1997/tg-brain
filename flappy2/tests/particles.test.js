import test from "node:test";
import assert from "node:assert/strict";
import { createParticles, spawnBurst, spawnTrail, update } from "../src/particles.js";

test("spawnBurst: count частиц, у каждой life > 0", () => {
  const ps = createParticles();
  spawnBurst(ps, 100, 100, { count: 12 });
  assert.equal(ps.particles.length, 12);
  for (const p of ps.particles) assert.ok(p.life > 0);
});

test("update: life уменьшается на dt, умершие удаляются", () => {
  const ps = createParticles();
  spawnBurst(ps, 0, 0, { count: 2, life: 0.1 });
  update(ps, 0.05);
  assert.ok(Math.abs(ps.particles[0].life - 0.05) < 1e-9);
  update(ps, 0.05); // life ≤ 0 → все умерли
  assert.equal(ps.particles.length, 0);
});

test("кап: при переполнении вытесняется самое старое, длина ≤ max", () => {
  const ps = createParticles({ max: 5 });
  spawnBurst(ps, 0, 0, { count: 3 });
  spawnBurst(ps, 0, 0, { count: 3 });
  assert.equal(ps.particles.length, 5);
  spawnBurst(ps, 0, 0, { count: 3 });
  assert.equal(ps.particles.length, 5);
});

test("spawnTrail добавляет ровно одну мелкую частицу", () => {
  const ps = createParticles();
  spawnTrail(ps, 50, 50, "#22d3ee");
  assert.equal(ps.particles.length, 1);
  const p = ps.particles[0];
  assert.ok(p.size < 3, "меньше размера burst");
  assert.ok(p.life < 0.6, "короче жизни burst");
});
