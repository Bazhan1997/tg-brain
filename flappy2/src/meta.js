// Мета «Импульс 2»: рекорд, топ-10, достижения, скины, дейлик. ЧИСТЫЙ модуль:
// storage — инъекция { getItem, setItem }; любое исключение storage не роняет
// игру — значения живут в памяти (meta._mem). Review Focus №4.

const KEYS = {
  best: "flappy2_best_v1",
  top: "flappy2_top_v1",
  stats: "flappy2_stats_v1",
  ach: "flappy2_ach_v1",
  skin: "flappy2_skin_v1",
  daily: "flappy2_daily_v1",
};

const DEFAULT_STATS = () => ({ runs: 0, pickups: 0, shieldBreaks: 0, maxMult: 1, dailyRuns: 0 });

// 9 достижений; cond получает (stats, best). Порядок массива = порядок
// выдачи в newAchievements.
export const ACHIEVEMENTS = [
  { id: "first_flight", title: "Первый вылет", cond: (s) => s.runs >= 1 },
  { id: "score_10", title: "Десяточка", cond: (_s, best) => best >= 10 },
  { id: "score_25", title: "Чайник", cond: (_s, best) => best >= 25 },
  { id: "score_50", title: "Полтинник", cond: (_s, best) => best >= 50 },
  { id: "score_100", title: "Сотня", cond: (_s, best) => best >= 100 },
  { id: "combo_max", title: "Максимальное комбо", cond: (s) => s.maxMult >= 4 },
  { id: "collector", title: "Коллекционер", cond: (s) => s.pickups >= 10 },
  { id: "guardian", title: "Опорник", cond: (s) => s.shieldBreaks >= 1 },
  { id: "daily_runner", title: "Ежедневник", cond: (s) => s.dailyRuns >= 1 },
];

// 5 скинов мозга. unlock: null (всегда) | { best: N } | { achievement: id }.
export const SKINS = [
  {
    id: "classic",
    name: "Классика",
    unlock: null,
    colors: { main: "#f472b6", glow: "#ec4899", fold: "#a855f7" },
  },
  {
    id: "aurora",
    name: "Аврора",
    unlock: { best: 25 },
    colors: { main: "#22d3ee", glow: "#0ea5e9", fold: "#818cf8" },
  },
  {
    id: "synthwave",
    name: "Синтвейв",
    unlock: { best: 50 },
    colors: { main: "#c084fc", glow: "#a855f7", fold: "#f472b6" },
  },
  {
    id: "plasma",
    name: "Плазма",
    unlock: { achievement: "combo_max" },
    colors: { main: "#34d399", glow: "#10b981", fold: "#fbbf24" },
  },
  {
    id: "golden",
    name: "Золотой",
    unlock: { best: 100 },
    colors: { main: "#fbbf24", glow: "#f59e0b", fold: "#fde68a" },
  },
];

// djb2-хеш строки → uint32 (детерминированный сид дейлика).
export function dailySeed(dateStr) {
  let h = 5381;
  for (let i = 0; i < dateStr.length; i++) {
    h = ((h * 33) ^ dateStr.charCodeAt(i)) >>> 0;
  }
  return h >>> 0;
}

// mulberry32 — детерминированный ГПСЧ [0,1) по uint32-сиду.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = (Math.imul(t ^ (t >>> 15), t | 1)) >>> 0;
    t = (t ^ (t + Math.imul(t ^ (t >>> 7), t | 61))) >>> 0;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Мета-состояние. storage может бросать (приватный режим) — тогда всё
// живёт в meta._mem и subsequent записи туда же.
export function createMeta({ storage }) {
  const mem = {};
  const read = (key) => {
    try {
      return storage.getItem(key);
    } catch {
      return mem[key] ?? null;
    }
  };
  const write = (key, value) => {
    mem[key] = value;
    try {
      storage.setItem(key, value);
    } catch {
      /* приватный режим — остаётся в памяти */
    }
  };

  const meta = {
    storage,
    _mem: mem,
    best: Number(read(KEYS.best)) || 0,
    top: safeJsonFrom(read(KEYS.top), []),
    stats: { ...DEFAULT_STATS(), ...safeJsonFrom(read(KEYS.stats), {}) },
    ach: safeJsonFrom(read(KEYS.ach), []),
    skin: read(KEYS.skin) || "classic",
    daily: safeJsonFrom(read(KEYS.daily), {}),
  };
  return meta;
}

function safeJsonFrom(raw, fallback) {
  if (raw == null || raw === "") return fallback;
  try {
    const val = JSON.parse(raw);
    return val == null ? fallback : val;
  } catch {
    return fallback;
  }
}

function persist(meta) {
  const w = (key, value) => {
    meta._mem[key] = value; // в памяти — как есть; в storage уйдёт строка
    try {
      meta.storage.setItem(key, value);
    } catch {
      /* память — достаточно */
    }
  };
  w(KEYS.best, meta.best);
  w(KEYS.top, JSON.stringify(meta.top));
  w(KEYS.stats, JSON.stringify(meta.stats));
  w(KEYS.ach, JSON.stringify(meta.ach));
  w(KEYS.skin, meta.skin);
  w(KEYS.daily, JSON.stringify(meta.daily));
}

// Прогон завершён: обновить best/top/stats и выдаить новые достижения.
export function recordRun(meta, { score, mult, pickups, shieldBreaks }) {
  const s = meta.stats;
  s.runs += 1;
  s.pickups += pickups || 0;
  s.shieldBreaks += shieldBreaks || 0;
  s.maxMult = Math.max(s.maxMult, mult || 1);

  const newBest = score > meta.best;
  if (newBest) meta.best = score;

  meta.top.push({ score, mult: mult || 1, date: new Date().toISOString().slice(0, 10) });
  meta.top.sort((a, b) => b.score - a.score);
  meta.top = meta.top.slice(0, 10);

  const newAchievements = [];
  for (const a of ACHIEVEMENTS) {
    if (meta.ach.includes(a.id)) continue;
    if (a.cond(s, meta.best)) {
      meta.ach.push(a.id);
      newAchievements.push(a.id);
    }
  }

  persist(meta);
  return { newBest, newAchievements, top: meta.top };
}

// Разлоченные скины на текущий момент.
export function unlockedSkins(meta) {
  return SKINS.filter((sk) => {
    if (!sk.unlock) return true;
    if (sk.unlock.best != null) return meta.best >= sk.unlock.best;
    if (sk.unlock.achievement != null) return meta.ach.includes(sk.unlock.achievement);
    return false;
  }).map((sk) => sk.id);
}

// Текущий скин с валидацией: битый или залоченный ключ → classic.
export function currentSkinId(meta) {
  return unlockedSkins(meta).includes(meta.skin) ? meta.skin : "classic";
}

// Выбрать скин (только разлоченный). true — применён и сохранён.
export function setSkin(meta, id) {
  if (!unlockedSkins(meta).includes(id)) return false;
  meta.skin = id;
  persist(meta);
  return true;
}

// Лучший результат дня.
export function dailyBest(meta, dateStr) {
  return Number(meta.daily[dateStr]) || 0;
}

// Засчитать результат дейлика: лучше прежнего — новый рекорд дня.
export function submitDaily(meta, dateStr, score) {
  const prev = dailyBest(meta, dateStr);
  const isRecord = score > prev;
  if (isRecord) {
    meta.daily[dateStr] = score;
    meta.stats.dailyRuns += 1;
    // достижение daily_runner проверяется общим проходом
    for (const a of ACHIEVEMENTS) {
      if (!meta.ach.includes(a.id) && a.cond(meta.stats, meta.best)) meta.ach.push(a.id);
    }
    persist(meta);
  }
  return { isRecord, best: Math.max(prev, score) };
}