// Coordinates are supplied by the active table renderer. When the table has
// scrolled out of view, show the same direction on a compact signal display.
export function pulseVisual(layer, path, near, hit, options) {
  const still =
    options["Reduced motion"] ||
    matchMedia("(prefers-reduced-motion: reduce)").matches;
  const low = options["Low performance"];
  const amplified = hit.amplified;
  const travel = still ? 0 : low ? 300 : amplified ? 520 : 430;
  layer.className =
    "resolving pulse-route " +
    (hit.surge ? "surge" : "clear") +
    (amplified ? " amplified" : "") +
    (hit.surge && !hit.loss ? " absorbed" : "") +
    (low ? " lite" : "") +
    (still ? " static" : "");

  const visual = document.createElement("div");
  visual.className = "pulse-visual";
  visual.setAttribute("aria-hidden", "true");
  const visible = path?.every(
    ({ x, y }) =>
      x >= 24 && x <= innerWidth - 24 && y >= 62 && y <= innerHeight - 24,
  );
  if (!visible) {
    const x = innerWidth / 2;
    const y = innerHeight * 0.31;
    const gap = Math.min(90, innerHeight * 0.115);
    path = [
      { x, y },
      { x, y: y + (near ? gap : -gap) },
    ];
    visual.classList.add("pulse-diagram");
  }
  const [origin, target] = path;
  const dx = target.x - origin.x;
  const dy = target.y - origin.y;
  visual.style.setProperty("--origin-x", origin.x + "px");
  visual.style.setProperty("--origin-y", origin.y + "px");
  visual.style.setProperty("--target-x", target.x + "px");
  visual.style.setProperty("--target-y", target.y + "px");
  visual.style.setProperty("--axis", Math.atan2(dy, dx) + "rad");
  visual.style.setProperty("--distance", Math.hypot(dx, dy) + "px");
  visual.style.setProperty("--travel", travel + "ms");
  visual.innerHTML =
    '<div class="pulse-track"><i></i></div><div class="pulse-arrival"><i></i></div>';
  layer.append(visual);

  const flight = visual.querySelector(".pulse-track i").getAnimations?.()[0];
  return {
    travel,
    arrival:
      travel &&
      new Promise((resolve) => {
        const deadline = setTimeout(resolve, travel + (flight ? 120 : 0));
        flight?.finished.then(
          () => {
            clearTimeout(deadline);
            resolve();
          },
          () => {},
        );
      }),
    hold: still ? 600 : low ? 450 : amplified ? 700 : 570,
    impact() {
      layer.classList.add("arrived");
    },
  };
}
