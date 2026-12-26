import * as THREE from "three";

const box = new THREE.BoxGeometry();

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
