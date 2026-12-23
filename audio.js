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
export function sound(o, deep = false) {
  if (!ctx) return;
  const t = ctx.currentTime,
    g = ctx.createGain(),
    a = ctx.createOscillator();
  a.type = deep ? "triangle" : "sine";
  a.frequency.setValueAtTime(deep ? 170 : 780, t);
  a.frequency.exponentialRampToValueAtTime(deep ? 32 : 170, t + 0.09);
  g.gain.value = o.Effects / 300;
  g.gain.exponentialRampToValueAtTime(0.0001, t + (deep ? 0.65 : 0.12));
  a.connect(g);
  g.connect(master);
  a.start();
  a.stop(t + 1);
}

export function pulseSound(o, hit, arriving) {
  if (!ctx || !o.Effects || ctx.state !== "running") return;
  const t = ctx.currentTime;
  const blocked = hit.surge && !hit.loss;
  const sharp = hit.surge && (!arriving || !blocked);
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const duration = arriving ? (hit.amplified ? 0.42 : 0.28) : 0.18;
  osc.type = sharp ? (hit.amplified ? "sawtooth" : "triangle") : "sine";
  osc.frequency.setValueAtTime(
    arriving ? (sharp ? 170 : blocked ? 480 : 680) : 230,
    t,
  );
  osc.frequency.exponentialRampToValueAtTime(
    arriving ? (sharp ? 44 : blocked ? 150 : 430) : sharp ? 570 : 390,
    t + duration,
  );
  gain.gain.setValueAtTime(o.Effects / (hit.amplified ? 570 : 850), t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  osc.connect(gain);
  gain.connect(master);
  osc.start(t);
  osc.stop(t + duration);
}
