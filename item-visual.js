import { itemCues, itemFrame } from "./item-cues.js?v=item-engine";
import { itemCanvas } from "./item-canvas.js?v=item-engine";

export function itemVisual(layer, scene, cue, outcome, options, events) {
  const { signal, speed = 1 } = events;
  if (signal?.aborted) return Promise.resolve();
  const preset = options["Graphics quality"] ?? "High",
    low = preset === "Low";
  const still =
    options["Reduced motion"] ||
    matchMedia("(prefers-reduced-motion: reduce)").matches;
  const def = itemCues[cue.name];
  if (!def) {
    events.arrive();
    return Promise.resolve();
  }
  const duration = (still ? 350 : def.ms) / speed;
  const revealAt = still ? 0 : def.commit;
  const arrivalAt = still
    ? 0
    : cue.name === "Unstable Battery"
      ? 0.82
      : revealAt;
  const label = document.createElement("strong");
  label.className = "item-result";
  const first = cue.actor + " · " + cue.name;
  label.textContent = first;
  layer.className = "resolving item-sequence";
  layer.dataset.item = cue.name;
  layer.append(label);
  const path = scene?.pulsePath?.(cue.near);
  const visible = path?.every((p) => p.y >= 48 && p.y < innerHeight - 18);
  const paint = still
    ? () => {}
    : visible && scene?.drawItem
      ? (frame) => scene.drawItem(frame)
      : itemCanvas(layer, scene, cue, preset);
  let painting = true;
  function paintSafely(frame) {
    if (frame && !painting) return;
    try {
      paint(frame);
    } catch {
      painting = false;
    }
  }
  return new Promise((resolve) => {
    const start = performance.now();
    let frameId,
      deadline,
      revealed = false,
      arrived = false,
      done = false,
      drawn = -Infinity;
    function finish() {
      if (done) return;
      done = true;
      cancelAnimationFrame(frameId);
      clearTimeout(deadline);
      signal?.removeEventListener("abort", finish);
      paintSafely(null);
      label.remove();
      if (layer.dataset.item === cue.name) {
        layer.className = "";
        delete layer.dataset.item;
      }
      resolve();
    }
    function tick(now) {
      cancelAnimationFrame(frameId);
      if (signal?.aborted || events.active?.() === false) return finish();
      const t = Math.min(1, Math.max(0, (now - start) / duration));
      const reveal = !revealed && t >= revealAt;
      const arrive = !arrived && t >= arrivalAt;
      if (reveal) {
        revealed = true;
        events.reveal?.();
      }
      if (
        !still &&
        (reveal || arrive || t === 1 || now - drawn >= (low ? 62 : 30))
      ) {
        paintSafely(itemFrame(cue, t, outcome));
        drawn = now;
      }
      if (arrive) {
        arrived = true;
        let detail = outcome.detail;
        if (outcome.change != null)
          detail = (outcome.change > 0 ? "+" : "") + outcome.change + " power";
        label.textContent = detail ? first + " · " + detail : first;
        events.arrive();
      }
      if (t >= 1) return finish();
      frameId = requestAnimationFrame(tick);
    }
    signal?.addEventListener("abort", finish, { once: true });
    // RAF can be suspended in a background tab while the action is already committed.
    deadline = setTimeout(() => tick(performance.now()), duration + 60);
    tick(start);
  });
}
