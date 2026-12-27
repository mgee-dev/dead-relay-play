import { allowsItem, canChain } from "./rules.js?v=item-engine";
import {
  clueText,
  privateChance,
  queueCapacity,
} from "./intel.js?v=item-engine";
const items = {
  "Repair Pack": [
    "Restore 1 power",
    "M3 7h18v14H3z M8 7V3h8v4 M12 10v8m-4-4h8",
  ],
  "Unstable Battery": [
    "67% chance to gain 2 health, 33% chance to lose 1 health.",
    "M6 5h12v16H6z M10 2h4 M13 8l-4 6h6l-4 5",
  ],
  Spyglass: [
    "Reveal the next pulse.",
    "M15 15l6 6 M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M6 10q0-4 4-4",
  ],
  Shield: [
    "Block one surge",
    "M12 2l9 4v6q-1 6-9 10-8-4-9-10V6z M8 12l3 3 5-6",
  ],
  Discard: [
    "Remove the next pulse and reveal the following one. 2+ pulses needed.",
    "M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7",
  ],
  Amplifier: [
    "Next pulse costs 2 power if it surges",
    "M4 19V9h3v10z M11 19V3h3v16z M18 19V6h3v13z",
  ],
  Jammer: [
    "Keep control after routing. Pair with just one Shield, Inverter or recovery item, in either order.",
    "M4 4l16 16M4 12a8 8 0 0 1 8-8M20 12a8 8 0 0 1-8 8",
  ],
  Inverter: [
    "Swap Clear and Surge on the next pulse. Flip before amplifying.",
    "M3 8h18l-5-5 M21 16H3l5 5",
  ],
  Equilibrium: [
    "Rebalance and shuffle 2+ pulses. Either type can get the odd pulse. Clears scans.",
    "M12 3v17M6 20h12M3 8h18M5 8l-3 7h6zM19 8l-3 7h6z",
  ],
  Generator: [
    "Insert one Clear and one Surge at hidden positions. Capacity 10. Clears scans.",
    "M4 4h16v16H4zM9 8v8m-4-4h8m3 0h3",
  ],
  Spectrum: [
    "Privately count Clear and Surge in the next three. Their order stays hidden.",
    "M3 7h18v10H3zM7 10v4m5-4v4m5-4v4",
  ],
  Delay: [
    "Move the next pulse to the back. Requires 2+ pulses.",
    "M20 10a8 8 0 1 0-1 7m1-13v6h-6M12 8v5l3 2",
  ],
  Steal: [
    "Take a random item from a rival. You can use it this turn if eligible.",
    "M9 3h12v14h-5 M3 7h12v14H3z M6 14h6m-3-3v6",
  ],
};
export const help = Object.fromEntries(
  Object.entries(items).map(([k, [text]]) => [k, text]),
);

export const itemRarity = Object.freeze({
  Shield: "Uncommon",
  "Unstable Battery": "Rare",
  Spectrum: "Uncommon",
  Equilibrium: "Rare",
  Delay: "Rare",
  Generator: "Very rare",
});

export function turnPanel(g, me, turn, btn) {
  const rivals = g.players.filter((p) => p.hp && p !== me);
  const grid = {
    peek: g.peek,
    clues: g.clues,
    total: g.total,
    surges: g.bad,
    hp: me.hp,
    max: g.max,
    shield: me.shield,
    rivalCount: rivals.reduce((sum, player) => sum + player.count, 0),
  };
  const risk = privateChance(grid);
  const known = g.inverted || (risk !== 0 && risk !== 1) ? null : risk === 1;
  const loss = g.mult;
  let html =
    '<div class="odds" aria-label="Pulses remaining"><div><b>' +
    (g.total - g.bad) +
    "</b><span>Clear<small>No loss</small></span></div><div><b>" +
    g.bad +
    "</b><span>Surge<small>−" +
    loss +
    " power</small></span></div></div>";
  if (g.inverted)
    html +=
      '<div class="flip"><b>Inverter active</b> · One pulse switched sides. Counts show the mix before the flip.</div>';
  if (!me.hp) return html + "<p>Your grid is offline.</p>";
  if (!turn)
    return (
      html +
      '<p class="waiting" role="status">Waiting for the other grid to route a pulse.</p>'
    );
  if (known !== null) {
    const source =
      g.peek != null
        ? g.used.includes("Discard")
          ? "Discard confirmed"
          : "Spyglass confirmed"
        : g.clues?.length
          ? "Scan inference"
          : "Next pulse confirmed";
    html +=
      '<div class="hint pulse-confirmed ' +
      (known ? "confirmed-surge" : "confirmed-clear") +
      '" role="status" aria-live="polite" aria-atomic="true">' +
      '<span class="confirmed-source">' +
      source +
      "</span>" +
      "<strong>" +
      (known ? "SURGE — DANGEROUS" : "CLEAR — SAFE") +
      "</strong>" +
      '<span class="confirmed-certainty">Known</span></div>';
  } else {
    const title = g.inverted
      ? "Next pulse hidden"
      : Math.round(risk * 100) + "% surge chance";
    html +=
      '<div class="hint unknown" role="status"><span class="confirmed-source">Unconfirmed</span><strong>' +
      title +
      "</strong></div>";
  }
  if (g.clues?.length && !g.inverted)
    html +=
      '<div class="hint" aria-label="Private scans">' +
      g.clues
        .map((clue) => "<div>" + clueText(clue, g.total) + "</div>")
        .join("") +
      "</div>";
  if (g.used.includes("Jammer") && g.used.length === 2)
    html += '<strong class="boost">Jammer paired · Item use complete</strong>';
  else if (g.used.length >= g.itemLimit && g.hand.length)
    html += '<strong class="boost">Item limit reached for this turn</strong>';
  if (g.mult === 2)
    html +=
      '<strong class="boost">Amplifier active · Surge costs 2 power</strong>';
  if (g.hand.length) {
    html +=
      '<div class="section-label"><h3>Items</h3><small>' +
      (Number.isFinite(g.itemLimit)
        ? g.used.length + " of " + g.itemLimit + " used"
        : "Unlimited this turn") +
      '</small></div><div class="gear">';
    for (const a of new Set(g.hand)) {
      const [desc, path] = items[a];
      const rarity = itemRarity[a];
      const count = g.hand.filter((x) => x === a).length;
      const blocked = allowsItem(g, grid, a)
        ? ""
        : !canChain(g, g.peek, a)
          ? g.used.includes(a)
            ? "Already used this turn"
            : g.used.length >= g.itemLimit
              ? "Item limit reached"
              : "Unavailable with current items"
          : (a === "Repair Pack" || a === "Unstable Battery") && me.hp === g.max
            ? "Grid at full power"
            : a === "Steal" && !rivals.some((x) => x.count)
              ? "No rival has an item"
              : a === "Shield" && me.shield
                ? "Already protected"
                : a === "Generator"
                  ? "Queue capacity " +
                    queueCapacity +
                    " · needs two free slots"
                  : a === "Spectrum"
                    ? g.total < 3
                      ? "Needs at least three pulses"
                      : "Next three counts already known"
                    : "Needs at least two pulses";
      html += btn(
        a === "Steal" ? "pick" : "play",
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' +
          path +
          '"/></svg><span>' +
          a +
          (count > 1 ? " ×" + count : "") +
          (rarity ? '<span class="item-rarity">' + rarity + "</span>" : "") +
          "<i>" +
          (blocked ||
            (a === "Unstable Battery" && me.hp === 1
              ? "67% chance to gain 2 health, 33% chance to lose 1 health (grid offline)."
              : desc)) +
          "</i></span>",
        a === "Spyglass" || a === "Repair Pack"
          ? "glass"
          : rarity?.toLowerCase().replace(" ", "-") ?? "",
        a,
        !!blocked,
      );
    }
    html += "</div>";
  }
  html +=
    '<div class="section-label"><h3>Route pulse</h3></div><div class="choices">';
  for (const p of [me, ...rivals]) {
    html += btn(
      "give",
      p === me
        ? '<span aria-hidden="true">↓</span><b>Your grid</b>'
        : '<span aria-hidden="true">↑</span><b>Opponent’s grid</b>',
      p === me ? "route-local" : "route-rival",
      p.id,
    );
  }
  return html + "</div>";
}
