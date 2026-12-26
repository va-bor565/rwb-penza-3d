import * as THREE from "three";
import { BLOCK_ROWS, WAREHOUSE } from "./config.js";

// Static lighting on all mezzanines shares one pair of maps. The second UV
// set is in warehouse coordinates, including the cut-outs around the lift.
const { minX, minZ, maxX, maxZ, rackFrontZ, rackDepth, bayLength, baysPerSide } = WAREHOUSE;
const width = maxX - minX;
const depth = maxZ - minZ;

export function projectFloorUV(mesh) {
  const pos = mesh.geometry.attributes.position;
  const uv = new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2);
  const point = new THREE.Vector3();
  mesh.updateMatrix();
  for (let i = 0; i < pos.count; i++) {
    point.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrix);
    uv.setXY(i, (point.x - minX) / width, (maxZ - point.z) / depth);
  }
  mesh.geometry.setAttribute("uv1", uv);
}

function surface(size, base) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d");
  g.fillStyle = base;
  g.fillRect(0, 0, size, size);
  g.scale(size / width, size / depth);
  g.translate(-minX, -minZ);
  return g;
}

function linearMap(g) {
  const tex = new THREE.CanvasTexture(g.canvas);
  tex.channel = 1;
  return tex;
}

export const aisleLightsZ = [-10.6, -6.4, -0.5, 5];
export const atriumLightsX = [-12, -4, 4, 12];
export const atriumLightsZ = [12.9, 18.1];

export function createFloorLighting() {
  const light = surface(512, "#000000");
  light.globalCompositeOperation = "lighter";
  function pool(x, z, w, d, color) {
    light.save();
    light.translate(x, z);
    light.scale(w, d);
    const spot = light.createRadialGradient(0, 0, 0, 0, 0, 1);
    spot.addColorStop(0, color);
    spot.addColorStop(1, "#000000");
    light.fillStyle = spot;
    light.fillRect(-1, -1, 2, 2);
    light.restore();
  }
  for (const x of [0, ...BLOCK_ROWS.map((row) => row.centerX)]) {
    for (const z of aisleLightsZ) {
      pool(x, z, 2.35, 3.8, x === 0 ? "#ffc88c" : "#b7dcff");
    }
  }
  for (const x of atriumLightsX) {
    for (const z of atriumLightsZ) pool(x, z, 6, 4.5, "#fae0b7");
  }

  const ao = surface(1024, "#ffffff");
  const len = baysPerSide * bayLength;
  // Layer a broad falloff with a tighter contact band at the bases.
  const footprints = [];
  for (const row of BLOCK_ROWS) {
    for (const x of [row.leftFrontX - rackDepth, row.rightFrontX]) {
      footprints.push([x, rackFrontZ - len, rackDepth, len]);
    }
  }
  for (const x of [minX - 1, maxX]) footprints.push([x, minZ, 1, depth]);
  for (const z of [minZ - 1, maxZ]) footprints.push([minX, z, width, 1]);
  for (const [blur, alpha] of [[48, 0.94], [10, 0.96]]) {
    ao.shadowColor = "rgba(0,0,0," + alpha + ")";
    ao.shadowBlur = blur;
    ao.fillStyle = "#191919";
    for (const rect of footprints) ao.fillRect(...rect);
  }
  return { aoMap: linearMap(ao), lightMap: linearMap(light), lightMapIntensity: 3.5 };
}
