export const opponents = {
  echo: {
    idleMs: 5000,
    name: "Echo",
    title: "The Analyst",
    description:
      "Balances power, information and items as the match develops.",
  },
  bastion: {
    idleMs: 7600,
    name: "Bastion",
    title: "The Guardian",
    description:
      "Prioritises shielding and repairs, and favours routing uncertain pulses away from its grid.",
  },
  flux: {
    idleMs: 4300,
    name: "Flux",
    title: "The Anomaly",
    description:
      "Looks for inverter opportunities and varies its routing when the pulse is uncertain.",
  },
  cipher: {
    idleMs: 5900,
    name: "Cipher",
    title: "The Observer",
    description:
      "Prioritises scans and discards to make decisions with confirmed information.",
  },
  apex: {
    idleMs: 6500,
    name: "Apex",
    title: "The Architect",
    description:
      "Looks for confirmed surges, then favours amplification and follow-up turns.",
  },
};
export const validOpponent = (id) =>
  typeof id === "string" && Object.hasOwn(opponents, id);
export const opponentId = (id) => (validOpponent(id) ? id : "echo");

function chooseIndex(n) {
  const bytes = new Uint8Array(1);
  const limit = 256 - (256 % n);
  do {
    crypto.getRandomValues(bytes);
  } while (bytes[0] >= limit);
  return bytes[0] % n;
}
export function selectOpponent(choice, random = chooseIndex) {
  const ids = Object.keys(opponents);
  return choice === "random" ? ids[random(ids.length)] : opponentId(choice);
}

export function opponentName(id, playerName) {
  const name = opponents[opponentId(id)].name;
  return playerName.toLowerCase() === name.toLowerCase()
    ? id === "echo" ? "Static" : name + " Unit"
    : name;
}

// Only completed solo matches originally configured as Random Opponent reroll.
export function rerollOpponent(match, random = chooseIndex) {
  if (match.phase !== "end" || match.shared || match.online ||
      match.opponentChoice !== "random") return;
  match.opponent = selectOpponent("random", random);
  match.players[1].name = opponentName(match.opponent, match.players[0].name);
}
