import * as THREE from "three";
import { addContactShadow } from "./interior.js";
import * as CANNON from "cannon-es";
import { createCrateTexture, createSignTexture } from "./textures.js";

export class Cart {
  constructor(scene, world, physMats, startX = 1.2, startY = 0, startZ = 11.8) {
    this.scene = scene;
    this.world = world;
    this.physMats = physMats;

    this.x = startX;
    this.y = startY;
    this.z = startZ;
    this.yaw = 0; // faces -Z when yaw=0
    this.prevX = startX;
    this.prevY = startY;
    this.prevZ = startZ;
    this.prevYaw = 0;
    this.velX = 0;
    this.velZ = 0;

    // Crate dimensions (local space)
    this.crateW = 0.72;
    this.crateH = 0.44;
    this.crateD = 0.92;
    this.crateBaseY = 0.42; // bottom of crate off ground

    this.dumpTimer = 0;
    this.dumpActive = false;

    this.buildMesh();
    this.buildPhysics();
  }

  buildMesh() {
    this.group = new THREE.Group();
    this.group.position.set(this.x, this.y, this.z);
    addContactShadow(this.group, 1.58, 1.9, true);

    const frameMat = new THREE.MeshStandardMaterial({ color: 0x8e969e, metalness: 0.72, roughness: 0.35 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x2c3035, roughness: 0.75 });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1e2124, roughness: 0.85 });
    const orangeMat = new THREE.MeshStandardMaterial({ color: 0xf05a1a, roughness: 0.45 });

    // Lower deck platform
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.05, 1.04), frameMat);
    deck.position.y = 0.38;
    this.group.add(deck);

    // 4 caster wheels
    const wGeo = new THREE.CylinderGeometry(0.095, 0.095, 0.055, 14);
    wGeo.rotateZ(Math.PI * 0.5);
    this.wheels = [];
    for (const wx of [-0.30, 0.30]) {
      for (const wz of [-0.38, 0.38]) {
        const w = new THREE.Mesh(wGeo, wheelMat);
        w.position.set(wx, 0.095, wz);
        this.group.add(w);
        this.wheels.push(w);
        const fork = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.06), frameMat);
        fork.position.set(wx, 0.24, wz);
        this.group.add(fork);
      }
    }

    // Push handle at +Z (facing the player pushing toward -Z)
    for (const sx of [-0.33, 0.33]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.74, 10), frameMat);
      post.position.set(sx, 0.74, 0.50);
      this.group.add(post);
    }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.72, 10), orangeMat);
    bar.rotation.z = Math.PI * 0.5;
    bar.position.set(0, 1.08, 0.50);
    this.group.add(bar);

    // Tip-able WB Picking Crate ("свой ящик")
    this.cratePivot = new THREE.Group();
    this.cratePivot.position.set(0, this.crateBaseY, -this.crateD * 0.48);

    const crateMat = new THREE.MeshStandardMaterial({
      map: createCrateTexture("#5a189a", 1),
      roughness: 0.58,
      metalness: 0.08,
      side: THREE.DoubleSide,
    });
    const crateBottom = new THREE.Mesh(
      new THREE.BoxGeometry(this.crateW, 0.04, this.crateD),
      crateMat
    );
    crateBottom.position.set(0, 0.02, this.crateD * 0.48);
    this.cratePivot.add(crateBottom);

    const t = 0.04;
    const wallF = new THREE.Mesh(new THREE.BoxGeometry(this.crateW, this.crateH, t), crateMat);
    wallF.position.set(0, this.crateH * 0.5, 0);
    this.cratePivot.add(wallF);

    const wallB = wallF.clone();
    wallB.position.z = this.crateD - 0.02;
    this.cratePivot.add(wallB);

    const wallL = new THREE.Mesh(new THREE.BoxGeometry(t, this.crateH, this.crateD), crateMat);
    wallL.position.set(-this.crateW * 0.5 + t * 0.5, this.crateH * 0.5, this.crateD * 0.48);
    this.cratePivot.add(wallL);

    const wallR = wallL.clone();
    wallR.position.x = this.crateW * 0.5 - t * 0.5;
    this.cratePivot.add(wallR);

    // Label on back wall facing player
    const lbl = new THREE.Mesh(
      new THREE.PlaneGeometry(0.46, 0.16),
      new THREE.MeshBasicMaterial({ map: createSignTexture("МОЙ ЯЩИК", "", "#2d0c4e", "#ffffff", "#cb11ab") })
    );
    lbl.position.set(0, this.crateH * 0.55, this.crateD + 0.006);
    this.cratePivot.add(lbl);

    // Bottom rubber bumper stripe
    const bump = new THREE.Mesh(new THREE.BoxGeometry(0.80, 0.06, 1.06), darkMat);
    bump.position.set(0, 0.34, 0);
    this.group.add(bump);

    this.group.add(this.cratePivot);
    this.scene.add(this.group);

    // Explicit raycast targets so player can ONLY grab cart when looking directly at it!
    this.raycastMeshes = [deck, bar, bump, crateBottom, wallF, wallB, wallL, wallR, lbl];
  }

  buildPhysics() {
    // Kinematic compound body so pushing smoothly slides the cart & crate walls hold physics items!
    this.body = new CANNON.Body({
      mass: 0,
      type: CANNON.Body.KINEMATIC,
      material: this.physMats.plastic,
    });
    const w = this.crateW;
    const h = this.crateH;
    const d = this.crateD;
    const wt = 0.055;
    const by = this.crateBaseY;

    // Crate bottom floor
    this.body.addShape(
      new CANNON.Box(new CANNON.Vec3(w * 0.5, 0.05, d * 0.5)),
      new CANNON.Vec3(0, by, 0)
    );
    // 4 walls slightly taller internally to prevent tunneling when moving smoothly
    this.body.addShape(
      new CANNON.Box(new CANNON.Vec3(w * 0.5, h * 0.58, wt * 0.5)),
      new CANNON.Vec3(0, by + h * 0.55, -d * 0.5 + wt * 0.5)
    );
    this.body.addShape(
      new CANNON.Box(new CANNON.Vec3(w * 0.5, h * 0.58, wt * 0.5)),
      new CANNON.Vec3(0, by + h * 0.55, d * 0.5 - wt * 0.5)
    );
    this.body.addShape(
      new CANNON.Box(new CANNON.Vec3(wt * 0.5, h * 0.58, d * 0.5)),
      new CANNON.Vec3(-w * 0.5 + wt * 0.5, by + h * 0.55, 0)
    );
    this.body.addShape(
      new CANNON.Box(new CANNON.Vec3(wt * 0.5, h * 0.58, d * 0.5)),
      new CANNON.Vec3(w * 0.5 - wt * 0.5, by + h * 0.55, 0)
    );

    this.body.position.set(this.x, this.y, this.z);
    this.world.addBody(this.body);
  }

  setPose(x, y, z, yaw) {
    this.prevX = this.x;
    this.prevY = this.y;
    this.prevZ = this.z;
    this.prevYaw = this.yaw;

    this.x = x;
    this.y = y;
    this.z = z;
    this.yaw = yaw;

    this.group.position.set(x, y, z);
    this.group.rotation.y = yaw;
    this.body.position.set(x, y, z);
    this.body.quaternion.setFromEuler(0, yaw, 0);
  }

  // Returns true if worldPoint is inside (or stacked neatly on top of) the picking crate bounds
  isPointInsideCrate(pos) {
    const dx = pos.x - this.x;
    const dz = pos.z - this.z;
    const dy = pos.y - (this.y + this.crateBaseY);
    if (dy < -0.08 || dy > this.crateH + 1.05) return false;
    const c = Math.cos(-this.yaw);
    const s = Math.sin(-this.yaw);
    const lx = dx * c + dz * s;
    const lz = -dx * s + dz * c;
    return Math.abs(lx) <= this.crateW * 0.58 && Math.abs(lz) <= this.crateD * 0.58;
  }

  // World position right above crate center (for dropping/guiding)
  getCrateDropCenter() {
    return new THREE.Vector3(this.x, this.y + this.crateBaseY + 0.42, this.z);
  }

  // World position of the orange push handle bar
  getHandleWorldPos() {
    const sx = Math.sin(this.yaw);
    const cx = Math.cos(this.yaw);
    return new THREE.Vector3(this.x + sx * 0.52, this.y + 1.0, this.z + cx * 0.52);
  }

  triggerDumpAnimation() {
    this.dumpActive = true;
    this.dumpTimer = 0.72;
  }

  update(dt, items, isPushed, moveSpeed) {
    const dx = this.x - this.prevX;
    const dy = this.y - this.prevY;
    const dz = this.z - this.prevZ;
    const dyaw = this.yaw - this.prevYaw;

    const dist = Math.hypot(dx, dz);
    if (dist > 0.0005) {
      const sign = isPushed ? 1 : 0.4;
      for (const w of this.wheels) w.rotation.x -= dist * 8.5 * sign;
    }

    // Carry items that are inside the crate smoothly along with the cart
    // (while letting sharp turns/sprinting shake them loose for hilarious physics!)
    const speed = dt > 0 ? dist / dt : 0;
    const turnRate = dt > 0 ? Math.abs(dyaw) / dt : 0;
    const wobble = (speed > 4.9 || turnRate > 3.2) && isPushed;

    const cosY = Math.cos(dyaw);
    const sinY = Math.sin(dyaw);

    for (const it of items) {
      if (it.isHeld || it.inGofra || it.isStaticOnShelf) continue;
      const inside = this.isPointInsideCrate(it.body.position);
      it.inCart = inside;
      if (inside && (dist > 0.0001 || Math.abs(dy) > 0.0001 || Math.abs(dyaw) > 0.0001)) {
        // Rotate item relative offset around cart center
        const rx = it.body.position.x - this.prevX;
        const rz = it.body.position.z - this.prevZ;
        const nrx = rx * cosY + rz * sinY;
        const nrz = -rx * sinY + rz * cosY;

        it.body.position.x = this.x + nrx;
        it.body.position.z = this.z + nrz;
        it.body.position.y += dy;

        // Rotate quaternion slightly with cart yaw
        const qYaw = new CANNON.Quaternion();
        qYaw.setFromEuler(0, dyaw, 0);
        it.body.quaternion.copy(qYaw.mult(it.body.quaternion));

        // If whipping wildly while sprinting, toss loose items upward slightly so they can fly out!
        if (wobble && Math.random() < dt * 2.4) {
          it.body.velocity.y += 1.3 + Math.random() * 1.4;
          it.body.velocity.x += (Math.random() - 0.5) * 2.8;
          it.body.velocity.z += (Math.random() - 0.5) * 2.8;
        } else {
          // Gentle damping inside crate so stack feels stable during normal pushing
          it.body.velocity.x *= 0.85;
          it.body.velocity.z *= 0.85;
        }
      }
    }

    // Crate tip-forward dump animation
    if (this.dumpActive) {
      this.dumpTimer -= dt;
      if (this.dumpTimer > 0.36) {
        const p = (0.72 - this.dumpTimer) / 0.36;
        this.cratePivot.rotation.x = -p * 1.15;
      } else if (this.dumpTimer > 0) {
        const p = this.dumpTimer / 0.36;
        this.cratePivot.rotation.x = -p * 1.15;
      } else {
        this.cratePivot.rotation.x = 0;
        this.dumpActive = false;
      }
    }

    // Reset frame delta trackers
    this.prevX = this.x;
    this.prevY = this.y;
    this.prevZ = this.z;
    this.prevYaw = this.yaw;
    this.velX = dt > 0 ? dx / dt : 0;
    this.velZ = dt > 0 ? dz / dt : 0;
  }

  getCartItems(items) {
    return items.filter((it) => !it.isHeld && !it.inGofra && !it.isStaticOnShelf && this.isPointInsideCrate(it.body.position));
  }

  serialize(items) {
    const inside = this.getCartItems(items);
    return {
      x: Number(this.x.toFixed(2)),
      y: Number(this.y.toFixed(2)),
      z: Number(this.z.toFixed(2)),
      yaw: Number(this.yaw.toFixed(3)),
      itemCount: inside.length,
      items: inside.slice(0, 6).map((it) => ({
        color: it.def.color,
        broken: it.broken,
      })),
    };
  }
}
