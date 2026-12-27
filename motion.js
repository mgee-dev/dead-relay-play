import { environmentId, originalEnvironment } from "./environments.js?v=env1";
import { backdropSlot } from "./round-cues.js?v=rounds1";
import { remainingItems } from "./item-cues.js?v=items2";
import { opponents, opponentId } from "./opponents.js?v=robots1";
export function createMotion() {
  const root = document.querySelector("#scene");
  const canvas = document.createElement("canvas"),
    ctx = canvas.getContext("2d");
  const crop = [110, 43, 340, 255];
  let sheet,
    idle,
    chosen,
    readyId = "echo",
    readyEnvironment = originalEnvironment,
    reduced = false,
    slow = false,
    loaded = false;
  let reactionUntil = 0,
    reactionOffset = 0,
    previousRound = 0,
    previousPhase;
  function react(kind) {
    if (!reduced) {
      reactionUntil = performance.now() + 530;
      reactionOffset =
        kind === "shield" ? 5 : kind === "hit" || kind === "lose" ? 9 : 3;
    }
  }
  // Only repaint the operator crop. The board and routing projections remain
  // the same for both renderers and for every portrait.
  function idleFrame() {
    if (
      document.hidden ||
      reduced ||
      !loaded ||
      !idle?.naturalWidth ||
      chosen !== readyEnvironment + ":" + readyId
    )
      return;
    const [x, y, w, h] = crop;
    const columns = readyEnvironment === originalEnvironment ? 5 : 4;
    const frames = columns * 3;
    const t = performance.now(),
      offset = t < reactionUntil ? reactionOffset : 0;
    const i =
      (Math.floor((t * frames) / opponents[readyId].idleMs) + offset) % frames;
    ctx.drawImage(
      idle,
      (i % columns) * w,
      Math.floor(i / columns) * h,
      w,
      h,
      x,
      y,
      w,
      h,
    );
  }
  let loop;
  function schedule() {
    clearInterval(loop);
    loop = null;
    if (!reduced && !document.hidden)
      loop = setInterval(idleFrame, slow ? 166 : 83);
  }
  document.addEventListener("visibilitychange", schedule);
  const props = document.createElement("div");
  const status = document.createElement("div");
  status.className = "item-stage-status";
  status.setAttribute("aria-hidden", "true");
  props.className = "table-props";
  root.replaceChildren(canvas, props);
  props.append(status);
  root.classList.add("motion");
  const syncProps = () => {
    props.style.width = canvas.offsetWidth + "px";
    props.style.height = canvas.offsetHeight + "px";
  };
  const observer = new ResizeObserver(syncProps);
  observer.observe(canvas);
  function paint() {
    if (loaded && sheet?.complete && sheet.naturalWidth)
      ctx.drawImage(sheet, 0, 0);
  }
  function frameAsset(environment, id, suffix) {
    if (environment !== originalEnvironment)
      return new URL(
        "./assets/environments/" +
          environment +
          "/" +
          id +
          suffix +
          (environment === "orbital" ? ".webp?v=env1-shutters" : ".webp?v=env1"),
        import.meta.url,
      ).href;
    const file =
      id === "echo" ? (suffix ? "idle" : "hub") : "opponents/" + id + suffix;
    return new URL("./assets/" + file + ".webp?v=graphics2", import.meta.url)
      .href;
  }
  function loadIdle() {
    if (
      reduced ||
      !loaded ||
      chosen !== readyEnvironment + ":" + readyId ||
      idle
    )
      return;
    idle = new Image();
    idle.src = frameAsset(readyEnvironment, readyId, "-idle");
  }
  function loadOpponent(environment, id) {
    const key = environment + ":" + id;
    if (chosen === key) return;
    chosen = key;
    delete canvas.dataset.rendered;
    reactionUntil = 0;
    loaded = false;
    idle = null;
    const image = new Image();
    image.onload = () => {
      if (chosen !== key || sheet !== image) return;
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      loaded = true;
      readyId = id;
      readyEnvironment = environment;
      canvas.dataset.environment = environment;
      root.classList.remove("fallback");
      paint();
      syncProps();
      loadIdle();
      canvas.dataset.opponent = id;
      canvas.dataset.rendered = "true";
    };
    image.onerror = () => {
      if (sheet === image) root.classList.add("fallback");
    };
    sheet = image;
    image.src = frameAsset(environment, id, "");
  }
  return {
    react,
    dispose() {
      clearInterval(loop);
      observer.disconnect();
      document.removeEventListener("visibilitychange", schedule);
      chosen = null;
      sheet = idle = null;
    },
    consumeShield(near) {
      status
        .querySelector('[data-shield="' + (near ? "near" : "far") + '"]')
        ?.remove();
    },
    pulsePath(near) {
      if (canvas.width <= 300) return;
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
        { x, y: top + height * 0.563 },
        { x, y: top + height * (near ? 0.887 : 0.472) },
      ];
    },
    update(o, g) {
      const changed =
        reduced !== o["Reduced motion"] || slow !== o["Low performance"];
      reduced = o["Reduced motion"];
      slow = o["Low performance"];
      if (changed || loop === undefined) schedule();
      loadOpponent(environmentId(g?.environment), opponentId(g?.opponent));
      if (reduced) paint();
      else loadIdle();
      if (g?.opponent && !g.replay) {
        if (g.phase === "end" && previousPhase === "play")
          react(g.turn === "two" ? "win" : "lose");
        else if (
          !g.roundChanging &&
          g.phase === "play" &&
          (g.round !== previousRound || previousPhase !== "play")
        )
          react("round");
      }
      if (!g?.replay) {
        previousPhase = g?.phase;
        previousRound = g?.round ?? 0;
      }
      props.replaceChildren(status);
      status.replaceChildren();
      const state = remainingItems(g);
      for (const [key, on] of Object.entries(state)) {
        if (!on) continue;
        const mark = document.createElement("i");
        mark.className = "item-stage-" + key;
        if (key === "near" || key === "far") mark.dataset.shield = key;
        if (key === "jammer") mark.classList.add("item-stage-at-" + on);
        status.append(mark);
      }
      if (g?.phase === "play" && !g.covered) {
        [...new Set(g.hand)].forEach((name, i) => {
          const img = new Image();
          img.alt = "";
          img.dataset.name = name;
          img.src =
            "./assets/" + name.toLowerCase().replaceAll(" ", "-") + ".png";
          const [x, y] = backdropSlot(i);
          img.style.left = x + "%";
          img.style.top = y + "%";
          props.append(img);
        });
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
