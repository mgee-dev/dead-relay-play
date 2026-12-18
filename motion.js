export function createMotion() {
  const root = document.querySelector("#scene");
  const canvas = document.createElement("canvas"),
    ctx = canvas.getContext("2d");
  const sheet = new Image(),
    idle = new Image();
  idle.src = new URL("./assets/idle.webp", import.meta.url).href;
  let paused = false,
    reduced = false,
    slow = false;
  // Only repaint the robot's part of the table between turns.
  function idleFrame() {
    if (document.hidden || paused || reduced || !loaded || !idle.naturalWidth)
      return;
    const i = Math.floor((performance.now() * 60) / 5000) % 60;
    ctx.drawImage(
      idle,
      (i % 10) * 224,
      Math.floor(i / 10) * 210,
      224,
      210,
      150,
      0,
      224,
      210,
    );
  }
  let loop;
  function schedule() {
    clearInterval(loop);
    if (!reduced) loop = setInterval(idleFrame, slow ? 166 : 83);
  }
  schedule();
  const short = new Image();
  let cut = false;
  short.onload = () => {
    if (cut) paint(frame);
  };
  short.src = new URL("./assets/short.webp?v=room1", import.meta.url).href;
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
    ctx.drawImage(
      cut && short.naturalWidth ? short : sheet,
      (i % 6) * w,
      Math.floor(i / 6) * h,
      w,
      h,
      0,
      0,
      w,
      h,
    );
    canvas.dataset.frame = String(i);
  }
  sheet.onload = () => {
    canvas.width = sheet.naturalWidth / 6;
    canvas.height = sheet.naturalHeight / 6;
    loaded = true;
    paint(frame);
    canvas.dataset.rendered = "true";
  };
  sheet.onerror = () => root.classList.add("fallback");
  sheet.src = new URL("./assets/motion.webp?v=room1", import.meta.url).href;
  function reset() {
    timers.forEach(clearTimeout);
    timers = [];
  }
  function sequence(first, count, delay, step) {
    for (let j = 0; j < count; j++)
      timers.push(setTimeout(() => paint(first + j), delay + j * step));
  }
  return {
    update(o, g) {
      if (reduced !== o["Reduced motion"] || slow !== o["Low performance"]) {
        reduced = o["Reduced motion"];
        slow = o["Low performance"];
        schedule();
        if (reduced) paint(frame);
      }
      if (cut !== (g?.mult === 2)) {
        cut = g?.mult === 2;
        paint(frame);
      }
    },
    inspect() {
      return null;
    },
    beginPulse(lift, away) {
      paused = true;
      reset();
      raised = lift;
      if (lift) sequence(1, 10, 60, 61);
      if (away) sequence(25, 11, 50, 55);
    },
    returnToTable() {
      for (let j = 0; j < 10; j++)
        timers.push(setTimeout(() => paint(34 - j), 40 + j * 42));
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
      paused = false;
    },
  };
}
