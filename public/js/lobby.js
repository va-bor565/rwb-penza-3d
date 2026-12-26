import * as THREE from "three";
import * as CANNON from "cannon-es";
import { WAREHOUSE } from "./config.js";
import { addBoxes, addContactShadow, addSpill } from "./interior.js";
import {
  createConcreteTexture,
  createCeilingDeckTexture,
  createLobbyPanelTexture,
  createLockerTexture,
  createHazardTexture,
  createRWBPenzaTexture,
  createSignTexture,
  createNameplateTexture,
  createFaceTexture,
} from "./textures.js";

function addWall(scene, world, physMats, x, y, z, w, h, d, mat) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  const { uv } = mesh.geometry.attributes;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * Math.max(w, d) / 1.24, (y - h / 2 + uv.getY(i) * h) / 3.6);
  }
  mesh.position.set(x, y, z);
  scene.add(mesh);
  const shape = new CANNON.Box(new CANNON.Vec3(w * 0.5, h * 0.5, d * 0.5));
  const body = new CANNON.Body({ mass: 0, material: physMats.wall });
  body.addShape(shape);
  body.position.set(x, y, z);
  world.addBody(body);
  return mesh;
}

export const LOBBY_COORDS = {
  spawn: { x: -39.0, y: 0.05, z: 14.5, yaw: -Math.PI * 0.5 }, // facing East (+X) toward doors
  personalLocker: { x: -29.8, z: 13.6 },
  // Dealer tucked in the NW corner right next to the locker rows, facing SE into the room!
  dealer: { x: -32.6, z: 10.3 },
  kppDoor: { x: -22.1, z: 14.4 },
  kppGuard: { x: -23.2, z: 12.6 },
  warehouseEntry: { x: -13.6, y: 0.05, z: 17.6, yaw: -Math.PI * 0.5 },
  warehouseReturnDoor: { x: -16.05, z: 17.8 },
};

// Sleek desktop-icon-style 3D glowing corner brackets around interactables (instead of bulky text boards!)
function createCornerHighlight(w, h, d, color = 0x22c55e) {
  const grp = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color });
  const len = Math.min(0.18, Math.min(w, h, d) * 0.28);
  const t = 0.022;
  const hw = w * 0.5 + 0.025;
  const hh = h * 0.5 + 0.025;
  const hd = d * 0.5 + 0.025;
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const bx = new THREE.Mesh(new THREE.BoxGeometry(len, t, t), mat);
        bx.position.set(sx * (hw - len * 0.5), sy * hh, sz * hd);
        grp.add(bx);
        const by = new THREE.Mesh(new THREE.BoxGeometry(t, len, t), mat);
        by.position.set(sx * hw, sy * (hh - len * 0.5), sz * hd);
        grp.add(by);
        const bz = new THREE.Mesh(new THREE.BoxGeometry(t, t, len), mat);
        bz.position.set(sx * hw, sy * hh, sz * (hd - len * 0.5));
        grp.add(bz);
      }
    }
  }
  return grp;
}

export class LobbyWing {
  constructor(scene, world, physMats) {
    this.scene = scene;
    this.world = world;
    this.physMats = physMats;
    this.coatOpenT = 0;

    this.lockerHitMeshes = [];
    this.kppHitMeshes = [];
    this.dealerHitMeshes = [];
    this.returnDoorHitMeshes = [];
    this.redDoorHitMeshes = [];

    this.buildRooms();
    this.buildFoyerProps();
    this.buildLockerRoomProps();
    this.buildDealerNPC();
    this.buildKppGuardNPC();
  }

  buildRooms() {
    const floorMat = new THREE.MeshStandardMaterial({
      map: createConcreteTexture(5, 5),
      color: 0xd8dce2,
      roughness: 0.55,
      metalness: 0.1,
    });
    const lockerFloorMat = new THREE.MeshStandardMaterial({
      map: createConcreteTexture(6, 5),
      color: 0x919fb4,
      roughness: 0.42,
      metalness: 0.14,
    });
    const panels = createLobbyPanelTexture();
    const wallMat = new THREE.MeshStandardMaterial({ map: panels, roughness: 0.74 });
    const lockerWallMat = new THREE.MeshStandardMaterial({ color: 0x8292ae, map: panels, roughness: 0.78 });
    const ceilMat = new THREE.MeshStandardMaterial({ map: createCeilingDeckTexture(10, 5), roughness: 0.8 });

    // Floors (X: -44..-34 Foyer, -34..-22 Male Locker Room; Z: 9..19)
    const foyerFloor = new THREE.Mesh(new THREE.BoxGeometry(10, 0.4, 10.4), floorMat);
    foyerFloor.position.set(-39, -0.2, 14);
    this.scene.add(foyerFloor);
    const lFloor = new THREE.Mesh(new THREE.BoxGeometry(12, 0.4, 10.4), lockerFloorMat);
    lFloor.position.set(-28, -0.2, 14);
    this.scene.add(lFloor);
    // Single solid floor collider spanning -44.2..-21.8
    const fBody = new CANNON.Body({ mass: 0, material: this.physMats.floor });
    fBody.addShape(new CANNON.Box(new CANNON.Vec3(11.4, 0.2, 5.4)));
    fBody.position.set(-33, -0.2, 14);
    this.world.addBody(fBody);

    // Ceiling
    const ceil = new THREE.Mesh(new THREE.BoxGeometry(22.8, 0.2, 10.6), ceilMat);
    ceil.position.set(-33, 3.7, 14);
    this.scene.add(ceil);

    // Ceiling lights
    const lamps = [], housings = [], halos = [];
    for (const lx of [-41.5, -36.5, -31.8, -27.8, -23.8]) {
      for (const lz of [11.4, 16.4]) {
        housings.push([lx, 3.51, lz, 1.85, 0.16, 0.42]);
        lamps.push([lx, 3.42, lz, 1.7, 0.04, 0.31]);
        halos.push([lx, 3.38, lz, 3.85, 1.7]);
      }
    }
    addBoxes(this.scene, new THREE.MeshStandardMaterial({ color: 0x1e2b39 }), housings);
    addBoxes(this.scene, new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.45, 2.9) }), lamps);
    addSpill(this.scene, 0xb9dbff, 0.36, halos, Math.PI / 2);
    for (const [lx, lz, col] of [[-36.5, 11.4, 0xffe6c6], [-36.5, 16.4, 0xc3e6ff], [-31.8, 11.4, 0xe8f4ff], [-27.8, 16.4, 0xc3e5ff], [-23.8, 11.4, 0xffd5c2]]) {
      const pt = new THREE.PointLight(col, 10, 6.4, 1.6);
      pt.position.set(lx, 3.25, lz);
      this.scene.add(pt);
    }

    // Perimeter walls
    const h = 3.6;
    addWall(this.scene, this.world, this.physMats, -33, h * 0.5, 8.9, 22.4, h, 0.25, wallMat); // North
    addWall(this.scene, this.world, this.physMats, -33, h * 0.5, 19.1, 22.4, h, 0.25, wallMat); // South
    addWall(this.scene, this.world, this.physMats, -44.1, h * 0.5, 14, 0.25, h, 10.4, wallMat); // West (Foyer)
    addWall(this.scene, this.world, this.physMats, -21.9, h * 0.5, 14, 0.25, h, 10.4, lockerWallMat); // East (KPP)

    // Dividing wall at X = -34 with OPEN blue doorway (Z: 14.0..16.6) and CLOSED red door (Z: 10.0..12.2)
    addWall(this.scene, this.world, this.physMats, -34, h * 0.5, 11.45, 0.28, h, 5.1, wallMat); // North half (-34, 8.9..14.0)
    addWall(this.scene, this.world, this.physMats, -34, h * 0.5, 17.85, 0.28, h, 2.5, wallMat); // South edge (16.6..19.1)
    // Header above open blue doorway
    addWall(this.scene, this.world, this.physMats, -34, 3.05, 15.3, 0.28, 1.1, 2.6, wallMat);
  }

  buildFoyerProps() {
    // Huge RWB PENZA sign on North wall of Foyer (matching user's scheme!)
    const rwb = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 1.75),
      new THREE.MeshBasicMaterial({ map: createRWBPenzaTexture() })
    );
    rwb.position.set(-39.0, 2.25, 9.06);
    this.scene.add(rwb);
    addSpill(this.scene, 0xfc167d, 0.65, [[-39, 2.25, 9.04, 9, 3.6]]);

    // Brown L-shaped wooden benches (top wall + left wall!)
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.78 });
    const legMat = new THREE.MeshStandardMaterial({ color: 0x262930, metalness: 0.5, roughness: 0.5 });
    const makeBench = (x, z, w, d) => {
      addContactShadow(this.scene, w + 0.8, d + 0.8, true).position.set(x, 0.013, z);
      const seat = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, d), woodMat);
      seat.position.set(x, 0.46, z);
      this.scene.add(seat);
      const back = new THREE.Mesh(
        new THREE.BoxGeometry(w > d ? w : 0.07, 0.42, w > d ? 0.07 : d),
        woodMat
      );
      back.position.set(w > d ? x : x - d * 0.42, 0.74, w > d ? z - d * 0.42 : z);
      this.scene.add(back);
      const legBody = new CANNON.Body({ mass: 0, material: this.physMats.wall });
      legBody.addShape(new CANNON.Box(new CANNON.Vec3(w * 0.5, 0.25, d * 0.5)));
      legBody.position.set(x, 0.25, z);
      this.world.addBody(legBody);
      for (const ox of [-w * 0.42, w * 0.42]) {
        for (const oz of [-d * 0.35, d * 0.35]) {
          const l = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.44, 0.06), legMat);
          l.position.set(x + ox, 0.22, z + oz);
          this.scene.add(l);
        }
      }
    };
    makeBench(-39.0, 9.6, 8.6, 0.62); // North bench
    makeBench(-43.4, 14.0, 0.62, 8.2); // West bench

    // Rubber entrance mat with a narrow magenta edge.
    const rug = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 3.6),
      new THREE.MeshStandardMaterial({ color: 0x392659, roughness: 0.98 })
    );
    rug.rotation.x = -Math.PI * 0.5;
    rug.position.set(-39.0, 0.015, 14.5);
    this.scene.add(rug);
    const rugBorder = new THREE.Mesh(
      new THREE.PlaneGeometry(4.51, 3.71),
      new THREE.MeshStandardMaterial({ color: 0xe9289c })
    );
    rugBorder.rotation.x = -Math.PI * 0.5;
    rugBorder.position.set(-39.0, 0.012, 14.5);
    this.scene.add(rugBorder);

    // Decorative entrance double doors on South wall (street side)
    const entryDoor = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 2.35, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.4, roughness: 0.4 })
    );
    entryDoor.position.set(-39.0, 1.18, 18.92);
    this.scene.add(entryDoor);
    const exitSign = new THREE.Mesh(
      new THREE.PlaneGeometry(1.7, 0.48),
      new THREE.MeshBasicMaterial({ map: createSignTexture("ФОЙЕ • ВХОД", "RWB PENZA", "#111827", "#ffffff", "#cb11ab") })
    );
    exitSign.position.set(-39.0, 2.75, 18.9);
    exitSign.rotation.y = Math.PI;
    this.scene.add(exitSign);

    // Sleek realistic dark-steel closed door — Женский гардероб (ЗАКРЫТ НА РЕМОНТ!)
    const steelDoorMat = new THREE.MeshStandardMaterial({ color: 0x272b33, roughness: 0.42, metalness: 0.55 });
    const aluMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.3, metalness: 0.75 });
    const redDoor = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.35, 2.15), steelDoorMat);
    redDoor.position.set(-34.18, 1.18, 11.1);
    this.scene.add(redDoor);
    // Frosted window strip + handle + caution bar across locked door
    const redFrame = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.48, 2.32), aluMat);
    redFrame.position.set(-34.14, 1.24, 11.1);
    this.scene.add(redFrame);
    const doorHandle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.24), aluMat);
    doorHandle.position.set(-34.28, 1.05, 11.9);
    this.scene.add(doorHandle);
    const tapeMat = new THREE.MeshStandardMaterial({ map: createHazardTexture(4), roughness: 0.7 });
    const tapeBar = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.15, 2.18), tapeMat);
    tapeBar.position.set(-34.26, 1.38, 11.1);
    tapeBar.rotation.x = 0.24;
    this.scene.add(tapeBar);
    const redSign = new THREE.Mesh(
      new THREE.PlaneGeometry(1.9, 0.56),
      new THREE.MeshBasicMaterial({
        map: createSignTexture("ЖЕНСКИЙ", "ЗАКРЫТ НА РЕМОНТ", "#1f242c", "#f8fafc", "#ef4444"),
      })
    );
    redSign.position.set(-34.28, 2.78, 11.1);
    redSign.rotation.y = -Math.PI * 0.5;
    this.scene.add(redSign);
    this.redDoorHitMeshes.push(redDoor);

    // Stylish graphite-aluminum OPEN doorway — Мужской гардероб!
    const darkFrameMat = new THREE.MeshStandardMaterial({ color: 0x1f242d, roughness: 0.4, metalness: 0.6 });
    const accentStripeMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const postL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 2.52, 0.18), darkFrameMat);
    postL.position.set(-34.0, 1.26, 13.92);
    this.scene.add(postL);
    const postR = postL.clone();
    postR.position.z = 16.68;
    this.scene.add(postR);
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.22, 2.94), darkFrameMat);
    topBar.position.set(-34.0, 2.52, 15.3);
    this.scene.add(topBar);
    const topLed = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 2.5), accentStripeMat);
    topLed.position.set(-34.2, 2.40, 15.3);
    this.scene.add(topLed);
    addSpill(this.scene, 0x219eff, 0.38, [[-34.25, 2.42, 15.3, 4.7, 1.24]], 0, -Math.PI / 2);
    addSpill(this.scene, 0x159dff, 0.28, [[-34.55, 0.014, 15.3, 3.6, 3.8]], -Math.PI / 2);
    const blueSign = new THREE.Mesh(
      new THREE.PlaneGeometry(1.95, 0.56),
      new THREE.MeshBasicMaterial({
        map: createSignTexture("МУЖСКОЙ", "ГАРДЕРОБ", "#141820", "#f8fafc", "#38bdf8"),
      })
    );
    blueSign.position.set(-34.24, 2.94, 15.3);
    blueSign.rotation.y = -Math.PI * 0.5;
    this.scene.add(blueSign);

    const trim = [
      [-34.26, 0.17, 11.1, 0.025, 0.23, 2.06],
      [-34.26, 1.91, 11.1, 0.025, 0.5, 1.8],
      [-34.05, 0.018, 15.3, 0.52, 0.027, 2.6],
      [-39, 1.18, 18.855, 0.055, 2.34, 0.04],
    ];
    for (const z of [14.03, 16.57]) trim.push([-34.11, 1.18, z, 0.16, 2.36, 0.04]);
    for (const x of [-39.18, -38.82]) trim.push([x, 1.07, 18.825, 0.04, 0.53, 0.08]);
    addBoxes(this.scene, aluMat, trim);
    addBoxes(this.scene, darkFrameMat, [
      [-34.28, 1.91, 11.1, 0.022, 0.425, 1.71],
      [-34.16, 3.37, 14, 0.16, 0.14, 10],
      [-34.16, 1.76, 12.88, 0.16, 3.5, 0.085],
    ]);
    addBoxes(this.scene, accentStripeMat, [
      [-34.19, 1.23, 14.06, 0.03, 2.31, 0.02],
      [-34.19, 1.23, 16.54, 0.03, 2.31, 0.02],
      [-35.57, 0.01, 14.16, 2.42, 0.009, 0.054],
      [-35.57, 0.01, 16.44, 2.42, 0.009, 0.054],
    ]);
  }

  buildLockerRoomProps() {
    const lockerMat = new THREE.MeshStandardMaterial({ color: 0x6b7280, metalness: 0.55, roughness: 0.42 });
    const myLockerMat = new THREE.MeshStandardMaterial({
      color: 0x4c1d95,
      metalness: 0.45,
      roughness: 0.38,
      emissive: 0x22083d,
    });

    // One texture per bank for all the vents, number plates and handles.
    for (const rx of [-29.8, -26.2]) {
      const bank = new THREE.Mesh(new THREE.BoxGeometry(0.72, 2.1, 4.8), lockerMat);
      bank.position.set(rx, 1.05, 11.9);
      this.scene.add(bank);

      // Solid collider
      const b = new CANNON.Body({ mass: 0, material: this.physMats.metal });
      b.addShape(new CANNON.Box(new CANNON.Vec3(0.36, 1.05, 2.4)));
      b.position.set(rx, 1.05, 11.9);
      this.world.addBody(b);

      addContactShadow(this.scene, 1.65, 6.3, true).position.set(rx, 0.014, 11.9);
      const isPersonalRow = rx === LOBBY_COORDS.personalLocker.x;
      const doors = new THREE.MeshStandardMaterial({
        map: createLockerTexture(isPersonalRow ? 5 : 6, isPersonalRow ? 1 : 7),
        roughness: 0.43, metalness: 0.32,
      });
      for (const side of [-1, 1]) {
        const face = new THREE.Mesh(new THREE.PlaneGeometry(isPersonalRow ? 3.67 : 4.8, 2.1), doors);
        face.position.set(rx + side * 0.363, 1.05, isPersonalRow ? 11.335 : 11.9);
        face.rotation.y = side * Math.PI / 2;
        this.scene.add(face);
      }
    }

    // Highlighted PERSONAL LOCKER — sleek corner-bracket selection highlight (like desktop icon, NO bulky text board!)
    const myL = new THREE.Mesh(new THREE.BoxGeometry(0.78, 2.12, 0.86), myLockerMat);
    myL.position.set(LOBBY_COORDS.personalLocker.x, 1.06, LOBBY_COORDS.personalLocker.z);
    this.scene.add(myL);
    const myFace = new THREE.MeshStandardMaterial({
      map: createLockerTexture(1, 6, true), roughness: 0.38, metalness: 0.23,
    });
    for (const side of [-1, 1]) {
      const door = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 2.12), myFace);
      door.position.set(side * 0.394, 0, 0);
      door.rotation.y = side * Math.PI / 2;
      myL.add(door);
    }
    const myCorners = createCornerHighlight(0.84, 2.18, 0.92, 0x4ade80);
    myCorners.position.copy(myL.position);
    this.scene.add(myCorners);
    this.lockerCorners = myCorners;
    this.lockerHitMeshes.push(myL);

    // Stylish industrial metallic KPP door leading to the main Warehouse Mezzanine!
    const kppMat = new THREE.MeshStandardMaterial({ color: 0x1e222b, roughness: 0.38, metalness: 0.62 });
    const pinkDoor = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.5, 2.5), kppMat);
    pinkDoor.position.set(-22.05, 1.25, 14.4);
    this.scene.add(pinkDoor);
    const pushBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.08, 1.7),
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.75, roughness: 0.25 })
    );
    pushBar.position.set(-22.18, 1.02, 14.4);
    this.scene.add(pushBar);
    const wbAccent = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.14, 2.48),
      new THREE.MeshBasicMaterial({ color: 0xcb11ab })
    );
    wbAccent.position.set(-22.16, 2.18, 14.4);
    this.scene.add(wbAccent);
    addSpill(this.scene, 0xff188e, 0.48, [[-22.19, 2.18, 14.4, 4.8, 1.55]], 0, -Math.PI / 2);
    const kppSign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 0.56),
      new THREE.MeshBasicMaterial({
        map: createSignTexture("КПП • СКЛАД", "ПРОХОД [E]", "#141820", "#ffffff", "#cb11ab"),
      })
    );
    kppSign.position.set(-22.14, 2.86, 14.4);
    kppSign.rotation.y = -Math.PI * 0.5;
    this.scene.add(kppSign);
    this.kppHitMeshes.push(pinkDoor, kppSign);
  }

  // Shady Dealer NPC in black fedora hat, dark sunglasses, and opening black trenchcoat!
  buildDealerNPC() {
    const g = new THREE.Group();
    g.position.set(LOBBY_COORDS.dealer.x, 0, LOBBY_COORDS.dealer.z);
    addContactShadow(g, 1.55, 1.32);
    // Facing SE (+X, +Z) directly into the locker room from the corner next to lockers!
    g.rotation.y = -Math.PI * 0.78;

    const blackMat = new THREE.MeshStandardMaterial({ color: 0x111216, roughness: 0.65 });
    const innerRed = new THREE.MeshStandardMaterial({ color: 0x2a1428, roughness: 0.7 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xdcb492, roughness: 0.65 });

    // Legs
    for (const sx of [-0.11, 0.11]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.78, 0.18), blackMat);
      leg.position.set(sx, 0.40, 0);
      g.add(leg);
    }
    // Inner torso with glowing contraband pockets!
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.85, 0.26), innerRed);
    torso.position.y = 1.02;
    g.add(torso);

    // Mini glowing contraband hanging inside trenchcoat!
    const potionGlow = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.08), new THREE.MeshBasicMaterial({ color: 0xa855f7 }));
    potionGlow.position.set(-0.14, 1.15, -0.15);
    g.add(potionGlow);
    const tapeGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 10), new THREE.MeshBasicMaterial({ color: 0x94a3b8 }));
    tapeGlow.rotation.x = Math.PI * 0.5;
    tapeGlow.position.set(0.12, 1.12, -0.15);
    g.add(tapeGlow);
    const gunGlow = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.10, 0.16), new THREE.MeshBasicMaterial({ color: 0x1e293b }));
    gunGlow.position.set(0.0, 0.94, -0.15);
    g.add(gunGlow);

    // Animated trenchcoat flaps (swing outward when player approaches!)
    this.coatFlapL = new THREE.Group();
    this.coatFlapL.position.set(-0.24, 0.96, -0.12);
    const fL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.96, 0.05), blackMat);
    fL.position.set(0.12, 0, 0);
    this.coatFlapL.add(fL);
    g.add(this.coatFlapL);

    this.coatFlapR = new THREE.Group();
    this.coatFlapR.position.set(0.24, 0.96, -0.12);
    const fR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.96, 0.05), blackMat);
    fR.position.set(-0.12, 0, 0);
    this.coatFlapR.add(fR);
    g.add(this.coatFlapR);

    // Back coat cape
    const coatBack = new THREE.Mesh(new THREE.BoxGeometry(0.54, 1.05, 0.10), blackMat);
    coatBack.position.set(0, 0.96, 0.14);
    g.add(coatBack);

    // Head + dark sunglasses + wide black fedora hat!
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.28), skinMat);
    head.position.y = 1.58;
    g.add(head);

    const shades = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.08, 0.05), new THREE.MeshBasicMaterial({ color: 0x050507 }));
    shades.position.set(0, 1.60, -0.15);
    g.add(shades);

    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.03, 14), blackMat);
    brim.position.y = 1.72;
    g.add(brim);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.18, 12), blackMat);
    crown.position.y = 1.82;
    g.add(crown);

    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: createNameplateTexture("БАРЫГА", "МАГАЗИН [E]") })
    );
    sp.position.y = 2.18;
    sp.scale.set(1.1, 0.32, 1);
    g.add(sp);

    this.dealerGroup = g;
    this.dealerHitMeshes.push(torso, coatBack, fL, fR, head);
    this.scene.add(g);
  }

  // KPP Security Guard standing by the pink door into the warehouse!
  buildKppGuardNPC() {
    const g = new THREE.Group();
    g.position.set(LOBBY_COORDS.kppGuard.x, 0, LOBBY_COORDS.kppGuard.z);
    addContactShadow(g, 1.55, 1.32);
    g.rotation.y = Math.PI * 0.5; // facing West into locker room

    const darkMat = new THREE.MeshStandardMaterial({ color: 0x161b26, roughness: 0.72 });
    const orangeMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5 });

    for (const sx of [-0.11, 0.11]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.78, 0.18), darkMat);
      leg.position.set(sx, 0.40, 0);
      g.add(leg);
    }
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.58, 0.28), darkMat);
    torso.position.y = 1.09;
    g.add(torso);
    const vest = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.36, 0.30), orangeMat);
    vest.position.y = 1.06;
    g.add(vest);

    const faceMat = new THREE.MeshStandardMaterial({ map: createFaceTexture("gbr", "#dfb390") });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xdfb390 });
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.28), [skinMat, skinMat, skinMat, skinMat, skinMat, faceMat]);
    head.position.y = 1.56;
    g.add(head);

    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: createNameplateTexture("ОХРАНА КПП", "ПРОВЕРКА") })
    );
    sp.position.y = 2.06;
    sp.scale.set(1.12, 0.32, 1);
    g.add(sp);

    this.kppHitMeshes.push(torso, vest, head);
    this.scene.add(g);
  }

  // Return door inside main warehouse atrium -> back to Male Locker Room!
  buildWarehouseReturnDoor(warehouseLayer) {
    const pos = LOBBY_COORDS.warehouseReturnDoor;
    const door = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 2.4, 2.2),
      new THREE.MeshStandardMaterial({ color: 0x1e222b, roughness: 0.42, metalness: 0.58 })
    );
    door.position.set(pos.x, 1.2, pos.z);
    warehouseLayer.add(door);

    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 0.56),
      new THREE.MeshBasicMaterial({
        map: createSignTexture("В ГАРДЕРОБ", "ВЫХОД [E]", "#141820", "#ffffff", "#38bdf8"),
      })
    );
    sign.position.set(pos.x + 0.1, 2.8, pos.z);
    sign.rotation.y = Math.PI * 0.5;
    warehouseLayer.add(sign);
    this.returnDoorHitMeshes.push(door, sign);
  }

  applyGraphicsQuality(q) {
    this.scene.traverse((object) => {
      if (object.isPointLight) object.visible = q !== "low";
    });
  }

  update(dt, playerPos) {
    // Open trenchcoat flaps smoothly when player walks close to the shady dealer!
    const d = Math.hypot(playerPos.x - LOBBY_COORDS.dealer.x, playerPos.z - LOBBY_COORDS.dealer.z);
    const targetOpen = d < 3.6 ? 1 : 0;
    this.coatOpenT += (targetOpen - this.coatOpenT) * Math.min(1, dt * 6.5);
    this.coatFlapL.rotation.y = this.coatOpenT * 1.45;
    this.coatFlapR.rotation.y = -this.coatOpenT * 1.45;
  }
}
