import * as T from "./three/three.module.min.js";
import { bulkhead } from "./room.js";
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
    case "Handsaw": {
      const blade = [
        [-0.32, -0.55],
        [0.22, -0.55],
        [0.22, 0.38],
      ];
      for (let i = 0; i < 10; i++)
        blade.push(
          [-0.1 - i * 0.018, 0.38 - i * 0.09],
          [-0.03 - i * 0.018, 0.33 - i * 0.09],
        );
      shape(g, 0xbdbbb1, blade, 0.055, 0.05);
      b(wood, 0, 0.13, -0.56, 0.76, 0.18, 0.16);
      b(wood, 0, 0.13, -0.25, 0.76, 0.18, 0.13);
      for (const x of [-0.31, 0.31]) {
        b(wood, x, 0.13, -0.4, 0.15, 0.18, 0.38);
        b(gold, x, 0.235, -0.41, 0.04, 0.028, 0.04, round);
      }
      break;
    }
    case "Handcuff":
      for (const z of [-0.37, 0.37]) {
        ring(g, 0, z, 0.25, iron);
        b(black, 0, 0.13, z * 0.37, 0.2, 0.14, 0.16);
      }
      ring(g, 0, 0, 0.086, gold);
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
    cam = new T.PerspectiveCamera(49, 1, 0.1, 50);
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
    "Handsaw",
    "Spyglass",
    "Handcuff",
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
  s.background = new T.Color(0x060404);
  const b = (...a) => mesh(s, ...a),
    felt = document.createElement("canvas");
  felt.width = 768;
  felt.height = 1024;
  const ctx = felt.getContext("2d");
  ctx.fillStyle = "#175339";
  ctx.fillRect(0, 0, 768, 1024);
  for (let i = 0; i < 95000; i++) {
    ctx.fillStyle = i % 2 ? "#fff1" : "#0002";
    ctx.fillRect(Math.random() * 768, Math.random() * 1024, 2, 2);
  }
  ctx.strokeStyle = "#eee5c6";
  ctx.lineWidth = 5;
  ctx.strokeRect(32, 38, 704, 948);
  ctx.strokeRect(34, 190, 700, 616);
  ctx.beginPath();
  ctx.arc(384, 498, 276, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeRect(245, 38, 278, 106);
  ctx.strokeRect(245, 864, 278, 122);
  for (const x of [94, 555])
    for (const z of [340, 552]) ctx.strokeRect(x, z, 118, 164);
  const tex = new T.CanvasTexture(felt);
  tex.colorSpace = T.SRGBColorSpace;
  const table = b(white, 0, -0.16, 0, 7, 0.32, 10);
  table.material = table.material.clone();
  table.material.map = tex;
  for (const i of [-1, 1]) {
    b(wood, 3.61 * i, 0, 0, 0.22, 0.26, 10.42);
    b(wood, 0, 0, 5.1 * i, 7, 0.26, 0.22);
  }
  const gun = new T.Group();
  s.add(gun);
  shape(
    gun,
    wood,
    [
      [-0.29, 2.65],
      [0.34, 2.65],
      [0.19, 1.46],
      [0.08, 1.2],
      [0.15, 0.77],
      [-0.13, 0.7],
      [-0.27, 1.35],
    ],
    0.28,
    0.06,
  );
  mesh(gun, black, 0.02, 0.2, 2.68, 0.66, 0.33, 0.1);
  mesh(gun, 0x302e2c, 0, 0.22, 0.24, 0.38, 0.37, 1.17);
  mesh(gun, iron, 0, 0.414, 0.32, 0.27, 0.02, 0.56);
  const front = new T.Group();
  gun.add(front);
  const short = new T.Group();
  gun.add(short);
  short.visible = false;
  for (const x of [-0.09, 0.09]) {
    mesh(short, iron, x, 0.26, -0.83, 0.105, 1.36, 0.105, round).rotation.x =
      Math.PI / 2;
    mesh(short, black, x, 0.26, -1.515, 0.078, 0.014, 0.078, round).rotation.x =
      Math.PI / 2;
  }
  mesh(short, wood, 0, 0.17, -0.86, 0.48, 0.32, 0.79);
  for (const x of [-0.09, 0.09])
    mesh(front, black, x, 0.26, -1.51, 0.104, 2.72, 0.105, round).rotation.x =
      Math.PI / 2;
  mesh(front, wood, 0, 0.17, -1.12, 0.48, 0.32, 1.31);
  for (let i = 0; i < 7; i++)
    mesh(
      i < 5 ? gun : front,
      0x502818,
      0,
      0.18,
      -0.68 - i * 0.14,
      0.49,
      0.33,
      0.036,
    );
  gun.rotation.y = -0.33;
  const gloves = new T.Group();
  gun.add(gloves);
  for (const side of [-1, 1]) {
    const z = side < 0 ? -0.95 : 0.83;
    const glove = new T.Group();
    glove.position.set(side * 0.18, 0.04, z);
    gloves.add(glove);
    mesh(glove, 0x332c28, side * 0.09, 0, 0, 0.28, 0.24, 0.45, orb);
    for (let j = 0; j < 4; j++) {
      mesh(
        glove,
        0x463c34,
        side * 0.095,
        0.14,
        j * 0.14 - 0.22,
        0.112,
        0.18,
        0.086,
        orb,
      );
    }
    mesh(
      glove,
      0x362e29,
      -side * 0.11,
      0.16,
      0.16,
      0.13,
      0.13,
      0.26,
      orb,
    ).rotation.y = -side * 0.55;
    mesh(glove, black, side * 0.22, -0.14, 0.26, 0.29, 0.18, 0.26, orb);
    const sleeve = mesh(
      glove,
      0x422522,
      side * 0.93,
      -0.69,
      1.33,
      0.34,
      2.5,
      0.34,
      round,
    );
    sleeve.quaternion.setFromUnitVectors(
      new T.Vector3(0, 1, 0),
      new T.Vector3(side * 0.7, -0.55, 1.07).normalize(),
    );
  }
  const glow = new T.PointLight(0xffb34e, 0, 6);
  glow.position.set(0, 0.27, -3.1);
  gun.add(glow);
  const burst = mesh(gun, white, 0, 0.27, -3.13, 0.25, 0.25, 0.46, orb);
  burst.material = new T.MeshBasicMaterial({ color: 0xffdd92 });
  burst.castShadow = false;
  let raised = false,
    away = false,
    returning = Infinity,
    fired = false,
    impactTime = -5000;
  const wall = new T.CanvasTexture(bulkhead());
  wall.colorSpace = T.SRGBColorSpace;
  const room = new T.Mesh(
    new T.PlaneGeometry(26, 13),
    new T.MeshBasicMaterial({ map: wall }),
  );
  room.position.set(0, 1.4, -9);
  s.add(room);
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
  const key = new T.DirectionalLight(0xffe4cb, 2.2);
  key.position.set(-3, 8, 4);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -7, right: 7, top: 8, bottom: -8 });
  key.shadow.normalBias = 0.022;
  const rim = new T.PointLight(0xff3518, 40, 9);
  rim.position.set(0, 3, -4);
  const edge = new T.DirectionalLight(0x76dfdf, 1.6);
  edge.position.set(4, 3, -6);
  s.add(key, rim, edge, new T.HemisphereLight(0xc5dbff, 0x42271e, 0.77));
  let opt = {},
    pulse = -2000,
    last = 0;
  const root = canvas.parentElement;
  function resize() {
    const tablet = !!getComputedStyle(root).getPropertyValue("--tablet"),
      w = tablet ? root.clientWidth : innerWidth,
      small = tablet || w <= 900,
      h = tablet
        ? root.clientHeight
        : small
          ? Math.min(w * 1.15, innerHeight * 0.58)
          : innerHeight;
    r.setPixelRatio(opt["Low performance"] ? 0.46 : opt.Graphics ? 0.82 : 0.62);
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
  r.setAnimationLoop((t) => {
    if (document.hidden || t - last < (opt["Low performance"] ? 65 : 32))
      return;
    last = t;
    const a = opt["Reduced motion"] || !opt.Camera ? 0 : Math.sin(t * 0.00063);
    const smooth = (x) => T.MathUtils.smoothstep(x, 0, 1);
    const elapsed = t - impactTime;
    const lift = raised
      ? smooth((t - pulse) / 610) * (1 - smooth((elapsed - 230) / 450))
      : 0;
    const kick =
      fired && raised && elapsed >= 0
        ? Math.sin(Math.min(1, elapsed / 320) * Math.PI) *
          Math.exp(-elapsed / 210)
        : 0;
    const zoom = opt.Camera ? lift : 0;
    cam.position.set(0.09 * a, 4.58 - 1.33 * zoom, 7.3 - zoom);
    cam.lookAt(0, 0.5 + 1.14 * zoom, -0.72 - 3.28 * zoom);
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
    const recoil = still ? 0 : kick;
    head.position.set(
      0.06 * breath,
      1.42 + 0.06 * breath + 0.09 * recoil,
      -0.5 * recoil,
    );
    head.rotation.set(
      0.04 * breath - 0.5 * recoil,
      -0.21 * glance + 0.12 * tilt,
      0.17 * tilt - 0.06 * glance + 0.22 * recoil,
    );
    chest.scale.y = 1.1 + 0.045 * breath;
    eyes.forEach((eye, i) => {
      eye.position.x = (i ? 1 : -1) * 0.31 - 0.043 * glance + 0.023 * tilt;
      eye.scale.y = 0.098 * Math.max(0.015, 1 - blink - 1.7 * recoil);
    });
    rim.intensity = 30 + breath * 3;
    gun.position.set(
      0.43 * lift,
      2.04 * lift + 0.1 * kick,
      3.16 * lift + 0.34 * kick,
    );
    gun.rotation.set(
      -0.105 * lift + 0.21 * kick,
      -0.33 + 0.39 * lift,
      0.09 * Math.sin(lift * Math.PI),
    );
    gloves.visible = lift > 0.18;
    if (away) {
      const progress =
        smooth((t - pulse) / 600) * (1 - smooth((t - returning) / 450));
      const tilt = smooth(progress / 0.58);
      const pitch = 1.43 * tilt;
      // Keep the stock above the felt as the barrel tips up, then lift clear.
      const height =
        2.8 * Math.sin(pitch) + 5.6 * smooth((progress - 0.42) / 0.58);
      gun.rotation.set(pitch, -0.33 * (1 - tilt), 0);
      gun.position.set(0, height, 0);
    }
    burst.visible = fired && raised && elapsed >= 0 && elapsed < 100;
    glow.intensity = burst.visible ? 25 : 0;
    dealer.rotation.x = -recoil * 0.24;
    r.render(s, cam);
    canvas.dataset.rendered = "true";
  });
  return {
    dispose() {
      observer.disconnect();
      r.setAnimationLoop(null);
      removeEventListener("resize", resize);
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
    beginPulse(lift, moveAway = false) {
      away = moveAway;
      returning = Infinity;
      raised = !!lift;
      fired = false;
      impactTime = Infinity;
      pulse = performance.now();
    },
    impact(live) {
      impactTime = performance.now();
      fired = live;
    },
    returnToTable() {
      returning = performance.now();
    },
    settle() {
      away = false;
      raised = false;
      fired = false;
    },
    update(o, g) {
      short.visible = g?.mult === 2;
      front.visible = !short.visible;
      glow.position.z = burst.position.z = short.visible ? -1.69 : -3.13;
      const change =
        !opt.Master ||
        opt.Graphics !== o.Graphics ||
        opt["Low performance"] !== o["Low performance"];
      opt = { ...o };
      if (change) resize();
      r.shadowMap.enabled = o.Shadows && !o["Low performance"];
      for (const m of Object.values(models)) m.visible = false;
      const list = g
        ? g.covered || g.phase === "end"
          ? []
          : [...new Set(g.hand)]
        : ["Spyglass", "Handsaw", "Handcuff", "Repair Pack"];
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
