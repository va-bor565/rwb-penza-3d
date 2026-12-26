import * as THREE from "three";
import { createNameplateTexture, createSignTexture, createFaceTexture } from "./textures.js";

function makeCopMesh() {
  const g = new THREE.Group();
  const navy = new THREE.MeshStandardMaterial({ color: 0x162447, roughness: 0.65 });
  const red = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const white = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const skin = new THREE.MeshStandardMaterial({ color: 0xe2b895, roughness: 0.65 });

  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.78, 0.18), navy);
  legL.position.set(-0.11, 0.40, 0);
  g.add(legL);
  const legR = legL.clone();
  legR.position.x = 0.11;
  g.add(legR);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.58, 0.28), navy);
  torso.position.y = 1.09;
  g.add(torso);
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.08, 0.30), new THREE.MeshBasicMaterial({ color: 0x111 }));
  belt.position.y = 0.88;
  g.add(belt);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.06, 0.29), red);
  stripe.position.y = 1.24;
  g.add(stripe);

  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.46, 0.14), navy);
  armL.position.set(-0.32, 1.12, -0.10);
  armL.rotation.x = 1.1;
  g.add(armL);
  const armR = armL.clone();
  armR.position.x = 0.32;
  g.add(armR);

  const face = new THREE.MeshStandardMaterial({ map: createFaceTexture("gbr", "#e2b895") });
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.28), [skin, skin, skin, skin, skin, face]);
  head.position.y = 1.56;
  g.add(head);

  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.34), navy);
  cap.position.y = 1.74;
  g.add(cap);
  const band = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.035, 0.35), white);
  band.position.y = 1.70;
  g.add(band);

  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: createNameplateTexture("ПОЛИЦИЯ", "ППС") }));
  sp.position.y = 2.08;
  sp.scale.set(1.0, 0.28, 1);
  g.add(sp);

  g.userData = { legL, legR };
  return g;
}

function makePrisonerMesh(name) {
  const g = new THREE.Group();
  const purple = new THREE.MeshStandardMaterial({ color: 0x5e1699, roughness: 0.72 });
  const white = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const skin = new THREE.MeshStandardMaterial({ color: 0xe5bfa0, roughness: 0.65 });

  for (const sx of [-0.11, 0.11]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.78, 0.18), purple);
    leg.position.set(sx, 0.40, 0);
    g.add(leg);
  }
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.58, 0.26), purple);
  torso.position.y = 1.09;
  g.add(torso);
  const st = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.08, 0.27), white);
  st.position.y = 1.24;
  g.add(st);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.28), skin);
  head.position.y = 1.56;
  g.add(head);

  const spMat = new THREE.SpriteMaterial({ map: createNameplateTexture(name || "вадик", "5 ЛЕТ") });
  const sp = new THREE.Sprite(spMat);
  sp.position.y = 2.08;
  sp.scale.set(1.15, 0.34, 1);
  g.add(sp);
  g.userData.spMat = spMat;
  return g;
}

// Full 3-stage cinematic arrest cutscene:
// Stage 1 (0..5s): 2 cops grab you inside the warehouse and drag you toward the exit!
// Stage 2 (5..10s): Fade black -> Street outside with police Bobik (UAZ ППС), cops shove you in!
// Stage 3 (10..17s): Fade black -> Prison cell with YOUR character & nickname, iron bars slam shut,
//                    fade to black with "5 ЛЕТ СПУСТЯ..." caption, then spawn in foyer!
export class PoliceCutscene {
  constructor(scene, camera) {
    this.scene = scene;
    this.camera = camera;
    this.active = false;
    this.timer = 0;
    this.onDone = null;
    this.barsSlammed = false;

    this.fadeEl = document.getElementById("cutscene-fade");
    this.captionEl = document.getElementById("cutscene-caption");

    this.buildWarehouseCops();
    this.buildStreetSet();
    this.buildCellSet();
  }

  buildWarehouseCops() {
    this.whCops = [makeCopMesh(), makeCopMesh()];
    this.whCops.forEach((c) => { c.visible = false; this.scene.add(c); });
  }

  // Isolated street set at X = 75, Z = 0
  buildStreetSet() {
    const grp = new THREE.Group();
    grp.position.set(75, 0, 0);

    const road = new THREE.Mesh(
      new THREE.BoxGeometry(28, 0.2, 22),
      new THREE.MeshStandardMaterial({ color: 0x1e2228, roughness: 0.9 })
    );
    road.position.y = -0.1;
    grp.add(road);

    // Night sky backdrop wall
    const sky = new THREE.Mesh(
      new THREE.BoxGeometry(28, 12, 0.4),
      new THREE.MeshBasicMaterial({ color: 0x0b1120 })
    );
    sky.position.set(0, 5.5, -10);
    grp.add(sky);

    // Streetlight
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 5.2, 8), new THREE.MeshStandardMaterial({ color: 0x475569 }));
    pole.position.set(-4.5, 2.6, -4.2);
    grp.add(pole);
    const streetLight = new THREE.PointLight(0xffe9b0, 35, 22, 1.2);
    streetLight.position.set(-4.5, 4.9, -3.5);
    grp.add(streetLight);

    // Russian Police Bobik (UAZ-style black/white/blue van!)
    const bobik = new THREE.Group();
    bobik.position.set(2.2, 0, -1.8);
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 1.85, 4.2),
      new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.4, metalness: 0.25 })
    );
    body.position.y = 1.28;
    bobik.add(body);
    const blueStripe = new THREE.Mesh(
      new THREE.BoxGeometry(2.24, 0.34, 4.22),
      new THREE.MeshBasicMaterial({ color: 0x1d4ed8 })
    );
    blueStripe.position.y = 1.1;
    bobik.add(blueStripe);
    const policeSign = new THREE.Mesh(
      new THREE.PlaneGeometry(1.8, 0.52),
      new THREE.MeshBasicMaterial({ map: createSignTexture("ПОЛИЦИЯ", "ППС • 102", "#1e3a8a", "#ffffff", "#60a5fa") })
    );
    policeSign.position.set(-1.13, 1.55, 0);
    policeSign.rotation.y = -Math.PI * 0.5;
    bobik.add(policeSign);

    // Flashing red & blue lightbar on roof!
    this.sirenRed = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.20, 0.32), new THREE.MeshBasicMaterial({ color: 0xff0000 }));
    this.sirenRed.position.set(-0.45, 2.30, 0.6);
    bobik.add(this.sirenRed);
    this.sirenBlue = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.20, 0.32), new THREE.MeshBasicMaterial({ color: 0x2563eb }));
    this.sirenBlue.position.set(0.45, 2.30, 0.6);
    bobik.add(this.sirenBlue);
    this.sirenLightR = new THREE.PointLight(0xff1e1e, 20, 14);
    this.sirenLightR.position.set(-0.8, 2.6, 0.8);
    bobik.add(this.sirenLightR);
    this.sirenLightB = new THREE.PointLight(0x2563eb, 20, 14);
    this.sirenLightB.position.set(0.8, 2.6, 0.8);
    bobik.add(this.sirenLightB);

    // Wheels
    const wGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.26, 14);
    wGeo.rotateZ(Math.PI * 0.5);
    const wMat = new THREE.MeshStandardMaterial({ color: 0x111 });
    for (const wx of [-1.05, 1.05]) {
      for (const wz of [-1.35, 1.35]) {
        const w = new THREE.Mesh(wGeo, wMat);
        w.position.set(wx, 0.38, wz);
        bobik.add(w);
      }
    }
    grp.add(bobik);

    this.streetCops = [makeCopMesh(), makeCopMesh()];
    this.streetCops.forEach((c) => grp.add(c));
    this.streetPrisoner = makePrisonerMesh("вадик");
    grp.add(this.streetPrisoner);

    this.streetGroup = grp;
    this.streetGroup.visible = false;
    this.scene.add(grp);
  }

  // Isolated prison cell set at X = 115, Z = 0
  buildCellSet() {
    const grp = new THREE.Group();
    grp.position.set(115, 0, 0);

    const concrete = new THREE.MeshStandardMaterial({ color: 0x3f434a, roughness: 0.92 });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(7, 0.2, 7), concrete);
    floor.position.y = -0.1;
    grp.add(floor);
    const back = new THREE.Mesh(new THREE.BoxGeometry(7, 4, 0.3), concrete);
    back.position.set(0, 2, -2.5);
    grp.add(back);
    const left = new THREE.Mesh(new THREE.BoxGeometry(0.3, 4, 6), concrete);
    left.position.set(-2.6, 2, 0);
    grp.add(left);
    const right = left.clone();
    right.position.x = 2.6;
    grp.add(right);
    const ceil = new THREE.Mesh(new THREE.BoxGeometry(7, 0.3, 7), concrete);
    ceil.position.y = 3.6;
    grp.add(ceil);

    // Dim cold cell light
    const bulb = new THREE.PointLight(0xd8e4ff, 22, 10, 1.3);
    bulb.position.set(0, 3.1, -0.5);
    grp.add(bulb);

    // Iron bunk bed
    const bed = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.14, 2.0), new THREE.MeshStandardMaterial({ color: 0x64748b }));
    bed.position.set(-1.7, 0.65, -1.2);
    grp.add(bed);

    // Player standing closer to cell bars with nickname clearly visible!
    this.cellPrisoner = makePrisonerMesh("вадик");
    this.cellPrisoner.position.set(0, 0, -0.05);
    grp.add(this.cellPrisoner);

    // Sliding iron cell door bars that SLAM SHUT across frame!
    this.cellBars = new THREE.Group();
    const barMat = new THREE.MeshStandardMaterial({ color: 0x1e2228, metalness: 0.78, roughness: 0.35 });
    for (let x = -2.2; x <= 2.2; x += 0.38) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 3.6, 8), barMat);
      bar.position.set(x, 1.8, 0.8);
      this.cellBars.add(bar);
    }
    for (const y of [0.8, 2.0, 3.1]) {
      const cross = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.08, 0.08), barMat);
      cross.position.set(0, y, 0.8);
      this.cellBars.add(cross);
    }
    this.cellBars.position.x = -3.8; // starts open to left, slams shut to 0!
    grp.add(this.cellBars);

    this.cellGroup = grp;
    this.cellGroup.visible = false;
    this.scene.add(grp);
  }

  start(playerName, startPos, sound, onDone) {
    this.active = true;
    this.timer = 0;
    this.sound = sound;
    this.onDone = onDone;
    this.barsSlammed = false;
    this.startPos = startPos.clone();

    // Update prisoner nameplate to player's real name!
    const tex = createNameplateTexture(playerName || "вадик", "АРЕСТ");
    this.cellPrisoner.userData.spMat.map.dispose();
    this.cellPrisoner.userData.spMat.map = tex;
    this.cellPrisoner.userData.spMat.needsUpdate = true;
    this.streetPrisoner.userData.spMat.map.dispose();
    this.streetPrisoner.userData.spMat.map = createNameplateTexture(playerName || "вадик", "");
    this.streetPrisoner.userData.spMat.needsUpdate = true;

    this.whCops.forEach((c) => { c.visible = true; });
    this.streetGroup.visible = false;
    this.cellGroup.visible = false;
    this.cellBars.position.x = -3.8;
    if (this.fadeEl) { this.fadeEl.style.opacity = "0"; this.fadeEl.classList.remove("hidden"); }
    if (this.captionEl) this.captionEl.textContent = "";
    sound.policeSiren();
  }

  update(dt, t) {
    if (!this.active) return;
    this.timer += dt;

    // Flash red/blue sirens during stages 1 & 2
    const redOn = Math.sin(t * 16) > 0;
    if (this.sirenRed) {
      this.sirenRed.material.color.setHex(redOn ? 0xff1e1e : 0x450a0a);
      this.sirenBlue.material.color.setHex(redOn ? 0x172554 : 0x3b82f6);
      this.sirenLightR.intensity = redOn ? 32 : 2;
      this.sirenLightB.intensity = redOn ? 2 : 32;
    }

    // ---- STAGE 1 (0..5s): 2 cops grab you inside warehouse and drag you toward exit! ----
    if (this.timer < 5.0) {
      const p = Math.min(1, this.timer / 5.0);
      const exX = -14.5;
      const exZ = 17.6;
      const px = THREE.MathUtils.lerp(this.startPos.x, exX, p);
      const pz = THREE.MathUtils.lerp(this.startPos.z, exZ, p);
      const py = THREE.MathUtils.lerp(this.startPos.y, 0, p);

      this.whCops[0].position.set(px - 0.65, py, pz - 0.45);
      this.whCops[1].position.set(px + 0.65, py, pz - 0.45);
      this.whCops.forEach((c, i) => {
        c.lookAt(exX, py + 1.1, exZ);
        c.userData.legL.rotation.x = Math.sin(t * 11 + i) * 0.6;
        c.userData.legR.rotation.x = -Math.sin(t * 11 + i) * 0.6;
      });
      this.camera.position.set(px, py + 1.5 + Math.sin(t * 15) * 0.05, pz + 0.5);
      this.camera.lookAt(px, py + 1.25, pz - 1.5);
      if (this.fadeEl) this.fadeEl.style.opacity = this.timer > 4.2 ? String((this.timer - 4.2) / 0.8) : "0";
      return;
    }

    // ---- STAGE 2 (5..10.5s): Outside street scene — cops drag you straight into police Bobik! ----
    if (this.timer < 10.5) {
      if (!this.streetGroup.visible) {
        this.whCops.forEach((c) => { c.visible = false; });
        this.streetGroup.visible = true;
        this.sound?.policeSiren();
      }
      const lt = this.timer - 5.0;
      const p = Math.min(1, lt / 4.8);
      const sx = THREE.MathUtils.lerp(-4.2, 1.8, p);
      const sz = THREE.MathUtils.lerp(1.5, -1.5, p);

      this.streetPrisoner.position.set(sx, 0, sz);
      this.streetPrisoner.lookAt(75 + 2.2, 1.0, -1.8);
      this.streetCops[0].position.set(sx - 0.72, 0, sz + 0.2);
      this.streetCops[1].position.set(sx + 0.72, 0, sz + 0.2);
      this.streetCops.forEach((c, i) => {
        c.lookAt(75 + 2.2, 1.0, -1.8);
        c.userData.legL.rotation.x = Math.sin(t * 10 + i) * 0.6;
        c.userData.legR.rotation.x = -Math.sin(t * 10 + i) * 0.6;
      });
      this.camera.position.set(75 - 4.5, 2.3, 5.2);
      this.camera.lookAt(75 + sx * 0.6 + 1.0, 1.25, -1.4);

      if (this.fadeEl) {
        if (lt < 0.7) this.fadeEl.style.opacity = String(1 - lt / 0.7);
        else if (lt > 4.6) this.fadeEl.style.opacity = String((lt - 4.6) / 0.9);
        else this.fadeEl.style.opacity = "0";
      }
      return;
    }

    // ---- STAGE 3 (10.5..17.5s): Prison cell, iron bars SLAM SHUT, fade to black -> "5 ЛЕТ СПУСТЯ..." ----
    if (this.timer < 17.5) {
      if (!this.cellGroup.visible) {
        this.streetGroup.visible = false;
        this.cellGroup.visible = true;
      }
      const lt = this.timer - 10.5;
      // Iron bars slam shut from left to center between 0.9s and 1.5s!
      if (lt >= 0.9) {
        const bp = Math.min(1, (lt - 0.9) / 0.42);
        this.cellBars.position.x = -3.8 * (1 - bp);
        if (!this.barsSlammed && bp >= 0.98) {
          this.barsSlammed = true;
          this.sound?.crunchBreak(false);
          this.sound?.impact(1.0, false);
        }
      }
      this.camera.position.set(115, 1.62, 2.35);
      this.camera.lookAt(115, 1.44, -0.05);

      if (this.fadeEl) {
        if (lt < 0.7) this.fadeEl.style.opacity = String(1 - lt / 0.7);
        else if (lt > 2.2) this.fadeEl.style.opacity = String(Math.min(1, (lt - 2.2) / 1.6));
        else this.fadeEl.style.opacity = "0";
      }
      if (this.captionEl) {
        this.captionEl.textContent = lt >= 3.4 ? "5 ЛЕТ СПУСТЯ…" : "";
      }
      return;
    }

    // Cutscene complete — spawn cleanly back in foyer!
    this.active = false;
    this.whCops.forEach((c) => { c.visible = false; });
    this.streetGroup.visible = false;
    this.cellGroup.visible = false;
    if (this.fadeEl) {
      this.fadeEl.style.opacity = "0";
      this.fadeEl.classList.add("hidden");
    }
    if (this.captionEl) this.captionEl.textContent = "";
    if (this.onDone) this.onDone();
  }
}

// Helper mesh for white-coated medic carrying stretcher!
export function makeMedicMesh() {
  const g = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 });
  const red = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xe2b895, roughness: 0.65 });
  const blue = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.6 });

  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.78, 0.17), blue);
  legL.position.set(-0.11, 0.40, 0);
  g.add(legL);
  const legR = legL.clone();
  legR.position.x = 0.11;
  g.add(legR);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.62, 0.27), white);
  torso.position.y = 1.09;
  g.add(torso);
  const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.20, 0.29), red);
  crossV.position.y = 1.15;
  g.add(crossV);
  const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.06, 0.29), red);
  crossH.position.y = 1.15;
  g.add(crossH);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.28), skin);
  head.position.y = 1.56;
  g.add(head);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.10, 0.30), white);
  cap.position.y = 1.72;
  g.add(cap);

  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: createNameplateTexture("СКОРАЯ", "МЕДИКИ") }));
  sp.position.y = 2.06;
  sp.scale.set(1.0, 0.28, 1);
  g.add(sp);
  g.userData = { legL, legR };
  return g;
}

// Medic Stretcher Cutscene shown to the shot victim player before respawning in the foyer!
export class MedicCutscene {
  constructor(scene, camera) {
    this.scene = scene;
    this.camera = camera;
    this.active = false;
    this.timer = 0;
    this.onDone = null;

    this.fadeEl = document.getElementById("cutscene-fade");
    this.captionEl = document.getElementById("cutscene-caption");

    this.group = new THREE.Group();
    this.medics = [makeMedicMesh(), makeMedicMesh()];
    this.medics[0].position.set(0, 0, -1.25);
    this.medics[1].position.set(0, 0, 1.25);
    this.medics.forEach((m) => this.group.add(m));

    // Orange stretcher frame between the two medics
    const stretcher = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 0.10, 2.05),
      new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45 })
    );
    stretcher.position.y = 0.72;
    this.group.add(stretcher);

    this.patient = makePrisonerMesh("Пострадавший");
    this.patient.rotation.x = Math.PI * 0.5;
    this.patient.position.set(0, 0.90, -0.75);
    this.group.add(this.patient);

    this.group.visible = false;
    this.scene.add(this.group);
  }

  start(playerName, pos, sound, onDone) {
    this.active = true;
    this.timer = 0;
    this.sound = sound;
    this.onDone = onDone;
    this.startPos = pos.clone();

    this.patient.userData.spMat.map.dispose();
    this.patient.userData.spMat.map = createNameplateTexture(playerName || "Работник", "РАНЕН");
    this.patient.userData.spMat.needsUpdate = true;

    this.group.visible = true;
    if (this.fadeEl) { this.fadeEl.style.opacity = "0"; this.fadeEl.classList.remove("hidden"); }
    if (this.captionEl) this.captionEl.textContent = "";
    sound?.policeSiren();
  }

  update(dt, t) {
    if (!this.active) return;
    this.timer += dt;

    const p = Math.min(1, this.timer / 5.2);
    const exX = -14.8;
    const exZ = 17.6;
    const cx = THREE.MathUtils.lerp(this.startPos.x, exX, p);
    const cz = THREE.MathUtils.lerp(this.startPos.z, exZ, p);
    const cy = THREE.MathUtils.lerp(this.startPos.y, 0, p);

    this.group.position.set(cx, cy, cz);
    this.group.lookAt(exX, cy, exZ);
    this.medics.forEach((m, i) => {
      m.userData.legL.rotation.x = Math.sin(t * 10 + i) * 0.55;
      m.userData.legR.rotation.x = -Math.sin(t * 10 + i) * 0.55;
    });

    this.camera.position.set(cx + 2.8, cy + 2.1, cz + 2.8);
    this.camera.lookAt(cx, cy + 1.0, cz);

    if (this.fadeEl) {
      if (this.timer > 4.2) this.fadeEl.style.opacity = String(Math.min(1, (this.timer - 4.2) / 1.0));
      else this.fadeEl.style.opacity = "0";
    }
    if (this.captionEl) {
      this.captionEl.textContent = this.timer > 4.8 ? "СКОРАЯ ДОСТАВИЛА В ФОЙЕ…" : "";
    }

    if (this.timer >= 6.4) {
      this.active = false;
      this.group.visible = false;
      if (this.fadeEl) { this.fadeEl.style.opacity = "0"; this.fadeEl.classList.add("hidden"); }
      if (this.captionEl) this.captionEl.textContent = "";
      if (this.onDone) this.onDone();
    }
  }
}
