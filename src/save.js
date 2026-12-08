// Сериализация сейва партии и рекорда для localStorage. Чистые функции:
// доступ к localStorage — дело main.js. Битый/чужой сейв → null → новая игра.

export const SAVE_KEY = "bequite-brain-save";
export const BEST_KEY = "bequite-brain-best";
export const SAVE_VERSION = 1;

function isPlainObject(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function validSnapshot(s) {
  if (!isPlainObject(s)) return false;
  if (typeof s.seed !== "number" || !Number.isFinite(s.seed)) return false;
  if (!Number.isInteger(s.wave) || s.wave < 1) return false;
  if (typeof s.dopamine !== "number" || !Number.isFinite(s.dopamine) || s.dopamine < 0) return false;
  if (typeof s.cells !== "number" || !Number.isFinite(s.cells)) return false;
  if (!isPlainObject(s.stats)) return false;
  for (const stat of ["clarity", "focus", "radius"]) {
    if (!Number.isInteger(s.stats[stat]) || s.stats[stat] < 1) return false;
  }
  if (!Array.isArray(s.perks) || !s.perks.every((p) => typeof p === "string")) return false;
  return true;
}

export function encodeSave(snapshot) {
  return JSON.stringify({ version: SAVE_VERSION, ...snapshot });
}

export function decodeSave(raw) {
  if (typeof raw !== "string") return null;
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isPlainObject(parsed) || parsed.version !== SAVE_VERSION) return null;
  const { version, ...snapshot } = parsed;
  if (!validSnapshot(snapshot)) return null;
  return { version, ...snapshot };
}

export function encodeBest(wave) {
  return String(wave);
}

export function decodeBest(raw) {
  if (typeof raw !== "string") return null;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1) return null;
  return n;
}