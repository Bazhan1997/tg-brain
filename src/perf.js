// Чистая машина состояний качества рендера (Pass 3 «джус+перф»).
// Тиры: 2 = аддитивные спрайты + даунсэмпл-bloom; 1 = только спрайты;
// 0 = всё выключено. Гистерезис: просадка fps<50 держится 5с → тир вниз;
// восстановление fps>58 держится 30с → тир вверх. Средний диапазон таймеры
// сбрасывает. Без DOM и без времени: время передаёт вызывающая сторона.

export const BELOW_FPS = 50; // порог просадки
export const ABOVE_FPS = 58; // порог восстановления
export const DROP_AFTER = 5; // сек просадки до снижения тира
export const RAISE_AFTER = 30; // сек восстановления до повышения тира
export const MAX_TIER = 2;

const EPS = 1e-9; // защита от накопления ошибки float при шагах 0.1с

export function createGate() {
  return { tier: MAX_TIER, belowTimer: 0, aboveTimer: 0 };
}

// Шаг машины: fps — измеренный за кадр, dt — длительность кадра в секундах.
// Возвращает текущий тир.
export function perfStep(st, fps, dt) {
  if (fps < BELOW_FPS) {
    st.aboveTimer = 0;
    st.belowTimer += dt;
    while (st.belowTimer >= DROP_AFTER - EPS && st.tier > 0) {
      st.belowTimer -= DROP_AFTER;
      st.tier -= 1;
    }
    if (st.tier === 0) st.belowTimer = 0;
  } else if (fps > ABOVE_FPS) {
    st.belowTimer = 0;
    st.aboveTimer += dt;
    while (st.aboveTimer >= RAISE_AFTER - EPS && st.tier < MAX_TIER) {
      st.aboveTimer -= RAISE_AFTER;
      st.tier += 1;
    }
    if (st.tier === MAX_TIER) st.aboveTimer = 0;
  } else {
    // Средний диапазон: ни один порог не достигнут — таймеры сбрасываются.
    st.belowTimer = 0;
    st.aboveTimer = 0;
  }
  return st.tier;
}
