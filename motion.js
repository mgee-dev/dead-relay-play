export function createMotion() {
  const root = document.querySelector("#scene");
  const canvas = document.createElement("canvas"),
    ctx = canvas.getContext("2d");
  const sheet = new Image(),
    idle = new Image();
  idle.src = new URL("./assets/idle.webp?v=chamber1", import.meta.url).href;
  let reduced = false,
    slow = false,
    loaded = false;
  // Only repaint the robot's part of the table between turns.
  function idleFrame() {
    if (document.hidden || reduced || !loaded || !idle.naturalWidth) return;
    // Six columns of 201×177 crops from the five-second Three.js idle.
    const i = Math.floor((performance.now() * 24) / 5000) % 24;
    ctx.drawImage(
      idle,
      (i % 6) * 201,
      Math.floor(i / 6) * 177,
      201,
      177,
      161,
      78,
      201,
      177,
    );
  }
  let loop;
  function schedule() {
    clearInterval(loop);
    if (!reduced) loop = setInterval(idleFrame, slow ? 166 : 83);
  }
  schedule();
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
  function paint() {
    if (loaded) ctx.drawImage(sheet, 0, 0);
  }
  sheet.onload = () => {
    canvas.width = sheet.naturalWidth;
    canvas.height = sheet.naturalHeight;
    loaded = true;
    paint();
    syncProps();
    canvas.dataset.rendered = "true";
  };
  sheet.onerror = () => root.classList.add("fallback");
  sheet.src = new URL("./assets/hub.webp?v=chamber1", import.meta.url).href;
  return {
    pulsePath(near) {
      if (!loaded) return;
      const rect = canvas.getBoundingClientRect();
      // The bitmap may be letterboxed inside the canvas on narrow screens.
      const height = Math.min(
        rect.height,
        (rect.width * canvas.height) / canvas.width,
      );
      const top = rect.top + (rect.height - height) / 2;
      const x = rect.left + rect.width / 2;
      // Normalized projections of the console and grid lights in hub.webp.
      return [
        { x, y: top + height * 0.548 },
        { x, y: top + height * (near ? 0.895 : 0.463) },
      ];
    },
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
        if (reduced) paint();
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
  };
}
