export function createMotion() {
  const root = document.querySelector("#scene");
  const canvas = document.createElement("canvas"),
    ctx = canvas.getContext("2d");
  const sheet = new Image();
  root.replaceChildren(canvas);
  root.classList.add("motion");
  let timers = [],
    frame = 0,
    raised = false,
    loaded = false;
  function paint(i) {
    frame = i;
    if (!loaded) return;
    const w = canvas.width,
      h = canvas.height;
    ctx.drawImage(sheet, (i % 5) * w, Math.floor(i / 5) * h, w, h, 0, 0, w, h);
    canvas.dataset.frame = String(i);
  }
  sheet.onload = () => {
    canvas.width = sheet.naturalWidth / 5;
    canvas.height = sheet.naturalHeight / 5;
    loaded = true;
    paint(frame);
    canvas.dataset.rendered = "true";
  };
  sheet.onerror = () => root.classList.add("fallback");
  sheet.src = new URL("./assets/motion.webp", import.meta.url).href;
  function reset() {
    timers.forEach(clearTimeout);
    timers = [];
  }
  function sequence(first, count, delay, step) {
    for (let j = 0; j < count; j++)
      timers.push(setTimeout(() => paint(first + j), delay + j * step));
  }
  return {
    update() {},
    inspect() {
      return null;
    },
    beginPulse(lift) {
      reset();
      raised = lift;
      if (lift) sequence(1, 10, 60, 61);
    },
    impact(live) {
      reset();
      if (!raised) return;
      if (live) sequence(18, 7, 0, 40);
      sequence(11, 7, 250, 70);
    },
    settle() {
      reset();
      paint(0);
    },
  };
}
