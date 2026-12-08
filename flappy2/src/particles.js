// Система частиц «Импульс 2»: чистые данные (без DOM) — шлейф полёта,
// всплески за очки/пикапы, взрыв при смерти. Кап по числу частиц:
// при переполнении вытесняется самая старая.

export function createParticles({ max = 300 } = {}) {
  return { particles: [], max };
}

function push(ps, p) {
  if (ps.particles.length >= ps.max) ps.particles.shift();
  ps.particles.push(p);
}

// Всплеск: count частиц в случайных направлениях с одинаковой скоростью.
export function spawnBurst(
  ps,
  x,
  y,
  { count = 12, speed = 180, life = 0.6, size = 3, color = "#22d3ee" } = {}
) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    push(ps, {
      x,
      y,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      life,
      maxLife: life,
      size,
      color,
    });
  }
}

// Шлейф: одна мелкая короткая частица за кадр.
export function spawnTrail(ps, x, y, color) {
  push(ps, {
    x,
    y,
    vx: (Math.random() - 0.5) * 40,
    vy: (Math.random() - 0.5) * 40,
    life: 0.35,
    maxLife: 0.35,
    size: 2,
    color,
  });
}

// Шаг: движение, лёгкий drag (фиксированный коэффициент за шаг), затухание,
// удаление умерших.
export function update(ps, dt) {
  const kept = [];
  for (const p of ps.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.98;
    p.vy *= 0.98;
    p.life -= dt;
    if (p.life > 0) kept.push(p);
  }
  ps.particles = kept;
}
