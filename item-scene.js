import * as T from "./three/three.module.min.js";
import { itemPose, itemSignals } from "./item-kinetics.js?v=item-engine";
import {
  blend,
  ease,
  remainingItems,
  terminal,
} from "./item-cues.js?v=item-engine";

export function createItemScene(hub, models, accent) {
  const effects = new T.Group(),
    status = new T.Group();
  hub.add(effects, status);
  const metal = new T.MeshStandardMaterial({
    color: 0x56636a,
    roughness: 0.47,
    metalness: 0.49,
  });
  const enamel = new T.MeshStandardMaterial({
    color: 0x9a3d36,
    roughness: 0.59,
  });
  const cells = new T.MeshBasicMaterial({ color: 0x91d9ab, toneMapped: false });
  const steel = new T.BoxGeometry();
  const box = (parent, material, x, y, z, w, h, d) => {
    const mesh = new T.Mesh(steel, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    parent.add(mesh);
    return mesh;
  };
  const cargo = new T.Group();
  effects.add(cargo);
  box(cargo, metal, 0, 0.18, 0, 0.53, 0.27, 0.59);
  box(cargo, enamel, 0, 0.325, 0, 0.43, 0.037, 0.47);
  box(cargo, cells, 0, 0.35, 0, 0.24, 0.014, 0.09);
  const repairKit = new T.Group(),
    lid = new T.Group();
  box(repairKit, enamel, 0, 0.17, 0, 1.12, 0.3, 0.78);
  box(repairKit, metal, 0, 0.329, 0, 0.78, 0.045, 0.6);
  box(repairKit, cells, 0, 0.365, 0, 0.48, 0.062, 0.23);
  lid.position.set(0, 0.39, -0.37);
  box(lid, enamel, 0, 0, 0.37, 1.1, 0.055, 0.76);
  box(lid, metal, 0, 0.034, 0.36, 0.58, 0.015, 0.41);
  repairKit.add(lid);
  effects.add(repairKit);
  const liveCoils = new T.Group();
  const filament = new T.MeshBasicMaterial({
    color: 0xf0b376,
    toneMapped: false,
  });
  for (const x of [-0.27, 0, 0.27])
    box(liveCoils, filament, x, 0.34, 0.07, 0.042, 0.27, 0.024);
  effects.add(liveCoils);
  const holder = new T.Group();
  effects.add(holder);
  const copy = new Map();
  function component(part) {
    return {
      part,
      position: Object.freeze(part.position.toArray()),
      rotation: Object.freeze(part.rotation.toArray()),
      scale: Object.freeze(part.scale.toArray()),
    };
  }
  function restore({ part, position, rotation, scale }) {
    part.position.fromArray(position);
    part.rotation.fromArray(rotation);
    part.scale.fromArray(scale);
  }
  function module(name) {
    if (!copy.has(name)) {
      const body =
        name === "Repair Pack"
          ? repairKit
          : !name
            ? cargo
            : models[name].clone();
      if (!body.parent) holder.add(body);
      copy.set(name, {
        body,
        root: component(body),
        parts: body.children.map(component),
      });
    }
    return copy.get(name);
  }
  function releaseModel() {
    if (!model) return;
    restore(model.root);
    for (const part of model.parts) restore(part);
    model.body.visible = false;
    model = null;
  }

  const barrierMaterial = new T.MeshBasicMaterial({
    color: 0x59b9d5,
    toneMapped: false,
  });
  const ampMaterial = new T.MeshBasicMaterial({
    color: 0xf6ad60,
    toneMapped: false,
  });
  const invertMaterial = new T.MeshBasicMaterial({
    color: 0xba9aec,
    toneMapped: false,
  });
  const jamMaterial = new T.MeshBasicMaterial({
    color: 0xd68b63,
    toneMapped: false,
  });
  const grids = [true, false].map((near) => {
    const z = near ? 2.95 : -2.95;
    const shield = new T.Group(),
      jam = new T.Group();
    status.add(shield, jam);
    for (const x of [-0.96, 0.96]) {
      box(shield, barrierMaterial, x, 0.29, z, 0.036, 0.026, 0.39);
      box(
        shield,
        barrierMaterial,
        x * 0.93,
        0.29,
        z - 0.23,
        0.14,
        0.026,
        0.035,
      );
    }
    for (let i = -1; i <= 1; i++)
      box(jam, jamMaterial, i * 0.17, 0.268, z - 0.29, 0.09, 0.026, 0.044);
    return { shield, jam };
  });
  const amp = new T.Group(),
    invert = new T.Group();
  status.add(amp, invert);
  for (const x of [-0.27, 0, 0.27])
    box(amp, ampMaterial, x, 0.437, 1.32, 0.12, 0.025, 0.038);
  for (const x of [-0.91, 0.91]) {
    const flag = box(
      invert,
      invertMaterial,
      x,
      0.414,
      0.57,
      0.075,
      0.022,
      0.14,
    );
    flag.rotation.y = x * 0.52;
  }
  status.visible = false;

  const capacity = 112;
  const geometry = new T.BufferGeometry();
  const positions = new T.BufferAttribute(
    new Float32Array(capacity * 6),
    3,
  ).setUsage(T.DynamicDrawUsage);
  const colors = new T.BufferAttribute(
    new Float32Array(capacity * 6),
    3,
  ).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute("position", positions);
  geometry.setAttribute("color", colors);
  const lines = new T.LineSegments(
    geometry,
    new T.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
      blending: T.AdditiveBlending,
      toneMapped: false,
    }),
  );
  lines.frustumCulled = false;
  effects.add(lines);
  const color = new T.Color(),
    tint = new T.Color();
  let count = 0,
    source,
    sourceYaw,
    active,
    model,
    rotor = 0,
    rotorBase = 0,
    relay = 0;
  function line(a, b, opacity, tint) {
    if (count >= capacity * 2 || opacity <= 0.013) return;
    color.setHex(tint).multiplyScalar(opacity);
    positions.setXYZ(count, ...a);
    positions.setXYZ(count + 1, ...b);
    for (let i = 0; i < 2; i++)
      colors.setXYZ(count + i, color.r, color.g, color.b);
    count += 2;
  }
  function reset() {
    const wasActive = !!active;
    active = null;
    rotorBase = (rotorBase + rotor) % (2 * Math.PI);
    effects.visible = false;
    accent.intensity = 0;
    rotor = 0;
    relay = 0;
    releaseModel();
    return wasActive;
  }
  reset();

  return {
    get spin() {
      return rotorBase + rotor;
    },
    get relayTint() {
      return tint;
    },
    get relayStrength() {
      return relay;
    },
    update(view) {
      const state = remainingItems(view);
      status.visible = view?.phase === "play";
      grids[0].shield.visible = state.near;
      grids[1].shield.visible = state.far;
      grids[0].jam.visible = state.jammer === "near";
      grids[1].jam.visible = state.jammer === "far";
      amp.visible = state.amp;
      invert.visible = state.invert;
    },
    consumeShield(near) {
      grids[near ? 0 : 1].shield.visible = false;
    },
    draw(frame, tier) {
      if (!frame) return reset();
      const { name, near, progress, color } = frame;
      if (!active) {
        active = name;
        const original = models[name],
          local = near && original?.visible;
        source = local
          ? [
              original.position.x,
              original.position.y,
              original.position.z - hub.position.z,
            ]
          : [1.42, 0.02, near ? 1.77 : -1.72];
        sourceYaw = local ? original.rotation.y : near ? 0.3 : -0.3;
        if (local) original.visible = false;
      }
      const pose = itemPose(frame, source, tier === "Low");
      const next = module(name === "Steal" ? frame.outcome?.stolen : name);
      if (model !== next) {
        releaseModel();
        model = next;
      }
      const { body, parts } = model;
      body.position.set(...pose.position);
      const lift = name === "Steal" ? 1 : ease(frame.t / 0.29);
      body.rotation.set(
        pose.pitch,
        T.MathUtils.lerp(sourceYaw, pose.yaw, lift),
        0,
      );
      body.scale.setScalar(
        (name === "Steal" ? 0.68 : 0.95) * (0.89 + pose.alpha * 0.11),
      );
      if (name === "Spyglass")
        for (const { part, position, rotation } of parts.slice(0, 3)) {
          part.position.y = position[1] + pose.open * 0.18;
          part.rotation.z = rotation[2] + pose.open * 0.6;
        }
      if (name === "Discard")
        for (const { part, rotation } of parts.slice(1)) {
          part.rotation.y = rotation[1] + pose.rotor;
        }
      for (const { part, position, rotation, scale } of parts) {
        switch (part.userData.motion) {
          case "balance": {
            const tilt =
              0.23 *
              pose.open *
              (1 - progress) *
              (frame.committed
                ? Math.cos(progress * 7)
                : Math.sin(frame.t * 14));
            part.position.y = position[1] + tilt * position[0];
            part.rotation.z = rotation[2] + tilt;
            break;
          }
          case "charge":
            part.position.y = position[1] + 0.18 * pose.open * (1 - progress);
            break;
          case "segment": {
            const sweep = ease((frame.t - 0.4 - position[0] * 0.28) / 0.12);
            part.scale.z = scale[2] * (0.28 + 0.72 * sweep);
            break;
          }
          case "clock": {
            const a = pose.rotor;
            part.position.x =
              position[0] * Math.cos(a) + position[2] * Math.sin(a);
            part.position.z =
              position[2] * Math.cos(a) - position[0] * Math.sin(a);
            part.rotation.y = rotation[1] + a;
            break;
          }
        }
      }
      if (name === "Repair Pack") lid.rotation.x = -pose.open * 1.56;
      if (name === "Unstable Battery" && !frame.committed)
        body.rotation.z = Math.sin(frame.t * 58) * 0.019 * pose.open;
      body.visible = pose.alpha > 0.05;
      if (pose.alpha < 0.35) body.scale.multiplyScalar(lerpOut(pose.alpha));
      liveCoils.visible = name === "Amplifier" && pose.alpha > 0.07;
      if (liveCoils.visible) {
        liveCoils.position.copy(body.position);
        liveCoils.rotation.copy(body.rotation);
        liveCoils.scale.copy(body.scale);
        for (const pin of liveCoils.children) pin.scale.y = 0.27 * pose.open;
      }
      effects.visible = true;
      rotor = pose.rotor;
      count = 0;
      itemSignals(frame, pose, tier, line);
      positions.needsUpdate = count > 0;
      colors.needsUpdate = count > 0;
      geometry.setDrawRange(0, count);
      lines.visible = count > 0;
      tint.setHex(color);
      relay =
        pose.open *
        (1 - progress) *
        (name === "Jammer"
          ? 0.29 + 0.25 * Math.abs(Math.sin(frame.t * 24))
          : name === "Inverter"
            ? 0.63
            : 0.34);
      const lands =
        name === "Shield" ||
        name === "Repair Pack" ||
        (name === "Unstable Battery" &&
          frame.committed &&
          frame.outcome?.change > 0);
      const travel = lands ? ease((frame.t - 0.39) / 0.31) : 0.35;
      const destination = lands ? terminal(near) : [0, 0.5, 0];
      const light = blend(pose.position, destination, travel);
      accent.color.copy(tint);
      accent.position.set(light[0], light[1] + 0.53, light[2] + hub.position.z);
      accent.intensity =
        tier === "Low"
          ? 0
          : pose.open * (1 - progress) * (tier === "Ultra" ? 5.1 : 3.65);
      return true;
    },
    reset,
  };
}
const lerpOut = (alpha) => 0.84 + alpha * 0.46;
