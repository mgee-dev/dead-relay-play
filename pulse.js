// Both renderers sample this clock. Impact is dispatched in the same frame
// that reaches the terminal, after the match has committed the route.
export function pulseFrame(elapsed, charge, flight, settle) {
  if (elapsed < charge) return { phase: "charge", t: elapsed / charge };
  if (elapsed < charge + flight)
    return { phase: "flight", t: (elapsed - charge) / flight };
  return {
    phase: "impact",
    t: Math.min(1, (elapsed - charge - flight) / settle),
  };
}

export const pulseDistance = (t) => t * t * (2 - t);

export function pulseVisual(layer, scene, near, hit, options, events) {
  const { signal, speed = 1 } = events;
  if (signal?.aborted) return Promise.resolve();
  const still =
    options["Reduced motion"] ||
    matchMedia("(prefers-reduced-motion: reduce)").matches;
  const low = options["Low performance"];
  const charge = (still ? 0 : low ? 95 : 145) / speed;
  const flight = (still ? 0 : low ? 300 : hit.amplified ? 455 : 405) / speed;
  const settle = (still ? 600 : hit.amplified ? 520 : 445) / speed;
  const blocked = hit.surge && !hit.loss;
  layer.className =
    "resolving pulse-route " +
    (hit.surge ? "surge" : "clear") +
    (blocked ? " absorbed" : "");
  const path = scene?.pulsePath(near);
  const visible = path?.every(
    ({ x, y }) =>
      x >= 24 && x <= innerWidth - 24 && y >= 60 && y <= innerHeight - 17,
  );
  const useScene = visible && !still && scene.drawPulse;
  const paint = useScene
    ? (frame) => scene.drawPulse(frame, near, hit)
    : pulseCanvas(layer, visible ? path : null, near, hit, still, low);

  let drawable = true;
  const paintSafely = (frame) => {
    if (frame && !drawable) return;
    try { paint(frame); } catch { drawable = false; }
  };
  if (!still) events.charge();
  return new Promise((resolve) => {
    const start = performance.now();
    let request,
      deadline,
      landedAt,
      launched = false,
      last = -Infinity,
      finished = false;
    function tick(now) {
      cancelAnimationFrame(request);
      if (!events.active()) return finish();
      const elapsed =
        landedAt === undefined
          ? Math.max(0, now - start)
          : charge + flight + Math.max(0, now - landedAt);
      const frame = pulseFrame(elapsed, charge, flight, settle);
      const crossing = frame.phase === "impact" && landedAt === undefined;
      if (crossing) {
        landedAt = now;
        frame.t = 0;
        clearTimeout(deadline);
        deadline = setTimeout(finish, settle + 80);
      }
      if (!low || crossing || now - last >= 58) {
        paintSafely(frame);
        last = now;
      }
      if (!launched && frame.phase === "flight") {
        launched = true;
        events.launch();
      }
      if (crossing) events.impact();
      if (frame.phase === "impact" && frame.t >= 1) finish();
      else request = requestAnimationFrame(tick);
    }
    function finish() {
      if (finished) return;
      finished = true;
      signal?.removeEventListener("abort", finish);
      clearTimeout(deadline);
      cancelAnimationFrame(request);
      paintSafely(null);
      resolve();
    }
    // Background tabs can suspend animation frames. Keep the result visible
    // for a full settle even if the first impact frame arrives late.
    deadline = setTimeout(() => tick(performance.now()), charge + flight + 80);
    signal?.addEventListener("abort", finish, { once: true });
    tick(start);
  });
}

function pulseCanvas(layer, path, near, hit, still, low) {
  const diagram = !path;
  const [origin, target] = path ?? [
    { x: innerWidth / 2, y: innerHeight * 0.36 },
    {
      x: innerWidth / 2,
      y:
        innerHeight * 0.36 + (near ? 1 : -1) * Math.min(86, innerHeight * 0.12),
    },
  ];
  const left = Math.min(origin.x, target.x) - 96;
  const top = Math.min(origin.y, target.y) - 96;
  const width = Math.ceil(Math.abs(origin.x - target.x) + 192);
  const height = Math.ceil(Math.abs(origin.y - target.y) + 192);
  const canvas = document.createElement("canvas");
  canvas.className = "pulse-canvas";
  canvas.setAttribute("aria-hidden", "true");
  const scale = low ? 1 : Math.min(2, devicePixelRatio);
  canvas.width = width * scale;
  canvas.height = height * scale;
  Object.assign(canvas.style, {
    left: left + "px",
    top: top + "px",
    width: width + "px",
    height: height + "px",
  });
  layer.append(canvas);
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};
  ctx.scale(scale, scale);
  ctx.translate(-left, -top);
  const color = hit.surge ? "255,156,56" : "83,255,187";
  const blocked = hit.surge && !hit.loss;
  const strength = hit.amplified ? 1.45 : 1;
  const dstWidth = diagram
    ? 42
    : (near ? 88 : 58) * Math.min(1, innerWidth / 650);
  const ink = (rgb, alpha) => "rgba(" + rgb + "," + alpha + ")";
  const point = (p) => ({
    x:
      origin.x +
      (target.x - origin.x) * p -
      (near ? 0 : 10) * Math.sin(Math.PI * p),
    y:
      origin.y +
      (target.y - origin.y) * p -
      Math.sin(Math.PI * p) * (near ? 7 : 14),
  });
  function glow(x, y, radius, rgb, opacity) {
    const gradient = ctx.createRadialGradient(x, y, 1, x, y, radius);
    gradient.addColorStop(0, ink(rgb, opacity));
    gradient.addColorStop(1, ink(rgb, 0));
    ctx.fillStyle = gradient;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  function trace(points, rgb, alpha, weight) {
    ctx.beginPath();
    points.forEach(({ x, y }, i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.strokeStyle = ink(rgb, alpha);
    ctx.lineWidth = weight;
    ctx.stroke();
  }
  return (frame) => {
    if (!frame) return canvas.remove();
    ctx.clearRect(left, top, width, height);
    const { phase, t } = frame;
    if (diagram) {
      ctx.fillStyle = "#0d1918ee";
      ctx.fillRect(
        origin.x - 45,
        Math.min(origin.y, target.y) - 32,
        90,
        Math.abs(origin.y - target.y) + 64,
      );
      for (const x of [-7, 0, 7])
        trace(
          [
            { x: origin.x + x, y: origin.y },
            { x: target.x + x, y: target.y },
          ],
          "162,124,71",
          0.72,
          1,
        );
      ctx.fillStyle = "#8d9387";
      ctx.fillRect(origin.x - 11, origin.y - 3, 22, 6);
      ctx.fillRect(target.x - 22, target.y - 4, 44, 8);
    }
    if (phase === "charge") {
      glow(origin.x, origin.y, 33 * strength, color, t * 0.67);
      for (const sign of [-1, 1])
        trace(
          [{ x: origin.x + sign * (20 - 14 * t), y: origin.y + 8 }, origin],
          color,
          t * 0.74,
          1.4,
        );
    }
    if (phase === "flight") {
      const p = pulseDistance(t);
      const head = point(p);
      const tail = Array.from({ length: 8 }, (_, i) => {
        const next = point(Math.max(0, p - i * 0.045));
        if (hit.surge) next.x += Math.sin(t * 82 + i * 3) * i * 0.75;
        return next;
      });
      glow(head.x, head.y, 25 * strength, color, 0.7);
      for (let i = tail.length - 1; i > 0; i--)
        trace(
          [tail[i], tail[i - 1]],
          color,
          0.8 - i * 0.085,
          (4 - i * 0.41) * strength,
        );
      trace([tail[1], head], "255,249,213", 0.95, 2.2 * strength);
    }
    if (phase === "impact") {
      const fade = still ? 0.88 : Math.pow(1 - t, 1.65);
      const surface = blocked ? "95,213,255" : color;
      glow(
        target.x,
        target.y,
        (blocked ? 37 : 48) * strength,
        surface,
        fade * 0.72,
      );
      for (let i = -2; i <= 2; i++) {
        const x = target.x + i * dstWidth * 0.17;
        trace(
          [
            { x: x - 2, y: target.y },
            { x: x + 2, y: target.y },
          ],
          surface,
          fade,
          3.5,
        );
        if (hit.surge && !blocked && !still && (!low || i % 2 === 0)) {
          trace(
            [
              target,
              {
                x: x * 0.64 + target.x * 0.36,
                y: target.y - 8 - Math.sin(t * 34 + i) * 10,
              },
              { x, y: target.y + (i % 2 ? 5 : -4) },
            ],
            color,
            fade * 0.83,
            strength,
          );
        }
      }
    }
    if (
      blocked &&
      ((phase === "flight" && t > 0.74) || (phase === "impact" && t < 0.72))
    ) {
      const alpha = phase === "flight" ? (t - 0.74) / 0.26 : 1 - t / 0.72;
      const points = [
        { x: target.x - dstWidth * 0.5, y: target.y + 5 },
        { x: target.x - dstWidth * 0.5, y: target.y - 15 },
        { x: target.x - dstWidth * 0.28, y: target.y - 26 },
        { x: target.x + dstWidth * 0.28, y: target.y - 26 },
        { x: target.x + dstWidth * 0.5, y: target.y - 15 },
        { x: target.x + dstWidth * 0.5, y: target.y + 5 },
      ];
      ctx.beginPath();
      for (const { x, y } of points) ctx.lineTo(x, y);
      ctx.closePath();
      ctx.fillStyle = ink("95,213,255", alpha * 0.23);
      ctx.fill();
      trace(points, "174,235,255", alpha * 0.95, 1.4);
      if (phase === "impact" && !still) {
        for (const sign of [-1, 1])
          trace(
            [
              target,
              { x: target.x + sign * t * dstWidth, y: target.y - 14 - t * 12 },
            ],
            "174,235,255",
            alpha * 0.8,
            strength,
          );
      }
    }
  };
}
