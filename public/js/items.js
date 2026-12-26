import * as THREE from "three";
import * as CANNON from "cannon-es";
import {
  createItemTexture,
  createBarcodeStickerTexture,
  createDamageOverlayTexture,
} from "./textures.js";

const itemTexCache = new Map();
const barcodeTexCache = new Map();
let damageOverlayMat = null;

function getItemBaseMat(def) {
  if (!itemTexCache.has(def.sku)) {
    const tex = createItemTexture(def.color, def.accent, def.style, def.name, def.fragility >= 0.65);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: def.style === "polybag" ? 0.32 : 0.72,
      metalness: def.style === "polybag" ? 0.12 : 0.04,
    });
    itemTexCache.set(def.sku, mat);
  }
  return itemTexCache.get(def.sku);
}

function getBarcodeMat(def) {
  if (!barcodeTexCache.has(def.sku)) {
    const tex = createBarcodeStickerTexture(def.sku, def.name, def.fragility >= 0.65);
    barcodeTexCache.set(
      def.sku,
      new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })
    );
  }
  return barcodeTexCache.get(def.sku);
}

function getDamageMat() {
  if (!damageOverlayMat) {
    damageOverlayMat = new THREE.MeshBasicMaterial({
      map: createDamageOverlayTexture(),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
  }
  return damageOverlayMat;
}

export class ItemManager {
  constructor(scene, world, physMats, onImpactCallback, catalogDefs = []) {
    this.scene = scene;
    this.world = world;
    this.physMats = physMats;
    this.onImpactCallback = onImpactCallback;

    this.items = [];
    this.barcodeMeshes = [];
    this.itemMeshes = [];
    this.nextId = 1;
    this.maxLooseItems = 75;

    // Pre-warm ALL item & barcode textures at startup to eliminate lag spikes when scanning!
    this.prewarm(catalogDefs);
  }

  prewarm(defs) {
    if (!defs || !defs.length) return;
    getDamageMat();
    for (const def of defs) {
      getItemBaseMat(def);
      getBarcodeMat(def);
    }
  }

  spawnItem(def, x, y, z, options = {}) {
    // Keep total physics item count healthy for 60 FPS
    if (this.items.length >= this.maxLooseItems) {
      const oldest = this.items.find((it) => !it.inCart && !it.isHeld && !it.isTarget && !it.inGofra && !it.isStaticOnShelf);
      if (oldest) this.removeItem(oldest);
    }

    const [sx, sy, sz] = def.size;
    const id = this.nextId++;

    const grp = new THREE.Group();
    const boxGeo = new THREE.BoxGeometry(sx, sy, sz);
    const baseMat = getItemBaseMat(def);
    const mesh = new THREE.Mesh(boxGeo, baseMat);
    mesh.userData = { isItem: true, itemId: id };
    grp.add(mesh);

    // Barcode sticker placed on a chosen face (default random so player rotates in hand!)
    const faces = ["+x", "-x", "+y", "-y", "+z", "-z"];
    const face = options.stickerFace || faces[Math.floor(Math.random() * faces.length)];
    const stickerW = Math.min(0.16, (face.includes("x") ? sz : sx) * 0.82);
    const stickerH = Math.min(0.10, (face.includes("y") ? sz : sy) * 0.82);
    const sticker = new THREE.Mesh(
      new THREE.PlaneGeometry(Math.max(0.085, stickerW), Math.max(0.055, stickerH)),
      getBarcodeMat(def)
    );
    const eps = 0.004;
    if (face === "+z") {
      sticker.position.set(0, 0, sz * 0.5 + eps);
    } else if (face === "-z") {
      sticker.position.set(0, 0, -sz * 0.5 - eps);
      sticker.rotation.y = Math.PI;
    } else if (face === "+x") {
      sticker.position.set(sx * 0.5 + eps, 0, 0);
      sticker.rotation.y = Math.PI * 0.5;
    } else if (face === "-x") {
      sticker.position.set(-sx * 0.5 - eps, 0, 0);
      sticker.rotation.y = -Math.PI * 0.5;
    } else if (face === "+y") {
      sticker.position.set(0, sy * 0.5 + eps, 0);
      sticker.rotation.x = -Math.PI * 0.5;
    } else {
      sticker.position.set(0, -sy * 0.5 - eps, 0);
      sticker.rotation.x = Math.PI * 0.5;
    }
    sticker.userData = { isItemBarcode: true, itemId: id };
    grp.add(sticker);

    // Verified green glow border (hidden until scanned correctly)
    const okFrame = new THREE.Mesh(
      new THREE.BoxGeometry(sx + 0.025, sy + 0.025, sz + 0.025),
      new THREE.MeshBasicMaterial({ color: 0x22c55e, wireframe: true, transparent: true, opacity: 0.9 })
    );
    okFrame.visible = false;
    grp.add(okFrame);

    // Damage / crack overlay mesh (hidden until cracked/broken)
    const dmgOverlay = new THREE.Mesh(
      new THREE.BoxGeometry(sx + 0.012, sy + 0.012, sz + 0.012),
      getDamageMat()
    );
    dmgOverlay.visible = false;
    grp.add(dmgOverlay);

    grp.position.set(x, y, z);
    this.scene.add(grp);

    // Physics rigid body (starts kinematic if placed neatly on shelf so it never jitters before grabbing!)
    const isKinematic = Boolean(options.startStaticOnShelf);
    const body = new CANNON.Body({
      mass: isKinematic ? 0 : def.mass,
      material: this.physMats.cardboard,
      linearDamping: 0.12,
      angularDamping: 0.25,
    });
    body.addShape(new CANNON.Box(new CANNON.Vec3(sx * 0.5, sy * 0.5, sz * 0.5)));
    body.position.set(x, y, z);
    if (options.rotY) {
      body.quaternion.setFromEuler(0, options.rotY, 0);
    }
    if (isKinematic) {
      body.type = CANNON.Body.KINEMATIC;
      body.mass = 0;
      body.updateMassProperties();
    }

    const item = {
      id,
      def,
      group: grp,
      mesh,
      sticker,
      okFrame,
      dmgOverlay,
      body,
      spawnedAt: performance.now(),
      cellCode: options.cellCode || null,
      isTarget: Boolean(options.isTarget),
      isHeld: false,
      isStaticOnShelf: isKinematic,
      scannedOk: false,
      inCart: false,
      inGofra: false,
      broken: false,
      damage: 0,
      lastHitAt: 0,
      settledInCart: false,
    };

    body.addEventListener("collide", (e) => {
      if (item.isHeld || item.isStaticOnShelf) return;
      const now = performance.now();
      if (now - item.spawnedAt < 450) return;
      if (now - item.lastHitAt < 180) return;
      const impact = Math.abs(e.contact.getImpactVelocityAlongNormal());
      if (impact < 1.2) return;
      item.lastHitAt = now;
      if (this.onImpactCallback) this.onImpactCallback(item, impact);
    });

    this.world.addBody(body);
    this.items.push(item);
    this.itemMeshes.push(mesh);
    this.barcodeMeshes.push(sticker);

    return item;
  }

  wakeItemPhysics(item) {
    if (!item.isStaticOnShelf) return;
    item.isStaticOnShelf = false;
    item.body.type = CANNON.Body.DYNAMIC;
    item.body.mass = item.def.mass;
    item.body.updateMassProperties();
    item.body.wakeUp();
  }

  getItemById(id) {
    return this.items.find((it) => it.id === id) || null;
  }

  markScannedOk(item) {
    item.scannedOk = true;
    item.okFrame.visible = true;
  }

  markBroken(item) {
    if (item.broken) return;
    item.broken = true;
    item.damage = 1;
    item.dmgOverlay.visible = true;
    item.okFrame.visible = false;
    // Slight crushed look
    item.mesh.scale.set(1.06, 0.84, 1.05);
    item.mesh.rotation.z = 0.08;
  }

  showCracked(item) {
    item.dmgOverlay.visible = true;
  }

  removeItem(item) {
    const idx = this.items.indexOf(item);
    if (idx === -1) return;
    this.items.splice(idx, 1);
    const mi = this.itemMeshes.indexOf(item.mesh);
    if (mi !== -1) this.itemMeshes.splice(mi, 1);
    const bi = this.barcodeMeshes.indexOf(item.sticker);
    if (bi !== -1) this.barcodeMeshes.splice(bi, 1);
    this.scene.remove(item.group);
    this.world.removeBody(item.body);
  }

  clearCellItems(cellCode) {
    const toRemove = this.items.filter(
      (it) => it.cellCode === cellCode && !it.isHeld && !it.inCart && !it.inGofra && !it.scannedOk
    );
    toRemove.forEach((it) => this.removeItem(it));
  }

  syncVisuals() {
    for (const it of this.items) {
      if (it.isHeld) continue;
      it.group.position.copy(it.body.position);
      it.group.quaternion.copy(it.body.quaternion);
    }
  }
}
