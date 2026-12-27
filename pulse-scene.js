import * as T from "./three/three.module.min.js";
import { pulseDistance } from "./pulse.js?v=cinema1";

const copper = 0xff8f32;
const mint = 0x4affbb;
const ice = 0x69dafa;
const terminalZ = 2.95;

// All positions are local to the hub. The body, ribbons, discharge and spill
// therefore share the same perspective and depth buffer as the table.
export function createPulseScene(hub, core, coil, lamps) {
  const group = new T.Group();
  group.visible = false;
  hub.add(group);
  const mat = (options) => new T.MeshBasicMaterial(options);
  const shell = new T.Mesh(
    new T.IcosahedronGeometry(1, 1),
    mat({ color: mint }),
  );
  const body = new T.Mesh(new T.OctahedronGeometry(), mat({ color: 0xfff5c4 }));
  const light = new T.PointLight(mint, 0, 3, 2);
  // Keep the light in the scene at zero intensity between shots so Three.js
  // can reuse the table shaders when the console starts charging.
  hub.add(light);
  group.add(shell, body);

  const additive = {
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  };
  const ribbon = buffer(
    32 * 12,
    new T.MeshBasicMaterial({
      ...additive,
      side: T.DoubleSide,
      vertexColors: true,
    }),
    T.Mesh,
    true,
  );
  const wires = buffer(110, new T.LineBasicMaterial(additive), T.LineSegments);
  const sparks = buffer(64, new T.LineBasicMaterial(additive), T.LineSegments);
  const shieldShape = new T.SphereGeometry(
    1,
    10,
    5,
    0,
    Math.PI * 2,
    0,
    Math.PI / 2,
  );
  const shield = new T.Mesh(
    shieldShape,
    mat({ ...additive, color: ice, side: T.DoubleSide }),
  );
  const ribs = new T.LineSegments(
    new T.EdgesGeometry(shieldShape, 23),
    new T.LineBasicMaterial({ ...additive, color: ice }),
  );
  shield.add(ribs);
  group.add(ribbon.object, wires.object, sparks.object, shield);

  let originalCore, originalCoil, originalLamp;
  let camera = 0;
  function reset() {
    if (!group.visible) return;
    group.visible = false;
    light.intensity = 0;
    core.material.color.copy(originalCore);
    coil.material.color.copy(originalCoil);
    for (let i = 0; i < 2; i++) lamps[i].color.copy(originalLamp[i]);
    camera = 0;
  }
  function impactArc(start, end, bend, tick) {
    let point = start;
    for (let i = 1; i <= 5; i++) {
      const p = i / 5;
      const mid = Math.sin(Math.PI * p);
      const next = start.map((v, j) => v + (end[j] - v) * p);
      next[0] += Math.sin(tick + i * 8) * mid * bend;
      next[1] += (0.095 + Math.abs(Math.cos(tick + i * 5)) * bend) * mid;
      wires.segment(point, next);
      point = next;
    }
  }

  return {
    get spillLight() {
      return light;
    },
    get camera() {
      return camera;
    },
    reset,
    draw(frame, near, hit, low) {
      if (!frame) return reset();
      if (!group.visible) {
        originalCore = core.material.color.clone();
        originalCoil = coil.material.color.clone();
        originalLamp = lamps.map((lamp) => lamp.color.clone());
        group.visible = true;
      }
      const { phase, t } = frame;
      const charge = phase === "charge";
      const flight = phase === "flight";
      const impact = phase === "impact";
      const side = near ? 1 : -1;
      const endZ = side * terminalZ;
      const color = hit.surge ? copper : mint;
      const tint = new T.Color(color);
      const blocked = hit.surge && !hit.loss;
      const power = hit.amplified ? 1.55 : 1;
      const fade = impact ? Math.pow(1 - t, 2.2) : 1;
      const energy = charge ? t * t : flight ? 1 : fade;
      camera = side * energy * (charge ? 0.036 : flight ? 0.058 : 0.035);
      ribbon.clear();
      wires.clear();
      sparks.clear();

      const path = (p) => {
        const arc = Math.sin(Math.PI * p);
        // Lift the far route over the crystal so it stays visible from this camera.
        const bend = near ? 0 : -0.32;
        const jitter = hit.surge ? Math.sin(p * 29) * 0.12 : 0;
        return [
          arc * (bend + jitter),
          0.77 + (0.29 - 0.77) * p + arc * (near ? 0.31 : 0.6),
          endZ * p,
        ];
      };
      const progress = pulseDistance(t);
      const head = charge
        ? [0, 0.77, 0]
        : flight
          ? path(progress)
          : [0, 0.29, endZ];
      const surface = blocked && impact ? ice : color;
      light.color.set(surface);
      light.position.set(head[0], head[1] + 0.16, head[2]);
      light.intensity = energy * power * (impact && hit.surge ? 8.5 : 4.6);
      light.distance = hit.amplified ? 4 : 3.3;
      shell.visible = body.visible = !impact;
      shell.position.set(...head);
      body.position.copy(shell.position);
      const radius =
        (flight ? 0.075 + t * 0.04 : 0.025 + energy * 0.13) * power;
      shell.scale.set(radius, radius * 0.77, radius * (flight ? 1.9 : 1));
      body.scale.copy(shell.scale).multiplyScalar(0.69);
      shell.rotation.set(t * 2, side * t * 3, t * 4);
      body.rotation.copy(shell.rotation);
      shell.material.color.set(color);
      core.material.color
        .copy(originalCore)
        .lerp(tint, charge ? energy : flight ? 0.36 * (1 - t) : 0);
      coil.material.color
        .copy(originalCoil)
        .lerp(tint, charge ? energy * 0.8 : flight ? 0.35 * (1 - t) : 0);
      for (let i = 0; i < 2; i++) lamps[i].color.copy(originalLamp[i]);
      lamps[near ? 1 : 0].color.lerp(
        new T.Color(surface),
        impact ? fade : flight ? t * 0.28 : 0,
      );

      ribbon.object.material.opacity = 0.88;
      wires.object.material.color.set(surface);
      wires.object.material.opacity =
        (charge ? energy : impact ? fade : 0.86) * 0.9;
      sparks.object.material.color.set(surface);
      sparks.object.material.opacity = impact ? fade : 0.84;
      if (charge) {
        for (let i = 0; i < (low ? 3 : 7); i++) {
          const a = i * Math.PI * 0.54 + t * 0.65;
          const r = 0.76 - 0.18 * t;
          const pin = [Math.cos(a) * r, 0.43, Math.sin(a) * r];
          const gather = pin.map((v, j) => v + (head[j] - v) * energy);
          impactArc(pin, gather, 0.065 * power, t * 22 + i);
        }
      }
      if (flight) {
        const steps = low ? 9 : 21;
        for (let i = 0; i < steps; i++) {
          const a = i / steps;
          const b = (i + 1) / steps;
          const p = path(
            Math.max(0, progress - a * (hit.amplified ? 0.48 : 0.35)),
          );
          const q = path(
            Math.max(0, progress - b * (hit.amplified ? 0.48 : 0.35)),
          );
          ribbon.strip(
            p,
            q,
            (1 - a) * radius * 0.86,
            (1 - b) * radius * 0.86,
            tint,
            1 - a,
            1 - b,
          );
        }
        if (!low)
          for (let i = 0; i < (hit.amplified ? 14 : 8); i++) {
            const p = path(Math.max(0, progress - i * 0.027));
            const offset = Math.sin(i * 91 + t * 9) * (0.04 + i * 0.016);
            sparks.segment(
              [p[0] + offset, p[1] - 0.05, p[2]],
              [p[0] + offset * 1.13, p[1] + 0.005, p[2] - side * 0.055],
            );
          }
        if (hit.surge)
          for (const x of [-1, 1]) {
            const contact = [
              x * 0.22,
              0.05,
              Math.max(-2.86, Math.min(2.86, head[2] - side * 0.36)),
            ];
            impactArc(head, contact, 0.11 * power, t * 54 + x);
          }
      }

      shield.visible =
        blocked && ((flight && t > 0.76) || (impact && t < 0.78));
      if (shield.visible) {
        const envelope = flight ? Math.min(1, (t - 0.76) / 0.24) : 1 - t / 0.78;
        shield.position.set(0, 0.12, endZ);
        shield.scale.set(0.83 + (impact ? t * 0.22 : 0), 0.64, 0.5);
        shield.material.opacity = envelope * 0.19;
        ribs.material.opacity = envelope * 0.74;
      }
      if (impact && hit.surge) {
        const contact = blocked ? [0, 0.5, endZ - side * 0.25] : head;
        for (let i = 0; i < (low ? 4 : 9); i++) {
          const lane = (i - (low ? 1.5 : 4)) / (low ? 1.5 : 4);
          const spread = Math.min(1, t * 8 + 0.28);
          const end = [
            lane * 0.73 * spread * (blocked ? 1 + t * 0.7 : 1),
            blocked ? 0.25 + 0.21 * Math.cos(lane * 2) : 0.23 + 0.04 * (i % 2),
            endZ + (i % 2 ? 0.17 : -0.2) * side,
          ];
          impactArc(contact, end, 0.15 * power, t * 45 + i);
        }
      }
      if (impact && !low) {
        const count = hit.surge ? (hit.amplified ? 29 : 16) : 6;
        for (let i = 0; i < count; i++) {
          const a = i * 2.4;
          const spread = (0.12 + (i % 7) * 0.067) * power * (1 + t * 2.8);
          const dy = (0.1 + (i % 4) * 0.06) * Math.sin(t * 3.05 + 0.18);
          const x = Math.cos(a) * spread;
          const z = endZ + Math.sin(a) * spread * 0.6;
          const y = 0.27 + dy;
          sparks.segment(
            [x, y, z],
            [x * 1.1, Math.max(0.02, y - 0.047 - t * 0.08), z + 0.032],
          );
        }
      }

      ribbon.flush();
      wires.flush();
      sparks.flush();
    },
    dispose() {
      group.traverse((obj) => {
        obj.geometry?.dispose();
        obj.material?.dispose();
      });
      group.removeFromParent();
      light.removeFromParent();
    },
  };

  function buffer(vertices, material, Kind, colored = false) {
    const geometry = new T.BufferGeometry();
    const positions = new T.BufferAttribute(
      new Float32Array(vertices * 3),
      3,
    ).setUsage(T.DynamicDrawUsage);
    geometry.setAttribute("position", positions);
    const colors = colored
      ? new T.BufferAttribute(new Float32Array(vertices * 3), 3).setUsage(
          T.DynamicDrawUsage,
        )
      : null;
    if (colors) geometry.setAttribute("color", colors);
    const object = new Kind(geometry, material);
    object.frustumCulled = false;
    let cursor = 0;
    const vertex = ([x, y, z], tint, gain) => {
      positions.setXYZ(cursor, x, y, z);
      if (colors)
        colors.setXYZ(cursor, tint.r * gain, tint.g * gain, tint.b * gain);
      cursor++;
    };
    return {
      object,
      clear() {
        cursor = 0;
      },
      segment(a, b) {
        vertex(a);
        vertex(b);
      },
      strip(a, b, wa, wb, tint, ga, gb) {
        // Two crossed ribbons retain a luminous edge from either camera angle.
        for (let axis = 0; axis < 2; axis++) {
          const offset = (p, w) => p.map((v, j) => (j === axis ? v + w : v));
          const ap = offset(a, wa),
            an = offset(a, -wa),
            bp = offset(b, wb),
            bn = offset(b, -wb);
          vertex(ap, tint, ga);
          vertex(an, tint, ga);
          vertex(bp, tint, gb);
          vertex(an, tint, ga);
          vertex(bn, tint, gb);
          vertex(bp, tint, gb);
        }
      },
      flush() {
        geometry.setDrawRange(0, cursor);
        positions.needsUpdate = true;
        if (colors) colors.needsUpdate = true;
      },
    };
  }
}
