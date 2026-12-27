// Item presentation uses public actions and a local reveal. No queue or rival hand enters the renderer.
export const itemCues = {
  Spyglass: { ms: 830, commit: 0.65, color: 0x9dd9e8 },
  Discard: { ms: 980, commit: 0.73, color: 0x79bdce },
  Shield: { ms: 820, commit: 0.61, color: 0x69c2e8 },
  Amplifier: { ms: 840, commit: 0.62, color: 0xffb66c },
  Inverter: { ms: 810, commit: 0.61, color: 0xbea5ef },
  Jammer: { ms: 760, commit: 0.59, color: 0xe6a366 },
  "Repair Pack": { ms: 860, commit: 0.7, color: 0x92e4b6 },
  "Unstable Battery": { ms: 1070, commit: 0.67, color: 0xecc38c },
  Equilibrium: { ms: 960, commit: 0.66, color: 0xb1cca1 },
  Generator: { ms: 940, commit: 0.67, color: 0xefc078 },
  Spectrum: { ms: 890, commit: 0.68, color: 0x79c7dc },
  Delay: { ms: 870, commit: 0.64, color: 0xdf9d78 },
  Steal: { ms: 870, commit: 0.73, color: 0xafd1c9 },
};

export const clamp = (x) => Math.max(0, Math.min(1, x));
export const ease = (x) => {
  const t = clamp(x);
  return t * t * (3 - 2 * t);
};
export const lerp = (a, b, t) => a + (b - a) * t;
export const blend = (a, b, t) => a.map((x, i) => lerp(x, b[i], t));
export const terminal = (near) => [0, 0.285, near ? 2.95 : -2.95];

export function itemFrame(cue, t, reveal) {
  const def = itemCues[cue.name];
  const committed = t >= def.commit;
  const outcome = committed ? reveal : undefined;
  return {
    ...cue,
    t,
    committed,
    progress: clamp((t - def.commit) / (1 - def.commit)),
    outcome,
    color:
      committed && cue.name === "Unstable Battery"
        ? outcome?.change < 0
          ? 0xe78f62
          : 0x92e4b6
        : def.color,
  };
}

export function remainingItems(view) {
  const live = view?.phase === "play";
  const shield = (near) =>
    !!(live && view.players?.find((p) => (p.id === view.you) === near)?.shield);
  return {
    near: shield(true),
    far: shield(false),
    amp: live && view.mult === 2,
    invert: !!(live && view.inverted),
    jammer:
      live && view.skip ? (view.turn === view.you ? "far" : "near") : null,
  };
}

export function receivedItem(before, after) {
  const stock = before.slice();
  const spent = stock.indexOf("Steal");
  if (spent < 0) return;
  stock.splice(spent, 1);
  return after.find((name) => {
    const index = stock.indexOf(name);
    if (index < 0) return true;
    stock.splice(index, 1);
    return false;
  });
}
