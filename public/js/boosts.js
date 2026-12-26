import * as THREE from "three";

export const BOOST_CATALOG = {
  invis: {
    id: "invis",
    name: "Зелье невидимости",
    short: "Зелье",
    icon: "🧪",
    price: 750,
    duration: 180, // 3 minutes
    uses: 1,
    color: "#a855f7",
    desc: "3 мин: камеры тебя НЕ видят — бей товар спокойно!",
  },
  snus: {
    id: "snus",
    name: "Снюсик",
    short: "Снюсик",
    icon: "🥫",
    price: 1600,
    duration: 180, // 3 minutes (OP / pricey!)
    uses: 1,
    color: "#22c55e",
    desc: "3 мин: подсвечивает целевой товар СКВОЗЬ все стены!",
  },
  tape: {
    id: "tape",
    name: "Армированный скотч",
    short: "Скотч",
    icon: "🩹",
    price: 400,
    duration: 0,
    uses: 3, // 3 repairs!
    color: "#94a3b8",
    desc: "3 исп.: чинит сломанный товар — никто не заметит брак!",
  },
  pistol: {
    id: "pistol",
    name: "Пистолет",
    short: "Ствол",
    icon: "🔫",
    price: 2900,
    duration: 0,
    uses: 8, // 8 rounds!
    color: "#1e293b",
    desc: "8 патр.: валит старших, ГБР и работников. Через 3 мин — полиция!",
  },
};

export function createBoostInstance(id) {
  const def = BOOST_CATALOG[id];
  return {
    id: def.id,
    name: def.name,
    short: def.short,
    icon: def.icon,
    usesLeft: def.uses,
    maxUses: def.uses,
  };
}

// 3D held props shown in right hand when player selects hotbar slot 2 / 3 / 4 (hiding TSD!)
export class HeldBoostRig {
  constructor(camera) {
    this.camera = camera;
    this.rig = new THREE.Group();
    this.rig.position.set(0.28, -0.22, -0.44);
    this.rig.visible = false;
    this.camera.add(this.rig);

    this.meshes = {
      invis: this.buildPotion(),
      snus: this.buildSnus(),
      tape: this.buildTape(),
      pistol: this.buildPistol(),
      phone: this.buildSberPhone(),
    };
    Object.values(this.meshes).forEach((m) => {
      m.visible = false;
      this.rig.add(m);
    });
    this.currentKey = null;
    this.recoil = 0;
  }

  buildPotion() {
    const g = new THREE.Group();
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 14, 12),
      new THREE.MeshStandardMaterial({ color: 0xa855f7, emissive: 0x6b21a8, roughness: 0.2, transparent: true, opacity: 0.9 })
    );
    g.add(bulb);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.05, 10), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.2 }));
    neck.position.y = 0.055;
    g.add(neck);
    const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 0.025, 8), new THREE.MeshStandardMaterial({ color: 0x8b5a2b }));
    cork.position.y = 0.085;
    g.add(cork);
    return g;
  }

  buildSnus() {
    const g = new THREE.Group();
    const tin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.052, 0.052, 0.032, 18),
      new THREE.MeshStandardMaterial({ color: 0x16a34a, metalness: 0.4, roughness: 0.35 })
    );
    tin.rotation.x = Math.PI * 0.38;
    g.add(tin);
    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.042, 0.035, 18),
      new THREE.MeshStandardMaterial({ color: 0x111827 })
    );
    rim.rotation.x = Math.PI * 0.38;
    g.add(rim);
    return g;
  }

  buildTape() {
    const g = new THREE.Group();
    const roll = new THREE.Mesh(
      new THREE.TorusGeometry(0.052, 0.022, 10, 20),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.35, roughness: 0.45 })
    );
    roll.rotation.y = 0.35;
    g.add(roll);
    return g;
  }

  buildPistol() {
    const g = new THREE.Group();
    const metal = new THREE.MeshStandardMaterial({ color: 0x1f242c, metalness: 0.72, roughness: 0.28 });
    const gripMat = new THREE.MeshStandardMaterial({ color: 0x111317, roughness: 0.85 });
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.048, 0.20), metal);
    slide.position.set(0, 0.04, -0.05);
    g.add(slide);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.06, 8), metal);
    barrel.rotation.x = Math.PI * 0.5;
    barrel.position.set(0, 0.04, -0.16);
    g.add(barrel);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.11, 0.048), gripMat);
    grip.position.set(0, -0.025, 0.02);
    grip.rotation.x = 0.22;
    g.add(grip);
    this.muzzleFlash = new THREE.Mesh(
      new THREE.SphereGeometry(0.042, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 })
    );
    this.muzzleFlash.position.set(0, 0.04, -0.21);
    this.muzzleFlash.visible = false;
    g.add(this.muzzleFlash);
    return g;
  }

  // Personal smartphone with green Sber-style bank app shown in foyer before changing into WB uniform!
  buildSberPhone() {
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.088, 0.172, 0.014),
      new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.35, metalness: 0.6 })
    );
    g.add(body);
    this.phoneCanvas = document.createElement("canvas");
    this.phoneCanvas.width = 256;
    this.phoneCanvas.height = 480;
    this.phoneTex = new THREE.CanvasTexture(this.phoneCanvas);
    this.phoneTex.colorSpace = THREE.SRGBColorSpace;
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.080, 0.160),
      new THREE.MeshBasicMaterial({ map: this.phoneTex })
    );
    screen.position.z = 0.008;
    g.add(screen);
    this.renderPhoneBalance(0);
    return g;
  }

  renderPhoneBalance(balance) {
    // The home screen only changes when the clock ticks over to a new minute.
    const now = new Date();
    const minute = Math.floor(now.getTime() / 60000);
    if (this.phoneMinute === minute) return;
    this.phoneMinute = minute;
    const ctx = this.phoneCanvas.getContext("2d");
    // Modern smartphone HOME DESKTOP wallpaper (NOT open Sber app!)
    const grad = ctx.createLinearGradient(0, 0, 256, 480);
    grad.addColorStop(0, "#3b0764");
    grad.addColorStop(0.55, "#1e1b4b");
    grad.addColorStop(1, "#0f172a");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 480);

    // Status bar
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.fillRect(0, 0, 256, 30);
    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 16px monospace";
    ctx.textAlign = "left";
    ctx.fillText(`${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`, 12, 21);
    ctx.textAlign = "right";
    ctx.fillText("5G  96%", 244, 21);

    // Large desktop clock
    ctx.textAlign = "center";
    ctx.fillStyle = "#f8fafc";
    ctx.font = "200 66px monospace";
    ctx.fillText(`${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`, 128, 128);
    ctx.font = "bold 18px sans-serif";
    ctx.fillStyle = "#cbd5e1";
    ctx.fillText("RWB Пенза • Рабочий стол", 128, 162);

    // App icon: Сбер (green rounded square)
    ctx.fillStyle = "#16a34a";
    ctx.beginPath();
    ctx.roundRect(36, 224, 78, 78, 20);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 40px sans-serif";
    ctx.fillText("₽", 75, 276);
    ctx.font = "bold 18px sans-serif";
    ctx.fillText("Сбер", 75, 326);

    // App icon: Настройки (slate rounded square)
    ctx.fillStyle = "#475569";
    ctx.beginPath();
    ctx.roundRect(142, 224, 78, 78, 20);
    ctx.fill();
    ctx.fillStyle = "#f1f5f9";
    ctx.font = "bold 38px sans-serif";
    ctx.fillText("⚙", 181, 276);
    ctx.font = "bold 18px sans-serif";
    ctx.fillText("Опции", 181, 326);

    // Subtle hint bar at bottom
    ctx.fillStyle = "rgba(255,255,255,0.14)";
    ctx.beginPath();
    ctx.roundRect(22, 404, 212, 48, 24);
    ctx.fill();
    ctx.fillStyle = "#e2e8f0";
    ctx.font = "bold 17px sans-serif";
    ctx.fillText("TAB — открыть телефон", 128, 434);
    this.phoneTex.needsUpdate = true;
  }

  setActive(key) {
    if (this.currentKey === key) return;
    this.currentKey = key;
    Object.entries(this.meshes).forEach(([k, m]) => { m.visible = k === key; });
    this.rig.visible = Boolean(key);
  }

  triggerRecoil() {
    this.recoil = 1.0;
    if (this.muzzleFlash) {
      this.muzzleFlash.visible = true;
      setTimeout(() => { if (this.muzzleFlash) this.muzzleFlash.visible = false; }, 70);
    }
  }

  update(dt, walkSpeed) {
    if (!this.rig.visible) return;
    this.recoil = Math.max(0, this.recoil - dt * 8);
    const bob = Math.sin(performance.now() * 0.006) * Math.min(0.012, walkSpeed * 0.002);
    this.rig.position.set(0.28, -0.22 + bob + this.recoil * 0.03, -0.44 + this.recoil * 0.06);
    this.rig.rotation.set(this.recoil * 0.35, -0.18, 0);
  }
}
