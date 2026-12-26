import * as THREE from "three";
import { addBoxes } from "./interior.js";
import { BLOCK_ROWS, FLOORS, floorToY, WAREHOUSE } from "./config.js";

// Solid shelf rack X-intervals used for strict line-of-sight (LOS) blocking for BOTH cameras and ГБР!
export const RACK_X_BANDS = [
  [-15.5, -14.5],
  [-11.9, -10.1],
  [-7.5, -5.7],
  [-3.1, -2.1],
  [2.1, 3.1],
  [5.7, 7.5],
  [10.1, 11.9],
  [14.5, 15.5],
];
export const RACK_Z_MIN = WAREHOUSE.rackFrontZ - WAREHOUSE.bayLength * WAREHOUSE.baysPerSide; // -9.7
export const RACK_Z_MAX = WAREHOUSE.rackFrontZ; // +2.8

// Strict 2D segment-vs-AABB intersection to verify Cameras & ГБР NEVER see through shelving racks!
export function hasShelfLineOfSight(x1, z1, x2, z2) {
  // Fast reject: if both points are outside rack Z-band on the same side
  if (z1 > RACK_Z_MAX && z2 > RACK_Z_MAX) return true;
  if (z1 < RACK_Z_MIN && z2 < RACK_Z_MIN) return true;

  const dx = x2 - x1;
  const dz = z2 - z1;
  for (const [minX, maxX] of RACK_X_BANDS) {
    // Slab test
    let tmin = 0;
    let tmax = 1;
    if (Math.abs(dx) < 1e-6) {
      if (x1 < minX || x1 > maxX) continue;
    } else {
      const ood = 1 / dx;
      let t1 = (minX - x1) * ood;
      let t2 = (maxX - x1) * ood;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) continue;
    }
    if (Math.abs(dz) < 1e-6) {
      if (z1 < RACK_Z_MIN || z1 > RACK_Z_MAX) continue;
    } else {
      const ood = 1 / dz;
      let t1 = (RACK_Z_MIN - z1) * ood;
      let t2 = (RACK_Z_MAX - z1) * ood;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) continue;
    }
    if (tmin <= tmax && tmax > 0.02 && tmin < 0.98) {
      return false; // Blocked by solid rack wall!
    }
  }
  return true;
}

// Compute distance along horizontal ray (ox,oz) -> dir (fx,fz) to nearest rack or perimeter wall
function rayDistanceToWall(ox, oz, fx, fz, maxDist = 7.0) {
  let best = maxDist;
  const checkXWall = (wx, zMin, zMax) => {
    if (Math.abs(fx) < 1e-5) return;
    const t = (wx - ox) / fx;
    if (t > 0.1 && t < best) {
      const hz = oz + fz * t;
      if (hz >= zMin && hz <= zMax) best = t;
    }
  };
  const checkZWall = (wz, xMin, xMax) => {
    if (Math.abs(fz) < 1e-5) return;
    const t = (wz - oz) / fz;
    if (t > 0.1 && t < best) {
      const hx = ox + fx * t;
      if (hx >= xMin && hx <= xMax) best = t;
    }
  };
  for (const [minX, maxX] of RACK_X_BANDS) {
    checkXWall(minX, RACK_Z_MIN, RACK_Z_MAX);
    checkXWall(maxX, RACK_Z_MIN, RACK_Z_MAX);
  }
  checkXWall(WAREHOUSE.minX, WAREHOUSE.minZ, WAREHOUSE.maxZ);
  checkXWall(WAREHOUSE.maxX, WAREHOUSE.minZ, WAREHOUSE.maxZ);
  checkZWall(WAREHOUSE.minZ, WAREHOUSE.minX, WAREHOUSE.maxX);
  checkZWall(WAREHOUSE.maxZ, WAREHOUSE.minX, WAREHOUSE.maxX);
  return best;
}

// Center-aisle 360° CCTV cameras with pause cooldown & wall-clipped crimson floor sector (ZERO clipping!)
export class SecurityCameras {
  constructor(scene) {
    this.scene = scene;
    this.cameras = [];
    this.buildAll();
  }

  buildAll() {
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1e2228, roughness: 0.45, metalness: 0.5 });
    const housingMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35, metalness: 0.25 });

    const spots = [];
    const aisleMidZ = (RACK_Z_MIN + RACK_Z_MAX) * 0.5; // exact center of row (-3.45)!

    for (const f of FLOORS) {
      const cy = floorToY(f) + 3.06;
      for (const rowDef of BLOCK_ROWS) {
        spots.push({
          floor: f,
          floorY: floorToY(f),
          x: rowDef.centerX,
          y: cy,
          z: aisleMidZ,
          range: 5.8,
          halfFov: 0.30,
          phase: (f * 1.3 + rowDef.rowNum * 2.1 + rowDef.blockNum * 1.1) % (Math.PI * 2),
          isAisle: true,
        });
      }
    }
    // 2 atrium cameras mounted solidly onto the Э2 mezzanine steel fascia beam (NO floating in midair!)
    spots.push({
      floor: 1, floorY: 0, x: 7.9, y: 3.42, z: WAREHOUSE.mezzFrontZ + 0.32,
      range: 7.8, halfFov: 0.38, phase: Math.PI, isAisle: false, mountWall: true,
    });
    spots.push({
      floor: 1, floorY: 0, x: -7.2, y: 3.42, z: WAREHOUSE.mezzFrontZ + 0.32,
      range: 7.6, halfFov: 0.38, phase: Math.PI, isAisle: false, mountWall: true,
    });

    // Flat crisp crimson wedge lying right on the floor (y + 0.04) — NEVER slices through ceiling, floor, or racks!
    // Unit triangle wedge spanning Z from 0 to -1, scaled dynamically per frame to exact wall hit distance!
    const wedgeShape = new THREE.Shape();
    wedgeShape.moveTo(0, 0);
    wedgeShape.lineTo(-0.32, 1);
    wedgeShape.lineTo(0.32, 1);
    wedgeShape.closePath();
    const wedgeGeo = new THREE.ShapeGeometry(wedgeShape);
    wedgeGeo.rotateX(-Math.PI * 0.5); // maps +Y to -Z (forward!)

    // Every head has the same local geometry. Share its transform buffer
    // between the housing, lens and LED, keeping the per-camera alarm colour.
    const shells = new THREE.InstancedMesh(new THREE.BoxGeometry(0.20, 0.12, 0.32), housingMat, spots.length);
    const glass = new THREE.CylinderGeometry(0.05, 0.05, 0.07, 10);
    glass.rotateX(Math.PI * 0.5).translate(0, 0, -0.18);
    const lenses = new THREE.InstancedMesh(glass, bodyMat, spots.length);
    const bulb = new THREE.SphereGeometry(0.032, 8, 8).translate(0.07, 0.04, -0.16);
    const leds = new THREE.InstancedMesh(bulb, new THREE.MeshBasicMaterial(), spots.length);
    shells.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    lenses.instanceMatrix = leds.instanceMatrix = shells.instanceMatrix;
    this.shells = shells;
    this.leds = leds;
    this.headMatrix = new THREE.Matrix4();
    this.ledColor = new THREE.Color(0xff1f1f);
    const mounts = [];
    for (const [index, s] of spots.entries()) {
      if (s.mountWall) {
        mounts.push([s.x, s.y + 0.08, s.z - 0.18, 0.10, 0.10, 0.38],
          [s.x, s.y + 0.08, s.z - 0.34, 0.24, 0.24, 0.06]);
      } else {
        mounts.push([s.x, s.y + 0.12, s.z, 0.10, 0.24, 0.10]);
      }
      shells.setMatrixAt(index, this.headMatrix.makeRotationY(s.phase).setPosition(s.x, s.y, s.z));
      leds.setColorAt(index, this.ledColor);

      // Tiny clipped optical pointer beam just under lens (short, never passes racks)
      const shortConeMat = new THREE.MeshBasicMaterial({
        color: 0xff172f,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
      });
      const floorZone = new THREE.Mesh(wedgeGeo, shortConeMat);
      floorZone.position.set(s.x, s.floorY + 0.045, s.z);
      this.scene.add(floorZone);

      this.cameras.push({
        index,
        floorZone,
        floorZoneMat: shortConeMat,
        ledColor: 0xff1f1f,
        floor: s.floor,
        floorY: s.floorY,
        x: s.x,
        y: s.y,
        z: s.z,
        yaw: s.phase,
        rotSpeed: 0.72,
        pauseTimer: 0,
        nextStopYaw: s.phase + Math.PI * 0.5,
        range: s.range,
        halfFov: s.halfFov,
        alarmTimer: 0,
        isAisle: s.isAisle,
      });
    }
    // Rotation doesn't change the housing's centre. Pad for the lens and LED.
    shells.computeBoundingSphere();
    shells.boundingSphere.radius += 0.25;
    lenses.boundingSphere = leds.boundingSphere = shells.boundingSphere;
    addBoxes(this.scene, bodyMat, mounts);
    this.scene.add(shells, lenses, leds);
  }

  update(dt, t, playerFloor = 1, quality = "high") {
    let moved = false;
    let changed = false;
    for (const cam of this.cameras) {
      let color = 0xff1f1f;
      if (cam.alarmTimer > 0) {
        cam.alarmTimer -= dt;
        cam.floorZoneMat.opacity = 0.34 + Math.sin(t * 24) * 0.14;
        color = Math.sin(t * 24) > 0 ? 0xffffff : 0xff0000;
      } else {
        // 360° step-and-pause rotation (spins smoothly, pauses 1.4s every 90°!)
        if (cam.pauseTimer > 0) {
          cam.pauseTimer -= dt;
        } else {
          cam.yaw += cam.rotSpeed * dt;
          if (cam.yaw >= cam.nextStopYaw) {
            cam.yaw = cam.nextStopYaw;
            cam.nextStopYaw += Math.PI * 0.5;
            cam.pauseTimer = 1.45;
          }
          this.shells.setMatrixAt(cam.index, this.headMatrix.makeRotationY(cam.yaw).setPosition(cam.x, cam.y, cam.z));
          moved = true;
        }
        cam.floorZoneMat.opacity = quality === "low" ? 0.11 : 0.17;
      }
      if (color !== cam.ledColor) {
        cam.ledColor = color;
        this.leds.setColorAt(cam.index, this.ledColor.setHex(color));
        changed = true;
      }

      // Dynamically clamp floor zone length so crimson wedge NEVER clips through racks/walls/ceilings!
      const showZone = quality !== "low" || cam.floor === playerFloor;
      cam.floorZone.visible = showZone;
      if (showZone && cam.drawnYaw !== cam.yaw) {
        cam.drawnYaw = cam.yaw;
        const fx = -Math.sin(cam.yaw);
        const fz = -Math.cos(cam.yaw);
        const wallDist = rayDistanceToWall(cam.x, cam.z, fx, fz, cam.range);
        const clippedLen = Math.max(0.45, wallDist - 0.12);
        cam.floorZone.rotation.y = cam.yaw;
        cam.floorZone.scale.set(
          Math.min(1.15, clippedLen * 0.72),
          1,
          clippedLen
        );
      }
    }
    if (moved) this.shells.instanceMatrix.needsUpdate = true;
    if (changed) this.leds.instanceColor.needsUpdate = true;
  }

  // Checks if worldPos (broken item or player break moment) is in a camera's cone WITH strict LOS!
  checkSpotted(worldPos, itemFloor) {
    for (const cam of this.cameras) {
      if (cam.floor !== itemFloor) continue;
      const dx = worldPos.x - cam.x;
      const dz = worldPos.z - cam.z;
      const dist = Math.hypot(dx, dz);
      if (dist > cam.range || dist < 0.25) continue;

      const fx = -Math.sin(cam.yaw);
      const fz = -Math.cos(cam.yaw);
      const dot = (dx * fx + dz * fz) / dist;
      if (dot >= Math.cos(cam.halfFov)) {
        // Strict shelf/wall ray-AABB LOS check (never sees through racks!)
        if (!hasShelfLineOfSight(cam.x, cam.z, worldPos.x, worldPos.z)) continue;
        cam.alarmTimer = 3.2;
        return cam;
      }
    }
    return null;
  }
}
