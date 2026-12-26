import * as THREE from "three";
import { createNameplateTexture, createCrateTexture } from "./textures.js";
import { makeMedicMesh } from "./policeCutscene.js";
import { prepareInterior } from "./interior.js";

const targetPosition = new THREE.Vector3();
const boxColor = new THREE.Color();

class RemoteAvatar {
  constructor(scene, data) {
    this.scene = scene;
    this.id = data.id;
    this.name = data.name || "Сборщик";
    this.state = { ...data };
    this.target = { ...data };

    this.group = new THREE.Group();
    const purpleMat = new THREE.MeshStandardMaterial({
      color: data.shirtTint || "#5e1699",
      roughness: 0.72,
    });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xe5bfa0, roughness: 0.65 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.85 });

    // Legs (animated walk swing)
    this.legL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.78, 0.18), purpleMat);
    this.legL.position.set(-0.12, 0.42, 0);
    this.group.add(this.legL);
    this.legR = this.legL.clone();
    this.legR.position.x = 0.12;
    this.group.add(this.legR);

    // Shoes
    const shoeL = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.1, 0.28), shoeMat);
    shoeL.position.set(0, -0.38, -0.05);
    this.legL.add(shoeL);
    this.legR.add(shoeL.clone());

    // Torso in purple WB uniform with iconic white horizontal stripe (photo 2!)
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.58, 0.26), purpleMat);
    torso.position.y = 1.09;
    this.group.add(torso);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.09, 0.27), whiteMat);
    stripe.position.y = 1.24;
    this.group.add(stripe);

    // Head
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.30, 0.28), skinMat);
    head.position.y = 1.56;
    this.group.add(head);

    // Purple WB cap/hair accent
    const hair = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.09, 0.30), new THREE.MeshStandardMaterial({ color: 0x3b2f2f }));
    hair.position.y = 1.71;
    this.group.add(hair);

    // Right arm holding TSD
    this.armR = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.46, 0.13), purpleMat);
    this.armR.position.set(0.30, 1.16, -0.14);
    this.armR.rotation.x = 1.05;
    this.group.add(this.armR);
    const tsd = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.03), new THREE.MeshStandardMaterial({ color: 0x1e2124 }));
    tsd.position.set(0, -0.26, 0.02);
    this.armR.add(tsd);

    // Left arm (swings or carries box)
    this.armL = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.46, 0.13), purpleMat);
    this.armL.position.set(-0.30, 1.12, 0);
    this.group.add(this.armL);

    // Floating nameplate sprite
    this.nameSpriteMat = new THREE.SpriteMaterial({
      map: createNameplateTexture(this.name, `Э${data.floor || 1}`),
      depthTest: true,
    });
    this.nameSprite = new THREE.Sprite(this.nameSpriteMat);
    this.nameSprite.position.y = 2.08;
    this.nameSprite.scale.set(1.25, 0.36, 1);
    this.group.add(this.nameSprite);

    this.scene.add(this.group);

    // Remote red laser beam
    const laserGeo = new THREE.CylinderGeometry(0.005, 0.007, 1, 6, 1, true);
    laserGeo.rotateX(Math.PI * 0.5);
    laserGeo.translate(0, 0, 0.5);
    this.laserBeam = new THREE.Mesh(
      laserGeo,
      new THREE.MeshBasicMaterial({ color: 0xff2222, transparent: true, opacity: 0.72 })
    );
    this.laserBeam.visible = false;
    this.scene.add(this.laserBeam);

    // Remote player's cart visual
    this.cartGroup = new THREE.Group();
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x8a9299, metalness: 0.65, roughness: 0.4 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.05, 1.0), frameMat);
    deck.position.y = 0.38;
    this.cartGroup.add(deck);
    const crate = new THREE.Mesh(
      new THREE.BoxGeometry(0.70, 0.42, 0.88),
      new THREE.MeshStandardMaterial({ map: createCrateTexture("#5a189a", 2), roughness: 0.6 })
    );
    crate.position.y = 0.62;
    this.cartGroup.add(crate);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.05, 0.05), new THREE.MeshStandardMaterial({ color: 0xf05a1a }));
    bar.position.set(0, 1.06, 0.48);
    this.cartGroup.add(bar);
    // Six fixed slots share one draw. Keep the bounds of a full cart when
    // the number of parcels shrinks and grows between state packets.
    this.parcels = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.24, 0.16, 0.24),
      new THREE.MeshStandardMaterial(), 6
    );
    const slot = new THREE.Matrix4();
    for (let i = 0; i < 6; i++) {
      slot.makeTranslation(i % 2 === 0 ? -0.15 : 0.15, 0.86 + Math.floor(i / 2) * 0.13, ((i % 3) - 1) * 0.22);
      this.parcels.setMatrixAt(i, slot);
    }
    this.parcels.computeBoundingSphere();
    this.updateParcels(data.cart?.items);
    this.cartGroup.add(this.parcels);
    this.scene.add(this.cartGroup);
    prepareInterior(this.group, [this.group, this.armL, this.legL, this.legR]);
    prepareInterior(this.cartGroup, [this.cartGroup]);
    this.walkPhase = 0;
    this.deadTimer = 0;
    this.deadElapsed = 0;
    this.deadPos = null;
    this.lastBadgeFloor = data.floor || 1;
  }

  updateParcels(items) {
    const mesh = this.parcels;
    mesh.count = Array.isArray(items) ? Math.min(items.length, mesh.instanceMatrix.count) : 0;
    mesh.visible = mesh.count > 0;
    if (!mesh.visible) return;
    for (let i = 0; i < mesh.count; i++) {
      mesh.setColorAt(i, boxColor.set(items[i]?.broken ? "#dc2626" : items[i]?.color || "#cb11ab"));
    }
    mesh.instanceColor.needsUpdate = true;
  }

  // Most players never use these effects. Build them on first use.
  createMedicTeam() {
    this.medicOrigin = new THREE.Vector3(-15.2, 0, 17.6);
    this.blood = new THREE.Mesh(
      new THREE.CircleGeometry(0.7, 16),
      new THREE.MeshBasicMaterial({ color: 0x8a0808, transparent: true, opacity: 0.85, depthWrite: false })
    );
    this.blood.rotation.x = -Math.PI * 0.5;
    this.blood.visible = false;
    this.scene.add(this.blood);

    // 2 white-coated medics carrying an orange stretcher to remove shot remote players!
    this.medicTeam = new THREE.Group();
    this.medics = [makeMedicMesh(), makeMedicMesh()];
    this.medics[0].position.set(0, 0, -1.25);
    this.medics[1].position.set(0, 0, 1.25);
    this.medics.forEach((m) => this.medicTeam.add(m));
    const stretcher = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 0.10, 2.05),
      new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45 })
    );
    stretcher.position.y = 0.72;
    this.medicTeam.add(stretcher);
    this.medicTeam.visible = false;
    this.scene.add(this.medicTeam);
  }

  markDead() {
    if (this.deadTimer > 0) return;
    if (!this.medicTeam) this.createMedicTeam();
    this.deadElapsed = 0;
    this.deadTimer = 8.4;
    this.deadPos = {
      x: this.state.x,
      y: this.state.y,
      z: this.state.z,
      yaw: this.state.yaw || 0,
    };
    this.laserBeam.visible = false;
    this.group.position.set(this.deadPos.x, this.deadPos.y + 0.22, this.deadPos.z);
    this.group.rotation.y = this.deadPos.yaw;
    this.group.rotation.x = Math.PI * 0.5;
    this.legL.rotation.x = 0;
    this.legR.rotation.x = 0;
    this.armL.rotation.x = 0;
    // Place blood pool directly underneath rotated torso/head!
    const fx = Math.sin(this.deadPos.yaw) * 1.0;
    const fz = Math.cos(this.deadPos.yaw) * 1.0;
    this.blood.position.set(this.deadPos.x + fx, Math.max(0.025, this.deadPos.y + 0.025), this.deadPos.z + fz);
    this.blood.material.opacity = 0.85;
    this.blood.visible = true;

    if (this.deadPos.y < 1.5) {
      this.medicOrigin.set(-15.2, 0, 17.6);
    } else {
      this.medicOrigin.set(this.deadPos.x < 0 ? -12.0 : 12.0, this.deadPos.y, Math.min(14.0, this.deadPos.z + 4.5));
    }
    this.medicTeam.position.copy(this.medicOrigin);
    this.medicTeam.visible = true;
  }

  applyUpdate(st) {
    this.target = { ...this.target, ...st };
    if (st.cart) this.updateParcels(st.cart.items);
    if (st.name && st.name !== this.name) {
      this.name = st.name;
      this.refreshBadge();
    } else if (st.floor && st.floor !== this.lastBadgeFloor) {
      this.lastBadgeFloor = st.floor;
      this.refreshBadge();
    }
  }

  refreshBadge() {
    this.nameSpriteMat.map.dispose();
    this.nameSpriteMat.map = createNameplateTexture(this.name, `Э${this.lastBadgeFloor}`);
    this.nameSpriteMat.needsUpdate = true;
  }

  update(dt) {
    // Freeze shot player completely while medics run in, load onto stretcher, and carry away!
    if (this.deadTimer > 0 && this.deadPos) {
      this.deadTimer -= dt;
      this.deadElapsed += dt;
      this.laserBeam.visible = false;
      const dp = this.deadPos;
      const org = this.medicOrigin;
      const el = this.deadElapsed;

      const animateMedics = (speed) => {
        const ph = el * speed;
        this.medics.forEach((m, i) => {
          m.userData.legL.rotation.x = Math.sin(ph + i * 1.1) * 0.55;
          m.userData.legR.rotation.x = -Math.sin(ph + i * 1.1) * 0.55;
        });
      };

      if (el < 2.4) {
        // Phase 1: Medics rush in from door to fallen corpse
        const p = Math.min(1, el / 2.4);
        const mx = THREE.MathUtils.lerp(org.x, dp.x, p);
        const mz = THREE.MathUtils.lerp(org.z, dp.z, p);
        this.medicTeam.position.set(mx, dp.y, mz);
        this.medicTeam.lookAt(dp.x, dp.y, dp.z);
        animateMedics(11);
        this.group.position.set(dp.x, dp.y + 0.22, dp.z);
        this.group.rotation.x = Math.PI * 0.5;
        this.group.rotation.y = dp.yaw;
      } else if (el < 3.2) {
        // Phase 2: Load victim gently up onto the orange stretcher
        const p = Math.min(1, (el - 2.4) / 0.8);
        this.medicTeam.position.set(dp.x, dp.y, dp.z);
        this.medicTeam.lookAt(org.x, dp.y, org.z);
        this.medics.forEach((m) => {
          m.userData.legL.rotation.x *= 0.8;
          m.userData.legR.rotation.x *= 0.8;
        });
        this.group.position.set(dp.x, dp.y + THREE.MathUtils.lerp(0.22, 0.90, p), dp.z);
        this.group.rotation.x = Math.PI * 0.5;
        this.group.rotation.y = THREE.MathUtils.lerp(dp.yaw, this.medicTeam.rotation.y, p);
        this.blood.material.opacity = 0.85 * (1 - p * 0.45);
      } else {
        // Phase 3: Carry victim on stretcher back out toward the exit door!
        const p = Math.min(1, (el - 3.2) / 4.8);
        const mx = THREE.MathUtils.lerp(dp.x, org.x, p);
        const mz = THREE.MathUtils.lerp(dp.z, org.z, p);
        this.medicTeam.position.set(mx, dp.y, mz);
        this.medicTeam.lookAt(org.x, dp.y, org.z);
        animateMedics(10);
        const carryYaw = this.medicTeam.rotation.y;
        const backX = -Math.sin(carryYaw) * 0.65;
        const backZ = -Math.cos(carryYaw) * 0.65;
        this.group.position.set(mx + backX, dp.y + 0.90, mz + backZ);
        this.group.rotation.x = Math.PI * 0.5;
        this.group.rotation.y = carryYaw;
        this.blood.material.opacity = 0.46 * (1 - p);
      }

      if (this.deadTimer <= 0) {
        this.deadTimer = 0;
        this.deadPos = null;
        this.group.rotation.x = 0;
        this.blood.visible = false;
        this.blood.material.opacity = 0.85;
        this.medicTeam.visible = false;
        // Snap cleanly to victim's latest live server position (foyer respawn!)
        this.state.x = this.target.x;
        this.state.y = this.target.y;
        this.state.z = this.target.z;
        this.state.yaw = this.target.yaw || 0;
        this.group.position.set(this.state.x, this.state.y, this.state.z);
        this.group.rotation.y = this.state.yaw;
      }
      return;
    }

    const k = Math.min(1, dt * 10);
    this.state.x = THREE.MathUtils.lerp(this.state.x, this.target.x, k);
    this.state.y = THREE.MathUtils.lerp(this.state.y, this.target.y, k);
    this.state.z = THREE.MathUtils.lerp(this.state.z, this.target.z, k);
    this.group.position.set(this.state.x, this.state.y, this.state.z);
    // Smooth yaw interpolation
    let dy = (this.target.yaw || 0) - (this.state.yaw || 0);
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    this.state.yaw = (this.state.yaw || 0) + dy * k;
    this.group.rotation.y = this.state.yaw;
    this.group.rotation.x = 0;

    const spd = this.target.walkSpeed || 0;
    if (spd > 0.2) {
      this.walkPhase += dt * Math.min(12, spd * 2.4);
      this.legL.rotation.x = Math.sin(this.walkPhase) * 0.55;
      this.legR.rotation.x = -Math.sin(this.walkPhase) * 0.55;
      this.armL.rotation.x = -Math.sin(this.walkPhase) * 0.4;
    } else {
      this.legL.rotation.x *= 0.8;
      this.legR.rotation.x *= 0.8;
      this.armL.rotation.x *= 0.8;
    }

    // Remote laser beam
    if (this.target.scanning && this.target.laserEnd) {
      const origin = this.laserBeam.position.set(this.state.x, this.state.y + 1.38, this.state.z);
      const end = targetPosition.fromArray(this.target.laserEnd);
      const dist = Math.max(0.1, origin.distanceTo(end));
      this.laserBeam.visible = true;
      this.laserBeam.lookAt(end);
      this.laserBeam.scale.set(1, 1, dist);
    } else {
      this.laserBeam.visible = false;
    }

    // Remote cart interpolation
    if (this.target.cart) {
      const c = this.target.cart;
      this.cartGroup.position.lerp(targetPosition.set(c.x, c.y, c.z), k);
      let cy = (c.yaw || 0) - this.cartGroup.rotation.y;
      while (cy > Math.PI) cy -= Math.PI * 2;
      while (cy < -Math.PI) cy += Math.PI * 2;
      this.cartGroup.rotation.y += cy * k;
    }
  }

  dispose() {
    // Cloned limbs share resources within this avatar. Sprite geometry is
    // shared globally by Three, so only dispose geometry owned by meshes.
    const resources = new Set();
    for (const root of [this.group, this.laserBeam, this.cartGroup, this.blood, this.medicTeam]) {
      if (!root) continue;
      this.scene.remove(root);
      root.traverse(obj => {
        if (obj.isMesh) resources.add(obj.geometry);
        if (obj.isInstancedMesh) resources.add(obj);
        if (!obj.material) return;
        const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const material of materials) {
          if (material.map) resources.add(material.map);
          resources.add(material);
        }
      });
    }
    for (const resource of resources) resource.dispose();
  }
}

export class MultiplayerClient {
  constructor(scene, callbacks = {}) {
    this.scene = scene;
    this.cb = callbacks;
    this.ws = null;
    this.connected = false;
    this.id = null;
    this.name = "Сборщик";
    this.remotes = new Map(); // id -> RemoteAvatar
    this.sendAccum = 0;
  }

  connect() {
    const proto = location.protocol === "https:" ? "wss" : "ws";
    const url = `${proto}://${location.host}/ws`;
    try {
      this.ws = new WebSocket(url);
    } catch {
      return;
    }

    this.ws.onopen = () => {
      this.connected = true;
      if (this.cb.onStatus) this.cb.onStatus(true);
    };

    this.ws.onclose = () => {
      this.connected = false;
      if (this.cb.onStatus) this.cb.onStatus(false);
      // Cleanly try reconnect after 3s
      setTimeout(() => this.connect(), 3000);
    };

    this.ws.onmessage = (ev) => {
      let msg;
      try {
        msg = JSON.parse(ev.data);
      } catch {
        return;
      }
      this.handleMessage(msg);
    };
  }

  handleMessage(msg) {
    if (msg.type === "welcome") {
      this.id = msg.id;
      this.name = msg.player.name;
      // Reconnects can miss leave events. Keep only the current roster.
      const players = msg.players || [];
      const online = new Set(players.map(p => p.id));
      for (const id of this.remotes.keys()) {
        if (!online.has(id)) this.removeRemote(id);
      }
      for (const p of players) this.upsertRemote(p);
      if (this.cb.onWelcome) this.cb.onWelcome(msg);
    } else if (msg.type === "player_join") {
      this.upsertRemote(msg.player);
      if (this.cb.onEvent && msg.event) this.cb.onEvent(msg.event);
      if (this.cb.onRosterChange) this.cb.onRosterChange();
    } else if (msg.type === "player_leave") {
      this.removeRemote(msg.id);
      if (this.cb.onEvent && msg.event) this.cb.onEvent(msg.event);
      if (this.cb.onRosterChange) this.cb.onRosterChange();
    } else if (msg.type === "player_state") {
      const av = this.remotes.get(msg.id);
      if (av) av.applyUpdate(msg.state);
    } else if (msg.type === "player_rename") {
      if (msg.id === this.id) this.name = msg.name;
      const av = this.remotes.get(msg.id);
      if (av) av.applyUpdate({ name: msg.name });
      if (this.cb.onEvent && msg.event) this.cb.onEvent(msg.event);
      if (this.cb.onRosterChange) this.cb.onRosterChange();
    } else if (msg.type === "profile_loaded") {
      if (this.cb.onProfileLoaded && msg.profile) this.cb.onProfileLoaded(msg.profile, msg.name);
    } else if (msg.type === "lift") {
      if (this.cb.onLiftUpdate) this.cb.onLiftUpdate(msg);
    } else if (msg.type === "gofra_update") {
      if (this.cb.onGofraUpdate) this.cb.onGofraUpdate(msg.gofraCounts);
      if (this.cb.onEvent && msg.event) this.cb.onEvent(msg.event);
    } else if (msg.type === "feed_event") {
      if (this.cb.onEvent && msg.event) this.cb.onEvent(msg.event);
    } else if (msg.type === "player_shot") {
      if (msg.targetId !== this.id) {
        const av = this.remotes.get(msg.targetId);
        if (av) av.markDead();
      }
      if (this.cb.onEvent && msg.event) this.cb.onEvent(msg.event);
      if (msg.targetId === this.id && this.cb.onLocalShot) this.cb.onLocalShot();
      if (msg.targetId !== this.id && this.cb.onRemoteShot) this.cb.onRemoteShot(msg);
    } else if (msg.type === "npc_kill") {
      if (this.cb.onEvent && msg.event) this.cb.onEvent(msg.event);
      if (this.cb.onNpcKill) this.cb.onNpcKill(msg);
    } else if (msg.type === "gbr_state") {
      if (this.cb.onGbrState) this.cb.onGbrState(msg);
    }
  }

  upsertRemote(data) {
    if (data.id === this.id) return;
    if (this.remotes.has(data.id)) {
      this.remotes.get(data.id).applyUpdate(data);
    } else {
      this.remotes.set(data.id, new RemoteAvatar(this.scene, data));
    }
  }

  removeRemote(id) {
    this.remotes.get(id)?.dispose();
    this.remotes.delete(id);
  }

  send(payload) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  sendState(state) {
    this.send({ type: "state", ...state });
  }

  getRoster(localState) {
    const list = [
      {
        id: this.id || "local",
        name: this.name,
        floor: localState.floor,
        block: localState.block,
        balance: localState.balance,
        picked: localState.picked,
        broken: localState.broken,
        isSelf: true,
      },
    ];
    for (const av of this.remotes.values()) {
      list.push({
        id: av.id,
        name: av.name,
        floor: av.target.floor || 1,
        block: av.target.block || "АТРИУМ",
        balance: av.target.balance || 0,
        picked: av.target.picked || 0,
        broken: av.target.broken || 0,
        isSelf: false,
      });
    }
    return list;
  }

  update(dt) {
    for (const av of this.remotes.values()) {
      av.update(dt);
    }
  }
}
