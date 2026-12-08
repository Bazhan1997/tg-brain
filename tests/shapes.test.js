import test from "node:test";
import assert from "node:assert/strict";
import {
  withAlpha,
  cubicPoints,
  samplePolyline,
  roundedPolyVertices,
  spikyVertices,
  BRAIN_OUTLINE,
  BRAIN_FOLDS,
  MOB_SHAPES,
} from "../src/shapes.js";
import { MOB_BASE } from "../src/waves.js";

test("shapes: withAlpha — hex → rgba с точными каналами", () => {
  assert.equal(withAlpha("#4dd7e6", 0.5), "rgba(77,215,230,0.5)");
  assert.equal(withAlpha("#000000", 1), "rgba(0,0,0,1)");
  assert.equal(withAlpha("#ffffff", 0), "rgba(255,255,255,0)");
});

test("shapes: withAlpha — alpha зажимается в [0,1]", () => {
  assert.equal(withAlpha("#ff5470", 2), "rgba(255,84,112,1)");
  assert.equal(withAlpha("#ff5470", -1), "rgba(255,84,112,0)");
});

test("shapes: withAlpha — не-hex безопасный белый (как hexA в render.js)", () => {
  assert.equal(withAlpha("rgb(1,2,3)", 0.5), "rgba(255,255,255,0.5)");
  assert.equal(withAlpha("red", 1), "rgba(255,255,255,1)");
});

test("shapes: cubicPoints — концы и середина кубической кривой Безье", () => {
  const pts = cubicPoints([0, 0], [1, 0], [0, 1], [1, 1], 4);
  assert.equal(pts.length, 5);
  assert.deepEqual(pts[0], [0, 0]);
  assert.deepEqual(pts[4], [1, 1]);
  // t=0.5 симметрична: x = 3*0.25*0.5*1 + 3*0.5*0.25*0 + 0.125 = 0.5.
  assert.ok(Math.abs(pts[2][0] - 0.5) < 1e-9);
  assert.ok(Math.abs(pts[2][1] - 0.5) < 1e-9);
});

test("shapes: cubicPoints — несимметричная точка t=0.25", () => {
  const pts = cubicPoints([0, 0], [1, 0], [0, 1], [1, 1], 4);
  // x(0.25) = 3*0.5625*0.25*1 + 0 + 0.015625 = 0.4375
  assert.ok(Math.abs(pts[1][0] - 0.4375) < 1e-9);
  // y(0.25) = 0 + 3*0.75*0.0625*1 + 0.015625 = 0.15625
  assert.ok(Math.abs(pts[1][1] - 0.15625) < 1e-9);
});

test("shapes: samplePolyline — концы, середина, кламп", () => {
  const line = [[0, 0], [10, 0]];
  assert.deepEqual(samplePolyline(line, 0), [0, 0]);
  assert.deepEqual(samplePolyline(line, 1), [10, 0]);
  assert.deepEqual(samplePolyline(line, 0.5), [5, 0]);
  assert.deepEqual(samplePolyline(line, -3), [0, 0]);
  assert.deepEqual(samplePolyline(line, 7), [10, 0]);
});

test("shapes: samplePolyline — неравномерные сегменты взвешены по длине", () => {
  const l = [[0, 0], [1, 0], [1, 9]]; // сегменты 1 и 9, итог 10
  // t=0.5 → путь 5: целиком в первом сегменте (1), остаток 4 во втором.
  assert.deepEqual(samplePolyline(l, 0.5), [1, 4]);
});

test("shapes: roundedPolyVertices — count, эллипс, rotation", () => {
  const v = roundedPolyVertices(0, 0, 2, 1, 4, 0);
  assert.equal(v.length, 4);
  assert.deepEqual(v[0], [2, 0]);
  assert.ok(Math.abs(v[1][0] - 0) < 1e-9 && Math.abs(v[1][1] - 1) < 1e-9);
  const r = roundedPolyVertices(0, 0, 1, 1, 3, Math.PI / 2);
  assert.ok(Math.abs(r[0][0] - 0) < 1e-9 && Math.abs(r[0][1] - 1) < 1e-9);
});

test("shapes: spikyVertices — чередование наружного/внутреннего радиуса", () => {
  const v = spikyVertices(0, 0, 1, 0.5, 4, 0);
  assert.equal(v.length, 8);
  for (let k = 0; k < 8; k++) {
    const d = Math.hypot(v[k][0], v[k][1]);
    const want = k % 2 === 0 ? 1 : 0.5;
    assert.ok(Math.abs(d - want) < 1e-9, `k=${k} d=${d}`);
  }
});

test("shapes: BRAIN_OUTLINE — замкнутый путь из кубических Безье в bbox", () => {
  assert.ok(Array.isArray(BRAIN_OUTLINE.segments) && BRAIN_OUTLINE.segments.length >= 6);
  assert.deepEqual(BRAIN_OUTLINE.start, BRAIN_OUTLINE.segments[BRAIN_OUTLINE.segments.length - 1].slice(4));
  for (const s of BRAIN_OUTLINE.segments) {
    assert.equal(s.length, 6);
    for (const n of s) assert.ok(Number.isFinite(n));
  }
  const xs = [BRAIN_OUTLINE.start[0], ...BRAIN_OUTLINE.segments.flat().filter((_, i) => i % 2 === 0)];
  const ys = [BRAIN_OUTLINE.start[1], ...BRAIN_OUTLINE.segments.flat().filter((_, i) => i % 2 === 1)];
  for (const x of xs) assert.ok(Math.abs(x) <= 1.1, `x=${x}`);
  for (const y of ys) assert.ok(Math.abs(y) <= 1.1, `y=${y}`);
});

test("shapes: BRAIN_FOLDS — полилинии складок внутри силуэта", () => {
  assert.ok(BRAIN_FOLDS.length >= 4);
  for (const fold of BRAIN_FOLDS) {
    assert.ok(fold.points.length >= 6);
    for (const [x, y] of fold.points) {
      assert.ok(Number.isFinite(x) && Number.isFinite(y));
      assert.ok(Math.abs(x) <= 1.0 && Math.abs(y) <= 1.0, `fold point ${x},${y}`);
    }
  }
});

test("shapes: MOB_SHAPES — ключи совпадают с MOB_BASE", () => {
  assert.deepEqual(Object.keys(MOB_SHAPES).sort(), Object.keys(MOB_BASE).sort());
});

test("shapes: MOB_SHAPES — параметры в валидных диапазонах", () => {
  for (const [type, s] of Object.entries(MOB_SHAPES)) {
    assert.ok(["poly", "star"].includes(s.kind), type);
    assert.ok(s.r > 0 && s.r < 0.5, `${type}.r`);
    assert.ok(typeof s.hue === "string" && s.hue.length > 0, `${type}.hue`);
    if (s.kind === "poly") {
      assert.ok(Number.isInteger(s.sides) && s.sides >= 3, `${type}.sides`);
      assert.ok(s.roundness >= 0 && s.roundness <= 0.5, `${type}.roundness`);
    } else {
      assert.ok(Number.isInteger(s.spikes) && s.spikes >= 5, `${type}.spikes`);
      assert.ok(s.inner > 0 && s.inner < 1, `${type}.inner`);
    }
  }
});
