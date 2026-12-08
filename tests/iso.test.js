import test from "node:test";
import assert from "node:assert/strict";
import { viewFor, project, depth, arenaEllipse } from "../src/iso.js";

test("iso: viewFor — арена влезает в портрет и альбом с зазорами под HUD", () => {
  for (const [w, h] of [[390, 640], [390, 844], [844, 390], [1184, 958]]) {
    const v = viewFor(w, h);
    const e = arenaEllipse(v);
    assert.ok(e.rx <= w / 2 - 8, `${w}x${h}: rx ${e.rx}`);
    assert.ok(v.cy - e.ry >= 56, `${w}x${h}: верх под HUD`);
    assert.ok(v.cy + e.ry <= h - 76, `${w}x${h}: низ под стата-ряд`);
  }
});

test("iso: project — центр и оси", () => {
  const v = viewFor(400, 800);
  assert.equal(v.w, 400);
  assert.equal(v.h, 800);
  const c = project(v, 0, 0);
  assert.equal(c.sx, v.cx);
  assert.equal(c.sy, v.cy);
  const a = project(v, 1, 0);
  const b = project(v, 0, 1);
  assert.equal(a.sx - v.cx, v.isoX);
  assert.equal(b.sx - v.cx, -v.isoX);
  assert.equal(a.sy - v.cy, v.isoY);
  assert.equal(b.sy - v.cy, v.isoY);
  const up = project(v, 0, 0, 10);
  assert.equal(up.sy, v.cy - 10);
});

test("iso: depth — сортировка задняя-передняя", () => {
  assert.ok(depth(0.2, 0.3) > depth(0.1, 0.1));
  const mobs = [{ d: 0.0 }, { d: 0.9 }, { d: 0.4 }];
  const sorted = [...mobs].sort((a, b) => a.d - b.d);
  assert.deepEqual(sorted.map((m) => m.d), [0.0, 0.4, 0.9]);
});

test("iso: единичный круг проецируется внутрь arenaEllipse", () => {
  const v = viewFor(390, 844);
  const e = arenaEllipse(v);
  for (let i = 0; i < 16; i++) {
    const t = (i / 16) * Math.PI * 2;
    const p = project(v, Math.cos(t), Math.sin(t));
    assert.ok(Math.abs(p.sx - v.cx) <= e.rx + 1e-9);
    assert.ok(Math.abs(p.sy - v.cy) <= e.ry + 1e-9);
  }
});