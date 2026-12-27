import * as T from "./three/three.module.min.js";
import {
  buildChamber,
  deckTexture,
  labelTexture,
  softLightTexture,
} from "./room.js?v=chamber1";
import { createPulseScene } from "./pulse-scene.js?v=chamber1";
const black = 0x181619,
  iron = 0x68646a,
  wood = 0x80422c,
  gold = 0xe3aa51,
  red = 0xa3281d,
  white = 0xe7dfc4;
const cube = new T.BoxGeometry(),
  round = new T.CylinderGeometry(1, 1, 1, 12),
  orb = new T.IcosahedronGeometry(1, 1);
const paints = new Map();
function mesh(g, c, x, y, z, w, h, d, geo = cube) {
  if (!paints.has(c))
    paints.set(
      c,
      new T.MeshStandardMaterial({
        color: c,
        flatShading: true,
        roughness: 0.67,
      }),
    );
  const m = new T.Mesh(geo, paints.get(c));
  m.position.set(x, y, z);
  m.scale.set(w, h, d);
  m.castShadow = m.receiveShadow = true;
  g.add(m);
  return m;
}
function shape(g, c, pts, h, y) {
  const geo = new T.ExtrudeGeometry(
    new T.Shape(pts.map(([x, z]) => new T.Vector2(x, -z))),
    { depth: h, bevelSize: 0.014, bevelThickness: 0.012, bevelSegments: 1 },
  );
  const m = mesh(g, c, 0, y, 0, 1, 1, 1, geo);
  m.rotation.x = -Math.PI / 2;
  return m;
}
function ring(g, x, z, r, c) {
  const m = mesh(
    g,
    c,
    x,
    0.12,
    z,
    1,
    1,
    1,
    new T.TorusGeometry(r, 0.049, 6, 18),
  );
  m.rotation.x = Math.PI / 2;
}
function prop(name) {
  const g = new T.Group(),
    b = (...a) => mesh(g, ...a);
  switch (name) {
    case "Spyglass":
      ring(g, 0, -0.22, 0.32, black);
      b(0x82b5c6, 0, 0.106, -0.22, 0.3, 0.04, 0.3, round);
      b(white, -0.12, 0.14, -0.31, 0.065, 0.01, 0.085, orb);
      b(wood, 0, 0.12, 0.4, 0.14, 0.13, 0.62);
      b(gold, 0, 0.12, 0.18, 0.18, 0.15, 0.1);
      break;
    case "Amplifier":
      b(black, 0, 0.11, 0, 0.94, 0.22, 1);
      for (let i = -1; i <= 1; i++) {
        b(gold, i * 0.27, 0.32, 0, 0.1, 0.36, 0.1, round);
        b(0x71ffdb, i * 0.27, 0.53, 0, 0.085, 0.07, 0.085, round);
      }
      break;
    case "Jammer":
      b(iron, 0, 0.17, 0, 0.52, 0.3, 0.52, round);
      for (const x of [-0.22, 0, 0.22]) b(red, x, 0.4, 0, 0.1, 0.09, 0.63);
      break;
    case "Shield":
      shape(
        g,
        iron,
        [
          [-0.49, -0.52],
          [0.49, -0.52],
          [0.39, 0.24],
          [0, 0.61],
          [-0.39, 0.24],
        ],
        0.12,
        0.03,
      );
      shape(
        g,
        0x245466,
        [
          [-0.4, -0.44],
          [0.4, -0.44],
          [0.31, 0.2],
          [0, 0.49],
          [-0.31, 0.2],
        ],
        0.04,
        0.16,
      );
      b(gold, 0, 0.22, -0.09, 0.12, 0.04, 0.63);
      b(gold, 0, 0.22, -0.18, 0.53, 0.04, 0.12);
      break;
    case "Repair Pack":
      b(red, 0, 0.2, 0, 1.12, 0.37, 0.78);
      b(white, 0, 0.41, 0, 0.19, 0.05, 0.58);
      b(white, 0, 0.41, 0, 0.58, 0.05, 0.19);
      b(black, 0, 0.19, -0.46, 0.48, 0.12, 0.11);
      break;
    case "Unstable Battery":
      b(gold, 0, 0.19, 0, 0.67, 0.35, 1);
      for (const z of [-0.43, 0.43]) b(black, 0, 0.2, z, 0.71, 0.38, 0.15);
      b(iron, 0, 0.19, -0.57, 0.3, 0.24, 0.17);
      shape(
        g,
        black,
        [
          [0.13, -0.32],
          [-0.19, 0.04],
          [0, 0.04],
          [-0.08, 0.32],
          [0.2, -0.07],
          [0.03, -0.07],
        ],
        0.03,
        0.38,
      );
      break;
    case "Inverter":
      b(black, 0, 0.16, 0, 0.84, 0.32, 1.12);
      for (const i of [-1, 1]) {
        b(i === 1 ? 0x63ddaa : 0xf35231, i * 0.2, 0.34, 0, 0.32, 0.05, 0.9);
        b(white, i * 0.2, 0.4, i * 0.19, 0.25, 0.09, 0.22);
      }
      break;
    case "Discard":
      b(iron, 0, 0.22, 0, 0.36, 0.4, 0.36, round);
      b(black, 0, 0.42, 0, 0.42, 0.07, 0.42, round);
      b(red, 0, 0.5, 0, 0.32, 0.13, 0.32, round);
      b(white, 0, 0.58, 0, 0.42, 0.02, 0.08);
      break;
    case "Steal":
      b(wood, 0, 0.1, 0.3, 0.19, 0.16, 0.62);
      ring(g, 0, -0.22, 0.31, iron);
      for (const i of [-1, 1])
        b(gold, i * 0.29, 0.12, -0.44, 0.09, 0.12, 0.35).rotation.y = -i * 0.3;
      break;
  }
  return g;
}
export function create() {
  const r = new T.WebGLRenderer({ alpha: true }),
    s = new T.Scene(),
    cam = new T.PerspectiveCamera(50, 1, 0.1, 50);
  const canvas = r.domElement;
  canvas.style.imageRendering = "pixelated";
  document.querySelector("#scene").append(canvas);
  const models = {},
    icons = {};
  const studio = new T.Scene(),
    view = new T.OrthographicCamera(-0.88, 0.88, 0.88, -0.88, 0.1, 10);
  view.position.set(0, 3, 1.6);
  view.lookAt(0, 0.12, 0);
  const sun = new T.DirectionalLight(0xffebd8, 2.6);
  sun.position.set(-2, 5, 3);
  studio.add(sun, new T.AmbientLight(0xffffff, 1.3));
  r.setSize(80, 80);
  for (const n of [
    "Amplifier",
    "Spyglass",
    "Jammer",
    "Inverter",
    "Steal",
    "Shield",
    "Repair Pack",
    "Unstable Battery",
    "Discard",
  ]) {
    const obj = (models[n] = prop(n));
    studio.add(obj);
    obj.rotation.y = -0.57;
    r.render(studio, view);
    icons[n] = canvas.toDataURL();
    s.add(obj);
  }
  s.background = new T.Color(0x0b1418);
  s.fog = new T.FogExp2(0x14242b, 0.05);
  buildChamber(s);
  const b = (...a) => mesh(s, ...a);
  const table = b(0xffffff, 0, -0.2, 0, 7, 0.4, 10);
  table.material = new T.MeshStandardMaterial({
    map: deckTexture(),
    roughness: 0.54,
    metalness: 0.27,
  });
  b(0x243035, 0, -0.49, 0, 7.26, 0.19, 10.34);
  b(0x162128, 0, -0.9, 0, 5.9, 0.7, 8.9);
  for (const side of [-1, 1]) {
    b(0x1a252a, 3.58 * side, -0.04, 0, 0.22, 0.25, 10.36);
    b(0x87908a, 3.54 * side, 0.083, 0, 0.058, 0.04, 10.32);
    b(0x6e4d34, 3.68 * side, -0.13, 0, 0.045, 0.055, 9.81);
    b(0x243238, 0, -0.05, 5.1 * side, 7.34, 0.24, 0.23);
    for (const z of [-3.85, -1.3, 1.3, 3.85])
      b(0x495356, 3.56 * side, 0.058, z, 0.29, 0.112, 0.27);
  }

  // The charge, pulse choreography and terminals share these hub coordinates.
  const hub = new T.Group();
  s.add(hub);
  hub.position.z = 0.28;
  const node = (...args) => mesh(hub, ...args);
  const lamp = new T.MeshBasicMaterial({ color: 0x72ffe0 });
  const stationColors = [new T.Color(0xffb47b), new T.Color(0x7cdbc9)];
  const gridLamps = stationColors.map(
    (color) => new T.MeshBasicMaterial({ color }),
  );
  const chrome = 0x6e7d7e,
    housing = 0x202c30,
    brass = 0xa47040;
  for (const side of [-1, 1]) {
    const material = gridLamps[side === 1 ? 1 : 0];
    const z = side * 2.95;
    node(housing, 0, 0.033, side * 1.84, 0.75, 0.073, 2.38);
    for (const x of [-0.22, 0, 0.22])
      node(brass, x, 0.065, side * 1.86, 0.063, 0.024, 2.12);
    for (const end of [1.4, 2.27])
      node(chrome, 0, 0.09, side * end, 0.68, 0.075, 0.12);
    node(housing, 0, 0.081, z, 1.95, 0.16, 0.76);
    node(chrome, 0, 0.16, z, 1.76, 0.12, 0.6);
    node(0x121e22, 0, 0.226, z, 1.35, 0.05, 0.39);
    for (const x of [-0.8, 0.8]) {
      node(housing, x, 0.193, z, 0.25, 0.22, 0.59);
      node(brass, x, 0.303, z, 0.12, 0.02, 0.45);
    }
    for (let i = -2; i <= 2; i++)
      node(white, i * 0.24, 0.265, z, 0.147, 0.04, 0.16).material = material;
    node(housing, 0, 0.182, z + 0.355, 1.52, 0.115, 0.25);
    const plate = new T.Mesh(
      new T.PlaneGeometry(1.41, 0.21),
      new T.MeshBasicMaterial({
        map: labelTexture(384, 76, (c) => {
          c.fillStyle = "#162125";
          c.fillRect(0, 0, 384, 76);
          c.fillStyle = side === 1 ? "#69ae9e" : "#ac805b";
          c.fillRect(8, 10, 44, 56);
          c.font = "bold 30px monospace";
          c.fillStyle = "#111d1e";
          c.fillText(side === 1 ? "A" : "B", 20, 49);
          c.fillStyle = "#c0c9c2";
          c.fillText(side === 1 ? "LOCAL GRID" : "RIVAL GRID", 67, 49);
          c.fillStyle = "#637470";
          for (let i = 0; i < 3; i++) c.fillRect(284 + i * 29, 34, 18, 7);
        }),
      }),
    );
    plate.rotation.x = -Math.PI / 2;
    plate.position.set(0, 0.241, z + 0.355);
    hub.add(plate);
  }

  const faceted = new T.CylinderGeometry(1, 1, 1, 12);
  node(housing, 0, 0.125, 0, 1.34, 0.25, 1.34, faceted);
  node(chrome, 0, 0.302, 0, 1.22, 0.11, 1.22, faceted);
  node(0x172429, 0, 0.368, 0, 1.08, 0.11, 1.08, faceted);
  node(brass, 0, 0.416, 0, 0.84, 0.043, 0.84, faceted);
  node(housing, 0, 0.445, 0, 0.73, 0.061, 0.73, faceted);
  const coil = node(
    white,
    0,
    0.487,
    0,
    1,
    1,
    1,
    new T.TorusGeometry(0.76, 0.024, 5, 32),
  );
  coil.rotation.x = Math.PI / 2;
  coil.material = new T.MeshBasicMaterial({ color: 0x609788 });
  const core = node(
    white,
    0,
    0.83,
    0,
    0.31,
    0.46,
    0.31,
    new T.OctahedronGeometry(),
  );
  core.material = lamp;
  const rotor = new T.Group();
  hub.add(rotor);
  const ring = mesh(
    rotor,
    chrome,
    0,
    0.52,
    0,
    1,
    1,
    1,
    new T.TorusGeometry(0.91, 0.048, 6, 24),
  );
  ring.rotation.x = Math.PI / 2;
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const contact = mesh(
      rotor,
      brass,
      Math.sin(a) * 0.91,
      0.539,
      Math.cos(a) * 0.91,
      0.15,
      0.058,
      0.17,
    );
    contact.rotation.y = a;
  }
  for (const side of [-1, 1]) {
    const arm = node(chrome, side * 1.01, 0.53, 0, 0.18, 0.36, 0.36);
    arm.rotation.z = side * 0.3;
    node(housing, side * 1.21, 0.22, 0, 0.38, 0.28, 0.66);
    node(brass, side * 1.29, 0.374, 0, 0.12, 0.027, 0.44);
  }
  // Batch repeated metalwork and contacts while leaving moving parts separate.
  const sockets = new Map();
  for (const child of hub.children) {
    if (child.geometry !== cube) continue;
    if (!sockets.has(child.material)) sockets.set(child.material, []);
    sockets.get(child.material).push(child);
  }
  for (const [material, parts] of sockets) {
    if (parts.length < 3) continue;
    const batch = new T.InstancedMesh(cube, material, parts.length);
    batch.castShadow = batch.receiveShadow = true;
    parts.forEach((part, i) => {
      part.updateMatrix();
      batch.setMatrixAt(i, part.matrix);
      part.removeFromParent();
    });
    hub.add(batch);
  }
  let last = 0,
    dirty = true,
    opt = {};
  const dealer = new T.Group();
  s.add(dealer);
  dealer.position.set(0, 0, -5.95);
  const head = new T.Group(),
    eyes = [];
  dealer.add(head);
  const d = (color, x, y, ...a) => mesh(head, color, x, y - 1.42, ...a);
  const body = (...a) => mesh(dealer, ...a);
  const chest = body(0x5e1213, 0, 0.16, 0, 1.75, 1.1, 0.64, orb);
  const lens = new T.MeshBasicMaterial({ color: 0xffec99 });
  d(black, 0, 1.45, 0, 0.91, 1.03, 0.85, orb);
  d(0x81291e, 0, 1.43, 0.43, 0.77, 0.87, 0.56, orb);
  for (const i of [-1, 1]) {
    d(black, i * 0.31, 1.6, 0.93, 0.24, 0.21, 0.12, orb);
    const trim = d(
      gold,
      i * 0.31,
      1.6,
      1.013,
      1,
      1,
      1,
      new T.TorusGeometry(0.198, 0.022, 5, 14),
    );
    trim.scale.y = 0.9;
    const eye = d(0xffbb54, i * 0.31, 1.61, 1.055, 0.072, 0.098, 0.03, orb);
    eye.material = lens;
    eyes.push(eye);
    body(0x640f12, i * 1.42, 0.36, 0.54, 0.46, 0.49, 1.09, orb);
    body(black, i * 1.37, 0.35, 1.26, 0.47, 0.31, 0.44, orb);
    for (let j = 0; j < 4; j++)
      body(gold, i * (1.1 + j * 0.17), 0.33, 1.6, 0.06, 0.09, 0.18, orb);
  }
  d(black, 0, 1.16, 0.91, 0.45, 0.21, 0.105, orb);
  for (let i = -4; i <= 4; i++)
    d(
      0xc59c67,
      i * 0.085,
      1.12 + 0.009 * i * i,
      1.01 - 0.005 * i * i,
      0.057,
      0.11,
      0.04,
    );
  d(black, 0, 2.26, 0.06, 1.1, 0.1, 0.89, round);
  d(black, 0, 2.56, 0, 0.78, 0.56, 0.74, round);
  d(gold, 0, 2.4, 0, 0.79, 0.07, 0.76, round);
  const key = new T.DirectionalLight(0xe4e9e5, 2.48);
  key.position.set(-3, 7, 3.4);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -7, right: 7, top: 8, bottom: -8 });
  key.shadow.normalBias = 0.022;
  const rim = new T.PointLight(0xff7b3c, 38, 7.8);
  rim.position.set(-1.15, 3.4, -5.8);
  const edge = new T.DirectionalLight(0x78c7c5, 0.98);
  edge.position.set(4, 3, -5);
  s.add(key, rim, edge, new T.HemisphereLight(0xb2cdd8, 0x50382d, 0.72));
  const lightTexture = softLightTexture();
  const haze = [];
  for (const side of [-1, 1]) {
    const mist = new T.Sprite(
      new T.SpriteMaterial({
        map: lightTexture,
        color: 0x4299a2,
        opacity: 0.13,
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
      }),
    );
    mist.position.set(side * 3.12, 2.2, -7.47);
    mist.scale.set(1.78, 4.7, 1);
    s.add(mist);
    haze.push(mist);
  }
  const spill = new T.Mesh(
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({
      map: lightTexture,
      color: 0x87e7c9,
      opacity: 0,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  spill.rotation.x = -Math.PI / 2;
  spill.visible = false;
  hub.add(spill);
  let itemLightUntil = 0;
  const root = canvas.parentElement;
  function resize() {
    dirty = true;
    const tablet = !!getComputedStyle(root).getPropertyValue("--tablet"),
      w = tablet ? root.clientWidth : innerWidth,
      small = tablet || w <= 900,
      h = tablet
        ? root.clientHeight
        : small
          ? Math.min(w * 1.15, innerHeight * 0.58)
          : innerHeight;
    r.setPixelRatio(opt["Low performance"] ? 0.46 : opt.Graphics ? 0.82 : 0.62);
    canvas.style.imageRendering =
      opt.Graphics && !opt["Low performance"] ? "auto" : "pixelated";
    r.setSize(w, h);
    document.body.style.setProperty("--table-height", h + "px");
    cam.clearViewOffset();
    cam.aspect = w / h;
    if (!small) cam.setViewOffset(w, h, -w * 0.218, 0, w, h);
    cam.updateProjectionMatrix();
  }
  addEventListener("resize", resize);
  const observer = new ResizeObserver(resize);
  observer.observe(root);
  const pulse = createPulseScene(hub, core, coil, gridLamps);
  let pulsePhase,
    disposed = false;
  function draw(t, force = false) {
    if (
      document.hidden ||
      (!dirty && opt["Reduced motion"]) ||
      (!force && t - last < (opt["Low performance"] ? 65 : 32))
    )
      return;
    dirty = false;
    last = t;
    const a = opt["Reduced motion"] || !opt.Camera ? 0 : Math.sin(t * 0.00063);
    const smooth = (x) => T.MathUtils.smoothstep(x, 0, 1);
    const sway = opt.Camera && !opt["Low performance"] ? pulse.camera : 0;
    cam.position.set(0.07 * a, 4.65 - Math.abs(sway), 7.55 - sway);
    cam.lookAt(0, 0.72, -0.81 + sway * 1.8);
    const still = opt["Reduced motion"];
    const phase = still ? 0 : (t % 5000) / 5000;
    const breath = Math.sin(phase * Math.PI * 2);
    const glance =
      smooth((phase - 0.13) / 0.08) - smooth((phase - 0.33) / 0.09);
    const tilt = smooth((phase - 0.53) / 0.11) - smooth((phase - 0.79) / 0.14);
    const blink = Math.max(
      0,
      1 - Math.abs(phase - 0.24) / 0.029,
      1 - Math.abs(phase - 0.82) / 0.024,
    );
    rotor.rotation.y = still ? 0 : t * 0.00028;
    core.rotation.y = still ? 0 : t * 0.00072;
    core.position.y = 0.83 + 0.08 * breath;
    head.position.set(0.06 * breath, 1.42 + 0.06 * breath, 0);
    head.rotation.set(
      0.04 * breath,
      -0.21 * glance + 0.12 * tilt,
      0.17 * tilt - 0.06 * glance,
    );
    chest.scale.y = 1.1 + 0.045 * breath;
    eyes.forEach((eye, i) => {
      eye.position.x = (i ? 1 : -1) * 0.31 - 0.043 * glance + 0.023 * tilt;
      eye.scale.y = 0.098 * Math.max(0.015, 1 - blink);
    });
    rim.intensity = 43 + breath * 1.5;
    if (!pulsePhase) {
      const itemFade = Math.max(0, (itemLightUntil - t) / 570);
      spill.visible = itemFade > 0 && !opt["Low performance"] && !still;
      if (spill.visible) {
        spill.position.set(0, 0.08, 0);
        spill.scale.set(3.55, 3.55, 1);
        spill.material.opacity = itemFade * 0.22;
      }
    }
    r.render(s, cam);
    canvas.dataset.rendered = "true";
  }
  r.setAnimationLoop(draw);
  return {
    drawPulse(frame, near, hit) {
      if (disposed) return;
      pulse.draw(frame, near, hit, opt["Low performance"]);
      const phaseChanged = frame?.phase !== pulsePhase;
      pulsePhase = frame?.phase;
      const light = pulse.spillLight;
      spill.visible = !!frame && !opt["Low performance"];
      if (spill.visible) {
        spill.position.set(light.position.x, 0.086, light.position.z);
        const size = hit.amplified ? 3.4 : 2.52;
        spill.scale.set(size, size * 0.86, 1);
        spill.material.color.copy(light.color);
        spill.material.opacity = Math.min(0.34, light.intensity * 0.039);
      }
      dirty = true;
      draw(performance.now(), phaseChanged);
    },
    itemLight(name) {
      if (!name) {
        itemLightUntil = 0;
        spill.visible = false;
        dirty = true;
        return;
      }
      spill.material.color.set(
        name === "Amplifier"
          ? 0xe6a45a
          : name === "Inverter"
            ? 0xc19aff
            : 0x72c8d0,
      );
      itemLightUntil = performance.now() + 570;
    },
    pulsePath(near) {
      if (!canvas.dataset.rendered) return;
      const rect = canvas.getBoundingClientRect();
      const project = (y, z) => {
        const point = new T.Vector3(0, y, hub.position.z + z).project(cam);
        return {
          x: rect.left + ((1 + point.x) * rect.width) / 2,
          y: rect.top + ((1 - point.y) * rect.height) / 2,
        };
      };
      return [project(core.position.y, 0), project(0.27, near ? 2.95 : -2.95)];
    },
    dispose() {
      disposed = true;
      observer.disconnect();
      r.setAnimationLoop(null);
      removeEventListener("resize", resize);
      pulse.dispose();
      r.dispose();
    },
    pickup(name) {
      const model = models[name];
      if (!model?.visible) return null;
      const point = model.position.clone();
      point.y = 0.16;
      point.project(cam);
      const rect = canvas.getBoundingClientRect();
      return {
        x: rect.left + ((1 + point.x) * rect.width) / 2,
        y: rect.top + ((1 - point.y) * rect.height) / 2,
        size: rect.height * 0.218,
        hide: () => {
          model.visible = false;
          dirty = true;
        },
      };
    },
    inspect(x, y) {
      const rect = canvas.getBoundingClientRect();
      const ray = new T.Raycaster();
      ray.setFromCamera(
        {
          x: (2 * (x - rect.left)) / rect.width - 1,
          y: 1 - (2 * (y - rect.top)) / rect.height,
        },
        cam,
      );
      for (const [name, model] of Object.entries(models)) {
        if (model.visible && ray.intersectObject(model, true).length)
          return { name, src: icons[name] };
      }
    },
    update(o, g) {
      dirty = true;
      lamp.color.set(
        g?.mult === 2 ? 0xffb745 : g?.inverted ? 0xc699ff : 0x72ffe0,
      );
      for (let i = 0; i < gridLamps.length; i++)
        gridLamps[i].color.copy(
          g?.mult === 2 || g?.inverted ? lamp.color : stationColors[i],
        );
      const change =
        opt.Graphics === undefined ||
        opt.Graphics !== o.Graphics ||
        opt["Low performance"] !== o["Low performance"];
      opt = { ...o };
      if (change) resize();
      r.shadowMap.enabled = o.Shadows && !o["Low performance"];
      for (const mist of haze) mist.visible = !o["Low performance"];
      for (const m of Object.values(models)) m.visible = false;
      const list = g
        ? g.covered || g.phase === "end"
          ? []
          : [...new Set(g.hand)]
        : ["Spyglass", "Amplifier", "Jammer", "Repair Pack"];
      list.forEach((n, i) => {
        const m = models[n];
        m.visible = true;
        m.position.set(i % 2 ? -2.1 : 2.1, 0, i < 2 ? 0.96 : -0.99);
        m.rotation.y = i % 2 ? -0.36 : 0.36;
      });
      for (const button of document.querySelectorAll(".gear button")) {
        const img = new Image();
        img.alt = "";
        img.src = icons[button.dataset.id];
        button.querySelector("svg")?.replaceWith(img);
      }
    },
  };
}
