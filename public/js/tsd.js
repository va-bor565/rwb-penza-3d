import * as THREE from "three";
import { addBoxes } from "./interior.js";

export class TSDDevice {
  constructor(camera, scene) {
    this.camera = camera;
    this.scene = scene;

    this.zoomed = false;
    this.zoomT = 0; // 0 = in hand, 1 = zoomed in front of face
    this.flashColor = null;
    this.flashText = "";
    this.flashTimer = 0;
    this.scanning = false;
    this.bobPhase = 0;

    // Live CanvasTexture for the 3D screen
    this.canvas = document.createElement("canvas");
    this.canvas.width = 360;
    this.canvas.height = 460;
    this.ctx = this.canvas.getContext("2d");
    this.screenTex = new THREE.CanvasTexture(this.canvas);
    this.screenTex.colorSpace = THREE.SRGBColorSpace;
    this.screenTex.anisotropy = 4;

    this.buildModel();
    this.buildLaser();
    this.renderScreen({
      task: null,
      balance: 0,
      fines: 0,
      cartCount: 0,
      stepLabel: "ЗАГРУЗКА...",
      name: "Сборщик",
      onlineCount: 1,
    });
  }

  buildModel() {
    this.rig = new THREE.Group();
    this.camera.add(this.rig);

    this.device = new THREE.Group();
    // Opaque foreground first so the covered warehouse pixels fail depth early.
    this.device.renderOrder = -10;
    this.rig.add(this.device);

    const rubberMat = new THREE.MeshStandardMaterial({ color: 0x1e2124, roughness: 0.78, metalness: 0.12 });
    const bezelMat = new THREE.MeshStandardMaterial({ color: 0x2c3035, roughness: 0.55, metalness: 0.25 });
    const orangeMat = new THREE.MeshStandardMaterial({ color: 0xf05a1a, roughness: 0.4, emissive: 0x3b1100 });
    const whiteKeyMat = new THREE.MeshStandardMaterial({ color: 0xf2f4f7, roughness: 0.38 });
    const darkKeyMat = new THREE.MeshStandardMaterial({ color: 0x3e434a, roughness: 0.5 });
    const blueKeyMat = new THREE.MeshStandardMaterial({ color: 0x1da1f2, roughness: 0.4 });
    const redKeyMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 });

    // Top wide screen body
    const topBody = new THREE.Mesh(new THREE.BoxGeometry(0.112, 0.165, 0.028), rubberMat);
    topBody.position.set(0, 0.068, 0);
    this.device.add(topBody);

    // Slightly narrower lower keypad grip (matches photo 6 silhouette!)
    const lowBody = new THREE.Mesh(new THREE.BoxGeometry(0.098, 0.132, 0.032), rubberMat);
    lowBody.position.set(0, -0.072, -0.002);
    this.device.add(lowBody);

    // Rubber bumper top scanner head
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.102, 0.022, 0.036), bezelMat);
    head.position.set(0, 0.155, -0.006);
    this.device.add(head);

    // Red glass laser emitter window at top
    const emitter = new THREE.Mesh(
      new THREE.BoxGeometry(0.048, 0.010, 0.008),
      new THREE.MeshBasicMaterial({ color: 0x7f1d1d })
    );
    emitter.position.set(0, 0.156, -0.025);
    this.device.add(emitter);
    this.emitterLocal = new THREE.Vector3(0, 0.156, -0.03);

    // Orange side scan triggers (left & right edges)
    for (const sx of [-0.058, 0.058]) {
      const sideBtn = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.048, 0.014), orangeMat);
      sideBtn.position.set(sx, 0.078, 0);
      this.device.add(sideBtn);
    }

    // Screen bezel & glowing LCD screen
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.100, 0.138, 0.004), bezelMat);
    bezel.position.set(0, 0.075, 0.014);
    this.device.add(bezel);

    const screenMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.092, 0.126),
      new THREE.MeshBasicMaterial({ map: this.screenTex })
    );
    screenMesh.position.set(0, 0.075, 0.017);
    this.device.add(screenMesh);
    this.screenMesh = screenMesh;

    // Central orange-rimmed scan trigger button below screen (exact match to photo 6!)
    const scanRim = new THREE.Mesh(new THREE.BoxGeometry(0.030, 0.016, 0.006), orangeMat);
    scanRim.position.set(0, -0.014, 0.016);
    this.device.add(scanRim);
    const scanInner = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.010, 0.007), bezelMat);
    scanInner.position.set(0, -0.014, 0.017);
    this.device.add(scanInner);

    // The keypad moves as one part, with a single draw for each key colour.
    const darkKeys = [-0.031, 0.031].map(x => [x, -0.014, 0.015, 0.018, 0.011, 0.006]);
    for (let c = 0; c < 4; c++) {
      darkKeys.push([-0.03 + c * 0.02, -0.032, 0.015, 0.017, 0.010, 0.005]);
    }

    const whiteKeys = [];
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 3; c++) {
        whiteKeys.push([-0.028 + c * 0.028, -0.052 - r * 0.019, 0.016, 0.023, 0.013, 0.007]);
      }
    }
    addBoxes(this.device, whiteKeyMat, whiteKeys);
    addBoxes(this.device, darkKeyMat, darkKeys);

    // Bottom colored function row (orange, blue, grey SHIFT, red power)
    const botMats = [orangeMat, blueKeyMat, darkKeyMat, redKeyMat];
    for (let c = 0; c < 4; c++) {
      const k = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.011, 0.006), botMats[c]);
      k.position.set(-0.03 + c * 0.02, -0.125, 0.015);
      this.device.add(k);
    }

    // Stylized right hand holding the TSD from below-right (snug grip!)
    const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x5e1699, roughness: 0.78 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xe2b895, roughness: 0.65 });

    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.085, 0.038), skinMat);
    palm.position.set(0.028, -0.098, -0.016);
    palm.rotation.z = -0.10;
    this.device.add(palm);

    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.036, 4, 8), skinMat);
    thumb.position.set(-0.049, -0.056, 0.008);
    thumb.rotation.z = -0.22;
    this.device.add(thumb);

    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.054, 0.24, 12), sleeveMat);
    sleeve.position.set(0.052, -0.22, 0.018);
    sleeve.rotation.z = -0.26;
    sleeve.rotation.x = 0.28;
    this.device.add(sleeve);

    // Default hand pose in bottom-right of first-person camera
    this.restPos = new THREE.Vector3(0.27, -0.20, -0.44);
    this.restRot = new THREE.Euler(-0.18, -0.28, 0.06);
    this.zoomPos = new THREE.Vector3(0.0, -0.03, -0.34);
    this.zoomRot = new THREE.Euler(0, 0, 0);

    this.rig.position.copy(this.restPos);
    this.rig.rotation.copy(this.restRot);
  }

  buildLaser() {
    // Volumetric glowing red laser beam in world space
    const geo = new THREE.CylinderGeometry(0.005, 0.008, 1, 8, 1, true);
    geo.rotateX(Math.PI * 0.5);
    geo.translate(0, 0, 0.5);
    this.laserBeam = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({
        color: 0xff1f1f,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.laserBeam.visible = false;
    this.scene.add(this.laserBeam);

    // Glowing red dot at laser hit point
    this.laserDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.022, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xff4444 })
    );
    this.laserDot.visible = false;
    this.scene.add(this.laserDot);

    // Keep the number of point lights fixed. Changing it recompiles all
    // lit materials the first time a player presses the scan key.
    this.laserLight = new THREE.PointLight(0xff2222, 0, 2.2);
    this.laserLight.position.set(0, -100, 0);
    this.scene.add(this.laserLight);
  }

  getEmitterWorldPos(out = new THREE.Vector3()) {
    out.copy(this.emitterLocal);
    this.device.localToWorld(out);
    return out;
  }

  setLaserTarget(active, hitPointWorld = null) {
    this.scanning = active;
    if (!active || !hitPointWorld) {
      this.laserBeam.visible = false;
      this.laserDot.visible = false;
      this.laserLight.intensity = 0;
      this.laserLight.position.set(0, -100, 0);
      return;
    }
    const origin = this.getEmitterWorldPos();
    const dist = Math.max(0.1, origin.distanceTo(hitPointWorld));
    this.laserBeam.visible = true;
    this.laserBeam.position.copy(origin);
    this.laserBeam.lookAt(hitPointWorld);
    this.laserBeam.scale.set(1, 1, dist);

    this.laserDot.visible = true;
    this.laserDot.position.copy(hitPointWorld);
    this.laserLight.intensity = 1.4;
    this.laserLight.position.copy(hitPointWorld);
  }

  flash(color, text, duration = 1.1) {
    this.flashColor = color;
    this.flashText = text;
    this.flashTimer = duration;
  }

  renderScreen(state) {
    const g = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;

    // Android AllegroClient-web style background (light cream/white gradient like photo 6)
    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, "#fdfdfd");
    bg.addColorStop(1, "#e9f0c2");
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);

    // Top black status bar
    g.fillStyle = "#111827";
    g.fillRect(0, 0, W, 28);
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");
    g.fillStyle = "#ffffff";
    g.font = "bold 16px monospace";
    g.textAlign = "left";
    g.fillText(`${hh}:${mm}`, 10, 20);
    g.textAlign = "right";
    g.fillText(`LTE  84%`, W - 10, 20);

    // AllegroClient header bar (purple-blue gradient matching photo 6)
    const hdr = g.createLinearGradient(0, 28, 0, 68);
    hdr.addColorStop(0, "#c7d2fe");
    hdr.addColorStop(1, "#a5b4fc");
    g.fillStyle = hdr;
    g.fillRect(0, 28, W, 40);
    g.fillStyle = "#4c1d95";
    g.font = "bold 20px sans-serif";
    g.textAlign = "left";
    g.fillText("AllegroClient-WB", 14, 55);
    g.textAlign = "right";
    g.fillStyle = "#166534";
    g.font = "bold 17px monospace";
    g.fillText(`${state.balance} ₽`, W - 12, 54);

    // Active Task card / Defect Alert / Start QR card
    if (state.defectCase) {
      g.fillStyle = "#fee2e2";
      g.fillRect(10, 78, W - 20, 146);
      g.strokeStyle = "#dc2626";
      g.lineWidth = 4;
      g.strokeRect(10, 78, W - 20, 146);
      g.fillStyle = "#991b1b";
      g.font = "bold 20px sans-serif";
      g.textAlign = "center";
      if (!state.defectCase.spokeToSupervisor) {
        g.fillText("⚠ ВЫЗОВ К СТАРШИМ!", W / 2, 118);
        g.font = "bold 17px sans-serif";
        g.fillText("Положи брак в телегу", W / 2, 152);
        g.fillText("и подойди к столу [E]", W / 2, 182);
      } else {
        g.fillText("БРАК → ОТДЕЛЬНАЯ ГОФРА", W / 2, 118);
        g.font = "bold 30px monospace";
        g.fillText(`ГОФРА №${state.defectCase.assignedNumber}`, W / 2, 162);
        g.font = "16px sans-serif";
        g.fillText(state.defectCase.itemName.slice(0, 22), W / 2, 198);
      }
    } else if (state.task) {
      const a = state.task.addr;
      const it = state.task.item;
      const f = String(a.floor).padStart(2, "0");
      const r = String(a.rowNum).padStart(2, "0");
      const s = String(a.section).padStart(2, "0");
      const p = String(a.shelf).padStart(2, "0");

      // 1) Product photo/preview card at TOP of handheld TSD screen!
      g.fillStyle = "#ffffff";
      g.fillRect(10, 74, W - 20, 128);
      g.strokeStyle = it.fragility >= 0.65 ? "#dc2626" : "#9333ea";
      g.lineWidth = 3;
      g.strokeRect(10, 74, W - 20, 128);

      // Stylized product picture thumbnail inside card
      g.fillStyle = "#ede9fe";
      g.fillRect(20, 84, 108, 108);
      g.fillStyle = it.color;
      g.beginPath();
      g.roundRect(36, 98, 76, 80, 14);
      g.fill();
      g.strokeStyle = "#18181b";
      g.lineWidth = 3;
      g.stroke();
      g.fillStyle = it.accent || "#ffffff";
      g.fillRect(42, 126, 64, 20);

      // Product name & badges right beside photo
      g.textAlign = "left";
      g.fillStyle = "#cb11ab";
      g.font = "bold 14px sans-serif";
      g.fillText("RWB Market", 138, 100);
      g.fillStyle = "#0f172a";
      g.font = "bold 19px sans-serif";
      g.fillText(it.name.slice(0, 17), 138, 126);
      if (it.name.length > 17) g.fillText(it.name.slice(17, 34), 138, 148);
      g.fillStyle = "#475569";
      g.font = "bold 14px monospace";
      g.fillText(it.sku, 138, 170);
      if (it.fragility >= 0.65) {
        g.fillStyle = "#dc2626";
        g.font = "bold 14px sans-serif";
        g.fillText("⚠ ХРУПКОЕ", 138, 192);
      }

      // 2) Address directly BELOW product photo!
      g.fillStyle = "#f3e8ff";
      g.fillRect(10, 210, W - 20, 62);
      g.strokeStyle = "#9333ea";
      g.lineWidth = 2;
      g.strokeRect(10, 210, W - 20, 62);
      g.fillStyle = "#111827";
      g.font = "bold 31px monospace";
      g.textAlign = "center";
      g.fillText(`ПЗ${a.blockNum}.${f}.${r}.${s}.${p}`, W / 2, 248);

      // 3) Wave progress & exact fine directly BELOW address!
      g.fillStyle = "#fef2f2";
      g.fillRect(10, 280, W - 20, 128);
      g.strokeStyle = "#cbd5e1";
      g.lineWidth = 2;
      g.strokeRect(10, 280, W - 20, 128);
      g.textAlign = "left";
      g.fillStyle = "#4c1d95";
      g.font = "bold 20px sans-serif";
      g.fillText(`Волна: ${(state.waveDone || 0) + 1} / ${state.waveTotal || 3} шт.`, 22, 314);
      g.fillStyle = "#15803d";
      g.font = "bold 19px sans-serif";
      g.fillText(`Награда: +${it.reward} ₽`, 22, 348);
      g.fillStyle = "#dc2626";
      g.font = "bold 20px sans-serif";
      g.fillText(`Штраф бой/потеря: -${it.fine} ₽`, 22, 384);

      // Bottom Android nav bar (< ⌂ ◻)
      g.fillStyle = "#111827";
      g.fillRect(0, H - 36, W, 36);
      g.fillStyle = "#e5e7eb";
      g.font = "bold 22px sans-serif";
      g.textAlign = "center";
      g.fillText("‹", W * 0.22, H - 11);
      g.fillText("⌂", W * 0.5, H - 11);
      g.fillText("▢", W * 0.78, H - 11);
      this.screenTex.needsUpdate = true;
      return;
    } else if (state.needStartQR) {
      g.fillStyle = "#fdf4ff";
      g.fillRect(10, 78, W - 20, 130);
      g.strokeStyle = "#cb11ab";
      g.lineWidth = 3;
      g.strokeRect(10, 78, W - 20, 130);
      g.fillStyle = "#581c87";
      g.font = "bold 20px sans-serif";
      g.textAlign = "center";
      g.fillText("ПИКНИ QR ЗАДАНИЯ", W / 2, 124);
      g.fillStyle = "#1f2937";
      g.font = "17px sans-serif";
      g.fillText("Этаж 01 • у лифта", W / 2, 158);
      g.fillStyle = "#cb11ab";
      g.font = "bold 15px sans-serif";
      g.fillText("Роль: Сборка", W / 2, 188);
    } else if (!state.role) {
      g.fillStyle = "#fef3c7";
      g.fillRect(10, 78, W - 20, 126);
      g.strokeStyle = "#f59e0b";
      g.lineWidth = 3;
      g.strokeRect(10, 78, W - 20, 126);
      g.fillStyle = "#78350f";
      g.font = "bold 22px sans-serif";
      g.textAlign = "center";
      g.fillText("ВЫБЕРИ РОЛЬ", W / 2, 126);
      g.font = "17px sans-serif";
      g.fillText("TAB → Роли → Сборка", W / 2, 162);
    } else {
      g.fillStyle = "#dcfce7";
      g.fillRect(10, 78, W - 20, 118);
      g.strokeStyle = "#16a34a";
      g.lineWidth = 3;
      g.strokeRect(10, 78, W - 20, 118);
      g.fillStyle = "#14532d";
      g.font = "bold 24px sans-serif";
      g.textAlign = "center";
      g.fillText("НЕСИ В ГОФРУ!", W / 2, 132);
      g.font = "17px sans-serif";
      g.fillText("Этаж 01 • Гофра №1-4", W / 2, 166);
    }

    // Mini Allegro menu items (like green circles + purple text from photo 6!)
    const rows = [
      `Шаг: ${state.stepLabel || "ОТБОР"}`,
      `В ящике: ${state.cartCount} шт.`,
      `Онлайн: ${state.onlineCount} раб.`,
      `Штрафы: -${state.fines} ₽`,
      `Нажми TAB → меню ТСД`,
    ];
    rows.forEach((txt, i) => {
      const y = 246 + i * 32;
      g.fillStyle = "#22c55e";
      g.beginPath();
      g.arc(26, y - 6, 9, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = i === 3 && state.fines > 0 ? "#dc2626" : "#7e22ce";
      g.font = "bold 19px sans-serif";
      g.textAlign = "left";
      g.fillText(txt.slice(0, 26), 44, y);
    });

    // Bottom Android nav bar (< ⌂ ◻ like photo 6!)
    g.fillStyle = "#111827";
    g.fillRect(0, H - 36, W, 36);
    g.fillStyle = "#e5e7eb";
    g.font = "bold 22px sans-serif";
    g.textAlign = "center";
    g.fillText("‹", W * 0.22, H - 11);
    g.fillText("⌂", W * 0.5, H - 11);
    g.fillText("▢", W * 0.78, H - 11);

    // Scan flash banner
    if (this.flashTimer > 0 && this.flashColor) {
      g.fillStyle = this.flashColor;
      g.globalAlpha = Math.min(0.92, this.flashTimer * 1.4);
      g.fillRect(0, 0, W, H);
      g.globalAlpha = 1;
      g.fillStyle = "#ffffff";
      g.font = "bold 30px sans-serif";
      g.textAlign = "center";
      const lines = this.flashText.split("\n");
      lines.forEach((ln, idx) => {
        g.fillText(ln, W / 2, H * 0.44 + idx * 38);
      });
    }

    this.screenTex.needsUpdate = true;
  }

  update(dt, walkSpeed, isHoldingItem, refreshScreen, forceHide = false) {
    if (this.flashTimer > 0) {
      this.flashTimer -= dt;
      if (this.flashTimer <= 0) {
        this.flashColor = null;
        refreshScreen();
      }
    }

    const targetZoom = this.zoomed ? 1 : 0;
    this.zoomT += (targetZoom - this.zoomT) * Math.min(1, dt * 11);
    this.rig.visible = !forceHide && this.zoomT < 0.85;

    // Gentle bobbing when walking and lowered
    this.bobPhase += dt * (2.0 + walkSpeed * 2.1);
    const bobMult = (1 - this.zoomT) * Math.min(1, walkSpeed / 4.5);
    const bobX = Math.cos(this.bobPhase * 0.5) * 0.008 * bobMult;
    const bobY = Math.sin(this.bobPhase) * 0.011 * bobMult;

    // Raise slightly while firing laser
    const scanRaiseY = this.scanning && !this.zoomed ? 0.055 : 0;
    const scanRaiseZ = this.scanning && !this.zoomed ? -0.04 : 0;
    const scanShiftX = isHoldingItem && !this.zoomed ? 0.04 : 0;

    const px = THREE.MathUtils.lerp(this.restPos.x + scanShiftX + bobX, this.zoomPos.x, this.zoomT);
    const py = THREE.MathUtils.lerp(this.restPos.y + bobY + scanRaiseY, this.zoomPos.y, this.zoomT);
    const pz = THREE.MathUtils.lerp(this.restPos.z + scanRaiseZ, this.zoomPos.z, this.zoomT);
    this.rig.position.set(px, py, pz);

    const rx = THREE.MathUtils.lerp(this.restRot.x + (this.scanning ? 0.14 : 0), this.zoomRot.x, this.zoomT);
    const ry = THREE.MathUtils.lerp(this.restRot.y + (this.scanning ? 0.24 : 0), this.zoomRot.y, this.zoomT);
    const rz = THREE.MathUtils.lerp(this.restRot.z, this.zoomRot.z, this.zoomT);
    this.rig.rotation.set(rx, ry, rz);
  }
}
