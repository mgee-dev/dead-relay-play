import { canChain } from "./game.js?v=balance1";
const items = {
  "Repair Pack": [
    "Restore 1 power",
    "M3 7h18v14H3z M8 7V3h8v4 M12 10v8m-4-4h8",
  ],
  "Unstable Battery": [
    "Rare · 2 in 3 gain up to 2 power, 1 in 3 lose 1",
    "M6 5h12v16H6z M10 2h4 M13 8l-4 6h6l-4 5",
  ],
  Spyglass: [
    "Reveal the exact next pulse (Clear or Surge) with 100% certainty. Only you can see it.",
    "M15 15l6 6 M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M6 10q0-4 4-4",
  ],
  Shield: [
    "Block one surge",
    "M12 2l9 4v6q-1 6-9 10-8-4-9-10V6z M8 12l3 3 5-6",
  ],
  Discard: [
    "Remove the next pulse without losing power, then see whether the following pulse is Clear or Surge. Keep your turn. Needs at least 2 pulses.",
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
  Steal: [
    "Take a random item from a rival. You can use it this turn if eligible.",
    "M9 3h12v14h-5 M3 7h12v14H3z M6 14h6m-3-3v6",
  ],
};
export const help = Object.fromEntries(
  Object.entries(items).map(([k, [text]]) => [k, text]),
);

export function turnPanel(g, me, turn, btn) {
  const rivals = g.players.filter((p) => p.hp && p !== me);
  const known = g.inverted
    ? null
    : (g.peek ?? (g.bad === 0 ? false : g.bad === g.total ? true : null));
  const loss = g.mult;
  let html =
    '<div class="odds"><div><b>' +
    (g.total - g.bad) +
    " Clear</b> No loss</div><div><b>" +
    g.bad +
    " Surge</b> −" +
    loss +
    " power</div></div>";
  if (g.inverted)
    html +=
      '<div class="flip">Inverter · +1 Clear or +1 Surge<br>Counts above are from before the flip. One pulse switched sides.</div>';
  if (!me.hp) return html + "<p>Your grid is offline.</p>";
  if (!turn)
    return html + "<p>Waiting for the other grid to route a pulse.</p>";
  const tip =
    known === true
      ? "Route to the rival grid. A shield blocks one surge."
      : known === false
        ? "Route to your own grid to keep control. No power lost."
        : g.hand.includes("Spyglass") && canChain(g, g.peek, "Spyglass")
          ? "Spyglass reveals the exact next pulse, not just its probability."
          : "Route a clear pulse to your grid for another turn. Send surges to the opponent’s grid.";
  const title = g.inverted
    ? "Next pulse hidden"
    : known == null
      ? Math.round((g.bad / g.total) * 100) + "% surge chance"
      : (g.peek != null
          ? g.used.includes("Discard")
            ? "Discard confirmed: "
            : "Spyglass confirmed: "
          : "Next pulse: ") +
        (known ? "SURGE" : "CLEAR") + " · 100% certain";
  html +=
    '<div class="hint" aria-live="polite"><strong>' +
    title +
    "</strong>" +
    tip +
    "</div>";
  const available = g.hand.filter((a) => canChain(g, g.peek, a));
  if (g.used.includes("Jammer") && g.used.length === 2)
    html +=
      '<strong class="boost">Jammer paired · Route to keep control</strong>';
  else if (g.used.length >= g.itemLimit && g.hand.length)
    html += '<strong class="boost">Item limit reached for this turn</strong>';
  if (g.mult === 2)
    html +=
      '<strong class="boost">Amplifier active · Surge costs 2 power</strong>';
  if (available.length) {
    html +=
      "<small>" +
      (g.used.length ? "Continue combo" : "1 · Optional item") +
      (Number.isFinite(g.itemLimit)
        ? " · " + g.used.length + "/" + g.itemLimit
        : "") +
      '</small><div class="gear">';
    for (const a of new Set(available)) {
      const [desc, path] = items[a];
      const count = g.hand.filter((x) => x === a).length;
      const blocked =
        (a === "Repair Pack" || a === "Unstable Battery") && me.hp === g.max
          ? "Grid at full power"
          : a === "Steal" && !rivals.some((x) => x.count)
            ? "No rival has an item"
            : a === "Shield" && me.shield
              ? "Already protected"
              : a === "Discard" && g.total < 2
                ? "Only one pulse left"
                : "";
      html += btn(
        a === "Steal" ? "pick" : "play",
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' +
          path +
          '"/></svg><span>' +
          a +
          (count > 1 ? " ×" + count : "") +
          "<i>" +
          (blocked ||
            (a === "Unstable Battery" && me.hp === 1
              ? "Rare · 2 in 3 gain up to 2 power, 1 in 3 go offline"
              : desc)) +
          "</i></span>",
        a === "Spyglass" || a === "Repair Pack"
          ? "glass"
          : a === "Unstable Battery"
            ? "rare"
            : "",
        a,
        !!blocked,
      );
    }
    html += "</div>";
  }
  html +=
    "<small>" +
    (available.length ? "2 · " : "") +
    'Route pulse</small><div class="choices">';
  for (const p of [me, ...rivals]) {
    const suggested =
      known !== null && (known ? p !== me && !p.shield : p === me);
    html += btn(
      "give",
      p === me ? "Your grid" : "Opponent’s grid",
      suggested ? "hot" : "",
      p.id,
    );
  }
  return html + "</div>";
}
