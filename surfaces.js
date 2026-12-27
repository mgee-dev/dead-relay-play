import * as T from "./three/three.module.min.js";
import { labelTexture } from "./room.js?v=graphics2";

function texture(size, kind, salt) {
  const map = labelTexture(size, size, (ctx) => {
    const pixels = ctx.createImageData(size, size);
    let seed = salt;
    const random = () =>
      (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
    const streak = Array.from({ length: size }, () => random());
    const scan = Array.from({ length: size }, () => random());
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = x / size,
          v = y / size;
        const brushed = (streak[y] - 0.5) * 19 + (random() - 0.5) * 13;
        const drift =
          Math.sin(u * 12.566 + Math.cos(v * 6.283)) *
          Math.sin(v * 12.566 + u * 6.283);
        const wear = drift * 15 + (scan[x] - 0.5) * 5;
        const scratch =
          streak[y] > 0.965 && Math.sin(u * 20 + y * 7) > 0.46 ? 31 : 0;
        const p = (y * size + x) * 4;
        const gray =
          kind === "color"
            ? 218 + wear + brushed + scratch
            : kind === "rough"
              ? 204 - wear * 1.9 - scratch * 1.1 + brushed
              : 132 + brushed * 0.9 + scratch * 0.8;
        pixels.data[p] = gray + (kind === "color" && drift < -0.46 ? 11 : 0);
        pixels.data[p + 1] = gray;
        pixels.data[p + 2] =
          gray - (kind === "color" && drift < -0.46 ? 13 : 0);
        pixels.data[p + 3] = 255;
      }
    }
    ctx.putImageData(pixels, 0, 0);
  });
  if (kind !== "color") map.colorSpace = T.NoColorSpace;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.userData.sharedSurface = true;
  map.anisotropy = size > 64 ? 4 : 1;
  return map;
}

export function createSurfaces(renderer, scene) {
  const library = new Map();
  const polished = new Set(),
    contact = new Set();
  let active, environmentTarget, backplate;
  function apply(material) {
    if (!active) return;
    const { color, rough, bump } = active;
    material.map = color;
    material.roughnessMap = rough;
    material.bumpMap = bump;
    material.bumpScale = bump ? 0.029 : 0;
    material.needsUpdate = true;
  }
  function release(material) {
    polished.delete(material);
  }
  function update(profile) {
    if (!library.has(profile.texture)) {
      const n = profile.texture;
      library.set(n, {
        color: texture(n, "color", 411),
        rough: n > 64 ? texture(n, "rough", 411) : null,
        bump: n > 64 ? texture(n, "bump", 411) : null,
      });
    }
    active = library.get(profile.texture);
    for (const material of polished) apply(material);
    const high = profile.shadow > 0;
    for (const shadow of contact) shadow.material.opacity = high ? 0.4 : 0.24;
    if (high && !environmentTarget) {
      backplate = labelTexture(256, 128, (ctx) => {
        const sky = ctx.createLinearGradient(0, 0, 0, 128);
        sky.addColorStop(0, "#405565");
        sky.addColorStop(0.48, "#26343b");
        sky.addColorStop(1, "#171318");
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, 256, 128);
        ctx.fillStyle = "#9eb0b4";
        ctx.fillRect(15, 34, 58, 13);
        ctx.fillStyle = "#e7bb91";
        ctx.fillRect(126, 44, 17, 16);
        ctx.fillStyle = "#8ab1bc";
        ctx.fillRect(206, 34, 7, 33);
        ctx.fillStyle = "#596566";
        ctx.fillRect(57, 84, 120, 8);
      });
      backplate.mapping = T.EquirectangularReflectionMapping;
      const pmrem = new T.PMREMGenerator(renderer);
      environmentTarget = pmrem.fromEquirectangular(backplate);
      pmrem.dispose();
      backplate.dispose();
      backplate = null;
    }
    scene.environment = high ? environmentTarget.texture : null;
    scene.environmentIntensity = profile.texture === 512 ? 0.82 : 0.55;
  }
  return {
    metal(material) {
      polished.add(material);
      apply(material);
      return material;
    },
    contact(mesh) {
      contact.add(mesh);
    },
    release,
    update,
    dispose() {
      for (const maps of library.values())
        for (const map of Object.values(maps)) map?.dispose();
      environmentTarget?.dispose();
      backplate?.dispose();
      library.clear();
      polished.clear();
      contact.clear();
      scene.environment = null;
    },
  };
}

export function batchParts(parent, select, minimum = 3) {
  const byGeometry = new Map();
  for (const child of parent.children) {
    if (!select(child)) continue;
    if (!byGeometry.has(child.geometry))
      byGeometry.set(child.geometry, new Map());
    const bin = byGeometry.get(child.geometry);
    if (!bin.has(child.material)) bin.set(child.material, []);
    bin.get(child.material).push(child);
  }
  for (const [geometry, bin] of byGeometry) {
    for (const [material, parts] of bin) {
      if (parts.length < minimum) continue;
      const mesh = new T.InstancedMesh(geometry, material, parts.length);
      mesh.castShadow = parts[0].castShadow;
      mesh.receiveShadow = parts[0].receiveShadow;
      for (const [index, part] of parts.entries()) {
        part.updateMatrix();
        mesh.setMatrixAt(index, part.matrix);
        part.removeFromParent();
      }
      parent.add(mesh);
    }
  }
}

export function disposeGraphics(root) {
  const geometries = new Set(),
    materials = new Set(),
    textures = new Set();
  root.traverse((obj) => {
    if (obj.isInstancedMesh) obj.dispose();
    if (obj.geometry) geometries.add(obj.geometry);
    if (obj.material) materials.add(obj.material);
  });
  for (const material of materials) {
    for (const value of Object.values(material))
      if (value?.isTexture && !value.userData.sharedSurface)
        textures.add(value);
    material.dispose();
  }
  for (const geometry of geometries) geometry.dispose();
  for (const texture of textures) texture.dispose();
}
