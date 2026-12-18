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
  const props = document.createElement("div");
  props.className = "table-props";
  root.replaceChildren(canvas, props);
  root.classList.add("motion");
  const syncProps = () => {
    props.style.width = canvas.offsetWidth + "px";
    props.style.height = canvas.offsetHeight + "px";
  };
  const observer = new ResizeObserver(syncProps);
  observer.observe(canvas);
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
      props.replaceChildren();
      if (g?.phase === "play" && !g.covered) {
        [...new Set(g.hand)].forEach((name, i) => {
          const img = new Image();
          img.alt = "";
          img.dataset.name = name;
          img.src =
            "./assets/" + name.toLowerCase().replaceAll(" ", "-") + ".png";
          img.style.left = (i % 2 ? 24 : 76) + "%";
          img.style.top = (i < 2 ? 65 : 53) + "%";
          props.append(img);
        });
      }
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
    pickup(name) {
      const img = props.querySelector('[data-name="' + name + '"]');
      if (!img) return null;
      const rect = img.getBoundingClientRect();
      return {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
        size: rect.width,
        hide: () => img.remove(),
      };
    },
    inspect(x, y) {
      const img = [...props.children].find((el) => {
        const rect = el.getBoundingClientRect();
        return (
          x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom
        );
      });
      return img ? { name: img.dataset.name, src: img.src } : null;
    },
    beginPulse(lift, away) {
      props.hidden = true;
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
      props.hidden = false;
      reset();
      paint(0);
      paused = false;
    },
  };
}
