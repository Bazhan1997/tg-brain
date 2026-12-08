import test from "node:test";
import assert from "node:assert/strict";
import {
  BIOMES,
  biomeIndexFor,
  hexToRgb,
  rgbToHex,
  mixHex,
  resolveBiome,
  blendBiomes,
} from "../src/biomes.js";
import { spokeFlow } from "../src/shapes.js";

test("biomes: BIOMES — три биома с hex-каналами", () => {
  assert.equal(BIOMES.length, 3);
  for (const b of BIOMES) {
    assert.ok(b.rim === null || /^#[0-9a-f]{6}$/i.test(b.rim));
    assert.ok(/^#[0-9a-f]{6}$/i.test(b.floor));
    assert.ok(/^#[0-9a-f]{6}$/i.test(b.ring));
  }
});

test("biomes: hexToRgb / rgbToHex —round-trip", () => {
  assert.deepEqual(hexToRgb("#4dd7e6"), [77, 215, 230]);
  assert.equal(rgbToHex([77, 215, 230]), "#4dd7e6");
  assert.equal(rgbToHex([0, 0, 0]), "#000000");
  assert.equal(rgbToHex(hexToRgb("#ff5470")), "#ff5470");
});

test("biomes: hexToRgb — не-hex безопасный белый", () => {
  assert.deepEqual(hexToRgb("rgb(1,2,3)"), [255, 255, 255]);
});

test("biomes: mixHex — середина, концы, кламп k", () => {
  assert.equal(mixHex("#000000", "#ffffff", 0.5), "#808080");
  assert.equal(mixHex("#ff0000", "#00ff00", 0), "#ff0000");
  assert.equal(mixHex("#ff0000", "#00ff00", 1), "#00ff00");
  assert.equal(mixHex("#ff0000", "#000000", 5), "#000000");
  assert.equal(mixHex("#ff0000", "#000000", -2), "#ff0000");
});

test("biomes: biomeIndexFor — цикл каждые 5 волн", () => {
  assert.equal(biomeIndexFor(1), 0);
  assert.equal(biomeIndexFor(5), 0);
  assert.equal(biomeIndexFor(6), 1);
  assert.equal(biomeIndexFor(10), 1);
  assert.equal(biomeIndexFor(11), 2);
  assert.equal(biomeIndexFor(15), 2);
  assert.equal(biomeIndexFor(16), 0);
  assert.equal(biomeIndexFor(0), 0); // защитный кламп
});

test("biomes: resolveBiome — rim null берётся из палитры", () => {
  const P = { glowA: "#00aaff" };
  assert.deepEqual(resolveBiome(BIOMES[0], P), { rim: "#00aaff", floor: "#4dd7e6", ring: "#4dd7e6" });
  const warm = resolveBiome(BIOMES[1], P);
  assert.equal(warm.rim, "#ffb454");
});

test("biomes: blendBiomes — концы совпадают с биомами", () => {
  const P = { glowA: "#00aaff" };
  const A = resolveBiome(BIOMES[0], P);
  const B = resolveBiome(BIOMES[2], P);
  assert.deepEqual(blendBiomes(A, B, 0), A);
  assert.deepEqual(blendBiomes(A, B, 1), B);
  const mid = blendBiomes(A, B, 0.5);
  assert.ok(/^#[0-9a-f]{6}$/i.test(mid.rim) && /^#[0-9a-f]{6}$/i.test(mid.floor));
});

test("shapes: spokeFlow — focus ускоряет, radius расширяет, alpha в капe", () => {
  const a = spokeFlow(0, 0);
  const b = spokeFlow(5, 0);
  const c = spokeFlow(5, 5);
  assert.ok(b.speed > a.speed);
  assert.ok(c.width > a.width);
  assert.ok(c.alpha > a.alpha);
  for (const f of [spokeFlow(0, 0), spokeFlow(10, 10), spokeFlow(99, 99)]) {
    assert.ok(f.speed > 0 && f.width > 0);
    assert.ok(f.alpha > 0 && f.alpha <= 0.4);
  }
});
