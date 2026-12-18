import { canChain } from "./game.js?v=limits1";
const items = {
  "Repair Pack": ["Restore 1 HP", "M3 7h18v14H3z M8 7V3h8v4 M12 10v8m-4-4h8"],
  "Unstable Battery": [
    "Rare · 50% gain 2 HP, 50% lose 1 HP",
    "M6 5h12v16H6z M10 2h4 M13 8l-4 6h6l-4 5",
  ],
  Spyglass: [
    "See the next pulse privately",
    "M15 15l6 6 M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M6 10q0-4 4-4",
  ],
  Shield: [
    "Block one Dangerous pulse",
    "M12 2l9 4v6q-1 6-9 10-8-4-9-10V6z M8 12l3 3 5-6",
  ],
  Discard: [
    "Remove the next pulse without using it",
    "M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7",
  ],
  Handsaw: [
    "Next pulse deals 2 damage if Dangerous",
    "M2 4h17v5l-2 2-2-2-2 2-2-2-2 2-2-2-2 2-3-3z M19 4h3v14h-4l-2-5 3-4",
  ],
  Handcuff: [
    "Play first to skip the next player. Only Inverter can follow.",
    "M10 15a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M22 9a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M9 13l6-3",
  ],
  Inverter: [
    "Flip the next pulse without revealing it. After Handcuff, this ends item use.",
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
  const damage = g.mult;
  let html =
    '<div class="odds"><div><b>' +
    (g.total - g.bad) +
    " Safe</b> 0 damage</div><div><b>" +
    g.bad +
    " Dangerous</b> −" +
    damage +
    " HP</div></div>";
  if (g.inverted)
    html +=
      '<div class="flip">Inverter · +1 Safe or +1 Dangerous<br>Counts above are from before the flip. One pulse switched sides.</div>';
  if (!me.hp)
    return html + "<p>You’re out. Watch until the last player wins.</p>";
  if (!turn)
    return (
      html + "<p>Keep your health above zero. The last player left wins.</p>"
    );
  const tip =
    known === true
      ? "Send it to a rival. A shield blocks damage."
      : known === false
        ? "Take it yourself to play again. No damage."
        : g.hand.includes("Spyglass") && canChain(g, g.peek, "Spyglass")
          ? "Try the Spyglass first. It shows you the next pulse."
          : "Think it’s Safe? Take it to go again. Otherwise send it to a rival.";
  const title = g.inverted
    ? "Next pulse hidden"
    : known == null
      ? Math.round((g.bad / g.total) * 100) + "% chance of danger"
      : (g.peek != null ? "Spyglass · " : "") +
        "Next pulse is " +
        (known ? "Dangerous" : "Safe");
  html +=
    '<div class="hint" aria-live="polite"><strong>' +
    title +
    "</strong>" +
    tip +
    "</div>";
  const available = g.hand.filter((a) => canChain(g, g.peek, a));
  if (g.used.includes("Handcuff") && g.used.includes("Inverter"))
    html +=
      '<strong class="boost">Handcuff + Inverter · No more items this turn</strong>';
  else if (g.used.length >= g.itemLimit && g.hand.length)
    html += '<strong class="boost">Item limit reached for this turn</strong>';
  if (g.mult === 2)
    html +=
      '<strong class="boost">Handsaw active · 2 damage if Dangerous</strong>';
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
          ? "Already at full health"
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
              ? "Rare · 50% gain 2 HP, 50% eliminated"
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
    'Who gets the pulse?</small><div class="choices">';
  for (const p of [me, ...rivals]) {
    const suggested =
      known !== null && (known ? p !== me && !p.shield : p === me);
    html += btn(
      "give",
      p === me ? "Take it myself" : "Send to " + p.name,
      suggested ? "hot" : "",
      p.id,
    );
  }
  return html + "</div>";
}
