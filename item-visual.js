// Shared activation artwork. Replays reveal only the recorded item, so they
// use the existing activation motion without putting a hidden hand on the table.
export function itemVisual(item, icon) {
  const { name, actor, change } = item;
  const label = document.createElement("strong");
  label.textContent =
    actor +
    " · " +
    name +
    (change != null ? "  " + (change > 0 ? "+" : "") + change + " power" : "");
  const image = new Image();
  image.alt = "";
  image.src = icon(name);
  return { label, image };
}
