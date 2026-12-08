// ДАННЫЕ темы: имена, эмодзи, описания. Механика (game/combat/waves) от
// них не зависит — сменить скин можно, не трогая логику.

// Палитра «неон-биосинапс»: fallback-каналы для Telegram themeParams.
// Каждый канал themeParams мержится поверх fallback: tp.<color_key> ?? FB.<key>.
const FB = {
  bg: "#0b1020",
  panel: "#141b2e",
  text: "#e8ecf4",
  hint: "#7d8aa0",
  accent: "#4dd7e6",
  glowA: "#4dd7e6",
  glowB: "#e668c7",
  danger: "#ff5470",
  success: "#43d98b",
  gold: "#ffd166",
};

// Чистая функция: themeParams (или {}) → полная палитра. Без DOM.
export function paletteFor(tp) {
  const p = tp || {};
  return {
    bg: p.bg_color ?? FB.bg,
    panel: p.secondary_bg_color ?? FB.panel,
    text: p.text_color ?? FB.text,
    hint: p.hint_color ?? FB.hint,
    accent: p.link_color ?? FB.accent,
    glowA: p.link_color ?? FB.glowA,
    glowB: FB.glowB,
    danger: FB.danger,
    success: FB.success,
    gold: FB.gold,
  };
}

export const THEME = {
  title: "Оборона мозга",
  brain: "🧠",
  currency: { name: "дофамин", emoji: "⚡" },
  cells: { name: "нервные клетки" },
  mobs: {
    doom: { emoji: "📱", name: "Doomscrolling", desc: "базовая волна шума" },
    thought: { emoji: "💭", name: "Навязчивые мысли", desc: "рой: пачками по три" },
    sloth: { emoji: "🦥", name: "Прокрастинация", desc: "танк: медленно, но больно" },
    noise: { emoji: "📺", name: "Фоновый шум", desc: "лечит других мобов" },
    boss: { emoji: "🌪️", name: "Выгорание", desc: "босс каждой 5-й волны" },
  },
  stats: {
    clarity: { emoji: "⚔️", name: "Ясность", desc: "урон выстрела" },
    focus: { emoji: "⏱️", name: "Фокус", desc: "темп стрельбы" },
    radius: { emoji: "🎯", name: "Радиус", desc: "радиус атаки" },
  },
  perks: {
    chain: { emoji: "⚡", name: "Цепная молния", desc: "выстрел прыгает на +2 цели (60% урона)" },
    splash: { emoji: "💦", name: "Синаптический всплеск", desc: "40% урона вокруг цели" },
    lifesteal: { emoji: "🩸", name: "Дофаминовый голод", desc: "+1 нервная клетка за килл" },
    slow: { emoji: "🐌", name: "Туман в голове", desc: "мобы в ауре −25% скорости" },
    shield: { emoji: "🛡️", name: "Ментальный щит", desc: "урон ядру −20%" },
    crit: { emoji: "🎯", name: "Критическое озарение", desc: "15% шанс ×3 урона" },
    gold: { emoji: "💰", name: "Трудотерапия", desc: "+30% дофамина за килл" },
    drone: { emoji: "🛰️", name: "Орбитальная мысль", desc: "дрон бьёт по мобам вокруг" },
  },
  shareText(wave) {
    return `🧠 Продержался(ась) ${wave} волн в «Обороне мозга». А твой — сколько?`;
  },
};