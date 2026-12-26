import * as THREE from "three";

const box = new THREE.BoxGeometry();

// Three r170 evaluates every point light for every lit pixel, even beyond
// its cutoff. Keep the original shadow/BRDF code and the unrolled loop.
// Only touch this game's standard materials, never shared Three shader code.
function cullPointLights(shader) {
  if (shader.numPointLights < 2 || THREE.REVISION !== "170") return;
  const lights = THREE.ShaderChunk.lights_fragment_begin;
  const begin = "getPointLightInfo( pointLight, geometryPosition, directLight );";
  const end = "RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );";
  const start = lights.indexOf(begin);
  const finish = lights.indexOf(end);
  if (start < 0 || finish < start) return;
  const block = `{
    vec3 toLamp = pointLight.position - geometryPosition;
    if (dot(geometryNormal, toLamp) > 0.0 &&
        (pointLight.distance <= 0.0 || dot(toLamp, toLamp) < pointLight.distance * pointLight.distance)) {
      ${lights.slice(start, finish + end.length)}
    }
  }`;
  shader.fragmentShader = shader.fragmentShader.replace("#include <lights_fragment_begin>",
    lights.slice(0, start) + block + lights.slice(finish + end.length));
}

function prepareMaterial(mat) {
  if (mat?.type === "MeshStandardMaterial" && mat.onBeforeCompile === THREE.Material.prototype.onBeforeCompile) {
    mat.onBeforeCompile = cullPointLights;
  }
}

// Call after placing a fixed set. A moving parent still propagates its world
// transform to its children, e.g. the platform moves all the lift railings.
export function prepareInterior(root, moving) {
  root.traverse(object => {
    if (Array.isArray(object.material)) object.material.forEach(prepareMaterial);
    else prepareMaterial(object.material);
    if (moving.includes(object)) return;
    object.updateMatrix();
    object.matrixAutoUpdate = false;
  });
}

// Batch fixed details by material. Tuples are [x, y, z, width, height, depth].
export function addBoxes(parent, material, boxes) {
  const mesh = new THREE.InstancedMesh(box, material, boxes.length);
  const dummy = new THREE.Object3D();
  boxes.forEach(([x, y, z, w, h, d], i) => {
    dummy.position.set(x, y, z);
    dummy.scale.set(w, h, d);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  parent.add(mesh);
  return mesh;
}

// Both the locker and an active drawer use eight green corner brackets.
const highlight = new THREE.MeshBasicMaterial({ color: 0x4ade80 });
export function addCorners(parent, w, h, d, { length, thickness, margin }) {
  const hw = w / 2 + margin, hh = h / 2 + margin, hd = d / 2 + margin;
  const corners = [];
  for (const x of [-1, 1]) {
    for (const y of [-1, 1]) {
      for (const z of [-1, 1]) {
        corners.push(
          [x * (hw - length / 2), y * hh, z * hd, length, thickness, thickness],
          [x * hw, y * (hh - length / 2), z * hd, thickness, length, thickness],
          [x * hw, y * hh, z * (hd - length / 2), thickness, thickness, length]
        );
      }
    }
  }
  return addBoxes(parent, highlight, corners);
}

// Shared soft masks, generated once. Large footprints use a wider penumbra
// than the small, dense contact patches at the feet of moving objects.
function softMask(exponent) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 96;
  const g = canvas.getContext("2d");
  const pixels = g.createImageData(96, 96);
  for (let y = 0; y < 96; y++) {
    for (let x = 0; x < 96; x++) {
      const dx = Math.abs((x + 0.5) / 48 - 1);
      const dy = Math.abs((y + 0.5) / 48 - 1);
      const k = (y * 96 + x) * 4;
      const a = Math.max(0, 1 - dx ** exponent - dy ** exponent);
      pixels.data[k] = pixels.data[k + 1] = pixels.data[k + 2] = 255;
      pixels.data[k + 3] = 255 * a ** 3;
    }
  }
  g.putImageData(pixels, 0, 0);
  return new THREE.CanvasTexture(canvas);
}

const quad = new THREE.PlaneGeometry();
const roundMask = softMask(1.7);
const broadMask = softMask(5);
const shadows = [roundMask, broadMask].map((map) => new THREE.MeshBasicMaterial({
  map, color: 0x090d1c, transparent: true, opacity: 0.52, depthWrite: false,
}));

export function addContactShadow(parent, width, depth, rectangular = false) {
  const plane = new THREE.Mesh(quad, shadows[rectangular ? 1 : 0]);
  plane.rotation.x = -Math.PI / 2;
  plane.scale.set(width, depth, 1);
  plane.position.y = 0.012;
  parent.add(plane);
  return plane;
}

// Light spill on a wall or on the ceiling, with no additional point lights.
export function addSpill(parent, color, opacity, placements, rotationX = 0, rotationY = 0) {
  const material = new THREE.MeshBasicMaterial({
    map: roundMask, color, transparent: true, opacity, depthWrite: false,
    blending: THREE.AdditiveBlending, toneMapped: false,
  });
  const mesh = new THREE.InstancedMesh(quad, material, placements.length);
  const dummy = new THREE.Object3D();
  dummy.rotation.set(rotationX, rotationY, 0);
  placements.forEach(([x, y, z, width, height], i) => {
    dummy.position.set(x, y, z);
    dummy.scale.set(width, height, 1);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  parent.add(mesh);
  return mesh;
}
