import * as THREE from "three";
import { addContactShadow } from "./interior.js";
import { WAREHOUSE, FLOOR_H } from "./config.js";
import { hasShelfLineOfSight, RACK_X_BANDS, RACK_Z_MIN, RACK_Z_MAX } from "./cameras.js";
import {
  createFaceTexture,
  createNameplateTexture,
  createSpeechBubbleTexture,
  createSignTexture,
} from "./textures.js";

function createDeadFaceTexture(skin = "#e5bfa0") {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const g = c.getContext("2d");
  g.fillStyle = skin;
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = "#18181b";
  g.lineWidth = 8;
  // Left X eye
  g.beginPath(); g.moveTo(24, 42); g.lineTo(48, 66); g.stroke();
  g.beginPath(); g.moveTo(48, 42); g.lineTo(24, 66); g.stroke();
  // Right X eye
  g.beginPath(); g.moveTo(80, 42); g.lineTo(104, 66); g.stroke();
  g.beginPath(); g.moveTo(104, 42); g.lineTo(80, 66); g.stroke();
  // Dead open mouth + tongue
  g.fillStyle = "#3f1d1d";
  g.fillRect(42, 86, 44, 18);
  g.fillStyle = "#ef4444";
  g.beginPath(); g.arc(72, 102, 10, 0, Math.PI); g.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBloodPool() {
  const m = new THREE.Mesh(
    new THREE.CircleGeometry(0.72, 18),
    new THREE.MeshBasicMaterial({ color: 0x8a0808, transparent: true, opacity: 0.88, depthWrite: false })
  );
  m.rotation.x = -Math.PI * 0.5;
  m.position.y = 0.025;
  m.visible = false;
  return m;
}

const GBR_QUOTES = [
  "БЛЯ, ТЫ ЧЁ ТВОРИШЬ?! ИДИ СЮДА!",
  "СУКА, РУКИ ИЗ ЖОПЫ! КО МНЕ БЫСТРО!",
  "ЁБ ТВОЮ МАТЬ, ЧЁ ШВЫРЯЕШЬ?!",
  "АХУЕЛ ЧТО ЛИ?! ПОДОЙДИ СЮДА!",
  "ПИЗДЕЦ ТОВАРУ! К СТОЛУ, БЫСТРО!",
];

function makeHead(mood, skin, hairColor, style = "short") {
  const grp = new THREE.Group();
  const faceMat = new THREE.MeshStandardMaterial({ map: createFaceTexture(mood, skin), roughness: 0.6 });
  const skinMat = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.65 });
  // The face (-Z) can change independently. Render the other five sides together.
  const headGeo = new THREE.BoxGeometry(0.28, 0.30, 0.28);
  headGeo.clearGroups();
  headGeo.addGroup(0, 30, 0);
  headGeo.addGroup(30, 6, 1);
  const head = new THREE.Mesh(headGeo, [skinMat, faceMat]);
  head.userData = { liveFaceMat: faceMat, deadFaceMat: new THREE.MeshStandardMaterial({ map: createDeadFaceTexture(skin), roughness: 0.7 }) };
  grp.add(head);
  grp.userData.headMesh = head;

  const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.8 });
  const capHair = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.10, 0.30), hairMat);
  capHair.position.y = 0.14;
  grp.add(capHair);

  if (style === "ponytail") {
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.10), hairMat);
    back.position.set(0, 0.02, 0.14);
    grp.add(back);
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.045, 0.24, 8), hairMat);
    tail.position.set(0, -0.10, 0.20);
    tail.rotation.x = 0.35;
    grp.add(tail);
  } else if (style === "spiky") {
    // Blond bangs & spiky crown for Rafael
    const bang = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.08, 0.10), hairMat);
    bang.position.set(0, 0.12, -0.14);
    bang.rotation.x = -0.25;
    grp.add(bang);
  } else if (style === "cap") {
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.035, 0.16), hairMat);
    visor.position.set(0, 0.10, -0.18);
    grp.add(visor);
  }
  return grp;
}

function addNameSprite(parent, name, sub = "", y = 2.08) {
  const mat = new THREE.SpriteMaterial({ map: createNameplateTexture(name, sub), depthTest: true });
  const sp = new THREE.Sprite(mat);
  sp.position.y = y;
  sp.scale.set(0.98, 0.28, 1);
  parent.add(sp);
  return sp;
}

export class WarehouseNPCs {
  constructor(scene) {
    this.scene = scene;
    this.supervisors = []; // { name, group, phase, clawParts? }
    this.buildSupervisorTeam();
    this.buildGBR();
  }

  // 3 iconic characters behind "СТОЛ СТАРШИХ": Анжела, Рафаэль, Клешня!
  buildSupervisorTeam() {
    const desk = WAREHOUSE.supervisorDesk;
    const purpleMat = new THREE.MeshStandardMaterial({ color: 0x5e1699, roughness: 0.72 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 });
    const blackVestMat = new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.55, metalness: 0.15 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.85 });
    const clawRedMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.32, metalness: 0.2 });
    const clawDarkMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.38 });

    // 1. АНЖЕЛА — stouter ("крупненькая"), WB uniform + black vest!
    {
      const g = new THREE.Group();
      g.position.set(desk.x - 1.05, 0, desk.z + 1.05);
      const shadow = addContactShadow(g, 1.65, 1.32);

      // Wider legs
      for (const sx of [-0.15, 0.15]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.74, 0.24), purpleMat);
        leg.position.set(sx, 0.40, 0);
        g.add(leg);
        const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.10, 0.32), shoeMat);
        shoe.position.set(sx, 0.05, -0.05);
        g.add(shoe);
      }

      // Fuller torso in WB purple + white stripe
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.64, 0.42), purpleMat);
      torso.position.y = 1.08;
      g.add(torso);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.69, 0.08, 0.43), whiteMat);
      stripe.position.y = 1.24;
      g.add(stripe);

      // Black sleeveless puffer vest worn OVER the WB uniform!
      const vestL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.56, 0.46), blackVestMat);
      vestL.position.set(-0.23, 1.06, 0);
      g.add(vestL);
      const vestR = vestL.clone();
      vestR.position.x = 0.23;
      g.add(vestR);
      const vestBack = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.56, 0.10), blackVestMat);
      vestBack.position.set(0, 1.06, 0.18);
      g.add(vestBack);
      const collar = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.10, 0.38), blackVestMat);
      collar.position.set(0, 1.38, 0.02);
      g.add(collar);

      // Sleeves (arms)
      for (const sx of [-0.42, 0.42]) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.50, 0.17), purpleMat);
        arm.position.set(sx, 1.08, -0.08);
        arm.rotation.x = 0.35;
        g.add(arm);
      }

      const head = makeHead("bossy", "#f0c8a8", "#3b2314", "ponytail");
      head.position.y = 1.56;
      g.add(head);
      addNameSprite(g, "Анжела", "СТАРШАЯ", 2.04);
      const blood = makeBloodPool();
      blood.position.set(g.position.x, 0.025, g.position.z - 0.55);
      this.scene.add(blood);

      this.scene.add(g);
      this.supervisors.push({ name: "Анжела", group: g, shadow, head, blood, deadTimer: 0, basePos: g.position.clone(), phase: 0.2 });
    }

    // 2. РАФАЭЛЬ — blond ("белобрысый"), grumpy angry face!
    {
      const g = new THREE.Group();
      g.position.set(desk.x + 0.0, 0, desk.z + 1.15);
      const shadow = addContactShadow(g, 1.4, 1.18);

      for (const sx of [-0.11, 0.11]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.78, 0.18), purpleMat);
        leg.position.set(sx, 0.42, 0);
        g.add(leg);
        const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.10, 0.28), shoeMat);
        shoe.position.set(sx, 0.05, -0.05);
        g.add(shoe);
      }
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.58, 0.26), purpleMat);
      torso.position.y = 1.09;
      g.add(torso);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.09, 0.27), whiteMat);
      stripe.position.y = 1.24;
      g.add(stripe);

      // Grumpy crossed arms
      const armL = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.44, 0.13), purpleMat);
      armL.position.set(-0.22, 1.06, -0.14);
      armL.rotation.set(0.85, 0, 0.55);
      g.add(armL);
      const armR = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.44, 0.13), purpleMat);
      armR.position.set(0.22, 1.06, -0.14);
      armR.rotation.set(0.85, 0, -0.55);
      g.add(armR);

      // Pale blond spiky hair (#f5e6a8) + angry face!
      const head = makeHead("angry", "#e8c4a6", "#f2df99", "spiky");
      head.position.y = 1.56;
      g.add(head);
      addNameSprite(g, "Рафаэль", "НЕДОВОЛЬНЫЙ", 2.28);
      const blood = makeBloodPool();
      blood.position.set(g.position.x, 0.025, g.position.z - 0.55);
      this.scene.add(blood);

      this.scene.add(g);
      this.supervisors.push({ name: "Рафаэль", group: g, shadow, head, blood, deadTimer: 0, basePos: g.position.clone(), phase: 1.6 });
    }

    // 3. КЛЕШНЯ — big red articulated crab claw instead of his right hand!
    {
      const g = new THREE.Group();
      g.position.set(desk.x + 1.05, 0, desk.z + 1.05);
      const shadow = addContactShadow(g, 1.4, 1.18);

      for (const sx of [-0.11, 0.11]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.78, 0.18), purpleMat);
        leg.position.set(sx, 0.42, 0);
        g.add(leg);
        const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.10, 0.28), shoeMat);
        shoe.position.set(sx, 0.05, -0.05);
        g.add(shoe);
      }
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.58, 0.26), purpleMat);
      torso.position.y = 1.09;
      g.add(torso);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.09, 0.27), whiteMat);
      stripe.position.y = 1.24;
      g.add(stripe);

      // Left arm normal
      const armL = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.46, 0.13), purpleMat);
      armL.position.set(-0.30, 1.12, 0);
      g.add(armL);

      // Right arm replaced with giant RED CRAB CLAW ("клешня")!
      // Note: facing -Z (toward atrium), character's RIGHT side is +X!
      const clawArm = new THREE.Group();
      clawArm.position.set(0.32, 1.24, -0.06);
      const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.34, 10), purpleMat);
      upperArm.position.set(0, -0.10, -0.12);
      upperArm.rotation.x = 1.05;
      clawArm.add(upperArm);

      const clawBase = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.22), clawRedMat);
      clawBase.position.set(0.02, -0.18, -0.34);
      clawArm.add(clawBase);

      // Top & bottom articulated pincers!
      const pincerTop = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.30, 8), clawRedMat);
      pincerTop.rotation.x = -Math.PI * 0.5 + 0.18;
      pincerTop.position.set(0.02, -0.10, -0.52);
      clawArm.add(pincerTop);

      const pincerBot = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.24, 8), clawDarkMat);
      pincerBot.rotation.x = -Math.PI * 0.5 - 0.22;
      pincerBot.position.set(0.02, -0.24, -0.50);
      clawArm.add(pincerBot);

      g.add(clawArm);

      const head = makeHead("neutral", "#e2b895", "#2d2520", "short");
      head.position.y = 1.56;
      g.add(head);
      addNameSprite(g, "Клешня", "СТАРШИЙ", 2.04);
      const blood = makeBloodPool();
      blood.position.set(g.position.x, 0.025, g.position.z - 0.55);
      this.scene.add(blood);

      this.scene.add(g);
      this.supervisors.push({
        name: "Клешня",
        group: g,
        shadow,
        head,
        blood,
        deadTimer: 0,
        basePos: g.position.clone(),
        clawTop: pincerTop,
        clawBot: pincerBot,
        phase: 2.9,
      });
    }
  }

  // Patrolling ГБР Security Guard walking across floors AND climbing the stairs!
  buildGBR() {
    const g = new THREE.Group();
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x161b26, roughness: 0.72 });
    const vestMat = new THREE.MeshStandardMaterial({ color: 0x111317, roughness: 0.55 });
    const hiVisMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.8 });

    this.gbrShadow = addContactShadow(g, 1.4, 1.18);

    this.gbrLegL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.78, 0.18), darkMat);
    this.gbrLegL.position.set(-0.11, 0.42, 0);
    g.add(this.gbrLegL);
    this.gbrLegR = this.gbrLegL.clone();
    this.gbrLegR.position.x = 0.11;
    g.add(this.gbrLegR);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.10, 0.29), shoeMat);
    shoe.position.set(0, -0.38, -0.05);
    this.gbrLegL.add(shoe);
    this.gbrLegR.add(shoe.clone());

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.60, 0.29), vestMat);
    torso.position.y = 1.10;
    g.add(torso);

    // Yellow reflective ГБР stripes & back/front patch
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.51, 0.06, 0.30), hiVisMat);
    stripe.position.y = 1.00;
    g.add(stripe);
    const patchTex = createSignTexture("ГБР", "", "#111317", "#facc15", "#facc15");
    const patchMat = new THREE.MeshBasicMaterial({ map: patchTex });
    const pF = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.14), patchMat);
    pF.position.set(0, 1.22, -0.15);
    pF.rotation.y = Math.PI;
    g.add(pF);
    const pB = pF.clone();
    pB.position.z = 0.15;
    pB.rotation.y = 0;
    g.add(pB);

    this.gbrArmL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.48, 0.14), darkMat);
    this.gbrArmL.position.set(-0.32, 1.12, 0);
    g.add(this.gbrArmL);
    this.gbrArmR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.48, 0.14), darkMat);
    this.gbrArmR.position.set(0.32, 1.12, 0);
    g.add(this.gbrArmR);

    const head = makeHead("gbr", "#deb28e", "#111827", "cap");
    head.position.y = 1.58;
    g.add(head);
    addNameSprite(g, "ГБР", "ОХРАНА", 2.06);

    // Speech bubble (hidden until catches player breaking an item!)
    this.gbrBubbleMat = new THREE.SpriteMaterial({
      map: createSpeechBubbleTexture(GBR_QUOTES[0]),
      transparent: true,
      depthTest: false,
    });
    this.gbrBubble = new THREE.Sprite(this.gbrBubbleMat);
    this.gbrBubble.position.y = 2.66;
    this.gbrBubble.scale.set(2.45, 0.78, 1);
    this.gbrBubble.visible = false;
    g.add(this.gbrBubble);

    // Multi-floor patrol route walking atrium -> Stair 1 -> Floor 2 -> Stair 2 -> Floor 3 -> and back down!
    const s1x = (WAREHOUSE.stair1.minX + WAREHOUSE.stair1.maxX) * 0.5;
    const s2z = (WAREHOUSE.stair2.minZ + WAREHOUSE.stair2.maxZ) * 0.5;
    this.gbrWaypoints = [
      // Ground floor patrol
      new THREE.Vector3(5.0, 0, 14.5),
      new THREE.Vector3(0.0, 0, 12.6),
      new THREE.Vector3(-5.0, 0, 13.5),
      new THREE.Vector3(-10.5, 0, 16.5),
      // Climb Stair 1 (E1 -> E2)
      new THREE.Vector3(s1x, 0, 16.2),
      new THREE.Vector3(s1x, FLOOR_H, 10.2),
      // Floor 2 cross-aisle patrol
      new THREE.Vector3(s1x, FLOOR_H, 5.2),
      new THREE.Vector3(-4.5, FLOOR_H, 5.0),
      new THREE.Vector3(4.5, FLOOR_H, 5.0),
      new THREE.Vector3(-4.5, FLOOR_H, 5.0),
      new THREE.Vector3(-12.0, FLOOR_H, 5.2),
      // Climb Stair 2 (E2 -> E3)
      new THREE.Vector3(-12.0, FLOOR_H, s2z),
      new THREE.Vector3(-11.6, FLOOR_H, s2z),
      new THREE.Vector3(-5.6, FLOOR_H * 2, s2z),
      new THREE.Vector3(-4.5, FLOOR_H * 2, s2z),
      // Floor 3 patrol
      new THREE.Vector3(-4.5, FLOOR_H * 2, 5.2),
      new THREE.Vector3(5.5, FLOOR_H * 2, 5.2),
      new THREE.Vector3(-4.5, FLOOR_H * 2, 5.2),
    ];

    this.gbrGroup = g;
    this.gbrGroup.position.copy(this.gbrWaypoints[0]);
    this.gbrWpIdx = 1;
    this.gbrDir = 1; // +1 forward, -1 reverse down stairs
    this.gbrSpeed = 2.15;
    this.gbrWalkPhase = 0;
    this.gbrYellTimer = 0;
    this.gbrLookTarget = null;
    this.gbrDragging = false;
    this.gbrDragRoute = [];
    this.gbrDragIdx = 0;
    this.gbrOnDragArrive = null;
    this.gbrHead = head;
    this.gbrDeadTimer = 0;
    this.gbrDeadState = "alive";
    this.gbrCurrentBubble = "";
    this.gbrLastPanic = false;
    this.gbrLastWalkSpeed = 0;
    this.remoteGBR = null;
    this.remoteGBRTime = 0;
    this.gbrBlood = makeBloodPool();
    this.scene.add(this.gbrBlood);
    this.scene.add(g);

    // Collect shootable target meshes for pistol raycasting!
    this.shootableMeshes = [];
    this.supervisors.forEach((sup) => {
      sup.group.traverse((obj) => {
        if (obj.isMesh && obj !== sup.shadow) {
          obj.userData.npcTarget = { type: "supervisor", obj: sup };
          this.shootableMeshes.push(obj);
        }
      });
    });
    this.gbrGroup.traverse((obj) => {
      if (obj.isMesh && obj !== this.gbrShadow) {
        obj.userData.npcTarget = { type: "gbr" };
        this.shootableMeshes.push(obj);
      }
    });
  }

  killSupervisor(sup) {
    if (sup.deadState && sup.deadState !== "alive") return false;
    sup.deadState = "lying";
    sup.deadTimer = 0;
    // +PI/2 puts feet near desk & torso/head toward +Z — clear of the back wall!
    sup.group.rotation.x = Math.PI * 0.5;
    sup.shadow.visible = false;
    sup.group.rotation.y = 0;
    sup.group.position.set(sup.basePos.x, 0.22, sup.basePos.z + 0.65);
    const hm = sup.head.userData.headMesh;
    if (hm) hm.material[1] = hm.userData.deadFaceMat;
    // Blood pool centered dead-on underneath torso & head!
    sup.blood.position.set(sup.basePos.x, 0.025, sup.basePos.z + 1.82);
    sup.blood.material.opacity = 0.88;
    sup.blood.visible = true;
    return true;
  }

  killSupervisorByName(name) {
    const sup = this.supervisors.find((s) => s.name === name);
    if (sup) return this.killSupervisor(sup);
    return false;
  }

  // Returns true while ANY supervisor is dead (1.5 min no-fines window!)
  hasDeadSupervisor() {
    return this.supervisors.some((s) => s.deadState && s.deadState !== "alive");
  }

  killGBR() {
    if (this.gbrDeadState && this.gbrDeadState !== "alive") return false;
    this.gbrDeadState = "lying";
    this.gbrDeadTimer = 0;
    this.gbrDragging = false;
    this.gbrBubble.visible = false;
    this.gbrCurrentBubble = "";
    this.gbrGroup.rotation.x = Math.PI * 0.5;
    this.gbrShadow.visible = false;
    const gx = this.gbrGroup.position.x;
    const gz = this.gbrGroup.position.z;
    const gy = this.gbrGroup.position.y;
    this.gbrGroup.position.y = gy + 0.22;
    const hm = this.gbrHead.userData.headMesh;
    if (hm) hm.material[1] = hm.userData.deadFaceMat;
    // Align blood directly beneath torso along rotated forward vector
    const fwdZ = Math.cos(this.gbrGroup.rotation.y) * 1.1;
    const fwdX = Math.sin(this.gbrGroup.rotation.y) * 1.1;
    this.gbrBlood.position.set(gx + fwdX, Math.max(0.025, gy + 0.025), gz + fwdZ);
    this.gbrBlood.material.opacity = 0.88;
    this.gbrBlood.visible = true;
    return true;
  }

  // Fast-forward dead NPCs for late-joining multiplayer clients
  applyInitialNpcDead(elapsedMap = {}) {
    for (const [key, elapsedRaw] of Object.entries(elapsedMap)) {
      const elapsed = Math.max(0, Number(elapsedRaw) || 0);
      if (key.startsWith("supervisor:")) {
        const name = key.slice("supervisor:".length);
        const sup = this.supervisors.find((s) => s.name === name);
        if (sup && elapsed < 90.0 && this.killSupervisor(sup)) {
          sup.deadTimer = elapsed;
          if (elapsed >= 38.0) {
            sup.deadState = "waiting";
            sup.group.visible = false;
            sup.blood.visible = false;
          } else if (elapsed >= 30.0) {
            sup.deadState = "sinking";
            const p = (elapsed - 30.0) / 8.0;
            sup.group.position.y = 0.22 - p * 0.85;
            sup.blood.material.opacity = 0.88 * (1 - p);
          }
        }
      } else if (key === "gbr" && elapsed < 55.0) {
        if (this.killGBR()) {
          this.gbrDeadTimer = elapsed;
          if (elapsed >= 38.0) {
            this.gbrDeadState = "waiting";
            this.gbrGroup.visible = false;
            this.gbrBlood.visible = false;
          } else if (elapsed >= 30.0) {
            this.gbrDeadState = "sinking";
            const p = (elapsed - 30.0) / 8.0;
            this.gbrGroup.position.y = Math.max(-0.8, 0.22 - p * 0.9);
            this.gbrBlood.material.opacity = 0.88 * (1 - p);
          }
        }
      }
    }
  }

  getGBRState() {
    return {
      x: Number(this.gbrGroup.position.x.toFixed(2)),
      y: Number(this.gbrGroup.position.y.toFixed(2)),
      z: Number(this.gbrGroup.position.z.toFixed(2)),
      yaw: Number(this.gbrGroup.rotation.y.toFixed(3)),
      walkSpeed: Number((this.gbrLastWalkSpeed || 0).toFixed(2)),
      panic: Boolean(this.gbrLastPanic),
      deadState: this.gbrDeadState || "alive",
      bubbleText: this.gbrBubble.visible ? (this.gbrCurrentBubble || "") : "",
    };
  }

  applyRemoteGBRState(st) {
    this.remoteGBR = st;
    this.remoteGBRTime = performance.now();
  }

  // Returns quote string if ГБР saw the break WITH strict rack/wall LOS (no seeing through shelves!)
  notifyItemBreak(itemPos, playerPos) {
    if (this.gbrDragging || (this.gbrDeadState && this.gbrDeadState !== "alive")) return null;
    const gp = this.gbrGroup.position;
    const sameFloor = Math.abs(gp.y - playerPos.y) < 2.2;
    const dist = Math.hypot(gp.x - itemPos.x, gp.z - itemPos.z);
    if (!sameFloor || dist > 13.5) return null;
    if (!hasShelfLineOfSight(gp.x, gp.z, itemPos.x, itemPos.z)) return null;

    const quote = GBR_QUOTES[Math.floor(Math.random() * GBR_QUOTES.length)];
    this.showBubble(quote, 5.2);
    this.gbrLookTarget = playerPos.clone();
    return quote;
  }

  // Returns true if ГБР currently sees player holding a contraband boost in hand!
  canSeePlayer(playerPos) {
    if (this.gbrDragging || (this.gbrDeadState && this.gbrDeadState !== "alive") || this.gbrYellTimer > 0) return false;
    const gp = this.gbrGroup.position;
    if (Math.abs(gp.y - playerPos.y) >= 2.2) return false;
    const dist = Math.hypot(gp.x - playerPos.x, gp.z - playerPos.z);
    if (dist > 11.5) return false;
    return hasShelfLineOfSight(gp.x, gp.z, playerPos.x, playerPos.z);
  }

  showBubble(text, dur = 4.5) {
    if (this.gbrCurrentBubble !== text) {
      this.gbrBubbleMat.map.dispose();
      this.gbrBubbleMat.map = createSpeechBubbleTexture(text);
      this.gbrBubbleMat.needsUpdate = true;
      this.gbrCurrentBubble = text;
    }
    this.gbrBubble.visible = true;
    this.gbrYellTimer = dur;
  }

  // Triggered when player tells ГБР to fuck off!
  // Builds route from player's current floor down the stairs straight to СТОЛ СТАРШИХ!
  startDragToDesk(playerPos, onArrive) {
    const s1x = (WAREHOUSE.stair1.minX + WAREHOUSE.stair1.maxX) * 0.5;
    const s2z = (WAREHOUSE.stair2.minZ + WAREHOUSE.stair2.maxZ) * 0.5;
    const desk = WAREHOUSE.supervisorDesk;

    this.gbrGroup.position.set(playerPos.x, playerPos.y, playerPos.z);
    const route = [];
    const py = playerPos.y;

    if (py >= FLOOR_H * 2 - 0.8) {
      route.push(new THREE.Vector3(-4.5, FLOOR_H * 2, 5.2));
      route.push(new THREE.Vector3(-4.5, FLOOR_H * 2, s2z));
      route.push(new THREE.Vector3(-5.6, FLOOR_H * 2, s2z));
      route.push(new THREE.Vector3(-11.6, FLOOR_H, s2z));
      route.push(new THREE.Vector3(-12.0, FLOOR_H, 5.2));
      route.push(new THREE.Vector3(s1x, FLOOR_H, 10.2));
      route.push(new THREE.Vector3(s1x, 0, 16.2));
    } else if (py >= FLOOR_H - 0.8) {
      route.push(new THREE.Vector3(s1x, FLOOR_H, 5.2));
      route.push(new THREE.Vector3(s1x, FLOOR_H, 10.2));
      route.push(new THREE.Vector3(s1x, 0, 16.2));
    }
    route.push(new THREE.Vector3(desk.x, 0, desk.z - 2.0));

    this.gbrDragRoute = route;
    this.gbrDragIdx = 0;
    this.gbrDragging = true;
    this.gbrOnDragArrive = onArrive;
    this.showBubble("АХ ТЫ СУКА! ЗА УШИ К СТАРШИМ!", 18.0);
  }

  getDragPlayerPos() {
    // Player is dragged right behind/beside ГБР!
    const gp = this.gbrGroup.position;
    const yaw = this.gbrGroup.rotation.y;
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);
    const backX = Math.sin(yaw);
    const backZ = Math.cos(yaw);
    return {
      x: gp.x + rightX * 0.48 + backX * 0.52,
      y: gp.y,
      z: gp.z + rightZ * 0.48 + backZ * 0.52,
      lookX: gp.x,
      lookY: gp.y + 1.55,
      lookZ: gp.z,
    };
  }

  update(dt, t, playerPos = null, panicMode = false, useRemoteGBR = false) {
    this.gbrLastPanic = false;
    this.gbrLastWalkSpeed = 0;
    // Supervisor lifecycle: lying on back (0-30s) -> sinking into floor (30-38s) -> away (38-90s) -> walk back from locker door!
    for (const sup of this.supervisors) {
      if (!sup.deadState) sup.deadState = "alive";

      if (sup.deadState === "lying") {
        sup.deadTimer += dt;
        if (sup.deadTimer >= 30.0) sup.deadState = "sinking";
        continue;
      }
      if (sup.deadState === "sinking") {
        sup.deadTimer += dt;
        const p = Math.min(1, (sup.deadTimer - 30.0) / 8.0);
        sup.group.position.y = 0.22 - p * 0.85;
        sup.blood.material.opacity = 0.88 * (1 - p);
        if (p >= 1) {
          sup.group.visible = false;
          sup.blood.visible = false;
          sup.deadState = "waiting";
        }
        continue;
      }
      if (sup.deadState === "waiting") {
        sup.deadTimer += dt;
        if (sup.deadTimer >= 90.0) {
          // Spawn at locker-room door and walk back to their exact spot behind the desk!
          sup.deadState = "returning";
          sup.group.visible = true;
          sup.group.rotation.x = 0;
          sup.shadow.visible = true;
          sup.group.position.set(-15.2, 0, 17.6);
          const hm = sup.head.userData.headMesh;
          if (hm) hm.material[1] = hm.userData.liveFaceMat;
        }
        continue;
      }
      if (sup.deadState === "returning") {
        const cur = sup.group.position;
        const dx = sup.basePos.x - cur.x;
        const dz = sup.basePos.z - cur.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.2) {
          cur.copy(sup.basePos);
          sup.group.rotation.y = 0;
          sup.deadState = "alive";
          sup.deadTimer = 0;
        } else {
          const step = Math.min(dist, 2.4 * dt);
          cur.x += (dx / dist) * step;
          cur.z += (dz / dist) * step;
          cur.y = Math.abs(Math.sin(t * 7.5 + sup.phase)) * 0.04;
          sup.group.rotation.y = Math.atan2(-dx, -dz);
        }
        continue;
      }

      sup.group.position.y = Math.sin(t * 2.0 + sup.phase) * 0.014;
      sup.shadow.position.y = 0.012 - sup.group.position.y;
      sup.head.rotation.y = Math.sin(t * 0.9 + sup.phase) * 0.22;
      if (sup.clawTop && sup.clawBot) {
        const snap = Math.abs(Math.sin(t * 3.1)) * 0.22;
        sup.clawTop.rotation.x = -Math.PI * 0.5 + 0.14 + snap;
        sup.clawBot.rotation.x = -Math.PI * 0.5 - 0.14 - snap * 0.7;
      }
    }

    // ГБР dead lifecycle: lying (0-30s) -> sinking (30-38s) -> away (38-55s) -> walks IN from locker-room door!
    if (!this.gbrDeadState) this.gbrDeadState = "alive";
    if (this.gbrDeadState === "lying") {
      this.gbrDeadTimer += dt;
      if (this.gbrDeadTimer >= 30.0) this.gbrDeadState = "sinking";
      return;
    }
    if (this.gbrDeadState === "sinking") {
      this.gbrDeadTimer += dt;
      const p = Math.min(1, (this.gbrDeadTimer - 30.0) / 8.0);
      this.gbrGroup.position.y = Math.max(-0.8, 0.22 - p * 0.9);
      this.gbrBlood.material.opacity = 0.88 * (1 - p);
      if (p >= 1) {
        this.gbrGroup.visible = false;
        this.gbrBlood.visible = false;
        this.gbrDeadState = "waiting";
      }
      return;
    }
    if (this.gbrDeadState === "waiting") {
      this.gbrDeadTimer += dt;
      if (this.gbrDeadTimer >= 55.0) {
        // Walk back IN from the locker-room doorway (NOT spawning out of thin air!)
        this.gbrDeadState = "returning";
        this.gbrGroup.visible = true;
        this.gbrGroup.rotation.x = 0;
        this.gbrShadow.visible = true;
        this.gbrGroup.position.set(-15.2, 0, 17.6);
        const hm = this.gbrHead.userData.headMesh;
        if (hm) hm.material[1] = hm.userData.liveFaceMat;
      }
      return;
    }
    if (this.gbrDeadState === "returning") {
      const target = this.gbrWaypoints[0];
      const cur = this.gbrGroup.position;
      const dx = target.x - cur.x;
      const dz = target.z - cur.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.25) {
        this.gbrDeadState = "alive";
        this.gbrDeadTimer = 0;
        this.gbrWpIdx = 1;
        this.gbrDir = 1;
      } else {
        const step = Math.min(dist, 2.3 * dt);
        cur.x += (dx / dist) * step;
        cur.z += (dz / dist) * step;
        this.gbrGroup.rotation.y = Math.atan2(-dx, -dz);
        this.gbrLastWalkSpeed = 2.3;
        this.gbrWalkPhase += dt * 6.0;
        this.gbrLegL.rotation.x = Math.sin(this.gbrWalkPhase) * 0.5;
        this.gbrLegR.rotation.x = -Math.sin(this.gbrWalkPhase) * 0.5;
      }
      return;
    }

    // Remote multiplayer follower mode — glide smoothly to the leader client's ГБР pose!
    if (useRemoteGBR && this.remoteGBR && !this.gbrDragging && (performance.now() - this.remoteGBRTime) < 1800) {
      const r = this.remoteGBR;
      if (r.deadState && r.deadState !== "alive" && r.deadState !== "returning") {
        this.killGBR();
        return;
      }
      const k = Math.min(1, dt * 10);
      this.gbrGroup.position.x = THREE.MathUtils.lerp(this.gbrGroup.position.x, r.x, k);
      this.gbrGroup.position.y = THREE.MathUtils.lerp(this.gbrGroup.position.y, r.y, k);
      this.gbrGroup.position.z = THREE.MathUtils.lerp(this.gbrGroup.position.z, r.z, k);
      let dyaw = (r.yaw || 0) - this.gbrGroup.rotation.y;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      this.gbrGroup.rotation.y += dyaw * k;
      this.gbrLastPanic = Boolean(r.panic);
      this.gbrLastWalkSpeed = r.walkSpeed || 0;
      if (r.panic) {
        this.gbrWalkPhase += dt * 13.0;
        this.gbrLegL.rotation.x = Math.sin(this.gbrWalkPhase) * 0.85;
        this.gbrLegR.rotation.x = -Math.sin(this.gbrWalkPhase) * 0.85;
        this.gbrArmL.rotation.x = 2.8 + Math.sin(t * 22) * 0.3;
        this.gbrArmR.rotation.x = 2.8 - Math.sin(t * 22) * 0.3;
      } else if ((r.walkSpeed || 0) > 0.25) {
        this.gbrWalkPhase += dt * 5.6;
        this.gbrLegL.rotation.x = Math.sin(this.gbrWalkPhase) * 0.5;
        this.gbrLegR.rotation.x = -Math.sin(this.gbrWalkPhase) * 0.5;
        this.gbrArmL.rotation.x = -Math.sin(this.gbrWalkPhase) * 0.35;
        this.gbrArmR.rotation.x = Math.sin(this.gbrWalkPhase) * 0.35;
      } else {
        this.gbrLegL.rotation.x *= 0.8;
        this.gbrLegR.rotation.x *= 0.8;
      }
      if (this.gbrYellTimer > 0) this.gbrYellTimer = Math.max(0, this.gbrYellTimer - dt);
      if (r.bubbleText) {
        this.showBubble(r.bubbleText, 0.55);
      } else if (this.gbrYellTimer <= 0) {
        this.gbrBubble.visible = false;
      }
      return;
    }

    // If player already shot someone, ГБР PANICS & RUNS AWAY screaming WITH strict rack/wall collision!
    if (panicMode && playerPos && !this.gbrDragging) {
      const gp = this.gbrGroup.position;
      const dist = Math.hypot(gp.x - playerPos.x, gp.z - playerPos.z);
      if (Math.abs(gp.y - playerPos.y) < 2.5 && dist < 16.0) {
        const rx = gp.x - playerPos.x;
        const rz = gp.z - playerPos.z;
        const rl = Math.max(0.01, Math.hypot(rx, rz));
        let nx = Math.max(-15.2, Math.min(15.2, gp.x + (rx / rl) * 4.4 * dt));
        let nz = Math.max(-12.2, Math.min(19.2, gp.z + (rz / rl) * 4.4 * dt));

        // Prevent ГБР from running straight through ANY shelf rack band!
        const hitRack = (px, pz) => {
          if (pz < RACK_Z_MIN - 0.35 || pz > RACK_Z_MAX + 0.35) return false;
          for (const [b0, b1] of RACK_X_BANDS) {
            if (px > b0 - 0.42 && px < b1 + 0.42) return true;
          }
          return false;
        };
        if (hitRack(nx, gp.z)) nx = gp.x; // slide smoothly along Z down the aisle!
        if (hitRack(nx, nz)) nz = gp.z;   // slide along X when outside rack mouth!

        // If cornered against wall, sidestep along aisle so he keeps moving visibly
        if (Math.hypot(nx - gp.x, nz - gp.z) < 0.005) {
          const sideStepZ = nz + (gp.z > 0 ? -1 : 1) * 3.8 * dt;
          if (!hitRack(gp.x, sideStepZ) && sideStepZ > -12.2 && sideStepZ < 19.2) nz = sideStepZ;
        }

        gp.x = nx;
        gp.z = nz;
        this.gbrGroup.rotation.y = Math.atan2(-(rx / rl), -(rz / rl));
        this.gbrWalkPhase += dt * 13.0;
        this.gbrLegL.rotation.x = Math.sin(this.gbrWalkPhase) * 0.85;
        this.gbrLegR.rotation.x = -Math.sin(this.gbrWalkPhase) * 0.85;
        this.gbrArmL.rotation.x = 2.8 + Math.sin(t * 22) * 0.3;
        this.gbrArmR.rotation.x = 2.8 - Math.sin(t * 22) * 0.3;
        this.gbrLastPanic = true;
        this.gbrLastWalkSpeed = 4.4;
        if (this.gbrYellTimer <= 0.2) this.showBubble("БЛЯ, ОН ПСИХ! БЕГИТЕ НАХУЙ!", 2.0);
        this.gbrYellTimer = Math.max(0, this.gbrYellTimer - dt);
        return;
      }
    }

    // DRAGGING PLAYER BY THE EARS TO СТОЛ СТАРШИХ!
    if (this.gbrDragging) {
      const wp = this.gbrDragRoute[this.gbrDragIdx];
      const cur = this.gbrGroup.position;
      const dx = wp.x - cur.x;
      const dy = wp.y - cur.y;
      const dz = wp.z - cur.z;
      const dist = Math.hypot(dx, dy, dz);
      const dragSpeed = 3.5;

      if (dist < 0.22) {
        this.gbrDragIdx += 1;
        if (this.gbrDragIdx >= this.gbrDragRoute.length) {
          this.gbrDragging = false;
          this.gbrYellTimer = 2.0;
          this.gbrArmR.rotation.x = 0;
          this.gbrArmL.rotation.x = 0;
          const cb = this.gbrOnDragArrive;
          this.gbrOnDragArrive = null;
          if (cb) cb();
          return;
        }
      } else {
        const step = Math.min(dist, dragSpeed * dt);
        cur.x += (dx / dist) * step;
        cur.y += (dy / dist) * step;
        cur.z += (dz / dist) * step;
        const targetYaw = Math.atan2(-dx, -dz);
        let diffYaw = targetYaw - this.gbrGroup.rotation.y;
        while (diffYaw > Math.PI) diffYaw -= Math.PI * 2;
        while (diffYaw < -Math.PI) diffYaw += Math.PI * 2;
        this.gbrGroup.rotation.y += diffYaw * Math.min(1, dt * 10);

        this.gbrWalkPhase += dt * 9.0;
        this.gbrLegL.rotation.x = Math.sin(this.gbrWalkPhase) * 0.65;
        this.gbrLegR.rotation.x = -Math.sin(this.gbrWalkPhase) * 0.65;
        // One arm raised firmly gripping the player's ear!
        this.gbrArmR.rotation.x = 1.65;
        this.gbrArmL.rotation.x = Math.sin(this.gbrWalkPhase) * 0.4;
      }
      return;
    }

    // Yelling/confronting player
    if (this.gbrYellTimer > 0) {
      this.gbrYellTimer -= dt;
      this.gbrLegL.rotation.x *= 0.8;
      this.gbrLegR.rotation.x *= 0.8;
      // Shake angry arm!
      this.gbrArmR.rotation.x = 2.1 + Math.sin(t * 16) * 0.35;
      this.gbrArmL.rotation.x *= 0.8;
      if (this.gbrLookTarget) {
        const dx = this.gbrLookTarget.x - this.gbrGroup.position.x;
        const dz = this.gbrLookTarget.z - this.gbrGroup.position.z;
        this.gbrGroup.rotation.y = Math.atan2(-dx, -dz);
      }
      if (this.gbrYellTimer <= 0) {
        this.gbrBubble.visible = false;
        this.gbrArmR.rotation.x = 0;
      }
      return;
    }

    const wp = this.gbrWaypoints[this.gbrWpIdx];
    const cur = this.gbrGroup.position;
    const dx = wp.x - cur.x;
    const dy = wp.y - cur.y;
    const dz = wp.z - cur.z;
    const dist = Math.hypot(dx, dy, dz);

    if (dist < 0.16) {
      this.gbrWpIdx += this.gbrDir;
      if (this.gbrWpIdx >= this.gbrWaypoints.length) {
        this.gbrDir = -1;
        this.gbrWpIdx = this.gbrWaypoints.length - 2;
      } else if (this.gbrWpIdx < 0) {
        this.gbrDir = 1;
        this.gbrWpIdx = 1;
      }
    } else {
      const step = Math.min(dist, this.gbrSpeed * dt);
      cur.x += (dx / dist) * step;
      cur.y += (dy / dist) * step;
      cur.z += (dz / dist) * step;
      const targetYaw = Math.atan2(-dx, -dz);
      let diffYaw = targetYaw - this.gbrGroup.rotation.y;
      while (diffYaw > Math.PI) diffYaw -= Math.PI * 2;
      while (diffYaw < -Math.PI) diffYaw += Math.PI * 2;
      this.gbrGroup.rotation.y += diffYaw * Math.min(1, dt * 8);

      this.gbrLastWalkSpeed = this.gbrSpeed;
      this.gbrWalkPhase += dt * 5.6;
      this.gbrLegL.rotation.x = Math.sin(this.gbrWalkPhase) * 0.5;
      this.gbrLegR.rotation.x = -Math.sin(this.gbrWalkPhase) * 0.5;
      this.gbrArmL.rotation.x = -Math.sin(this.gbrWalkPhase) * 0.35;
      this.gbrArmR.rotation.x = Math.sin(this.gbrWalkPhase) * 0.35;
    }
  }
}
