// Аудио «Импульс 2»: синтез на Web Audio — ноль бинарных файлов.
// Чистые хелперы (freqFromSemi/PENTATONIC/arpSequence) тестируемы в node:test.
// createAudio() — браузерная обёртка; в node НЕ вызывается (модуль
// импортируется только оболочкой).

// Полутонов → герцы: s=9 → A4 = 440 Гц.
export function freqFromSemi(s) {
  return 440 * 2 ** ((s - 9) / 12);
}

// Минорная пентатоника от A (полутонные интервалы от тоники).
export const PENTATONIC = [0, 3, 5, 7, 10];

// Детерминированная последовательность полутонов (от тоники A; октава
// базовых нот задаётся оболочкой). Паттерн густеет с intensity 0..1:
// от редких нот к плотным арпеджио. Длина строго не убывает.
export function arpSequence(step, intensity) {
  const t = Math.min(1, Math.max(0, intensity));
  const len = 2 + Math.round(t * 6); // 2..8 нот
  const stride = 1 + Math.round(t * 2); // шаг по пентатонике: 1..3
  const oct = 1 + Math.round(t); // разброс октав: 1..2
  const out = [];
  for (let k = 0; k < len; k++) {
    const idx = step * stride + k * (2 + Math.round(t * 2));
    const deg = ((idx % 5) + 5) % 5;
    out.push(PENTATONIC[deg] + 12 * (Math.floor(idx / 5) % oct));
  }
  return out;
}

const SFX = {
  tap: { type: "square", freq: 660, dur: 0.06 },
  score: { type: "sine", from: 880, to: 1320, dur: 0.12 },
  pickup: { type: "triangle", arp: [0, 4, 7], noteDur: 0.05 },
  shieldBreak: { noise: true, dur: 0.2 },
  phaseUsed: { type: "sine", from: 440, to: 1760, dur: 0.2 },
  comboUp: { type: "sine", chord: [440, 660], dur: 0.25 },
  death: { type: "sawtooth", from: 440, to: 110, dur: 0.4 },
};

const MUSIC_GAIN = 0.05; // музыка тише SFX
const LOOKAHEAD_MS = 100; // интервал планировщика
const LOOKAHEAD_S = 0.2; // планирование на 200 мс вперёд

// Обёртка над Web Audio. До unlock() (первый user gesture) все методы —
// no-op без исключений. Mute — master gain 0; планировщик продолжает жить.
export function createAudio() {
  let actx = null;
  let master = null;
  let musicBus = null;
  let muted = false;
  let intensity = 0;
  let musicOn = false;
  let schedulerId = 0;
  let nextNoteTime = 0;
  let noteStep = 0;

  function ensure() {
    if (actx) return true;
    const AC = typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext);
    if (!AC) return false;
    actx = new AC();
    master = actx.createGain();
    master.gain.value = muted ? 0 : 1;
    master.connect(actx.destination);
    musicBus = actx.createGain();
    musicBus.gain.value = MUSIC_GAIN;
    musicBus.connect(master);
    return true;
  }

  function unlock() {
    if (!ensure()) return;
    if (actx.state === "suspended") actx.resume();
  }

  function env(gainNode, t0, dur, peak = 0.8) {
    const g = gainNode.gain;
    g.setValueAtTime(0.0001, t0);
    g.exponentialRampToValueAtTime(peak, t0 + Math.min(0.01, dur / 3));
    g.exponentialRampToValueAtTime(0.0001, t0 + dur);
  }

  function tone(type, f0, f1, t0, dur, dest, peak) {
    const osc = actx.createOscillator();
    const g = actx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t0);
    if (f1 != null && f1 !== f0) osc.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    env(g, t0, dur, peak);
    osc.connect(g);
    g.connect(dest);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noiseBurst(t0, dur, dest) {
    const len = Math.ceil(actx.sampleRate * dur);
    const buf = actx.createBuffer(1, len, actx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = actx.createBufferSource();
    src.buffer = buf;
    const g = actx.createGain();
    env(g, t0, dur, 0.6);
    src.connect(g);
    g.connect(dest);
    src.start(t0);
  }

  function sfx(name) {
    if (!actx || muted) return;
    const spec = SFX[name];
    if (!spec) return;
    const t0 = actx.currentTime;
    if (spec.noise) {
      noiseBurst(t0, spec.dur, master);
      return;
    }
    if (spec.chord) {
      for (const f of spec.chord) tone(spec.type, f, null, t0, spec.dur, master, 0.35);
      return;
    }
    if (spec.arp) {
      spec.arp.forEach((semi, i) => {
        tone(spec.type, freqFromSemi(9 + semi), null, t0 + i * spec.noteDur, spec.noteDur * 1.6, master, 0.5);
      });
      return;
    }
    tone(spec.type, spec.freq ?? spec.from, spec.to ?? null, t0, spec.dur, master, 0.6);
  }

  // Планировщик: arpSequence-ноты каждые 1/8 такта, темп 100+40*intensity BPM.
  function tickScheduler() {
    if (!actx || !musicOn) return;
    const bpm = 100 + 40 * intensity;
    const eighth = 30 / bpm; // 1/8 такта = 30/BPM секунд
    while (nextNoteTime < actx.currentTime + LOOKAHEAD_S) {
      const seq = arpSequence(noteStep, intensity);
      const note = seq[noteStep % seq.length];
      tone("triangle", freqFromSemi(9 + note), null, nextNoteTime, eighth * 0.9, musicBus, 0.9);
      nextNoteTime += eighth;
      noteStep++;
    }
  }

  function startMusic() {
    if (!actx || musicOn) return;
    musicOn = true;
    nextNoteTime = actx.currentTime + 0.05;
    noteStep = 0;
    schedulerId = setInterval(tickScheduler, LOOKAHEAD_MS);
  }

  function stopMusic() {
    musicOn = false;
    if (schedulerId) clearInterval(schedulerId);
    schedulerId = 0;
  }

  function setIntensity(x) {
    intensity = Math.min(1, Math.max(0, x));
  }

  function setMuted(b) {
    muted = !!b;
    if (master) master.gain.value = muted ? 0 : 1;
  }

  function dispose() {
    stopMusic();
    if (actx) actx.close();
    actx = null;
    master = null;
    musicBus = null;
  }

  return {
    unlock,
    sfx,
    setIntensity,
    setMuted,
    get muted() {
      return muted;
    },
    startMusic,
    stopMusic,
    dispose,
  };
}