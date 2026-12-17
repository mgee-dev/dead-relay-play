import { arc } from "./arc.js";
import * as T from "./three/three.module.min.js";
export function create() {
  const renderer = new T.WebGLRenderer({ antialias: true }),
    world = new T.Scene(),
    camera = new T.PerspectiveCamera(43, 1, 0.1, 50);
  document.querySelector("#scene").append(renderer.domElement);
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  world.background = new T.Color(0x110b09);
  world.fog = new T.FogExp2(0x210d09, 0.062);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#69635b";
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 70000; i++) {
    ctx.fillStyle = Math.random() < 0.5 ? "#1c070327" : "#baa28c20";
    ctx.fillRect(
      Math.random() * 512,
      Math.random() * 512,
      i < 400 ? Math.random() * 80 : 3,
      Math.random() * 3,
    );
  }
  const grain = new T.CanvasTexture(canvas);
  grain.wrapS = grain.wrapT = T.RepeatWrapping;
  grain.repeat.set(3, 3);
  grain.colorSpace = T.SRGBColorSpace;
  const steel = new T.MeshStandardMaterial({
    map: grain,
    bumpMap: grain,
    bumpScale: 0.08,
    roughness: 0.61,
    metalness: 0.33,
  });
  const ink = new T.MeshStandardMaterial({ color: 0x181714 });
  const hot = new T.MeshBasicMaterial({ color: 0xff4018 });
  const box = new T.BoxGeometry(),
    pipe = new T.CylinderGeometry(1, 1, 1, 20);
  function mesh(x, y, z, w, h, d, mat = steel, geo = box) {
    const m = new T.Mesh(geo, mat);
    m.scale.set(w, h, d);
    m.position.set(x, y, z);
    m.receiveShadow = m.castShadow = true;
    world.add(m);
    return m;
  }
  mesh(0, -0.22, 0, 12, 0.44, 7);
  for (let i = -6; i <= 6; i++) {
    mesh(i * 1.5, 3, -5, 1.47, 10, 0.2);
    mesh(i * 1.5 + 0.7, 3, -4.8, 0.09, 10, 0.16, ink);
    mesh(
      i * 0.78,
      0.013,
      2.3,
      0.25,
      0.018,
      0.36,
      i % 2 ? ink : steel,
    ).rotation.y = 0.42;
  }
  for (const x of [-4, -3.45, 3.7, 4.3, 5]) {
    mesh(x, 3, -3.6, 0.24, 9, 0.24, steel, pipe);
    for (const y of [1, 1.2, 4]) mesh(x, y, -3.6, 0.3, 0.1, 0.3, ink, pipe);
  }
  for (let i = 0; i < 12; i++)
    mesh(0.3, 1 + i * 0.2, -4.45, 3.9, 0.14, 0.4, ink).rotation.x = 0.3;
  for (const x of [-2, 2.65]) {
    mesh(x, 2.2, -4.1, 0.23, 3.6, 0.3, ink);
    mesh(x, 2.2, -3.92, 0.09, 3, 0.08, hot);
    const glow = new T.PointLight(0xff2507, 52, 8);
    glow.position.set(x, 2, -3);
    world.add(glow);
  }
  for (let i = 0; i < 4; i++) {
    const path = new T.CatmullRomCurve3(
      [
        [-6, 5, -2],
        [-2, 3.5 + i * 0.23, -3],
        [1, 4 + i * 0.4, -3],
        [5, 6, -3],
      ].map((v) => new T.Vector3(...v)),
    );
    mesh(0, 0, 0, 1, 1, 1, ink, new T.TubeGeometry(path, 32, 0.04, 6));
  }
  const lamp = new T.SpotLight(0xffe7bf, 120, 18, 0.77, 0.78);
  lamp.position.set(1, 6, 2);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(1024, 1024);
  lamp.shadow.normalBias = 0.02;
  world.add(lamp, new T.HemisphereLight(0xffebdc, 0x70200d, 1.1));
  // Public pulse counter. Private Spyglass results stay in the player's panel.
  const screen = document.createElement("canvas");
  screen.width = 768;
  screen.height = 300;
  const pen = screen.getContext("2d"),
    map = new T.CanvasTexture(screen);
  map.colorSpace = T.SRGBColorSpace;
  mesh(0, 2.32, -1.35, 4.1, 1.78, 0.25, steel);
  mesh(0, 2.32, -1.21, 3.92, 1.58, 0.075, ink);
  mesh(
    0,
    2.32,
    -1.16,
    3.78,
    1.48,
    1,
    new T.MeshBasicMaterial({ map }),
    new T.PlaneGeometry(),
  );
  mesh(0, 0.78, -1.35, 0.6, 1.56, 0.26, ink);
  mesh(0.15, 0.13, 1.12, 1.65, 0.26, 0.85, steel);
  let previous = "";
  function counter(g, reveal) {
    const playing = g && g.phase !== "lobby";
    const label = playing
      ? reveal
        ? g.last
        : g.phase === "end"
          ? "FINISHED"
          : "ROUND " + g.round
      : "DEAD RELAY";
    const key = [label, g?.total, g?.bad, g?.mult, playing].join("/");
    if (previous === key) return;
    previous = key;
    pen.fillStyle = "#091510";
    pen.fillRect(0, 0, 768, 300);
    pen.textAlign = "center";
    pen.font = "bold 34px monospace";
    pen.fillStyle = "#c2b5a0";
    pen.fillText(
      playing
        ? reveal
          ? "LAST PULSE"
          : "PULSES LEFT"
        : "DR–07   /   POWER ONLINE",
      384,
      54,
    );
    pen.fillStyle = label === "Dangerous" ? "#ff6247" : "#90f9c8";
    pen.shadowBlur = 18;
    pen.shadowColor = pen.fillStyle;
    pen.font = "bold 92px monospace";
    pen.fillText(label.toUpperCase(), 384, 161);
    pen.shadowBlur = 0;
    const n = playing ? g.total : 8;
    for (let i = 0; i < n; i++) {
      pen.fillStyle = playing
        ? i < g.total - g.bad
          ? "#90f9c8"
          : "#ff6247"
        : "#ff9140";
      pen.fillRect(384 + (i - n / 2) * 78 + 6, 198, 66, 43);
    }
    pen.fillStyle = "#0b100e55";
    for (let y = 0; y < 300; y += 6) pen.fillRect(0, y, 768, 2);
    map.needsUpdate = true;
  }
  const display = arc(world, steel, ink);
  let options = {},
    game,
    last = 0,
    pulse = -2000;
  function resize() {
    renderer.setPixelRatio(
      options["Low performance"]
        ? 0.65
        : options.Graphics
          ? Math.min(devicePixelRatio, 1.5)
          : 0.9,
    );
    const w = innerWidth,
      compact = w <= 900;
    const h = compact ? Math.round(w * 0.62) : innerHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.clearViewOffset();
    if (!compact) camera.setViewOffset(w, h, -w * 0.222, 0, w, h);
    camera.fov = compact
      ? 34
      : Math.max(
          42,
          (2 * Math.atan(2.6 / (5.8 * camera.aspect * 0.51)) * 180) / Math.PI,
        );
    camera.updateProjectionMatrix();
  }
  addEventListener("resize", resize);
  renderer.setAnimationLoop((t) => {
    const still = options["Reduced motion"],
      low = options["Low performance"];
    if (document.hidden || t - last < (low || still ? 65 : 30)) return;
    last = t;
    const a = still || !options.Camera ? 0 : Math.sin(t * 0.00041);
    const age = t - pulse;
    const k = still
      ? 0
      : Math.max(0, Math.min(1, age / 220, (1550 - age) / 260));
    camera.position.set(
      0.2 + a * 0.15,
      3.6 + a * 0.14,
      innerWidth <= 900 ? 7.7 : 7.4,
    );
    camera.lookAt(0, 1.59, 0);
    display(t, still, game?.phase === "lobby" ? null : game?.last, k);
    counter(game, age < 1400 && game?.last);
    lamp.intensity = 115 + 40 * k + a * 4;
    renderer.render(world, camera);
    if (!renderer.domElement.dataset.rendered)
      renderer.domElement.dataset.rendered = "true";
  });
  return {
    pulse() {
      pulse = performance.now();
    },
    update(o, g) {
      const changed =
        !renderer.domElement.isConnected ||
        options.Graphics !== o.Graphics ||
        options["Low performance"] !== o["Low performance"];
      options = { ...o };
      game = g;
      renderer.shadowMap.enabled = o.Shadows && !o["Low performance"];
      if (changed) resize();
      if (!game || game.phase === "lobby") pulse = -2000;
    },
  };
}

