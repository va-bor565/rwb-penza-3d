import * as THREE from "three";
import * as CANNON from "cannon-es";
import { addBoxes, addContactShadow, addCorners, addSpill } from "./interior.js";
import { createFloorLighting, projectFloorUV, aisleLightsZ, atriumLightsX, atriumLightsZ } from "./floorLighting.js";
import {
  WAREHOUSE,
  BLOCK_ROWS,
  FLOOR_H,
  SLAB_THICKNESS,
  ROOF_Y,
  FLOORS,
  floorToY,
  computeCellWorldPos,
  addressCode,
  formatAddress,
} from "./config.js";
import {
  createGratedFloorTexture,
  createGratedBumpTexture,
  createConcreteTexture,
  createCeilingDeckTexture,
  createHazardTexture,
  createClerestoryTexture,
  createRackBackTexture,
  createCrateTexture,
  createParcelTexture,
  createGofraTexture,
  createDefectGofraTexture,
  createStartQRTexture,
  createRWBPenzaTexture,
  createCorrugatedWallTexture,
  createSafetyPosterTexture,
  createSignTexture,
  createCellQRTexture,
  createMonitorTexture,
} from "./textures.js";

const COLUMN_X = [-15.8, -11.4, -5.8, -2, 2, 5.8, 11.4, 15.8];

function addStaticBox(world, x, y, z, w, h, d, material = null) {
  const shape = new CANNON.Box(new CANNON.Vec3(w * 0.5, h * 0.5, d * 0.5));
  const body = new CANNON.Body({ mass: 0, material });
  body.addShape(shape);
  body.position.set(x, y, z);
  world.addBody(body);
  return body;
}

function addStaticRamp(world, cx, cy, cz, w, thickness, length, rotAxis, angle, material = null) {
  const shape = new CANNON.Box(new CANNON.Vec3(w * 0.5, thickness * 0.5, length * 0.5));
  const body = new CANNON.Body({ mass: 0, material });
  body.addShape(shape);
  body.position.set(cx, cy, cz);
  const q = new CANNON.Quaternion();
  q.setFromAxisAngle(rotAxis, angle);
  body.quaternion.copy(q);
  world.addBody(body);
  return body;
}

export class Warehouse {
  constructor(scene, world, physMats, lightingScene = scene) {
    this.scene = scene;
    this.world = world;
    this.physMats = physMats;

    this.scannableCells = new Map(); // code -> raycast mesh, address and instanced plaque
    this.cellMeshes = [];
    this.cellMeshesByFloor = { 1: [], 2: [], 3: [] };
    this.cellInstRefs = new Map(); // code -> Array<{ inst, idx, origMatrix }>
    this.activePullCrates = new Map(); // code -> PullOutCrate object
    this.pullCrateMeshes = [];
    this.liftButtons = [];
    this.gofras = [];       // normal blue gofras #1..#4
    this.defectGofras = []; // red hazard defect gofras #5..#6
    this.supervisorHitMeshes = [];
    this.startQRMeshes = [];
    this.pointLights = [];
    this.hemiLight = null;
    this.dirLight = null;
    this.dirBackLight = null;

    // Reusable dynamic canvas/material for active cell highlight & pull-out crate label (ZERO mid-game stutter!)
    this.hlCanvas = document.createElement("canvas");
    this.hlCanvas.width = 256;
    this.hlCanvas.height = 128;
    this.hlTex = new THREE.CanvasTexture(this.hlCanvas);
    this.hlTex.colorSpace = THREE.SRGBColorSpace;
    this.hlMat = new THREE.MeshBasicMaterial({ map: this.hlTex });

    this.pcLabelCanvas = document.createElement("canvas");
    this.pcLabelCanvas.width = 512;
    this.pcLabelCanvas.height = 192;
    this.pcLabelTex = new THREE.CanvasTexture(this.pcLabelCanvas);
    this.pcLabelTex.colorSpace = THREE.SRGBColorSpace;
    this.pcLabelMat = new THREE.MeshBasicMaterial({ map: this.pcLabelTex });

    this.activeTargetCellCode = null;
    this.cellBeacon = null;
    this.startQRBeacon = null;
    this.supervisorBeacon = null;

    this.sharedMats = {
      steel: new THREE.MeshStandardMaterial({ color: 0x9aa2a8, metalness: 0.65, roughness: 0.42 }),
      steelDark: new THREE.MeshStandardMaterial({ color: 0x4b5258, metalness: 0.6, roughness: 0.5 }),
      orange: new THREE.MeshStandardMaterial({ color: 0xf05a1a, metalness: 0.25, roughness: 0.42 }),
      wbPurple: new THREE.MeshStandardMaterial({ color: 0x7c1fa2, roughness: 0.5, metalness: 0.1 }),
      wbMagenta: new THREE.MeshStandardMaterial({ color: 0xcb11ab, roughness: 0.45, metalness: 0.1, emissive: 0x2b0425 }),
      wood: new THREE.MeshStandardMaterial({ color: 0xa67c52, roughness: 0.85, metalness: 0.05 }),
      yellow: new THREE.MeshStandardMaterial({ color: 0xf2b705, roughness: 0.35, metalness: 0.3 }),
      lampGlow: new THREE.MeshStandardMaterial({ color: 0xfff6db, emissive: 0xffdf99, emissiveIntensity: 1.6, roughness: 0.2 }),
      coolLampGlow: new THREE.MeshStandardMaterial({ color: 0xf0f7ff, emissive: 0xdbeeff, emissiveIntensity: 1.7, roughness: 0.2 }),
    };

    this.pullCrateMatMid = new THREE.MeshStandardMaterial({
      map: createCrateTexture("#2c5a3f", 2),
      roughness: 0.6,
      metalness: 0.08,
      side: THREE.DoubleSide,
    });
    this.pullCrateMatKgt = new THREE.MeshStandardMaterial({
      map: createCrateTexture("#264470", 4),
      roughness: 0.58,
      metalness: 0.1,
      side: THREE.DoubleSide,
    });

    this.buildLighting(lightingScene);
    this.buildShellAndFloors();
    this.buildAtriumDetails();
    this.buildRailingsAndStairs();
    this.buildCargoLift();
    this.racks = new THREE.Group();
    this.scene.add(this.racks);
    this.buildShelvingAndCrates();
    this.rackBounds = new THREE.Box3().setFromObject(this.racks);
    this.frustum = new THREE.Frustum();
    this.viewProjection = new THREE.Matrix4();
    this.buildStartQRStand();
    this.buildGofras();
    this.buildSupervisorDesk();
    this.buildForklift();
    this.buildFloorMarkings();
    this.buildTargetBeacon();
  }

  buildLighting(lightingScene) {
    const hemi = new THREE.HemisphereLight(0xdce9ff, 0x82778a, 1.1);
    lightingScene.add(hemi);
    this.hemiLight = hemi;

    const dir = new THREE.DirectionalLight(0xffebce, 0.85);
    dir.position.set(10, 17, 14);
    lightingScene.add(dir);
    this.dirLight = dir;

    const dirBack = new THREE.DirectionalLight(0xb3d9ff, 0.56);
    dirBack.position.set(-14, 14, -12);
    lightingScene.add(dirBack);
    this.dirBackLight = dirBack;

    const fixtures = [], cool = [], warm = [], glow = [];
    for (const f of FLOORS) {
      const y = floorToY(f) + 3.24;
      for (const x of [0, ...BLOCK_ROWS.map((row) => row.centerX)]) {
        for (const z of aisleLightsZ) {
          // Leave space for the aisle cameras and their swivelling mounts.
          fixtures.push([x, y + 0.045, z, 0.39, 0.1, 1.94]);
          for (const dx of [-0.09, 0.09]) {
            (x === 0 ? warm : cool).push([x + dx, y - 0.015, z, 0.105, 0.04, 1.83]);
          }
          glow.push([x, y - 0.045, z, 2.4, 4.9]);
        }
      }
      for (const z of [-7, 1.9]) {
        const lamp = new THREE.PointLight(0xffe6bd, 6, 5.2, 1.5);
        lamp.position.set(0, y - 0.25, z);
        this.scene.add(lamp);
        this.pointLights.push(lamp);
      }
    }

    for (const x of atriumLightsX) {
      const y = ROOF_Y - 0.62;
      for (const z of atriumLightsZ) {
        fixtures.push([x, y, z, 2.35, 0.15, 0.78]);
        warm.push([x, y - 0.085, z, 2.2, 0.05, 0.64]);
        glow.push([x, y - 0.12, z, 6, 4.8]);
      }
      const lamp = new THREE.PointLight(0xffe4bf, 27, 14, 1.55);
      lamp.position.set(x, y - 1.5, 15.5);
      this.scene.add(lamp);
      this.pointLights.push(lamp);
    }

    addBoxes(this.scene, this.sharedMats.steelDark, fixtures);
    addBoxes(this.scene, this.sharedMats.lampGlow, warm);
    addBoxes(this.scene, this.sharedMats.coolLampGlow, cool);
    this.lampGlow = addSpill(this.scene, 0xfff3e7, 0.31, glow, Math.PI / 2);
  }

  buildShellAndFloors() {
    const lighting = createFloorLighting();
    const concreteMat = new THREE.MeshStandardMaterial({
      ...lighting,
      map: createConcreteTexture(11, 11),
      roughness: 0.46,
      metalness: 0.1,
    });
    const grateMat = new THREE.MeshStandardMaterial({
      ...lighting,
      map: createGratedFloorTexture(1, 1),
      bumpMap: createGratedBumpTexture(1, 1),
      bumpScale: 0.003,
      roughness: 0.54,
      metalness: 0.34,
    });
    const ceilingMat = new THREE.MeshStandardMaterial({
      map: createCeilingDeckTexture(16, 14),
      roughness: 0.65,
      metalness: 0.45,
    });
    const wallMat = new THREE.MeshStandardMaterial({
      map: createCorrugatedWallTexture(12, 3),
      roughness: 0.62,
      metalness: 0.32,
    });

    const wTotal = WAREHOUSE.maxX - WAREHOUSE.minX;
    const dTotal = WAREHOUSE.maxZ - WAREHOUSE.minZ;
    const cx = (WAREHOUSE.minX + WAREHOUSE.maxX) * 0.5;
    const cz = (WAREHOUSE.minZ + WAREHOUSE.maxZ) * 0.5;

    const groundMesh = new THREE.Mesh(new THREE.BoxGeometry(wTotal, 0.4, dTotal), concreteMat);
    groundMesh.position.set(cx, -0.2, cz);
    projectFloorUV(groundMesh);
    this.scene.add(groundMesh);
    addStaticBox(this.world, cx, -0.2, cz, wTotal, 0.4, dTotal, this.physMats.floor);

    const e1GrateW = wTotal;
    const e1GrateD = WAREHOUSE.mezzFrontZ - WAREHOUSE.minZ;
    const e1GrateZ = (WAREHOUSE.mezzFrontZ + WAREHOUSE.minZ) * 0.5;
    const e1Grate = new THREE.Mesh(new THREE.PlaneGeometry(e1GrateW, e1GrateD), grateMat);
    e1Grate.rotation.x = -Math.PI / 2;
    e1Grate.position.set(0, 0.008, e1GrateZ);
    this.alignDeck(e1Grate);
    this.scene.add(e1Grate);

    for (const f of [2, 3]) {
      const topY = floorToY(f);
      const midY = topY - SLAB_THICKNESS * 0.5;

      const mainD = WAREHOUSE.lift.minZ - WAREHOUSE.minZ;
      const mainCZ = (WAREHOUSE.lift.minZ + WAREHOUSE.minZ) * 0.5;
      this.addFloorSlab(0, midY, mainCZ, wTotal, SLAB_THICKNESS, mainD, grateMat, ceilingMat);

      const sideD = WAREHOUSE.lift.maxZ - WAREHOUSE.lift.minZ;
      const sideCZ = (WAREHOUSE.lift.maxZ + WAREHOUSE.lift.minZ) * 0.5;
      const leftW = WAREHOUSE.lift.minX - WAREHOUSE.minX;
      const leftCX = (WAREHOUSE.lift.minX + WAREHOUSE.minX) * 0.5;
      this.addFloorSlab(leftCX, midY, sideCZ, leftW, SLAB_THICKNESS, sideD, grateMat, ceilingMat);

      const rightW = WAREHOUSE.maxX - WAREHOUSE.lift.maxX;
      const rightCX = (WAREHOUSE.lift.maxX + WAREHOUSE.maxX) * 0.5;
      this.addFloorSlab(rightCX, midY, sideCZ, rightW, SLAB_THICKNESS, sideD, grateMat, ceilingMat);

      const fascia = new THREE.Mesh(
        new THREE.BoxGeometry(wTotal, 0.28, 0.14),
        this.sharedMats.steel
      );
      fascia.position.set(0, midY, WAREHOUSE.mezzFrontZ + 0.02);
      this.scene.add(fascia);
    }

    const roof = new THREE.Mesh(new THREE.BoxGeometry(wTotal + 1, 0.3, dTotal + 1), ceilingMat);
    roof.position.set(cx, ROOF_Y + 0.15, cz);
    this.scene.add(roof);

    const beams = [];
    for (let z = -11; z <= 18; z += 5.5) {
      beams.push([0, ROOF_Y - 0.14, z, wTotal, 0.28, 0.24]);
    }
    addBoxes(this.scene, this.sharedMats.steel, beams);

    const wallH = ROOF_Y + 0.4;
    const walls = [
      [cx, wallH * 0.5, WAREHOUSE.minZ - 0.2, wTotal + 0.8, wallH, 0.4],
      [cx, wallH * 0.5, WAREHOUSE.maxZ + 0.2, wTotal + 0.8, wallH, 0.4],
      [WAREHOUSE.minX - 0.2, wallH * 0.5, cz, 0.4, wallH, dTotal + 0.8],
      [WAREHOUSE.maxX + 0.2, wallH * 0.5, cz, 0.4, wallH, dTotal + 0.8],
    ];
    for (const [wx, wy, wz, ww, wh, wd] of walls) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(ww, wh, wd), wallMat);
      mesh.position.set(wx, wy, wz);
      this.scene.add(mesh);
      addStaticBox(this.world, wx, wy, wz, ww, wh, wd, this.physMats.wall);
    }

    const columns = [];
    for (const x of COLUMN_X) {
      columns.push([x, ROOF_Y * 0.5, WAREHOUSE.mezzFrontZ, 0.24, ROOF_Y, 0.24]);
      addContactShadow(this.scene, 1.65, 1.45).position.set(x, 0.013, WAREHOUSE.mezzFrontZ);
    }
    addBoxes(this.scene, this.sharedMats.steel, columns);

    const wbBanner = new THREE.Mesh(
      new THREE.PlaneGeometry(10.5, 2.6),
      new THREE.MeshBasicMaterial({
        map: createSignTexture("WILDBERRIES", "ПЕНЗА • МЕЗОНИН ПЗ1 / ПЗ2", "#4c0a6e", "#ffffff", "#cb11ab"),
      })
    );
    wbBanner.position.set(0, 9.6, WAREHOUSE.maxZ - 0.05);
    wbBanner.rotation.y = Math.PI;
    this.scene.add(wbBanner);


    // Yellow-black safety bollards flanking the cargo lift & gofra zone
    const bollardGeo = new THREE.CylinderGeometry(0.09, 0.10, 0.86, 12);
    const capGeo = new THREE.CylinderGeometry(0.095, 0.095, 0.12, 12);
    const blackB = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.5 });
    for (const [bx, bz] of [[-2.35, 10.65], [2.35, 10.65], [5.15, 12.1], [5.15, 19.6]]) {
      const b = new THREE.Mesh(bollardGeo, this.sharedMats.yellow);
      b.position.set(bx, 0.43, bz);
      this.scene.add(b);
      const cap = new THREE.Mesh(capGeo, blackB);
      cap.position.set(bx, 0.72, bz);
      this.scene.add(cap);
      addContactShadow(this.scene, 0.69, 0.66).position.set(bx, 0.012, bz);
    }

    // Safety posters on atrium side walls
    const poster1 = new THREE.Mesh(
      new THREE.PlaneGeometry(1.7, 2.25),
      new THREE.MeshBasicMaterial({
        map: createSafetyPosterTexture("БЕРЕГИ\nТОВАР!", "ШТРАФ ЗА БОЙ\nДО -920 ₽", "#dc2626"),
      })
    );
    poster1.position.set(WAREHOUSE.maxX - 0.04, 3.0, 15.2);
    poster1.rotation.y = -Math.PI * 0.5;
    this.scene.add(poster1);

    const poster2 = new THREE.Mesh(
      new THREE.PlaneGeometry(1.7, 2.25),
      new THREE.MeshBasicMaterial({
        map: createSafetyPosterTexture("СБОРКА\nПЕНЗА", "ПЗ1 / ПЗ2\n01 • 02 • 03", "#cb11ab"),
      })
    );
    poster2.position.set(WAREHOUSE.minX + 0.04, 3.0, 15.2);
    poster2.rotation.y = Math.PI * 0.5;
    this.scene.add(poster2);

    const floorSigns = [
      [1, "ЭТАЖ 01", "СТАРТ QR / ГОФРА / ОТБОР"],
      [2, "ЭТАЖ 02", "МЕЗОНИН • ПЗ1 / ПЗ2"],
      [3, "ЭТАЖ 03", "МЕЗОНИН • ПЗ1 / ПЗ2"],
    ];
    for (const [f, t, s] of floorSigns) {
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(2.9, 0.96),
        new THREE.MeshBasicMaterial({
          map: createSignTexture(t, s, "#1e1b24", "#ffffff", "#f05a1a"),
        })
      );
      sign.position.set(3.9, floorToY(f) + 2.55, WAREHOUSE.mezzFrontZ + 0.16);
      this.scene.add(sign);
    }
  }

  buildAtriumDetails() {
    const { minX, maxX, maxZ, mezzFrontZ } = WAREHOUSE;
    const steel = [], guards = [], pipes = [];
    const glass = new THREE.MeshBasicMaterial({ map: createClerestoryTexture() });
    const windowGeo = new THREE.PlaneGeometry(7.5, 1.95);
    for (const side of [-1, 1]) {
      const endX = side < 0 ? minX : maxX;
      const sideWindow = new THREE.Mesh(windowGeo, glass);
      sideWindow.position.set(endX - side * 0.05, 9.35, 15.55);
      sideWindow.rotation.y = -side * Math.PI / 2;
      this.scene.add(sideWindow);
      const rear = new THREE.Mesh(windowGeo, glass);
      rear.position.set(side * 10.4, 9.35, maxZ - 0.05);
      rear.rotation.y = Math.PI;
      this.scene.add(rear);
      addSpill(this.scene, 0x9bdcff, 0.38, [[endX - side * 0.08, 9.35, 15.55, 11, 6]], 0, sideWindow.rotation.y);
      steel.push([endX - side * 0.12, 8.29, 15.55, 0.26, 0.15, 7.72]);
      steel.push([side * 10.4, 8.29, maxZ - 0.12, 7.72, 0.15, 0.26]);
      for (const z of [11.4, 19.7]) {
        steel.push([endX - side * 0.11, ROOF_Y / 2, z, 0.21, ROOF_Y, 0.27]);
      }
    }
    addSpill(this.scene, 0x9bdcff, 0.4, [-10.4, 10.4].map(x => [x, 9.35, maxZ - 0.08, 13, 6]), 0, Math.PI);
    for (const x of COLUMN_X) {
      guards.push([x, 0.4, mezzFrontZ, 0.31, 0.8, 0.31]);
      steel.push([x, 0.06, mezzFrontZ, 0.42, 0.12, 0.42]);
      for (const y of [FLOOR_H, FLOOR_H * 2]) {
        steel.push([x, y - 0.11, mezzFrontZ, 0.32, 0.39, 0.32]);
      }
    }
    for (const z of [11.25, 16.4, 19.9]) {
      pipes.push([0, ROOF_Y - 0.49, z, maxX - minX, 0.095, 0.095]);
      for (const x of [-14, -7, 0, 7, 14]) {
        steel.push([x, ROOF_Y - 0.26, z, 0.08, 0.55, 0.14]);
      }
    }
    for (const x of atriumLightsX) {
      for (const z of atriumLightsZ) {
        for (const dx of [-0.9, 0.9]) steel.push([x + dx, ROOF_Y - 0.3, z, 0.03, 0.6, 0.03]);
      }
    }
    // Suspend the sorting sign from the roof rather than leaving it floating.
    for (const x of [6.45, 10.15]) steel.push([x, 7.4, 13, 0.025, 7.6, 0.025]);
    addBoxes(this.scene, this.sharedMats.steelDark, steel);
    addBoxes(this.scene, this.sharedMats.yellow, guards);
    addBoxes(this.scene, new THREE.MeshStandardMaterial({ color: 0xb02937, roughness: 0.44 }), pipes);
  }

  alignDeck(mesh) {
    projectFloorUV(mesh);
    const { uv, uv1, normal } = mesh.geometry.attributes;
    for (let i = 0; i < uv.count; i++) {
      if (mesh.geometry.type === "PlaneGeometry" || normal.getY(i) > 0) {
        uv.setXY(i, uv1.getX(i) * 18, uv1.getY(i) * 18);
      }
    }
  }

  addFloorSlab(x, y, z, w, h, d, topMat, underMat) {
    // BoxGeometry emits +X, -X, +Y, -Y, +Z, -Z. Pack the four steel
    // edges into a single draw and keep the original UVs on both faces.
    const geo = new THREE.BoxGeometry(w, h, d);
    const indices = geo.index.array;
    const horizontal = indices.slice(12, 24);
    indices.copyWithin(12, 24);
    indices.set(horizontal, 24);
    geo.clearGroups();
    geo.addGroup(0, 24, 0);
    geo.addGroup(24, 6, 1);
    geo.addGroup(30, 6, 2);
    const mesh = new THREE.Mesh(geo, [this.sharedMats.steel, topMat, underMat]);
    mesh.renderOrder = -2; // Early depth rejection between floors.
    mesh.position.set(x, y, z);
    if (topMat.lightMap) this.alignDeck(mesh);
    this.scene.add(mesh);
    addStaticBox(this.world, x, y, z, w, h, d, this.physMats.floor);
  }

  addRailingSegment(x1, z1, x2, z2, baseY, addCollider = true) {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.2) return;
    const mx = (x1 + x2) * 0.5;
    const mz = (z1 + z2) * 0.5;
    const ang = Math.atan2(dx, dz);

    const grp = new THREE.Group();
    grp.position.set(mx, baseY, mz);
    grp.rotation.y = ang;

    const rails = [1.08, 0.62, 0.16].map(h => [0, h, 0, 0.06, 0.06, len]);
    const postCount = Math.max(2, Math.ceil(len / 1.8) + 1);
    for (let i = 0; i < postCount; i++) {
      const t = i / (postCount - 1) - 0.5;
      rails.push([0, 0.56, t * len, 0.075, 1.12, 0.075]);
    }
    addBoxes(grp, this.sharedMats.orange, rails);

    const meshPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(len, 0.85),
      new THREE.MeshBasicMaterial({
        color: 0xffd1aa,
        transparent: true,
        opacity: 0.06,
        depthWrite: false,
        side: THREE.DoubleSide,
        forceSinglePass: true,
      })
    );
    meshPanel.rotation.y = Math.PI * 0.5;
    meshPanel.position.y = 0.6;
    grp.add(meshPanel);

    this.scene.add(grp);

    if (addCollider) {
      const isAlongX = Math.abs(dx) > Math.abs(dz);
      addStaticBox(
        this.world,
        mx,
        baseY + 0.56,
        mz,
        isAlongX ? len : 0.14,
        1.12,
        isAlongX ? 0.14 : len,
        this.physMats.wall
      );
    }
  }

  buildRailingsAndStairs() {
    const s1 = WAREHOUSE.stair1;
    const s2 = WAREHOUSE.stair2;
    const mz = WAREHOUSE.mezzFrontZ;

    this.addRailingSegment(WAREHOUSE.minX, mz, s1.minX, mz, FLOOR_H);
    this.addRailingSegment(-11.4, mz, WAREHOUSE.lift.minX, mz, FLOOR_H);
    this.addRailingSegment(WAREHOUSE.lift.maxX, mz, WAREHOUSE.maxX, mz, FLOOR_H);

    this.addRailingSegment(WAREHOUSE.minX, mz, s2.topX, mz, FLOOR_H * 2);
    this.addRailingSegment(s2.landingMaxX, mz, WAREHOUSE.lift.minX, mz, FLOOR_H * 2);
    this.addRailingSegment(WAREHOUSE.lift.maxX, mz, WAREHOUSE.maxX, mz, FLOOR_H * 2);

    this.buildStraightStairZ(s1.minX, s1.maxX, s1.bottomZ, s1.topZ, s1.bottomY, s1.topY);
    this.buildStraightStairX(s2.minZ, s2.maxZ, s2.bottomX, s2.topX, s2.bottomY, s2.topY);

    const landW = s2.landingMaxX - s2.topX;
    const landD = s2.maxZ - s2.minZ;
    const landCX = (s2.landingMaxX + s2.topX) * 0.5;
    const landCZ = (s2.maxZ + s2.minZ) * 0.5;
    const grateMat = new THREE.MeshStandardMaterial({
      map: createGratedFloorTexture(2, 2),
      roughness: 0.55,
      metalness: 0.45,
    });
    this.addFloorSlab(landCX, FLOOR_H * 2 - 0.12, landCZ, landW, 0.24, landD, grateMat, this.sharedMats.steelDark);
    this.addRailingSegment(s2.topX, s2.maxZ, s2.landingMaxX, s2.maxZ, FLOOR_H * 2);
    this.addRailingSegment(s2.landingMaxX, s2.minZ, s2.landingMaxX, s2.maxZ, FLOOR_H * 2);

    this.addFloorSlab(-12.0, FLOOR_H - 0.12, landCZ, 0.85, 0.24, landD, grateMat, this.sharedMats.steelDark);
    this.addRailingSegment(-12.4, s2.maxZ, -11.6, s2.maxZ, FLOOR_H);
    this.addRailingSegment(-12.4, s2.minZ, -12.4, s2.maxZ, FLOOR_H);

    const s1Sign = new THREE.Mesh(
      new THREE.PlaneGeometry(1.7, 0.65),
      new THREE.MeshBasicMaterial({
        map: createSignTexture("ЛЕСТНИЦА ↑", "01 → 02 → 03", "#1e1b24", "#ffffff", "#f05a1a"),
      })
    );
    s1Sign.position.set((s1.minX + s1.maxX) * 0.5, 2.7, s1.bottomZ - 0.2);
    this.scene.add(s1Sign);
  }

  buildStraightStairZ(minX, maxX, bottomZ, topZ, bottomY, topY) {
    const cx = (minX + maxX) * 0.5;
    const width = maxX - minX;
    const dz = bottomZ - topZ;
    const dy = topY - bottomY;
    const slopeLen = Math.hypot(dz, dy);
    const angle = Math.atan2(dy, dz);
    const steps = 16;

    const treads = [], posts = [];
    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) / steps;
      treads.push([cx, bottomY + t * dy, bottomZ - t * dz, width, 0.08, dz / steps + 0.06]);
    }
    addBoxes(this.scene, this.sharedMats.steel, treads);

    for (const sx of [minX + 0.04, maxX - 0.04]) {
      for (let i = 0; i <= 4; i++) {
        posts.push([sx, bottomY + dy * i / 4 + 0.5, bottomZ - dz * i / 4, 0.052, 1, 0.052]);
      }
      const str = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, slopeLen), this.sharedMats.orange);
      str.position.set(sx, (bottomY + topY) * 0.5, (bottomZ + topZ) * 0.5);
      str.rotation.x = angle;
      this.scene.add(str);

      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, slopeLen), this.sharedMats.orange);
      rail.position.set(sx, (bottomY + topY) * 0.5 + 1.0, (bottomZ + topZ) * 0.5);
      rail.rotation.x = angle;
      this.scene.add(rail);
    }

    addBoxes(this.scene, this.sharedMats.orange, posts);
    addStaticRamp(
      this.world,
      cx,
      (bottomY + topY) * 0.5 - 0.08,
      (bottomZ + topZ) * 0.5,
      width,
      0.16,
      slopeLen + 0.4,
      new CANNON.Vec3(1, 0, 0),
      angle,
      this.physMats.floor
    );
  }

  buildStraightStairX(minZ, maxZ, bottomX, topX, bottomY, topY) {
    const cz = (minZ + maxZ) * 0.5;
    const width = maxZ - minZ;
    const dx = topX - bottomX;
    const dy = topY - bottomY;
    const slopeLen = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    const steps = 16;

    const treads = [], posts = [];
    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) / steps;
      treads.push([bottomX + t * dx, bottomY + t * dy, cz, dx / steps + 0.06, 0.08, width]);
    }
    addBoxes(this.scene, this.sharedMats.steel, treads);

    for (const sz of [minZ + 0.04, maxZ - 0.04]) {
      for (let i = 0; i <= 4; i++) {
        posts.push([bottomX + dx * i / 4, bottomY + dy * i / 4 + 0.5, sz, 0.052, 1, 0.052]);
      }
      const str = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.22, 0.08), this.sharedMats.orange);
      str.position.set((bottomX + topX) * 0.5, (bottomY + topY) * 0.5, sz);
      str.rotation.z = angle;
      this.scene.add(str);

      const rail = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.06, 0.06), this.sharedMats.orange);
      rail.position.set((bottomX + topX) * 0.5, (bottomY + topY) * 0.5 + 1.0, sz);
      rail.rotation.z = angle;
      this.scene.add(rail);
    }

    addBoxes(this.scene, this.sharedMats.orange, posts);
    const shape = new CANNON.Box(new CANNON.Vec3((slopeLen + 0.4) * 0.5, 0.08, width * 0.5));
    const body = new CANNON.Body({ mass: 0, material: this.physMats.floor });
    body.addShape(shape);
    body.position.set((bottomX + topX) * 0.5, (bottomY + topY) * 0.5 - 0.08, cz);
    const q = new CANNON.Quaternion();
    q.setFromAxisAngle(new CANNON.Vec3(0, 0, 1), angle);
    body.quaternion.copy(q);
    this.world.addBody(body);
  }

  buildCargoLift() {
    const lf = WAREHOUSE.lift;
    const w = lf.maxX - lf.minX;
    const d = lf.maxZ - lf.minZ;
    const cx = (lf.minX + lf.maxX) * 0.5;
    const cz = (lf.minZ + lf.maxZ) * 0.5;

    const corners = [
      [lf.minX, lf.minZ],
      [lf.maxX, lf.minZ],
      [lf.minX, lf.maxZ],
      [lf.maxX, lf.maxZ],
    ];
    for (const [x, z] of corners) {
      const col = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, ROOF_Y, 0.18),
        this.sharedMats.orange
      );
      col.position.set(x, ROOF_Y * 0.5, z);
      this.scene.add(col);
    }

    const liftSign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.45, 0.86),
      new THREE.MeshBasicMaterial({
        map: createSignTexture("ГРУЗОВОЙ ЛИФТ", "ДЛЯ ТЕЛЕЖЕК • 01 / 02 / 03", "#1a1423", "#ffffff", "#f05a1a"),
      })
    );
    liftSign.position.set(cx, 3.02, lf.maxZ + 0.18);
    this.scene.add(liftSign);

    const liftSignBack = liftSign.clone();
    liftSignBack.position.set(cx, 3.02, lf.minZ - 0.18);
    liftSignBack.rotation.y = Math.PI;
    this.scene.add(liftSignBack);

    this.liftGroup = new THREE.Group();
    this.liftGroup.position.set(cx, 0, cz);

    const plat = new THREE.Mesh(
      new THREE.BoxGeometry(w - 0.12, 0.24, d - 0.12),
      new THREE.MeshStandardMaterial({ color: 0x3b4046, metalness: 0.6, roughness: 0.45 })
    );
    // Keep the steel deck just above the ground-floor grating at rest.
    plat.position.y = -0.109;
    this.liftGroup.add(plat);

    const edgeMat = new THREE.MeshStandardMaterial({ map: createHazardTexture(5), roughness: 0.6 });
    const edgeF = new THREE.Mesh(new THREE.BoxGeometry(w - 0.12, 0.04, 0.18), edgeMat);
    edgeF.position.set(0, 0.02, d * 0.5 - 0.14);
    this.liftGroup.add(edgeF);
    const edgeB = edgeF.clone();
    edgeB.position.z = -d * 0.5 + 0.14;
    this.liftGroup.add(edgeB);

    const liftPosts = [];
    for (const sx of [-w * 0.5 + 0.12, w * 0.5 - 0.12]) {
      for (const sz of [-1.6, 0, 1.6]) liftPosts.push([sx, 0.53, sz, 0.07, 1.06, 0.07]);
      const r1 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, d - 0.2), this.sharedMats.orange);
      r1.position.set(sx, 1.05, 0);
      this.liftGroup.add(r1);
      const r2 = r1.clone();
      r2.position.y = 0.55;
      this.liftGroup.add(r2);
    }

    addBoxes(this.liftGroup, this.sharedMats.orange, liftPosts);
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.85, 0.42),
      this.sharedMats.steelDark
    );
    panel.position.set(w * 0.5 - 0.2, 1.25, 0.6);
    this.liftGroup.add(panel);

    for (let f = 1; f <= 3; f++) {
      const btn = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.16, 0.22),
        new THREE.MeshBasicMaterial({
          map: createSignTexture(`0${f}`, "", "#221133", "#ffffff", "#cb11ab"),
        })
      );
      btn.position.set(w * 0.5 - 0.29, 0.98 + f * 0.2, 0.6);
      btn.userData = { isLiftButton: true, targetFloor: f };
      this.liftGroup.add(btn);
      this.liftButtons.push(btn);
    }

    this.liftLight = new THREE.PointLight(0xffbb55, 8, 8);
    this.liftLight.position.set(0, 2.5, 0);
    this.liftGroup.add(this.liftLight);
    this.scene.add(this.liftGroup);

    // Thick rock-solid kinematic lift platform collider (0.56 m thick downward so NOTHING tunnels through!)
    const shape = new CANNON.Box(new CANNON.Vec3((w - 0.08) * 0.5, 0.28, (d - 0.08) * 0.5));
    this.liftBody = new CANNON.Body({ mass: 0, type: CANNON.Body.KINEMATIC, material: this.physMats.floor });
    this.liftBody.addShape(shape);
    this.liftBody.position.set(cx, -0.28, cz);
    this.world.addBody(this.liftBody);

    for (const f of FLOORS) {
      const fy = floorToY(f);
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.55, 0.12),
        this.sharedMats.steelDark
      );
      box.position.set(lf.maxX + 0.3, fy + 1.25, f === 1 ? lf.maxZ + 0.08 : lf.minZ - 0.08);
      this.scene.add(box);

      const btn = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.26, 0.06),
        new THREE.MeshBasicMaterial({
          map: createSignTexture(`0${f}`, "ВЫЗОВ", "#1e1b24", "#fff", "#22c55e"),
        })
      );
      btn.position.set(
        box.position.x,
        box.position.y + 0.04,
        f === 1 ? box.position.z + 0.08 : box.position.z - 0.08
      );
      if (f !== 1) btn.rotation.y = Math.PI;
      btn.userData = { isLiftButton: true, targetFloor: f };
      this.scene.add(btn);
      this.liftButtons.push(btn);
    }

    this.liftY = 0;
  }

  setLiftY(y, velY = 0) {
    this.liftY = y;
    this.liftGroup.position.y = y;
    this.liftBody.position.y = y - 0.28;
    this.liftBody.velocity.set(0, velY, 0);
  }

  updateRackVisibility(camera) {
    // The bounding spheres of full-width rack batches reach behind the
    // player. Test the tight box once before visiting the individual batches.
    if (this.rackBounds.containsPoint(camera.position)) {
      this.racks.visible = true;
      return;
    }
    camera.updateWorldMatrix(true, false);
    this.viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.viewProjection);
    this.racks.visible = this.frustum.intersectsBox(this.rackBounds);
  }

  buildShelvingAndCrates() {
    const crateMidGeo = new THREE.BoxGeometry(0.62, 0.36, 0.68);
    const crateKgtGeo = new THREE.BoxGeometry(0.68, 0.50, 0.72);
    const cardboardBigGeo = new THREE.BoxGeometry(0.58, 0.42, 0.62);
    // Sample the top of the atlas on vertical faces and its lower half on
    // horizontal faces. Pull-out crates retain their own hollow geometry.
    for (const geo of [crateMidGeo, crateKgtGeo, cardboardBigGeo]) {
      const { uv, normal } = geo.attributes;
      for (let i = 0; i < uv.count; i++) {
        const row = normal.getY(i) === 0 ? 0.5 : 0;
        uv.setY(i, row + 0.005 + uv.getY(i) * 0.49);
      }
    }

    const uprights = [];
    const feet = [];
    const headers = [];
    const ledges = [];
    const boards = [];
    // Track visual instances with cellCode keys so we can cleanly hide them when spawning a hollow pull-out crate!
    const crateRecords = {
      dark: [],
      green: [],
      blue: [],
      kgtBlue: [],
      kgtDark: [],
      box: [],
    };

    const backWallGeo = new THREE.BoxGeometry(0.05, WAREHOUSE.rackHeight, WAREHOUSE.bayLength * WAREHOUSE.baysPerSide);
    const backWallMat = new THREE.MeshStandardMaterial({
      map: createRackBackTexture(WAREHOUSE.baysPerSide), roughness: 0.76, metalness: 0.18,
    });
    const backs = new THREE.InstancedMesh(backWallGeo, backWallMat, FLOORS.length * BLOCK_ROWS.length * 2);
    this.racks.add(backs);
    let backIndex = 0;

    let rng = 1337;
    const rand = () => {
      rng = (rng * 16807) % 2147483647;
      return (rng - 1) / 2147483646;
    };

    const dummy = new THREE.Object3D();
    const qrGeo = new THREE.PlaneGeometry(0.46, 0.21);
    const sectionPlaqueGeo = new THREE.PlaneGeometry(0.75, 0.28);

    // Draw identical plaques together. Keep each scan target as a separate
    // raycast mesh so that the scanner keeps its exact address and hit area.
    const sectionsPerRow = 2 * WAREHOUSE.baysPerSide;
    const qrBatches = new Map();
    for (let shelf = 1; shelf <= 4; shelf++) {
      for (const blk of [1, 2]) {
        const key = `PZ${blk}-P0${shelf}`;
        const label = `ПЗ${blk} / 0${shelf}`;
        const count = BLOCK_ROWS.filter((row) => row.blockNum === blk).length * FLOORS.length * sectionsPerRow;
        const material = new THREE.MeshBasicMaterial({ map: createCellQRTexture(label, key + "MX") });
        const batch = new THREE.InstancedMesh(qrGeo, material, count);
        batch.count = 0;
        qrBatches.set(key, batch);
        this.racks.add(batch);
      }
    }

    const sections = [];
    for (let s = 1; s <= sectionsPerRow; s++) {
      const material = new THREE.MeshBasicMaterial({
        map: createSignTexture(`С${String(s).padStart(2, "0")}`, "", "#141d29", "#f8fafc", "#ffae3c"),
      });
      const batch = new THREE.InstancedMesh(sectionPlaqueGeo, material, BLOCK_ROWS.length * FLOORS.length);
      batch.count = 0;
      sections[s] = batch;
      this.racks.add(batch);
    }

    for (const f of FLOORS) {
      const fy = floorToY(f);

      for (const rowDef of BLOCK_ROWS) {
        // Overhead aisle sign in Penza format: ПЗ1 • 03 / ЭТАЖ 01
        const aisleSign = new THREE.Mesh(
          new THREE.PlaneGeometry(2.25, 0.72),
          new THREE.MeshBasicMaterial({
            map: createSignTexture(`${rowDef.block} • Р${rowDef.row}`, `ЭТАЖ 0${f}`, "#151c30", "#ffffff", rowDef.blockNum === 1 ? "#fa3196" : "#38ceff"),
          })
        );
        aisleSign.position.set(rowDef.centerX, fy + 2.94, WAREHOUSE.rackFrontZ + 0.25);
        this.racks.add(aisleSign);
        for (const offset of [-0.87, 0.87]) {
          headers.push([rowDef.centerX + offset, fy + 3.32, WAREHOUSE.rackFrontZ + 0.2, 0.032, 0.56, 0.04]);
        }

        for (const side of [0, 1]) {
          const dir = side === 0 ? 1 : -1;
          const frontX = side === 0 ? rowDef.leftFrontX : rowDef.rightFrontX;
          const rackCenterX = frontX - dir * (WAREHOUSE.rackDepth * 0.5);
          const rackSpanZ = WAREHOUSE.bayLength * WAREHOUSE.baysPerSide;
          const rackCenterZ = WAREHOUSE.rackFrontZ - rackSpanZ * 0.5;

          backs.setMatrixAt(backIndex++, new THREE.Matrix4().makeTranslation(
            frontX - dir * WAREHOUSE.rackDepth, fy + WAREHOUSE.rackHeight * 0.5, rackCenterZ
          ));

          // Single solid collider for the rack interior backing (stops player walking through rack)
          addStaticBox(
            this.world,
            rackCenterX,
            fy + WAREHOUSE.rackHeight * 0.5,
            rackCenterZ,
            WAREHOUSE.rackDepth,
            WAREHOUSE.rackHeight,
            rackSpanZ,
            this.physMats.metal
          );

          // Adjacent bays share an upright.
          for (let edge = 0; edge <= WAREHOUSE.baysPerSide; edge++) {
            const z = WAREHOUSE.rackFrontZ - edge * WAREHOUSE.bayLength;
            for (const dx of [-WAREHOUSE.rackDepth * 0.45, WAREHOUSE.rackDepth * 0.45]) {
              uprights.push([rackCenterX + dx, fy + WAREHOUSE.rackHeight / 2, z, 0.06, WAREHOUSE.rackHeight, 0.06]);
              feet.push([rackCenterX + dx, fy + 0.14, z, 0.1, 0.28, 0.1]);
            }
          }
          for (let b = 0; b < WAREHOUSE.baysPerSide; b++) {
            const section = side === 0 ? b + 1 : b + 1 + WAREHOUSE.baysPerSide;
            const bayCenterZ = WAREHOUSE.rackFrontZ - (b + 0.5) * WAREHOUSE.bayLength;

            const secSign = sections[section];
            dummy.position.set(frontX + dir * 0.045, fy + WAREHOUSE.rackHeight - 0.12, bayCenterZ);
            dummy.rotation.y = dir * Math.PI * 0.5;
            dummy.updateMatrix();
            secSign.setMatrixAt(secSign.count++, dummy.matrix);
            headers.push([frontX, fy + WAREHOUSE.rackHeight - 0.12, bayCenterZ, 0.06, 0.115, WAREHOUSE.bayLength]);

            // Shelves 01..04 (P1=KGT crates, P2-P3=medium crates, P4=big boxes WITHOUT crates!)
            for (let sIdx = 0; sIdx < WAREHOUSE.shelfLevels.length; sIdx++) {
              const shelfNum = sIdx + 1;
              const sy = fy + WAREHOUSE.shelfLevels[sIdx];
              boards.push([rackCenterX, sy - 0.025, bayCenterZ, WAREHOUSE.rackDepth, 0.045, WAREHOUSE.bayLength - 0.04]);
              ledges.push([frontX, sy - 0.049, bayCenterZ, 0.044, 0.09, WAREHOUSE.bayLength - 0.06]);

              const addr = {
                blockNum: rowDef.blockNum,
                block: rowDef.block,
                floor: f,
                rowNum: rowDef.rowNum,
                row: rowDef.row,
                section,
                shelf: shelfNum,
              };
              const code = addressCode(addr);
              const cp = computeCellWorldPos(rowDef.blockNum, f, rowDef.rowNum, section, shelfNum, 2);
              const key = `PZ${rowDef.blockNum}-P0${shelfNum}`;

              // Scannable QR plaque on shelf front lip (shows numeric Penza format on active cell!)
              const batch = qrBatches.get(key);
              const qr = new THREE.Mesh(qrGeo, this.hlMat);
              qr.position.set(frontX + dir * 0.036, sy - 0.03, bayCenterZ);
              qr.rotation.y = dir === 1 ? Math.PI * 0.5 : -Math.PI * 0.5;
              qr.userData = { isCellQR: true, cellCode: code, addr };
              qr.visible = false;
              // Raycaster reads matrixWorld even when a mesh is detached.
              // Both warehouse roots are identity transforms. Only mount the
              // active label, so 720 fixed targets need no per-frame traversal.
              qr.updateMatrixWorld(true);
              const index = batch.count++;
              batch.setMatrixAt(index, qr.matrix);

              this.scannableCells.set(code, {
                code,
                addr,
                mesh: qr,
                worldPos: cp,
                batch, index,
              });
              this.cellMeshes.push(qr);
              this.cellMeshesByFloor[f].push(qr);

              // Background decorative visuals following exact WB tier rules:
              if (shelfNum === 4) {
                // Shelf 04 (TOP): NO plastic crates — ONLY large cardboard boxes!
                for (let c = 1; c <= 3; c++) {
                  const slot = computeCellWorldPos(rowDef.blockNum, f, rowDef.rowNum, section, shelfNum, c);
                  if (rand() < 0.85) {
                    crateRecords.box.push({
                      code,
                      x: slot.x,
                      y: sy + 0.21,
                      z: slot.z,
                      ry: (rand() - 0.5) * 0.14,
                    });
                  }
                }
              } else if (shelfNum === 1) {
                // Shelf 01 (BOTTOM): КГТ — larger pull-out plastic crates!
                for (let c = 1; c <= 3; c++) {
                  const slot = computeCellWorldPos(rowDef.blockNum, f, rowDef.rowNum, section, shelfNum, c);
                  const bucket = rand() < 0.55 ? "kgtBlue" : "kgtDark";
                  crateRecords[bucket].push({
                    code,
                    x: slot.x - dir * 0.03,
                    y: sy + 0.25,
                    z: slot.z,
                    ry: (rand() - 0.5) * 0.04,
                  });
                }
              } else {
                // Shelves 02 & 03: standard medium pull-out plastic crates
                for (let c = 1; c <= 3; c++) {
                  const slot = computeCellWorldPos(rowDef.blockNum, f, rowDef.rowNum, section, shelfNum, c);
                  const bucket = rand() < 0.5 ? "dark" : rand() < 0.82 ? "green" : "blue";
                  crateRecords[bucket].push({
                    code,
                    x: slot.x - dir * 0.04,
                    y: sy + 0.18,
                    z: slot.z,
                    ry: (rand() - 0.5) * 0.05,
                  });
                }
              }
            }
          }
        }
      }
    }

    addBoxes(this.racks, this.sharedMats.orange, ledges);
    addBoxes(this.racks, this.sharedMats.steelDark, headers);
    addBoxes(this.racks, this.sharedMats.yellow, feet);
    addBoxes(this.racks, this.sharedMats.steel, uprights);
    addBoxes(this.racks, this.sharedMats.steelDark, boards);

    const crateDefs = [
      ["dark", "#465564", crateMidGeo, 1],
      ["green", "#277865", crateMidGeo, 2],
      ["blue", "#28599d", crateMidGeo, 4],
      ["kgtBlue", "#294f9e", crateKgtGeo, 6],
      ["kgtDark", "#41485a", crateKgtGeo, 7],
      ["box", null, cardboardBigGeo, 3],
    ];
    for (const [key, color, geo, seed] of crateDefs) {
      const list = crateRecords[key];
      if (!list.length) continue;
      const mat = key === "box"
        ? new THREE.MeshStandardMaterial({ map: createParcelTexture(), roughness: 0.92 })
        : new THREE.MeshStandardMaterial({ map: createCrateTexture(color, seed, true), roughness: 0.48, metalness: 0.04 });
      const inst = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((rec, i) => {
        dummy.position.set(rec.x, rec.y, rec.z);
        dummy.rotation.set(0, rec.ry, 0);
        const variation = 0.86 + rand() * 0.26;
        inst.setColorAt(i, new THREE.Color(variation, variation, variation));
        if (key === "box") {
          const height = 0.82 + rand() * 0.35;
          dummy.scale.set(1, height, 0.83 + rand() * 0.28);
          dummy.position.y += (height - 1) * 0.21;
        }
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
        const origMatrix = dummy.matrix.clone();
        if (!this.cellInstRefs.has(rec.code)) this.cellInstRefs.set(rec.code, []);
        this.cellInstRefs.get(rec.code).push({ inst, idx: i, origMatrix });
      });
      this.racks.add(inst);
    }
  }

  // Hide decorative instanced crates in a cell so a REAL hollow pull-out crate or open shelf items never clip!
  hideDecorativeCell(code) {
    const refs = this.cellInstRefs.get(code);
    if (!refs) return;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const r of refs) {
      r.inst.setMatrixAt(r.idx, zero);
      r.inst.instanceMatrix.needsUpdate = true;
    }
  }

  restoreDecorativeCell(code) {
    const refs = this.cellInstRefs.get(code);
    if (!refs) return;
    for (const r of refs) {
      r.inst.setMatrixAt(r.idx, r.origMatrix);
      r.inst.instanceMatrix.needsUpdate = true;
    }
  }

  // Spawn a REAL HOLLOW 5-wall open-top pull-out plastic crate at the target cell slot (no clipping!)
  // Returns crate controller object whose interior holds physical items!
  createPullOutCrate(addr, slotNum = 2) {
    const code = addressCode(addr);
    this.removePullOutCrate(code);
    this.hideDecorativeCell(code);

    const isKgt = addr.shelf === 1;
    const cp = computeCellWorldPos(addr.blockNum, addr.floor, addr.rowNum, addr.section, addr.shelf, slotNum);

    // Crate dimensions sized strictly to hold items cleanly INSIDE with zero clipping!
    const w = isKgt ? 0.68 : 0.64; // along Z (across bay width)
    const d = isKgt ? 0.72 : 0.68; // along X (shelf depth)
    const h = isKgt ? 0.44 : 0.34;
    const wt = 0.032;
    const mat = isKgt ? this.pullCrateMatKgt : this.pullCrateMatMid;

    const grp = new THREE.Group();
    grp.position.set(cp.x - cp.dir * 0.02, cp.y, cp.z);

    // Align local +Z face pointing out into the aisle along cp.dir
    grp.rotation.y = cp.dir === 1 ? Math.PI * 0.5 : -Math.PI * 0.5;

    // 5 hollow walls (bottom + 4 sides, open top so you can clearly look inside!)
    const bottom = new THREE.Mesh(new THREE.BoxGeometry(w, wt, d), mat);
    bottom.position.set(0, wt * 0.5, 0);
    grp.add(bottom);

    const wallFront = new THREE.Mesh(new THREE.BoxGeometry(w, h, wt), mat);
    wallFront.position.set(0, h * 0.5, d * 0.5 - wt * 0.5);
    grp.add(wallFront);

    const wallBack = new THREE.Mesh(new THREE.BoxGeometry(w, h, wt), mat);
    wallBack.position.set(0, h * 0.5, -d * 0.5 + wt * 0.5);
    grp.add(wallBack);

    const wallL = new THREE.Mesh(new THREE.BoxGeometry(wt, h, d - wt * 2), mat);
    wallL.position.set(-w * 0.5 + wt * 0.5, h * 0.5, 0);
    grp.add(wallL);

    const wallR = wallL.clone();
    wallR.position.x = w * 0.5 - wt * 0.5;
    grp.add(wallR);

    // Subtle bright orange pull handle strip on front rim so player immediately recognizes pullable crate!
    const handle = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.045, 0.024),
      this.sharedMats.orange
    );
    handle.position.set(0, h - 0.06, d * 0.5 + 0.012);
    grp.add(handle);

    const corners = addCorners(grp, w, h, d, { length: 0.085, thickness: 0.016, margin: 0.016 });
    corners.position.y = h * 0.5;

    // Crisp Penza address sticker reusing pre-allocated texture/material (ZERO hitch on scan!)
    this.repaintPullCrateLabel(formatAddress(addr), isKgt ? "КГТ ЯЩИК" : "ЯЧЕЙКА");
    const labelMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.14), this.pcLabelMat);
    labelMesh.position.set(0, h * 0.5, d * 0.5 + 0.008);
    labelMesh.userData = { isCellQR: true, cellCode: code, addr };
    grp.add(labelMesh);
    this.cellMeshes.push(labelMesh);
    this.cellMeshesByFloor[addr.floor].push(labelMesh);

    const hitMeshes = [bottom, wallFront, wallBack, wallL, wallR, handle];
    hitMeshes.forEach((m) => {
      m.userData = { isPullCrate: true, cellCode: code };
      this.pullCrateMeshes.push(m);
    });

    this.scene.add(grp);

    const crateObj = {
      code,
      addr,
      group: grp,
      baseX: cp.x - cp.dir * 0.02,
      baseY: cp.y,
      baseZ: cp.z,
      dir: cp.dir,
      isOpen: false,
      slideT: 0, // 0 = seated in rack, 1 = pulled out into aisle
      maxSlide: 0.58,
      innerW: w - wt * 2,
      innerD: d - wt * 2,
      innerFloorY: cp.y + wt,
      wallH: h,
      hitMeshes,
      labelMesh,
      attachedItems: [], // { item, localOffset: Vector3 }
    };
    this.activePullCrates.set(code, crateObj);
    return crateObj;
  }

  repaintPullCrateLabel(title, subtitle) {
    const g = this.pcLabelCanvas.getContext("2d");
    g.fillStyle = "#f8fafc";
    g.fillRect(0, 0, 512, 192);
    g.strokeStyle = "#cb11ab";
    g.lineWidth = 14;
    g.strokeRect(7, 7, 498, 178);
    g.fillStyle = "#111827";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = "bold 56px monospace";
    g.fillText(title, 256, 76, 459);
    g.fillStyle = "#cb11ab";
    g.font = "bold 36px 'Segoe UI', Arial, sans-serif";
    g.fillText(subtitle, 256, 138);
    this.pcLabelTex.needsUpdate = true;
  }

  removePullOutCrate(code) {
    const c = this.activePullCrates.get(code);
    if (!c) return;
    this.scene.remove(c.group);
    this.pullCrateMeshes = this.pullCrateMeshes.filter((m) => !c.hitMeshes.includes(m));
    this.cellMeshes = this.cellMeshes.filter((m) => m !== c.labelMesh);
    if (c.addr && this.cellMeshesByFloor[c.addr.floor]) {
      this.cellMeshesByFloor[c.addr.floor] = this.cellMeshesByFloor[c.addr.floor].filter((m) => m !== c.labelMesh);
    }
    this.activePullCrates.delete(code);
    this.restoreDecorativeCell(code);
  }

  clearAllPullOutCrates() {
    for (const code of Array.from(this.activePullCrates.keys())) {
      this.removePullOutCrate(code);
    }
  }

  setTargetCellHighlight(code, addr = null) {
    if (this.activeTargetCellCode && this.scannableCells.has(this.activeTargetCellCode)) {
      const prev = this.scannableCells.get(this.activeTargetCellCode);
      prev.mesh.removeFromParent();
      prev.mesh.visible = false;
      prev.batch.setMatrixAt(prev.index, prev.mesh.matrix);
      prev.batch.instanceMatrix.needsUpdate = true;
    }
    this.activeTargetCellCode = code;
    if (code && this.scannableCells.has(code)) {
      const cur = this.scannableCells.get(code);
      // Repaint pre-allocated canvas texture in-place (ZERO texture/shader compilation spike!)
      const g = this.hlCanvas.getContext("2d");
      g.fillStyle = "#dcfce7";
      g.fillRect(0, 0, 256, 128);
      g.strokeStyle = "#16a34a";
      g.lineWidth = 8;
      g.strokeRect(4, 4, 248, 120);
      g.fillStyle = "#0f172a";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.font = "bold 28px monospace";
      g.fillText(formatAddress(addr || cur.addr), 128, 48, 233);
      g.fillStyle = "#15803d";
      g.font = "bold 19px sans-serif";
      g.fillText("ПИКНИ QR ЗДЕСЬ", 128, 92);
      this.hlTex.needsUpdate = true;
      cur.batch.setMatrixAt(cur.index, new THREE.Matrix4().makeScale(0, 0, 0));
      cur.batch.instanceMatrix.needsUpdate = true;
      cur.mesh.visible = true;
      this.scene.add(cur.mesh);
      this.cellBeacon.visible = true;
      this.cellBeacon.position.set(
        cur.worldPos.frontX + cur.worldPos.dir * 0.24,
        cur.worldPos.y + 0.38,
        cur.worldPos.bayCenterZ
      );
    } else {
      this.cellBeacon.visible = false;
    }
  }

  buildTargetBeacon() {
    const geo = new THREE.OctahedronGeometry(0.11, 0);
    const mat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
    this.cellBeacon = new THREE.Mesh(geo, mat);
    this.cellBeacon.visible = false;
    this.scene.add(this.cellBeacon);
  }

  // Prominent Special Assignment QR Stand on Floor 1 (players scan this to get each new task wave!)
  buildStartQRStand() {
    const { x, z } = WAREHOUSE.startQR;
    const grp = new THREE.Group();
    grp.position.set(x, 0, z);
    addContactShadow(grp, 1.56, 1.1, true);

    // Base plate & vertical stand
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 0.55), this.sharedMats.steelDark);
    base.position.y = 0.04;
    grp.add(base);

    const poleL = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.85, 10), this.sharedMats.steel);
    poleL.position.set(-0.36, 0.925, 0);
    grp.add(poleL);
    const poleR = poleL.clone();
    poleR.position.x = 0.36;
    grp.add(poleR);

    // Big QR board frame
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.98, 0.07), this.sharedMats.wbPurple);
    board.position.set(0, 1.56, 0);
    grp.add(board);

    const qrTex = createStartQRTexture();
    const qrMat = new THREE.MeshBasicMaterial({ map: qrTex });
    const faceF = new THREE.Mesh(new THREE.PlaneGeometry(0.90, 0.90), qrMat);
    faceF.position.set(0, 0, 0.042);
    faceF.userData = { isStartTaskQR: true };
    board.add(faceF);
    const faceB = faceF.clone();
    faceB.position.z = -0.042;
    faceB.rotation.y = Math.PI;
    board.add(faceB);
    this.startQRMeshes.push(faceF, faceB);

    // Glowing overhead header banner
    const hdr = new THREE.Mesh(
      new THREE.PlaneGeometry(1.45, 0.42),
      new THREE.MeshBasicMaterial({
        map: createSignTexture("СТАРТ СБОРКИ", "СКАНИРУЙ QR ЗДЕСЬ", "#4c0a6e", "#ffffff", "#22c55e"),
      })
    );
    hdr.position.set(0, 2.34, 0.04);
    grp.add(hdr);

    // Pulsing indicator diamond above stand
    this.startQRBeacon = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.16, 0),
      new THREE.MeshBasicMaterial({ color: 0x22c55e })
    );
    this.startQRBeacon.position.set(0, 2.78, 0);
    this.startQRBeacon.visible = false;
    grp.add(this.startQRBeacon);

    this.scene.add(grp);
    addStaticBox(this.world, x, 1.0, z, 0.95, 2.0, 0.45, this.physMats.metal);
  }

  // Blue normal gofras (#1-#4) + 2 separate red hazard defect gofras (#5-#6)
  buildGofras() {
    const blueTex = createGofraTexture();
    const blueMat = new THREE.MeshStandardMaterial({
      map: blueTex,
      roughness: 0.42,
      metalness: 0.08,
      side: THREE.DoubleSide,
    });
    const redTex = createDefectGofraTexture();
    const redMat = new THREE.MeshStandardMaterial({
      map: redTex,
      roughness: 0.45,
      metalness: 0.08,
      side: THREE.DoubleSide,
    });

    // Overhead zone sign shifted cleanly clear of the gray atrium column!
    const zoneSign = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 1.0),
      new THREE.MeshBasicMaterial({
        map: createSignTexture("ЗОНА ГОФРЫ", "СБРОС №1-4 • БРАК №5-6", "#0b2e91", "#ffffff", "#38bdf8"),
      })
    );
    zoneSign.position.set(8.3, 3.2, 13.0);
    this.scene.add(zoneSign);

    const wheelMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4, metalness: 0.3 });
    const wheelGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.06, 14);
    wheelGeo.rotateZ(Math.PI * 0.5);
    const parcelGeometry = new THREE.BoxGeometry();
    const parcelMaterial = new THREE.MeshStandardMaterial({ roughness: 0.7 });
    const total = WAREHOUSE.gofras.length + WAREHOUSE.defectGofras.length;
    const wheels = new THREE.InstancedMesh(wheelGeo, wheelMat, 4 * total);
    const wheel = new THREE.Matrix4();
    let wheelIndex = 0;
    this.scene.add(wheels);

    const buildOneGofra = (def, idx, isDefect) => {
      const grp = new THREE.Group();
      grp.position.set(def.x, 0, def.z);
      grp.rotation.y = def.rotY;
      addContactShadow(grp, 2.25, 2.25, true);

      const size = 1.24;
      const wallH = 1.26;
      const baseH = 0.20;
      const wallT = 0.055;
      const mat = isDefect ? redMat : blueMat;
      const innerMat = new THREE.MeshStandardMaterial({
        color: isDefect ? 0x4c0d0d : 0x0b2a82,
        roughness: 0.7,
      });

      const dolly = new THREE.Mesh(new THREE.BoxGeometry(size + 0.06, 0.07, size + 0.06), this.sharedMats.wood);
      dolly.position.y = baseH - 0.035;
      grp.add(dolly);

      grp.updateMatrix();
      for (const wx of [-0.46, 0.46]) {
        for (const wz of [-0.46, 0.46]) {
          wheel.makeTranslation(wx, 0.08, wz).premultiply(grp.matrix);
          wheels.setMatrixAt(wheelIndex++, wheel);
        }
      }

      const edge = (size - wallT) * 0.5;
      const centerY = baseH + wallH * 0.5;
      const wingW = size * 0.28;
      const wingH = wallH * 0.34;
      const panels = [
        [0, centerY, -edge, size, wallH, wallT],
        [-edge, centerY, 0, wallT, wallH, size],
        [edge, centerY, 0, wallT, wallH, size],
        [0, baseH + wallH * 0.34, edge, size, wallH * 0.68, wallT],
      ];
      for (const sx of [-1, 1]) {
        panels.push([sx * (size - wingW) / 2, baseH + wallH * 0.68 + wingH / 2, edge, wingW, wingH, wallT]);
      }
      addBoxes(grp, mat, panels);

      const floorIn = new THREE.Mesh(new THREE.PlaneGeometry(size - 0.1, size - 0.1), innerMat);
      floorIn.rotation.x = -Math.PI * 0.5;
      floorIn.position.y = baseH + 0.01;
      grp.add(floorIn);

      const tag = new THREE.Mesh(
        new THREE.PlaneGeometry(0.84, 0.28),
        new THREE.MeshBasicMaterial({
          map: createSignTexture(
            def.label,
            isDefect ? "ТОЛЬКО БРАК" : "",
            isDefect ? "#7f1d1d" : "#092f96",
            "#ffffff",
            isDefect ? "#facc15" : "#93c5fd"
          ),
        })
      );
      tag.position.set(0, baseH + 0.48, size * 0.5 + 0.016);
      grp.add(tag);

      const glowRing = new THREE.Mesh(
        new THREE.RingGeometry(0.95, 1.15, 32),
        new THREE.MeshBasicMaterial({
          color: isDefect ? 0xef4444 : 0x38bdf8,
          transparent: true,
          opacity: 0.2,
          side: THREE.DoubleSide,
          forceSinglePass: true,
        })
      );
      glowRing.rotation.x = -Math.PI * 0.5;
      glowRing.position.y = 0.018;
      grp.add(glowRing);

      // Up to 28 visible parcels in a container, including multiplayer sync.
      const fill = new THREE.InstancedMesh(parcelGeometry, parcelMaterial, 28);
      // Prepare the coloured instance shader even when all bins start empty.
      fill.setColorAt(0, parcelMaterial.color);
      fill.count = 0;
      fill.visible = false;
      grp.add(fill);

      this.scene.add(grp);

      addStaticBox(this.world, def.x, baseH * 0.5, def.z, size, baseH, size, this.physMats.cardboard);
      const t = 0.09;
      addStaticBox(this.world, def.x, baseH + wallH * 0.5, def.z - size * 0.5, size, wallH, t, this.physMats.cardboard);
      addStaticBox(this.world, def.x, baseH + wallH * 0.5, def.z + size * 0.5, size, wallH, t, this.physMats.cardboard);
      addStaticBox(this.world, def.x - size * 0.5, baseH + wallH * 0.42, def.z, t, wallH * 0.84, size, this.physMats.cardboard);
      addStaticBox(this.world, def.x + size * 0.5, baseH + wallH * 0.5, def.z, t, wallH, size, this.physMats.cardboard);

      return {
        index: idx,
        number: def.number,
        isDefect,
        x: def.x,
        z: def.z,
        label: def.label,
        group: grp,
        glowRing,
        fill,
        count: 0,
      };
    };

    WAREHOUSE.gofras.forEach((def, idx) => this.gofras.push(buildOneGofra(def, idx, false)));
    WAREHOUSE.defectGofras.forEach((def, idx) => this.defectGofras.push(buildOneGofra(def, idx, true)));
  }

  addGofraVisualItem(gofraIdx, colorHex = "#cb11ab", countOverride = null, isDefect = false) {
    const g = isDefect ? this.defectGofras[gofraIdx] : this.gofras[gofraIdx];
    if (!g) return;
    const nextCount = countOverride !== null ? countOverride : g.count + 1;
    g.count = nextCount;
    const { fill } = g;
    const count = THREE.MathUtils.clamp(Math.floor(nextCount), 0, fill.instanceMatrix.count);
    if (fill.count === count) return;
    const box = new THREE.Object3D();
    const color = new THREE.Color();
    for (let i = fill.count; i < count; i++) {
      box.scale.set(0.24 + Math.random() * 0.14, 0.14 + Math.random() * 0.12, 0.22 + Math.random() * 0.12);
      box.position.set(
        (Math.random() - 0.5) * 0.75,
        0.3 + Math.floor(i / 6) * 0.16,
        (Math.random() - 0.5) * 0.75
      );
      box.rotation.set(Math.random() * 0.5, Math.random() * 3.14, Math.random() * 0.5);
      box.updateMatrix();
      fill.setMatrixAt(i, box.matrix);
      fill.setColorAt(i, color.set(isDefect ? "#dc2626" : (i % 3 === 0 ? colorHex : "#c89660")));
    }
    fill.count = count;
    fill.visible = count > 0;
    fill.boundingSphere = null;
    fill.instanceMatrix.needsUpdate = true;
    if (fill.instanceColor) fill.instanceColor.needsUpdate = true;
  }

  buildSupervisorDesk() {
    const { x, z } = WAREHOUSE.supervisorDesk;
    const grp = new THREE.Group();
    grp.position.set(x, 0, z);

    const deskW = 3.2;
    const deskD = 1.1;
    const deskH = 0.78;

    const top = new THREE.Mesh(new THREE.BoxGeometry(deskW, 0.06, deskD), this.sharedMats.wood);
    top.position.y = deskH;
    grp.add(top);

    const frontPanel = new THREE.Mesh(new THREE.BoxGeometry(deskW - 0.1, deskH - 0.06, 0.06), this.sharedMats.wbPurple);
    frontPanel.position.set(0, (deskH - 0.06) * 0.5, -deskD * 0.5 + 0.08);
    grp.add(frontPanel);

    const fittings = [-1, 1].map(side =>
      [side * (deskW / 2 - 0.1), deskH / 2, 0, 0.08, deskH, deskD - 0.08]);

    const mat = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.01, 0.55), this.sharedMats.wbMagenta);
    mat.position.set(0, deskH + 0.035, 0.15);
    grp.add(mat);

    const monTex = createMonitorTexture();
    const monScreenMat = new THREE.MeshBasicMaterial({ map: monTex });
    for (const mx of [-0.52, 0.36]) {
      fittings.push([mx, deskH + 0.14, -0.22, 0.14, 0.24, 0.14]);

      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.42, 0.04), this.sharedMats.steelDark);
      frame.position.set(mx, deskH + 0.38, -0.22);
      frame.rotation.y = mx < 0 ? 0.16 : -0.16;
      grp.add(frame);

      const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.63, 0.37), monScreenMat);
      screen.position.set(0, 0, 0.024);
      frame.add(screen);
    }

    fittings.push([-0.08, deskH + 0.045, 0.14, 0.46, 0.025, 0.16]);
    addBoxes(grp, this.sharedMats.steelDark, fittings);

    const papers = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.10, 0.34),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.9 })
    );
    papers.position.set(1.15, deskH + 0.08, 0.1);
    papers.rotation.y = 0.22;
    grp.add(papers);

    const radio = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.19, 0.05), this.sharedMats.orange);
    radio.position.set(-1.12, deskH + 0.12, 0.12);
    grp.add(radio);
    const mug = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.05, 0.11, 12),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 })
    );
    mug.position.set(-1.32, deskH + 0.085, 0.22);
    grp.add(mug);

    addContactShadow(grp, 4.5, 2, true);

    // Big pink-and-black "RWB PENZA" backlit sign mounted BEHIND the supervisor desk!
    const rwbMat = new THREE.MeshBasicMaterial({ map: createRWBPenzaTexture() });
    const rwbFrame = new THREE.Mesh(
      new THREE.BoxGeometry(6.6, 2.1, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x110e15, metalness: 0.4, roughness: 0.5 })
    );
    rwbFrame.position.set(0, 5.6, WAREHOUSE.maxZ - 0.12 - z);
    rwbFrame.rotation.y = Math.PI;
    grp.add(rwbFrame);

    const rwbFace = new THREE.Mesh(new THREE.PlaneGeometry(6.35, 1.94), rwbMat);
    rwbFace.position.set(0, 0, 0.08);
    rwbFrame.add(rwbFace);
    addSpill(grp, 0xff2284, 0.47, [[0, 5.6, WAREHOUSE.maxZ - 0.06 - z, 13, 6]], 0, Math.PI);

    // Subtle pink neon glow light illuminating the RWB PENZA desk area!
    const pinkGlow = new THREE.PointLight(0xff2ea6, 12, 12, 1.6);
    pinkGlow.position.set(0, 5.1, 2.8);
    grp.add(pinkGlow);
    this.pointLights.push(pinkGlow);

    // 3 open legroom positions behind desk for Анжела, Рафаэль, Клешня (no colliding chair!)

    const signPoleL = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.75, 10), this.sharedMats.steel);
    signPoleL.position.set(-1.45, 1.375, -0.45);
    grp.add(signPoleL);
    const signPoleR = signPoleL.clone();
    signPoleR.position.x = 1.45;
    grp.add(signPoleR);

    const signBoard = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.82, 0.12), this.sharedMats.wbPurple);
    signBoard.position.set(0, 2.65, -0.45);
    grp.add(signBoard);

    const signTex = createSignTexture("СТОЛ СТАРШИХ", "РАЗБОР БРАКА • ГОФРА №5/6", "#4c0a6e", "#ffffff", "#cb11ab");
    const faceF = new THREE.Mesh(new THREE.PlaneGeometry(3.08, 0.74), new THREE.MeshBasicMaterial({ map: signTex }));
    faceF.position.set(0, 0, 0.065);
    signBoard.add(faceF);
    const faceB = faceF.clone();
    faceB.position.z = -0.065;
    faceB.rotation.y = Math.PI;
    signBoard.add(faceB);

    // Red pulsing summon beacon above desk when player breaks an item!
    this.supervisorBeacon = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.24, 0),
      new THREE.MeshBasicMaterial({ color: 0xef4444 })
    );
    this.supervisorBeacon.position.set(0, 3.45, -0.45);
    this.supervisorBeacon.visible = false;
    grp.add(this.supervisorBeacon);

    this.scene.add(grp);
    this.supervisorHitMeshes = [top, frontPanel, signBoard, faceF, faceB];
    addStaticBox(this.world, x, deskH * 0.5, z, deskW, deskH, deskD, this.physMats.metal);
  }

  buildForklift() {
    const { x, z, rotY } = WAREHOUSE.forklift;
    const grp = new THREE.Group();
    grp.position.set(x, 0, z);
    grp.rotation.y = rotY;
    addContactShadow(grp, 2.5, 3.55, true);

    addBoxes(grp, this.sharedMats.yellow, [
      [0, 0.62, 0, 1.15, 0.78, 1.85],
      [-0.34, 1.55, 1.02, 0.11, 3.1, 0.14], [0.34, 1.55, 1.02, 0.11, 3.1, 0.14],
    ]);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1a1d20, roughness: 0.9 });
    const hubGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.22, 12);
    hubGeo.rotateZ(Math.PI * 0.5);
    const wGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.2, 16);
    wGeo.rotateZ(Math.PI * 0.5);
    const wheels = new THREE.InstancedMesh(wGeo, wheelMat, 4);
    const hubs = new THREE.InstancedMesh(hubGeo, this.sharedMats.steel, 4);
    const pose = new THREE.Matrix4();
    let i = 0;
    for (const wx of [-0.6, 0.6]) {
      for (const wz of [-0.62, 0.65]) {
        pose.makeTranslation(wx, 0.28, wz);
        wheels.setMatrixAt(i, pose);
        hubs.setMatrixAt(i++, pose);
      }
    }
    grp.add(wheels, hubs);
    // Seat, controls, hydraulic mast and fork carriage.
    addBoxes(grp, wheelMat, [
      [0, 1.06, -0.25, 0.58, 0.12, 0.54],
      [0, 1.34, -0.48, 0.58, 0.56, 0.1],
      [0, 1.15, 0.31, 0.53, 0.32, 0.26],
      [0, 0.3, -0.91, 1.2, 0.18, 0.17],
    ]);
    addBoxes(grp, this.sharedMats.steelDark, [
      [-0.48, 1.58, -0.65, 0.08, 1.25, 0.08], [0.48, 1.58, -0.65, 0.08, 1.25, 0.08],
      [-0.48, 1.58, 0.35, 0.08, 1.25, 0.08], [0.48, 1.58, 0.35, 0.08, 1.25, 0.08],
      [0, 2.2, -0.15, 1.06, 0.08, 1.12],
      [-0.26, 0.18, 1.55, 0.12, 0.05, 1.15], [0.26, 0.18, 1.55, 0.12, 0.05, 1.15],
      [0, 3.04, 1.02, 0.79, 0.12, 0.16],
      [0, 0.89, 1.11, 0.88, 0.2, 0.13],
      [0, 0.32, 1.11, 0.88, 0.18, 0.13],
      [-0.26, 0.62, 1.18, 0.12, 0.92, 0.08],
      [0.26, 0.62, 1.18, 0.12, 0.92, 0.08],
      [0, 1.96, 1.02, 0.09, 2.13, 0.1],
    ]);
    addBoxes(grp, this.sharedMats.lampGlow, [
      [-0.39, 2.13, 0.44, 0.16, 0.1, 0.08], [0.39, 2.13, 0.44, 0.16, 0.1, 0.08],
    ]);
    const steering = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.022, 6, 16), wheelMat);
    steering.position.set(0, 1.39, 0.16);
    steering.rotation.x = -1;
    grp.add(steering);
    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.071, 0.087, 0.17, 12),
      new THREE.MeshStandardMaterial({ color: 0xfc8d14, emissive: 0xe15209 })
    );
    beacon.position.set(-0.4, 2.32, -0.54);
    grp.add(beacon);
    this.scene.add(grp);
    addStaticBox(this.world, x, 1.0, z, 1.4, 2.0, 2.2, this.physMats.metal);
  }

  buildFloorMarkings() {
    const tapeBlue = new THREE.MeshBasicMaterial({ color: 0x2563eb });
    const tapeRed = new THREE.MeshBasicMaterial({ color: 0xdc2626 });
    const addStripe = (x, z, w, d, mat) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
      m.rotation.x = -Math.PI * 0.5;
      m.position.set(x, 0.014, z);
      this.scene.add(m);
    };
    // Normal blue gofras zone (#1-#4)
    addStripe(8.0, 12.2, 5.4, 0.12, tapeBlue);
    addStripe(8.0, 17.0, 5.4, 0.12, tapeBlue);
    addStripe(5.3, 14.6, 0.12, 4.8, tapeBlue);
    addStripe(10.7, 14.6, 0.12, 4.8, tapeBlue);
    // Defect gofras red zone (#5-#6)
    addStripe(8.0, 17.3, 5.4, 0.12, tapeRed);
    addStripe(8.0, 19.6, 5.4, 0.12, tapeRed);
    addStripe(5.3, 18.45, 0.12, 2.3, tapeRed);
    addStripe(10.7, 18.45, 0.12, 2.3, tapeRed);

    const yellowMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const laneEnds = [];
    for (const f of FLOORS) {
      const y = floorToY(f) + 0.016;
      for (const row of BLOCK_ROWS) {
        for (const side of [-1, 1]) {
          laneEnds.push([row.centerX + side * 1.22, y, WAREHOUSE.rackFrontZ, 0.065, 0.004, 1.14]);
          laneEnds.push([row.centerX + side * 1.43, y, WAREHOUSE.rackFrontZ + 0.54, 0.48, 0.004, 0.06]);
        }
      }
      for (const sx of [-1.85, 1.85]) {
        const line = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 16.0), yellowMat);
        line.rotation.x = -Math.PI * 0.5;
        line.position.set(sx, y, -5.0);
        this.scene.add(line);
      }
    }
    addBoxes(this.scene, yellowMat, laneEnds);
  }

  applyGraphicsQuality(q) {
    const low = q === "low";
    // Keep both sides of the warehouse lit at each setting.
    for (const light of this.pointLights) light.visible = q === "high";
    this.liftLight.visible = !low;
    this.lampGlow.visible = !low;
    this.hemiLight.intensity = low ? 1.85 : q === "medium" ? 1.5 : 1.12;
    this.dirLight.intensity = low ? 1.2 : 0.84;
    this.dirBackLight.visible = !low;
  }

  update(dt, t, hasItemsToDump, needStartQR = false, defectState = null) {
    // Smoothly slide active pull-out hollow crates & carry attached items cleanly inside!
    for (const c of this.activePullCrates.values()) {
      const target = c.isOpen ? 1 : 0;
      c.slideT += (target - c.slideT) * Math.min(1, dt * 8.5);
      const slideDist = c.slideT * c.maxSlide;
      c.group.position.x = c.baseX + c.dir * slideDist;

      // Move any items still resting inside this crate along with the drawer (zero clipping!)
      for (const entry of c.attachedItems) {
        const it = entry.item;
        if (!it || it.isHeld || !it.isStaticOnShelf || it.inCart || it.inGofra) continue;
        const wx = c.group.position.x + entry.localOffset.x;
        const wy = c.innerFloorY + it.def.size[1] * 0.5 + 0.004;
        const wz = c.baseZ + entry.localOffset.z;
        it.body.position.set(wx, wy, wz);
        it.group.position.set(wx, wy, wz);
      }
    }

    if (this.cellBeacon.visible) {
      this.cellBeacon.rotation.y = t * 3.0;
    }

    this.startQRBeacon.visible = needStartQR;
    if (needStartQR) {
      this.startQRBeacon.rotation.y = t * 3.2;
      this.startQRBeacon.position.y = 2.78 + Math.sin(t * 5) * 0.08;
    }

    const summonDesk = defectState && !defectState.spokeToSupervisor;
    this.supervisorBeacon.visible = Boolean(summonDesk);
    if (summonDesk) {
      this.supervisorBeacon.rotation.y = t * 4.0;
      this.supervisorBeacon.position.y = 3.45 + Math.sin(t * 6) * 0.1;
    }

    const pulse = hasItemsToDump ? 0.35 + Math.sin(t * 5) * 0.25 : 0.16;
    for (const g of this.gofras) {
      g.glowRing.material.opacity = pulse;
      g.glowRing.material.color.setHex(hasItemsToDump ? 0x22c55e : 0x38bdf8);
    }

    for (const dg of this.defectGofras) {
      const targetMatch = defectState && defectState.spokeToSupervisor && defectState.assignedNumber === dg.number;
      dg.glowRing.material.opacity = targetMatch ? 0.45 + Math.sin(t * 6) * 0.3 : 0.14;
      dg.glowRing.material.color.setHex(targetMatch ? 0xfacc15 : 0xef4444);
    }
  }
}
