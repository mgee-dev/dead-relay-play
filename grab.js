const glove = new Image();
glove.src = new URL("./assets/glove.webp", import.meta.url).href;
const smooth = (x) => {
  const t = Math.max(0, Math.min(x, 1));
  return t * t * (3 - 2 * t);
};
export async function grab(screen, source, item) {
  if (!glove.naturalWidth) return;
  try {
    await item.decode();
  } catch {
    return;
  }
  const canvas = document.createElement("canvas");
  canvas.className = "grabbing";
  canvas.width = 192;
  canvas.height = 384;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const table = document
    .querySelector("#scene canvas")
    ?.getBoundingClientRect();
  if (!table) return;
  const endX =
    table.left +
    table.width *
      (table.width === innerWidth &&
      innerWidth > 900 &&
      !getComputedStyle(document.querySelector("#scene")).getPropertyValue(
        "--tablet",
      )
        ? 0.718
        : 0.5);
  const endY = table.top + table.height * 0.49;
  const width = Math.min(270, table.height * 0.46, innerWidth * 0.54);
  screen.append(canvas);
  await new Promise((resolve) => {
    const start = performance.now();
    let held = false;
    function paint(time) {
      const elapsed = time - start;
      const reach = smooth(elapsed / 255),
        grip = smooth((elapsed - 230) / 175);
      const lift = smooth((elapsed - 380) / 365),
        release = smooth((elapsed - 780) / 140);
      if (!held && grip > 0.02) {
        source.hide();
        held = true;
      }
      const w = ((source.size * 192) / 132) * (1 - lift) + width * lift;
      const x = source.x + (endX - source.x) * lift;
      const y =
        source.y +
        (endY - source.y) * lift -
        Math.sin(lift * Math.PI) * table.height * 0.07;
      canvas.style.width = w + "px";
      canvas.style.left = x + "px";
      canvas.style.top = y + "px";
      canvas.style.transform =
        "translate(-50%,-22.917%) rotate(" +
        -8 * Math.sin(lift * Math.PI) +
        "deg)";
      const frame = Math.round(grip * (1 - release) * 7);
      ctx.clearRect(0, 0, 192, 384);
      const dx = 38 * (1 - reach),
        dy = 220 * (1 - reach) + release * 140;
      ctx.drawImage(glove, frame * 192, 0, 192, 384, dx, dy, 192, 384);
      if (held) ctx.drawImage(item, 30, 22, 132, 132);
      ctx.drawImage(glove, frame * 192, 384, 192, 384, dx, dy, 192, 384);
      canvas.style.opacity = Math.min(1, reach * 3) * (1 - release);
      if (elapsed < 920) requestAnimationFrame(paint);
      else resolve();
    }
    requestAnimationFrame(paint);
  });
  canvas.remove();
  return { x: endX, y: endY };
}
