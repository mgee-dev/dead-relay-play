import {
  createEnvironment,
  chamberLighting,
} from "./chambers.js?v=env1-shutters";
import { environmentId, originalEnvironment } from "./environments.js?v=env1";
import { createRoundScene } from "./round-scene.js?v=item-engine";
import { tableSlot } from "./round-cues.js?v=rounds1";
import { createItemScene } from "./item-scene.js?v=item-engine";
import { createRobot } from "./robot-models.js?v=rounds1";
import {
  createSurfaces,
  batchParts,
  disposeGraphics,
} from "./surfaces.js?v=graphics2";
import { fitConsole } from "./console-model.js?v=graphics2";
import {
  graphicsPresets,
  graphicsQuality,
} from "./graphics-quality.js?v=graphics2";
import { opponentId } from "./opponents.js?v=robots1";
import * as T from "./three/three.module.min.js";
import {
  deckTexture,
  labelTexture,
  softLightTexture,
} from "./room.js?v=graphics2";
import { createPulseScene } from "./pulse-scene.js?v=item-engine";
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
export function itemModel(name) {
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
    case "Equilibrium":
      b(black, 0, 0.09, 0, 1.11, 0.18, 0.65);
      b(iron, 0, 0.24, 0, 0.24, 0.35, 0.34);
      b(gold, 0, 0.44, 0, 1.02, 0.08, 0.24).userData.motion = "balance";
      for (const x of [-0.41, 0.41]) {
        b(iron, x, 0.5, 0, 0.26, 0.13, 0.39).userData.motion = "balance";
        b(x < 0 ? 0x75c5aa : 0xe8a65a, x, 0.578, 0, 0.17, 0.024, 0.23).userData.motion = "balance";
        b(black, x, 0.18, 0.21, 0.23, 0.046, 0.052);
      }
      break;
    case "Generator":
      b(black, 0, 0.1, 0, 0.86, 0.2, 1.02);
      b(iron, 0, 0.28, 0, 0.76, 0.28, 0.74);
      for (const x of [-0.22, 0.22]) {
        b(gold, x, 0.46, -0.12, 0.144, 0.13, 0.144, round);
        b(x < 0 ? 0x75c5aa : 0xe8a65a, x, 0.545, -0.12, 0.128, 0.095, 0.128, round).userData.motion = "charge";
      }
      for (const z of [0.14, 0.24, 0.34])
        b(black, 0, 0.436, z, 0.57, 0.033, 0.043);
      break;
    case "Spectrum":
      b(black, 0, 0.1, 0, 1.07, 0.2, 0.68);
      b(iron, 0, 0.25, 0, 0.95, 0.18, 0.56);
      for (const x of [-0.29, 0, 0.29]) {
        b(0x16383e, x, 0.358, -0.02, 0.22, 0.06, 0.35);
        b(0x79c7dc, x, 0.398, -0.02, 0.16, 0.02, 0.28).userData.motion = "segment";
      }
      b(gold, 0, 0.24, 0.36, 0.44, 0.11, 0.04);
      break;
    case "Delay":
      b(black, 0, 0.1, 0, 0.96, 0.2, 0.96);
      b(iron, 0, 0.27, 0, 0.44, 0.17, 0.44, round);
      for (let i = 0; i < 8; i++) {
        const angle = (i * Math.PI) / 4;
        const tab = b(i === 0 ? gold : 0x748488, Math.sin(angle) * 0.34,
          0.36, Math.cos(angle) * 0.34, 0.095, 0.09, 0.21);
        tab.rotation.y = angle;
        tab.userData.motion = "clock";
      }
      b(0xdf895f, 0, 0.375, 0, 0.135, 0.06, 0.135, round);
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
export function create(options) {
  const r = new T.WebGLRenderer({
      alpha: true,
      antialias: graphicsQuality(options) !== "Low",
    }),
    s = new T.Scene(),
    cam = new T.PerspectiveCamera(50, 1, 0.1, 50);
  const canvas = r.domElement;
  r.toneMapping = T.ACESFilmicToneMapping;
  r.shadowMap.type = T.PCFShadowMap;
  r.shadowMap.autoUpdate = false;
  const surfaces = createSurfaces(r, s);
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
    "Equilibrium",
    "Generator",
    "Spectrum",
    "Delay",
  ]) {
    const obj = (models[n] = itemModel(n));
    studio.add(obj);
    obj.rotation.y = -0.57;
    r.render(studio, view);
    icons[n] = canvas.toDataURL();
    s.add(obj);
  }
  s.background = new T.Color(0x10191f);
  s.fog = new T.FogExp2(0x25323a, 0.038);
  let location = originalEnvironment,
    lighting = chamberLighting[location];
  let environment = createEnvironment(s, location, surfaces);
  canvas.dataset.environment = location;
  const deck = new T.Group();
  s.add(deck);
  const b = (...a) => mesh(deck, ...a);
  const table = b(0xffffff, 0, -0.2, 0, 7, 0.4, 10);
  table.material = new T.MeshStandardMaterial({
    map: deckTexture(),
    roughness: 0.47,
    metalness: 0.48,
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

  for (const side of [-1, 1]) {
    b(0x161d20, 2.98 * side, 0.028, 0, 0.36, 0.057, 8.95);
    b(0x536461, 2.94 * side, 0.054, 0, 0.08, 0.033, 8.74);
    for (const z of [-3.91, -2.05, 2.05, 3.91]) {
      b(0x252c2e, 2.94 * side, 0.087, z, 0.25, 0.099, 0.139);
      b(0x94928a, 2.94 * side, 0.136, z, 0.171, 0.02, 0.087);
    }
  }
  batchParts(deck, (child) => child !== table && child.geometry === cube, 2);

  // The charge, pulse choreography and terminals share these hub coordinates.
  const hub = new T.Group();
  s.add(hub);
  hub.position.z = 0.28;
  const node = (...args) => mesh(hub, ...args);
  const lamp = new T.MeshBasicMaterial({ color: 0x92d9be });
  const idleCore = lamp.color.clone(),
    idleCoil = new T.Color(0x609788);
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
  const console = fitConsole(hub, surfaces);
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
  // Batch fixed metalwork without changing the console or pulse pivots.
  for (const child of hub.children) {
    if (child.geometry === cube && child.material.isMeshStandardMaterial)
      surfaces.metal(child.material);
  }
  batchParts(hub, (child) => child.geometry === cube);
  batchParts(rotor, (child) => child.geometry === cube);
  let last = 0,
    dirty = true,
    shadowDirty = true,
    opt = {},
    quality,
    profile = graphicsPresets.High,
    adaptive = 1,
    nextAdapt = 0,
    slowFrames = 0,
    goodFrames = 0,
    lastShadow = 0;
  let identity = "echo",
    robot = createRobot(identity, surfaces);
  s.add(robot.root);
  canvas.dataset.opponent = identity;
  let previousRound = 0,
    previousPhase;
  const key = new T.DirectionalLight(0xffe1bf, 2.15);
  key.position.set(-3.8, 6.4, 2.5);
  key.castShadow = true;
  Object.assign(key.shadow.camera, {
    left: -6,
    right: 6,
    top: 7.2,
    bottom: -6.7,
    far: 25,
  });
  key.shadow.normalBias = 0.027;
  key.shadow.bias = -0.0004;
  const rim = new T.PointLight(0xff995f, 26, 7.8);
  rim.position.set(-2.25, 3.5, -5.25);
  const edge = new T.DirectionalLight(0xa1ccda, 1.8);
  edge.position.set(4, 3, -5);
  const fill = new T.DirectionalLight(0xc3cacc, 0.72);
  fill.position.set(1.85, 2.31, 5.6);
  s.add(key, rim, edge, fill, new T.HemisphereLight(0xb2c4cb, 0x685245, 0.91));
  const lightTexture = softLightTexture();
  for (const [x, z, w, d, y] of [
    [0, 0.28, 3.7, 2.84, 0.008],
    [-1.34, -4.5, 0.9, 0.84, 0.014],
    [1.34, -4.5, 0.9, 0.84, 0.014],
    [0, 3.22, 2.8, 1.34, 0.01],
    [0, -2.66, 2.8, 1.09, 0.009],
  ]) {
    const shadow = new T.Mesh(
      new T.PlaneGeometry(w, d),
      new T.MeshBasicMaterial({
        color: 0x000000,
        map: lightTexture,
        transparent: true,
        depthWrite: false,
        opacity: 0.4,
      }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(x, y, z);
    surfaces.contact(shadow);
    s.add(shadow);
  }
  const haze = [];
  for (const side of [-1, 1]) {
    const mist = new T.Sprite(
      new T.SpriteMaterial({
        map: lightTexture,
        color: 0x4299a2,
        opacity: 0.078,
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
      }),
    );
    mist.position.set(side * 3.12, 2.2, -7.47);
    mist.scale.set(1.48, 4.08, 1);
    s.add(mist);
    haze.push(mist);
  }
  const pool = new T.Mesh(
    new T.PlaneGeometry(3.16, 4.4),
    new T.MeshBasicMaterial({
      map: lightTexture,
      color: 0xe2a968,
      opacity: 0.075,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(-1.34, 0.003, -1.7);
  s.add(pool);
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
  let pulsePhase,
    disposed = false,
    framing = 0,
    frameTarget = 0;
  const accent = new T.PointLight(0x75baa9, 0, 3.1);
  accent.position.set(0, 0.66, 0.53);
  s.add(accent);
  const items = createItemScene(hub, models, accent);
  const rounds = createRoundScene(s, models);
  let round,
    previousRotorTime,
    rotorOffset = 0;
  const readyTint = new T.Color(0xbadfd0);
  pool.visible = false;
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
    const ratio = innerWidth <= 900 ? profile.mobile : profile.ratio;
    r.setPixelRatio(Math.max(profile.min, ratio * adaptive));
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
  let surfacesPending = false,
    surfaceTimer;
  function visible() {
    if (disposed) return;
    r.setAnimationLoop(document.hidden ? null : draw);
    dirty = true;
    last = 0;
  }
  document.addEventListener("visibilitychange", visible);
  function draw(t, force = false) {
    if (
      document.hidden ||
      (!dirty && opt["Reduced motion"]) ||
      (!force && t - last < profile.interval - 1)
    )
      return;
    const elapsed = t - last;
    const needsShadow =
      shadowDirty || (quality === "Ultra" && t - lastShadow > 112);
    if (needsShadow && r.shadowMap.enabled) {
      r.shadowMap.needsUpdate = true;
      lastShadow = t;
      shadowDirty = false;
    }
    dirty = false;
    last = t;
    if (elapsed > 0 && elapsed < 350 && !opt["Reduced motion"] && !force) {
      if (elapsed > profile.interval * 1.67) {
        slowFrames++;
        goodFrames = 0;
      } else {
        goodFrames++;
        slowFrames = Math.max(0, slowFrames - 1);
      }
      if (
        t > nextAdapt &&
        (slowFrames > 18 || (goodFrames > 150 && adaptive < 1))
      ) {
        adaptive = T.MathUtils.clamp(
          adaptive + (slowFrames > 18 ? -0.1 : 0.07),
          profile.min / profile.ratio,
          1,
        );
        goodFrames = slowFrames = 0;
        nextAdapt = t + 3500;
        resize();
      }
    }
    const a = opt["Reduced motion"] || !opt.Camera ? 0 : Math.sin(t * 0.00063);
    const still = opt["Reduced motion"],
      low = quality === "Low";
    const sway = opt.Camera && !still && !low ? pulse.camera * 0.52 : 0;
    framing += (frameTarget - framing) * (still || !opt.Camera ? 1 : 0.092);
    cam.position.set(
      0.054 * a,
      4.74 - Math.abs(sway) + framing * 0.08,
      7.78 - sway + framing * 0.23,
    );
    cam.lookAt(0, 0.77, -0.87 + sway * 1.1);
    const strength = round?.charge ?? pulse.spillLight.intensity / 7;
    console.pose(still ? 0 : t, strength, pulse.spillLight.color, low);
    const phase = still ? 0 : (t % 5000) / 5000;
    const breath = Math.sin(phase * Math.PI * 2);
    if (round && previousRotorTime !== undefined) {
      const step = Math.max(0, Math.min(85, t - previousRotorTime));
      rotorOffset =
        (rotorOffset +
          step * 0.00028 * (-0.84 * round.reset + 1.8 * round.charge)) %
        (Math.PI * 2);
    }
    previousRotorTime = t;
    rotor.rotation.y = still ? 0 : t * 0.00028 + rotorOffset + items.spin;
    core.rotation.y = still ? 0 : t * 0.00072;
    core.position.y = 0.78 + 0.045 * breath;
    robot.pose(t, still, low, round);
    rim.intensity = (low ? 16 : 25 + breath * 1.8) * (round?.chamber ?? 1);
    environment.pose(t, quality ?? "High", round, still);
    pool.visible = quality !== "Low";
    if (!pulsePhase) {
      lamp.color.copy(idleCore).lerp(items.relayTint, items.relayStrength);
      coil.material.color
        .copy(idleCoil)
        .lerp(items.relayTint, items.relayStrength);
    }
    if (round) {
      const level = (1 - 0.78 * round.reset) * round.chamber;
      lamp.color.multiplyScalar(level).lerp(readyTint, 0.51 * round.charge);
      coil.material.color
        .multiplyScalar(level)
        .lerp(readyTint, 0.58 * round.charge);
      for (let i = 0; i < gridLamps.length; i++)
        gridLamps[i].color
          .copy(stationColors[i])
          .multiplyScalar(level)
          .lerp(readyTint, 0.3 * round.ready);
      accent.position.set(0, 0.73, 0.28);
      accent.color.copy(readyTint);
      accent.intensity = low ? 0 : round.charge * 4.3 + round.ready * 0.8;
    }
    r.render(s, cam);
    canvas.dataset.rendered = "true";
    if (!surfacesPending) canvas.dataset.materials = "ready";
    // Let the chamber paint before compiling the detailed material variant.
    if (surfacesPending && surfaceTimer === undefined) {
      surfaceTimer = setTimeout(() => {
        surfaceTimer = undefined;
        if (disposed || document.hidden) return;
        surfaces.update(profile);
        surfacesPending = false;
        dirty = true;
      }, 96);
    }
  }
  visible();
  return {
    drawRound(frame, cue) {
      if (disposed || !rounds.draw(frame, cue, quality ?? "High")) return;
      round = frame;
      if (!frame) {
        accent.intensity = 0;
        gridLamps.forEach((lamp, i) => lamp.color.copy(stationColors[i]));
      }
      dirty = true;
      draw(performance.now(), !frame);
    },
    drawPulse(frame, near, hit) {
      if (disposed) return;
      pulse.draw(frame, near, hit, quality ?? "High");
      const phaseChanged = frame?.phase !== pulsePhase;
      pulsePhase = frame?.phase;
      const light = pulse.spillLight;
      spill.visible = !!frame && !opt["Low performance"];
      if (spill.visible) {
        spill.position.set(light.position.x, 0.086, light.position.z);
        const size = hit.amplified ? 3.4 : 2.52;
        spill.scale.set(size, size * 0.86, 1);
        spill.material.color.copy(light.color);
        spill.material.opacity = Math.min(0.29, light.intensity * 0.028);
      }
      dirty = true;
      draw(performance.now(), phaseChanged);
    },
    react(kind) {
      robot.react(kind);
    },
    drawItem(frame) {
      if (disposed) return;
      if (!items.draw(frame, quality ?? "High")) return;
      dirty = true;
      draw(performance.now(), !frame);
    },
    consumeShield(near) {
      items.consumeShield(near);
      dirty = true;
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
      if (disposed) return;
      disposed = true;
      observer.disconnect();
      clearTimeout(surfaceTimer);
      document.removeEventListener("visibilitychange", visible);
      r.setAnimationLoop(null);
      removeEventListener("resize", resize);
      pulse.dispose();
      items.reset();
      rounds.draw(null);
      robot.dispose();
      key.shadow.dispose();
      environment.dispose();
      disposeGraphics(s);
      surfaces.dispose();
      if (!r.getContext().isContextLost()) r.forceContextLoss();
      r.dispose();
      canvas.remove();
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
      const next = environmentId(g?.environment);
      if (next !== location) {
        environment.dispose();
        location = next;
        lighting = chamberLighting[location];
        environment = createEnvironment(s, location, surfaces);
        s.fog.color.setHex(lighting.fog);
        s.fog.density = lighting.density;
        key.color.setHex(lighting.key);
        rim.color.setHex(lighting.rim);
        edge.color.setHex(lighting.edge);
        table.material.color.setHex(lighting.deck);
        for (const sprite of haze) sprite.material.color.setHex(lighting.mist);
        canvas.dataset.environment = location;
      }
      dirty = true;
      shadowDirty = true;
      items.update(g);
      const selected = opponentId(g?.opponent);
      if (selected !== identity) {
        robot.dispose();
        identity = selected;
        robot = createRobot(identity, surfaces);
        s.add(robot.root);
        canvas.dataset.opponent = identity;
        previousRound = 0;
        previousPhase = undefined;
      }
      if (g?.opponent && !g.replay) {
        if (g.phase === "end" && previousPhase === "play")
          robot.react(g.turn === "two" ? "win" : "lose");
        else if (
          !g.roundChanging &&
          g.phase === "play" &&
          (g.round !== previousRound || previousPhase !== "play")
        )
          robot.react("round");
      }
      if (!g?.replay) {
        previousRound = g?.round ?? 0;
        previousPhase = g?.phase;
      }

      idleCore.set(
        g?.mult === 2 ? 0xeeb371 : g?.inverted ? 0xb998df : 0x92d9be,
      );
      for (let i = 0; i < gridLamps.length; i++)
        gridLamps[i].color.copy(stationColors[i]);
      frameTarget = g ? 0 : 1;
      opt = { ...o };
      const nextQuality = graphicsQuality(o);
      if (nextQuality !== quality) {
        surfacesPending = !canvas.dataset.rendered && nextQuality !== "Low";
        clearTimeout(surfaceTimer);
        surfaceTimer = undefined;
        quality = nextQuality;
        profile = graphicsPresets[quality];
        adaptive = 1;
        slowFrames = goodFrames = 0;
        key.shadow.map?.dispose();
        key.shadow.map = null;
        key.shadow.mapSize.set(profile.shadow || 1024, profile.shadow || 1024);
        r.toneMapping =
          quality === "Ultra" ? T.AgXToneMapping : T.ACESFilmicToneMapping;
        r.toneMappingExposure = profile.exposure;
        canvas.dataset.quality = quality;
        if (!surfacesPending) surfaces.update(profile);
        resize();
      }
      fill.visible = quality !== "Low";
      edge.intensity = quality === "Low" ? 0.9 : 1.8;
      const enabled = o.Shadows && profile.shadow > 0;
      if (!enabled && key.shadow.map) {
        key.shadow.map.dispose();
        key.shadow.map = null;
      }
      r.shadowMap.enabled = enabled;
      for (const mist of haze) {
        mist.visible = quality !== "Low";
        mist.material.opacity = quality === "Ultra" ? 0.132 : 0.075;
      }
      for (const m of Object.values(models)) m.visible = false;
      const list = g
        ? g.covered || g.phase === "end"
          ? []
          : [...new Set(g.hand)]
        : ["Spyglass", "Amplifier", "Jammer", "Repair Pack"];
      list.forEach((n, i) => {
        const m = models[n];
        m.visible = true;
        m.position.set(...tableSlot(i));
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
