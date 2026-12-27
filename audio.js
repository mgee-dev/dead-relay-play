let ctx, music, master;
export function audio(o) {
  if (!window.AudioContext) return;
  if (!ctx) {
    try {
      ctx = new AudioContext();
    } catch {
      return;
    }
    master = ctx.createGain();
    master.connect(ctx.destination);
    music = ctx.createGain();
    music.connect(master);
    for (const hz of [49, 49.32, 73.5, 98.15, 146.8]) {
      const osc = ctx.createOscillator();
      osc.frequency.value = hz;
      osc.connect(music);
      osc.start();
    }
  }
  ctx.resume().catch(() => {});
  master.gain.value = o.Master / 100;
  music.gain.value = o.Music / 2000;
}
function stopOnAbort(osc, signal) {
  if (!signal) return;
  const stop = () => osc.stop();
  signal.addEventListener("abort", stop, { once: true });
  osc.onended = () => signal.removeEventListener("abort", stop);
}
export function sound(o, deep = false, { signal, speed = 1 } = {}) {
  if (!ctx || signal?.aborted) return;
  const t = ctx.currentTime,
    g = ctx.createGain(),
    a = ctx.createOscillator();
  a.type = deep ? "triangle" : "sine";
  a.frequency.setValueAtTime(deep ? 170 : 780, t);
  a.frequency.exponentialRampToValueAtTime(deep ? 32 : 170, t + 0.09 / speed);
  g.gain.value = o.Effects / 300;
  g.gain.exponentialRampToValueAtTime(0.0001, t + (deep ? 0.65 : 0.12) / speed);
  a.connect(g);
  g.connect(master);
  a.start();
  a.stop(t + 1 / speed);
  stopOnAbort(a, signal);
}

export function pulseSound(o, hit, phase, { signal, speed = 1 } = {}) {
  if (!ctx || !o.Effects || ctx.state !== "running" || signal?.aborted) return;
  const blocked = hit.surge && !hit.loss;
  const energy = hit.amplified ? 1.34 : 1;
  const start = ctx.currentTime;
  function tone(type, from, to, duration, level, rise = 0.009) {
    duration /= speed;
    rise /= speed;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, start);
    osc.frequency.exponentialRampToValueAtTime(to, start + duration);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(
      (level * energy * o.Effects) / 100,
      start + rise,
    );
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain).connect(master);
    osc.start(start);
    osc.stop(start + duration);
    stopOnAbort(osc, signal);
  }
  if (phase === "charge") {
    tone("triangle", 85, hit.surge ? 295 : 212, 0.145, 0.081, 0.093);
  } else if (phase === "launch") {
    tone(
      hit.surge ? "triangle" : "sine",
      hit.surge ? 545 : 385,
      175,
      0.25,
      0.13,
    );
    if (hit.surge) tone("sawtooth", 970, 280, 0.115, 0.035);
  } else if (blocked) {
    tone("sine", 610, 218, 0.3, 0.17);
    tone("triangle", 905, 424, 0.17, 0.074);
  } else if (hit.surge) {
    tone("triangle", 156, 35, hit.amplified ? 0.39 : 0.29, 0.27);
    tone("sawtooth", 1130, 98, 0.13, 0.074);
  } else {
    tone("sine", 490, 322, 0.21, 0.13);
    tone("sine", 738, 492, 0.24, 0.055);
  }
}
