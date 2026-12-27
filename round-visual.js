import {
  roundBeats,
  roundDurations,
  roundFrame,
} from "./round-cues.js?v=rounds1";
import { roundCanvas } from "./round-canvas.js?v=item-engine";

export function roundVisual(layer, scene, cue, options, events) {
  const { signal, speed = 1 } = events;
  if (signal?.aborted) return Promise.resolve();
  const enabled =
    options["Cinematic round transitions"] !== false &&
    !options["Reduced motion"] &&
    !matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!enabled) {
    events.arrive();
    return Promise.resolve();
  }
  const quality = options["Graphics quality"] ?? "High";
  const length =
    (cue.opening
      ? roundDurations.opening
      : cue.deliveries.length
        ? roundDurations.refill
        : 1230) / speed;
  const banner = document.createElement("div");
  banner.className = "round-banner";
  const title = document.createElement("strong");
  title.textContent = cue.opening
    ? ({
        reactor: "Coolant startup",
        orbital: "Observation shutters",
        cryogenic: "Containment startup",
        abyssal: "Pressure bay online",
      }[cue.environment] ?? "Chamber activation")
    : "Round " + String(cue.round).padStart(2, "0");
  const detail = document.createElement("span");
  detail.textContent = "Resetting relay";
  banner.append(title, detail);
  const skip = document.createElement("button");
  skip.type = "button";
  skip.textContent = "Skip introduction";
  if (cue.opening && events.allowSkip) banner.append(skip);
  layer.className = "resolving round-sequence";
  layer.dataset.round = cue.round;
  const usable = scene
    ?.pulsePath?.(true)
    ?.every((p) => p.y >= 46 && p.y < innerHeight - 16);
  const paint =
    usable && scene?.drawRound
      ? (frame) => scene.drawRound(frame, cue)
      : roundCanvas(layer, scene, cue, quality);
  layer.append(banner);
  if (skip.isConnected) skip.focus({ preventScroll: true });
  return new Promise((resolve) => {
    const start = performance.now();
    let request,
      deadline,
      ready = false,
      counts = false,
      finished = false,
      last = -Infinity,
      painting = true;
    function paintFrame(frame) {
      if (frame && !painting) return;
      try {
        paint(frame);
      } catch {
        painting = false;
      }
    }
    function arrive() {
      if (ready) return;
      ready = true;
      title.textContent =
        "Round " + String(cue.round).padStart(2, "0") + " · Relay ready";
      events.arrive();
    }
    function finish() {
      if (finished) return;
      finished = true;
      signal?.removeEventListener("abort", finish);
      cancelAnimationFrame(request);
      clearTimeout(deadline);
      paintFrame(null);
      banner.remove();
      delete layer.dataset.round;
      layer.className = "";
      resolve();
    }
    function tick(now) {
      if (finished) return;
      cancelAnimationFrame(request);
      if (signal?.aborted || events.active?.() === false) return finish();
      const frame = roundFrame((now - start) / length, cue.opening);
      const reveal = !counts && frame.t >= roundBeats.counts;
      const landed = !ready && frame.t >= roundBeats.arrive;
      if (reveal) {
        counts = true;
        detail.textContent = cue.clear + " Clear · " + cue.surge + " Surge";
        events.counts?.();
      }
      if (
        reveal ||
        landed ||
        now - last >= (quality === "Low" ? 62 : 30) ||
        frame.t === 1
      ) {
        paintFrame(frame);
        last = now;
      }
      if (landed) arrive();
      if (frame.t >= 1) return finish();
      request = requestAnimationFrame(tick);
    }
    skip.addEventListener("click", () => {
      if (finished || signal?.aborted) return;
      arrive();
      finish();
    });
    signal?.addEventListener("abort", finish, { once: true });
    deadline = setTimeout(() => tick(performance.now()), length + 80);
    tick(start);
  });
}
