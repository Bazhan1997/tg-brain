import test from "node:test";
import assert from "node:assert/strict";
import { paletteFor } from "../src/theme.js";

test("theme: paletteFor — fallback на все каналы при пустых tp", () => {
  const p = paletteFor({});
  for (const k of ["bg", "panel", "text", "hint", "accent", "glowA", "glowB", "danger", "success", "gold"]) {
    assert.ok(typeof p[k] === "string" && p[k].startsWith("#"), k);
  }
});

test("theme: paletteFor — частичный tp мержится с fallback", () => {
  const p = paletteFor({ bg_color: "#123456", text_color: "#ffffff" });
  assert.equal(p.bg, "#123456");
  assert.equal(p.text, "#ffffff");
  assert.ok(p.accent.startsWith("#"));
});

test("theme: paletteFor — полный tp не затирает fallback-акценты", () => {
  const p = paletteFor({ bg_color: "#000000", text_color: "#fff", hint_color: "#888", link_color: "#0af", secondary_bg_color: "#222" });
  assert.equal(p.bg, "#000000");
  assert.equal(p.accent, "#0af");
  assert.ok(p.glowA.startsWith("#"), true);
});