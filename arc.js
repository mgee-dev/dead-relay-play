import * as T from "./three/three.module.min.js";

// An ornamental sci-fi prop. Only public, resolved pulse results affect it.
export function arc(world, steel, ink) {
  const model = new T.Group();
  world.add(model);
  const brass = new T.MeshStandardMaterial({
    color: 0xc27c34,
    metalness: 0.55,
    roughness: 0.42,
  });
  const enamel = new T.MeshStandardMaterial({
    color: 0x92351b,
    roughness: 0.4,
  });
  const light = new T.MeshBasicMaterial({ color: 0xff852f });
  const cube = new T.BoxGeometry(),
    disc = new T.CylinderGeometry(1, 1, 1, 32);
  function piece(geometry, material, x, y, z, w = 1, h = 1, d = 1) {
    const m = new T.Mesh(geometry, material);
    m.position.set(x, y, z);
    m.scale.set(w, h, d);
    m.castShadow = m.receiveShadow = true;
    model.add(m);
    return m;
  }
  function plate(points, depth, mat, z = 0) {
    const shape = new T.Shape(points.map(([x, y]) => new T.Vector2(x, y)));
    const geo = new T.ExtrudeGeometry(shape, {
      depth,
      bevelThickness: 0.025,
      bevelSize: 0.025,
      bevelSegments: 2,
    });
    piece(geo, mat, 0, 0, z - depth / 2);
  }
  function band(x, r, width, mat) {
    const ring = piece(disc, mat, x, 0, 0, r, width, r);
    ring.rotation.z = Math.PI / 2;
  }
  plate(
    [
      [-0.32, 0.32],
      [0.7, 0.32],
      [1.02, 0.13],
      [1.91, 0.12],
      [1.91, -0.57],
      [1.65, -0.57],
      [1.06, -0.24],
      [0.48, -0.23],
      [0.32, -0.72],
      [0.04, -0.72],
      [0.14, -0.27],
      [-0.32, -0.27],
    ],
    0.44,
    ink,
  );
  plate(
    [
      [0.71, 0.18],
      [1.13, 0.03],
      [1.77, 0.02],
      [1.77, -0.42],
      [1.1, -0.16],
      [0.71, -0.12],
    ],
    0.47,
    enamel,
  );
  for (let i = 0; i < 4; i++)
    piece(
      cube,
      brass,
      1.36 + i * 0.1,
      -0.1,
      0.25,
      0.035,
      0.18,
      0.02,
    ).rotation.z = -0.36;
  plate(
    [
      [-0.38, 0.21],
      [-0.18, 0.37],
      [0.47, 0.37],
      [0.76, 0.19],
      [0.65, -0.15],
      [0.33, -0.28],
      [-0.38, -0.25],
    ],
    0.53,
    steel,
  );
  piece(cube, brass, 0.23, 0.4, 0, 0.56, 0.07, 0.21);
  for (const [z, r, m] of [
    [0.29, 0.24, ink],
    [0.32, 0.193, brass],
    [0.35, 0.16, light],
    [0.38, 0.119, ink],
    [0.41, 0.062, light],
  ]) {
    piece(disc, m, 0.17, 0.04, z, r, 0.045, r).rotation.x = Math.PI / 2;
  }
  for (const x of [-0.19, 0.52])
    for (const y of [-0.12, 0.15])
      piece(disc, brass, x, y, 0.295, 0.036, 0.025, 0.036).rotation.x =
        Math.PI / 2;
  band(-1.1, 0.14, 1.66, light);
  for (const x of [-0.43, -0.64, -0.85, -1.06, -1.27, -1.48, -1.69, -1.9]) {
    band(x, 0.265, 0.125, steel);
    band(x - 0.065, 0.28, 0.027, brass);
  }
  for (const sign of [-1, 1]) {
    piece(cube, ink, -1.15, sign * 0.266, 0, 1.6, 0.09, 0.15);
    piece(cube, brass, -1.15, sign * 0.315, 0, 1.57, 0.02, 0.12);
  }
  band(-1.98, 0.37, 0.24, ink);
  band(-2.08, 0.39, 0.07, brass);
  band(-2.13, 0.29, 0.045, light);
  band(-2.16, 0.205, 0.03, ink);
  const halo = piece(
    new T.TorusGeometry(0.48, 0.024, 8, 48),
    light,
    -2.29,
    0,
    0,
  );
  halo.rotation.y = Math.PI / 2;
  const glow = new T.PointLight(0xff7820, 1, 2.8);
  glow.position.set(-1.42, 0, 0.4);
  model.add(glow);
  return (t, still, result, k) => {
    const color =
      result === "Safe"
        ? 0x5dffd4
        : result === "Dangerous"
          ? 0xff3720
          : 0xffa440;
    light.color.setHex(color);
    glow.color.setHex(color);
    const sway = still ? 0 : Math.sin(t * 0.0014);
    model.position.set(0.18, 0.88 + 0.03 * sway, 1.18);
    model.rotation.set(-0.13, 0.38 + 0.045 * sway, -0.075);
    glow.intensity = 1.5 + 4 * k;
    halo.scale.setScalar(1 + 0.15 * k);
    halo.position.x = -2.29 - 0.28 * k;
  };
}

