// Snapshot of the pre-2.0 policy. Used only by the offline benchmark.
const preferences = {
  bastion: ({ risk, shield, missing, used }) => [
    ...(!shield && risk > 0 && (missing >= 1 || risk > 0.33) ? ["Shield"] : []),
    ...(missing && used === 0 ? ["Repair Pack"] : []),
  ],
  flux: ({ risk, uncertain, used, known }) =>
    uncertain && risk <= 0.5 && !known && used === 0 ? ["Inverter"] : [],
  cipher: ({ risk, uncertain, known, used }) =>
    uncertain && !known && used === 0
      ? risk > 0.5
        ? ["Discard", "Spyglass"]
        : ["Spyglass", "Discard"]
      : [],
  apex: ({ risk, rivalShield, mult, used }) =>
    risk === 1 && !rivalShield
      ? [
          ...(mult === 1 ? ["Amplifier"] : []),
          ...(used === 0 ? ["Jammer"] : []),
        ]
      : [],
};

// Only public state and the bot's own scan are passed to these preferences.
// The game engine checks every suggested item using the usual rules.
export function preferredItems(id, context) {
  return preferences[id]?.(context) ?? [];
}
export function routePreference(id, context, random) {
  const { risk, uncertain, shield, power, difficulty } = context;
  if (!uncertain) return null;
  if (id === "bastion" && !shield && (risk >= 0.34 || power === 1)) return true;
  if (id === "flux" && power > 1 && risk >= 0.25 && risk <= 0.75) {
    const chance = difficulty === "Hard" ? 6 : difficulty === "Medium" ? 4 : 3;
    if (random(chance) === 0) return risk < 0.5;
  }
  return null;
}

export function legacyBot(r, p, random, act) {
  const foes = r.players
    .filter((x) => x.hp > 0)
    .filter((x) => x !== p)
    .sort((a, b) => a.hp - b.hp);
  const foe = foes[0];
  const use = (item) => act(r, p, item, foe.id);
  // Count public totals without inspecting the order of the queue.
  const total = r.pulses.length;
  const danger = r.pulses.filter(Boolean).length;
  const risk =
    p.peek == null
      ? (r.inverted ? total - danger : danger) / total
      : Number(p.peek);
  const uncertain = risk > 0 && risk < 1;
  const personality = r.opponent;
  const context = {
    risk,
    uncertain,
    known: p.peek != null,
    shield: p.shield,
    missing: r.max - p.hp,
    power: p.hp,
    used: r.used.length,
    rivalShield: foe.shield,
    mult: r.mult,
    difficulty: r.difficulty,
  };
  const pick = () => preferredItems(personality, context).some(use);
  const route = (send) => act(r, p, "Route", send ? foe.id : p.id);
  const routeWithPreference = (send) =>
    route(routePreference(personality, context, random) ?? send);
  if (r.difficulty === "Easy") {
    if (!r.used.length && random(2) === 0) {
      if (pick()) return;
      for (const item of [
        "Repair Pack",
        "Shield",
        ...(uncertain ? ["Spyglass", "Discard"] : []),
        ...(risk >= 0.5 ? ["Amplifier", "Jammer"] : []),
        "Steal",
      ])
        if (use(item)) return;
    }
    const guess = uncertain && random(3) === 0;
    return routeWithPreference(guess ? random(2) === 1 : risk >= 0.5);
  }
  if (r.difficulty === "Hard") {
    if (risk === 1 && !foe.shield && foe.hp <= r.mult) return route(true);
    if (r.used.length < 2 && pick()) return;
    if (uncertain && (use("Spyglass") || use("Discard"))) return;
    if (risk === 1 && !foe.shield) {
      if (foe.hp === 2 && use("Amplifier")) return;
    }
    if (
      danger === 0 &&
      !foe.shield &&
      (foe.hp === 1 ||
        (foe.hp === 2 &&
          p.hand.includes("Amplifier") &&
          r.used.length + 2 <= (r.itemLimit ?? 3))) &&
      use("Inverter")
    )
      return;
    if (use("Repair Pack")) return;
    if (risk === 0) return route(false);
    if (use("Steal")) return;
    if (p.hp <= 2 && use("Shield")) return;
    if (p.hp > 1 && r.max - p.hp >= 2 && use("Unstable Battery")) return;
    if (risk >= 0.5) {
      if (use("Jammer")) return;
      if (!foe.shield && use("Amplifier")) return;
      if (!r.skip && use("Shield")) return;
      return routeWithPreference(true);
    }
    if (use("Shield")) return;
    if (use("Inverter")) return;
    return routeWithPreference(!p.shield && p.hp === 1);
  }
  if (
    r.used.length &&
    risk === 1 &&
    r.mult === 1 &&
    act(r, p, "Amplifier", foes[0].id)
  )
    return;
  if (!r.used.length && pick()) return;
  if (!r.used.length)
    for (const a of [
      "Repair Pack",
      ...(p.hp > 1 && r.max - p.hp >= 2 ? ["Unstable Battery"] : []),
      ...(uncertain ? ["Spyglass", "Discard"] : []),
      "Shield",
      "Jammer",
      ...(risk >= 0.5 ? ["Amplifier"] : []),
      "Steal",
      ...(risk < 0.5 ? ["Inverter"] : []),
    ])
      if (act(r, p, a, foes[0].id)) return;
  routeWithPreference(risk >= 0.5);
}
