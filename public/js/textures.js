import * as THREE from "three";

function makeCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

function makeTex(canvas, repeatX = 1, repeatY = 1, srgb = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createGratedFloorTexture(rx = 16, ry = 12) {
  const c = makeCanvas(256, 256);
  const g = c.getContext("2d");
  // Galvanized steel base matching mezzanine photos
  g.fillStyle = "#8a8d89";
  g.fillRect(0, 0, 256, 256);

  // Ribbed grated grooves
  for (let x = 0; x < 256; x += 16) {
    g.fillStyle = "#626563";
    g.fillRect(x, 0, 6, 256);
    g.fillStyle = "#b0b2ad";
    g.fillRect(x + 6, 0, 3, 256);
    g.fillStyle = "#959894";
    g.fillRect(x + 9, 0, 7, 256);
  }
  // Cross tie bars
  for (let y = 0; y < 256; y += 64) {
    g.fillStyle = "rgba(70,72,70,0.45)";
    g.fillRect(0, y, 256, 4);
    g.fillStyle = "rgba(215,215,210,0.35)";
    g.fillRect(0, y + 4, 256, 2);
  }
  // Subtle grime & scuffing
  for (let i = 0; i < 450; i++) {
    g.fillStyle = `rgba(55,50,42,${Math.random() * 0.08})`;
    g.fillRect(Math.random() * 256, Math.random() * 256, 3 + Math.random() * 14, 2 + Math.random() * 6);
  }
  return makeTex(c, rx, ry);
}

export function createGratedBumpTexture(rx = 16, ry = 12) {
  const c = makeCanvas(128, 128);
  const g = c.getContext("2d");
  g.fillStyle = "#a0a0a0";
  g.fillRect(0, 0, 128, 128);
  for (let x = 0; x < 128; x += 8) {
    g.fillStyle = "#2b2b2b";
    g.fillRect(x, 0, 3, 128);
    g.fillStyle = "#dcdcdc";
    g.fillRect(x + 3, 0, 2, 128);
  }
  return makeTex(c, rx, ry, false);
}

export function createConcreteTexture(rx = 10, ry = 10) {
  const c = makeCanvas(256, 256);
  const g = c.getContext("2d");
  g.fillStyle = "#8d908b";
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    const v = 115 + Math.floor(Math.random() * 48);
    g.fillStyle = `rgba(${v},${v},${v - 4},0.16)`;
    g.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 4, 2 + Math.random() * 4);
  }
  // Slab expansion joints
  g.strokeStyle = "rgba(60,62,58,0.45)";
  g.lineWidth = 2;
  g.strokeRect(1, 1, 254, 254);
  return makeTex(c, rx, ry);
}

export function createCeilingDeckTexture(rx = 14, ry = 14) {
  const c = makeCanvas(256, 256);
  const g = c.getContext("2d");
  g.fillStyle = "#7a8086";
  g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 24) {
    g.fillStyle = "#52575d";
    g.fillRect(0, y, 256, 10);
    g.fillStyle = "#a2a8ae";
    g.fillRect(0, y + 10, 256, 3);
    g.fillStyle = "#888e94";
    g.fillRect(0, y + 13, 256, 11);
  }
  return makeTex(c, rx, ry);
}

export function createCrateTexture(baseColor = "#2d3539", labelSeed = 1) {
  const c = makeCanvas(256, 192);
  const g = c.getContext("2d");
  g.fillStyle = baseColor;
  g.fillRect(0, 0, 256, 192);

  // Outer raised frame
  g.strokeStyle = "rgba(255,255,255,0.12)";
  g.lineWidth = 10;
  g.strokeRect(8, 8, 240, 176);

  // Vertical ribs
  for (let x = 22; x < 236; x += 26) {
    g.fillStyle = "rgba(0,0,0,0.28)";
    g.fillRect(x, 22, 14, 148);
    g.fillStyle = "rgba(255,255,255,0.06)";
    g.fillRect(x + 14, 22, 4, 148);
  }
  // Horizontal perforations
  for (let y = 34; y < 164; y += 22) {
    g.fillStyle = "rgba(0,0,0,0.34)";
    g.fillRect(20, y, 216, 7);
  }
  // Handle cutout at top
  g.fillStyle = "rgba(0,0,0,0.65)";
  g.fillRect(92, 14, 72, 20);

  // White barcode label sticker (like photos 1 & 4)
  if (labelSeed % 3 !== 0) {
    const lx = 96;
    const ly = 58 + (labelSeed % 2) * 14;
    g.fillStyle = "#f4f5f0";
    g.fillRect(lx, ly, 64, 52);
    g.fillStyle = "#181818";
    for (let bx = lx + 6; bx < lx + 56; bx += 4) {
      g.fillRect(bx, ly + 8, Math.random() > 0.4 ? 2 : 1, 28);
    }
    g.fillRect(lx + 10, ly + 40, 44, 5);
  }

  return makeTex(c, 1, 1);
}

// Royal blue corrugated gaylord ("гофра") texture matching photo 5
export function createGofraTexture() {
  const c = makeCanvas(512, 512);
  const g = c.getContext("2d");

  const grad = g.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, "#104be0");
  grad.addColorStop(0.5, "#0d3ec2");
  grad.addColorStop(1, "#092f96");
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 512);

  // Horizontal fold creases
  for (let y = 90; y < 512; y += 110) {
    g.fillStyle = "rgba(255,255,255,0.09)";
    g.fillRect(0, y, 512, 4);
    g.fillStyle = "rgba(0,0,20,0.22)";
    g.fillRect(0, y + 4, 512, 6);
  }
  // Vertical polypropylene flutes
  for (let x = 0; x < 512; x += 12) {
    g.fillStyle = "rgba(255,255,255,0.035)";
    g.fillRect(x, 0, 4, 512);
  }
  // Scuffs & warehouse wear
  for (let i = 0; i < 650; i++) {
    g.fillStyle = Math.random() > 0.3
      ? `rgba(210,225,255,${Math.random() * 0.1})`
      : `rgba(5,12,40,${Math.random() * 0.12})`;
    g.fillRect(Math.random() * 512, Math.random() * 512, 4 + Math.random() * 24, 2 + Math.random() * 5);
  }
  // Translucent glossy packing tape seam (like photo 5)
  g.strokeStyle = "rgba(225,236,255,0.42)";
  g.lineWidth = 22;
  g.beginPath();
  g.moveTo(490, 140);
  g.quadraticCurveTo(360, 290, 240, 495);
  g.stroke();
  g.strokeStyle = "rgba(255,255,255,0.25)";
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(486, 144);
  g.quadraticCurveTo(356, 294, 236, 495);
  g.stroke();

  // Horizontal tape strip
  g.fillStyle = "rgba(220,235,255,0.24)";
  g.fillRect(0, 128, 512, 24);

  // Small white shipping/QR labels at top-right (just like photo 5)
  drawSticker(g, 370, 22, 58, 72, "WB");
  drawSticker(g, 434, 48, 54, 48, "QR");

  return makeTex(c, 1, 1);
}

function drawSticker(g, x, y, w, h, tag) {
  g.fillStyle = "#f4f6f9";
  g.fillRect(x, y, w, h);
  g.strokeStyle = "#cbd5e1";
  g.lineWidth = 2;
  g.strokeRect(x, y, w, h);
  g.fillStyle = "#111";
  if (tag === "QR") {
    for (let ry = 0; ry < 5; ry++) {
      for (let rx = 0; rx < 5; rx++) {
        if ((rx + ry * 3) % 2 === 0 || (rx === 0 || ry === 0)) {
          g.fillRect(x + 8 + rx * 7, y + 8 + ry * 7, 5, 5);
        }
      }
    }
  } else {
    g.font = "bold 12px sans-serif";
    g.fillText("WB", x + 6, y + 16);
    for (let bx = x + 6; bx < x + w - 6; bx += 4) {
      g.fillRect(bx, y + 22, (bx % 8 === 0) ? 2 : 1, h - 30);
    }
  }
}

export function createSignTexture(title, subtitle = "", bg = "#1c1f24", fg = "#ffffff", border = "#cb11ab") {
  const c = makeCanvas(512, 192);
  const g = c.getContext("2d");
  g.fillStyle = bg;
  g.fillRect(0, 0, 512, 192);
  g.strokeStyle = border;
  g.lineWidth = 14;
  g.strokeRect(7, 7, 498, 178);

  const maxW = 456;
  const fitText = (txt, startSize, minSize = 22) => {
    let sz = startSize;
    while (sz > minSize) {
      g.font = `bold ${sz}px 'Segoe UI', Arial, sans-serif`;
      if (g.measureText(txt).width <= maxW) break;
      sz -= 2;
    }
    return sz;
  };

  g.fillStyle = fg;
  g.textAlign = "center";
  g.textBaseline = "middle";
  if (subtitle) {
    fitText(title, 72, 30);
    g.fillText(title, 256, 76);
    g.fillStyle = border === "#ff6b00" ? "#ffb366" : "#f5a6e6";
    fitText(subtitle, 38, 18);
    g.fillText(subtitle, 256, 140);
  } else {
    fitText(title, 68, 28);
    g.fillText(title, 256, 98);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// High-contrast QR plaque for shelf cells ("МХ")
export function createCellQRTexture(shortLabel, code, highlight = false) {
  const c = makeCanvas(256, 128);
  const g = c.getContext("2d");
  g.fillStyle = highlight ? "#dcfce7" : "#f8fafc";
  g.fillRect(0, 0, 256, 128);
  g.strokeStyle = highlight ? "#16a34a" : "#22252a";
  g.lineWidth = highlight ? 8 : 5;
  g.strokeRect(4, 4, 248, 120);

  // Deterministic pseudo-QR code on left
  let hash = 0;
  for (let i = 0; i < code.length; i++) hash = ((hash << 5) - hash + code.charCodeAt(i)) | 0;
  const cells = 9;
  const cellPx = 9;
  const ox = 16;
  const oy = 22;
  g.fillStyle = "#111827";
  for (let ry = 0; ry < cells; ry++) {
    for (let rx = 0; rx < cells; rx++) {
      const corner = (rx < 3 && ry < 3) || (rx >= cells - 3 && ry < 3) || (rx < 3 && ry >= cells - 3);
      const borderCorner = corner && (rx === 0 || ry === 0 || rx === 2 || ry === 2 || rx === cells - 1 || rx === cells - 3 || ry === cells - 1 || ry === cells - 3);
      const v = Math.abs(Math.sin(hash * 0.001 + rx * 12.9898 + ry * 78.233));
      if (borderCorner || (!corner && v > 0.45)) {
        g.fillRect(ox + rx * cellPx, oy + ry * cellPx, cellPx - 1, cellPx - 1);
      }
    }
  }

  g.fillStyle = "#0f172a";
  g.font = "bold 34px 'Segoe UI', Arial, sans-serif";
  g.textAlign = "left";
  g.fillText(shortLabel, 108, 56);

  g.fillStyle = "#cb11ab";
  g.font = "bold 20px monospace";
  g.fillText("MX • QR", 108, 86);

  g.fillStyle = "#475569";
  g.font = "15px monospace";
  g.fillText(code.slice(0, 14), 108, 108);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBarcodeStickerTexture(sku, name, fragile = false) {
  const c = makeCanvas(256, 160);
  const g = c.getContext("2d");
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, 256, 160);
  g.strokeStyle = fragile ? "#dc2626" : "#1f2937";
  g.lineWidth = 6;
  g.strokeRect(3, 3, 250, 154);

  // Header
  g.fillStyle = fragile ? "#dc2626" : "#cb11ab";
  g.fillRect(8, 8, 240, 28);
  g.fillStyle = "#ffffff";
  g.font = "bold 16px sans-serif";
  g.fillText(fragile ? "⚠ ХРУПКОЕ • WB" : "WILDBERRIES • ШК", 16, 28);

  // Barcode stripes deterministic from SKU
  let seed = 0;
  for (let i = 0; i < sku.length; i++) seed = (seed * 31 + sku.charCodeAt(i)) >>> 0;
  g.fillStyle = "#000000";
  let bx = 22;
  let i = 0;
  while (bx < 234) {
    const bits = (seed >> (i % 16)) & 3;
    const w = 2 + (bits === 3 ? 4 : bits === 0 ? 1 : 2);
    g.fillRect(bx, 46, w, 68);
    bx += w + 2 + ((i + seed) % 3);
    i++;
  }

  g.fillStyle = "#111827";
  g.font = "bold 24px monospace";
  g.textAlign = "center";
  g.fillText(sku, 128, 134);

  g.fillStyle = "#4b5563";
  g.font = "13px sans-serif";
  g.fillText(name.slice(0, 24), 128, 150);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createItemTexture(baseColor, accent, style, name, fragile) {
  const c = makeCanvas(256, 256);
  const g = c.getContext("2d");
  g.fillStyle = baseColor;
  g.fillRect(0, 0, 256, 256);

  if (style === "polybag") {
    // Wrinkled glossy polybag highlights
    for (let i = 0; i < 40; i++) {
      g.strokeStyle = `rgba(255,255,255,${0.08 + Math.random() * 0.14})`;
      g.lineWidth = 2 + Math.random() * 5;
      g.beginPath();
      const y = Math.random() * 256;
      g.moveTo(0, y);
      g.quadraticCurveTo(128, y + (Math.random() - 0.5) * 44, 256, y + (Math.random() - 0.5) * 28);
      g.stroke();
    }
    g.fillStyle = accent;
    g.globalAlpha = 0.9;
    g.fillRect(0, 108, 256, 36);
    g.globalAlpha = 1;
    g.fillStyle = baseColor;
    g.font = "bold 28px sans-serif";
    g.textAlign = "center";
    g.fillText("WB", 128, 136);
  } else if (style === "cardboard") {
    // Kraft box texture + tape
    for (let i = 0; i < 600; i++) {
      g.fillStyle = `rgba(70,40,15,${Math.random() * 0.12})`;
      g.fillRect(Math.random() * 256, Math.random() * 256, 3, 2);
    }
    g.fillStyle = "rgba(218,195,152,0.55)";
    g.fillRect(108, 0, 40, 256);
    g.fillStyle = accent;
    g.fillRect(18, 198, 220, 38);
  } else {
    // Retail box w/ accent band
    g.fillStyle = accent;
    g.fillRect(0, 0, 256, 42);
    g.fillRect(0, 214, 256, 42);
    g.strokeStyle = "rgba(255,255,255,0.22)";
    g.lineWidth = 6;
    g.strokeRect(10, 10, 236, 236);
  }

  // Name badge
  g.fillStyle = "rgba(0,0,0,0.45)";
  g.fillRect(16, 62, 224, 38);
  g.fillStyle = "#ffffff";
  g.font = "bold 20px sans-serif";
  g.textAlign = "center";
  g.fillText(name.slice(0, 18), 128, 88);

  if (fragile) {
    g.fillStyle = "#dc2626";
    g.fillRect(16, 162, 224, 34);
    g.fillStyle = "#ffffff";
    g.font = "bold 18px sans-serif";
    g.fillText("⚠ ХРУПКОЕ / ВЕРХ ↑", 128, 185);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createDamageOverlayTexture() {
  const c = makeCanvas(256, 256);
  const g = c.getContext("2d");
  g.clearRect(0, 0, 256, 256);
  g.fillStyle = "rgba(180, 20, 20, 0.25)";
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = "#111111";
  g.lineWidth = 5;
  // Jagged cracks
  const paths = [
    [[128, 128], [90, 82], [44, 60], [10, 22]],
    [[128, 128], [176, 92], [220, 74], [248, 35]],
    [[128, 128], [104, 178], [72, 210], [45, 248]],
    [[128, 128], [164, 165], [212, 198], [240, 242]],
    [[90, 82], [116, 36]],
    [[176, 92], [190, 140]],
  ];
  paths.forEach((pts) => {
    g.beginPath();
    g.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
    g.stroke();
  });
  g.fillStyle = "#dc2626";
  g.fillRect(42, 108, 172, 40);
  g.fillStyle = "#ffffff";
  g.font = "bold 26px sans-serif";
  g.textAlign = "center";
  g.fillText("БРАК / БОЙ", 128, 137);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createMonitorTexture() {
  const c = makeCanvas(512, 300);
  const g = c.getContext("2d");
  g.fillStyle = "#160a24";
  g.fillRect(0, 0, 512, 300);
  g.fillStyle = "#cb11ab";
  g.fillRect(0, 0, 512, 42);
  g.fillStyle = "#ffffff";
  g.font = "bold 22px sans-serif";
  g.fillText("WB СКЛАД • ПАНЕЛЬ СТАРШИХ", 18, 28);

  // Mock KPI blocks
  const cards = [
    ["Э1-Э3 ОНЛАЙН", "100%", "#22c55e"],
    ["ОТБОР / ЧАС", "1 428", "#a855f7"],
    ["ШТРАФЫ", "24 800 ₽", "#ef4444"],
  ];
  cards.forEach(([t, v, col], idx) => {
    const x = 18 + idx * 162;
    g.fillStyle = "#26123b";
    g.fillRect(x, 60, 150, 74);
    g.fillStyle = "#cbd5e1";
    g.font = "bold 13px sans-serif";
    g.fillText(t, x + 12, 82);
    g.fillStyle = col;
    g.font = "bold 24px monospace";
    g.fillText(v, x + 12, 118);
  });

  // Bars
  g.fillStyle = "#26123b";
  g.fillRect(18, 152, 476, 130);
  for (let i = 0; i < 12; i++) {
    const h = 24 + ((i * 37) % 85);
    g.fillStyle = i % 3 === 0 ? "#cb11ab" : "#7c3aed";
    g.fillRect(36 + i * 37, 266 - h, 24, h);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createDefectGofraTexture() {
  const c = makeCanvas(512, 512);
  const g = c.getContext("2d");

  const grad = g.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, "#b91c1c");
  grad.addColorStop(0.5, "#991b1b");
  grad.addColorStop(1, "#7f1d1d");
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 512);

  // Horizontal fold creases
  for (let y = 90; y < 512; y += 110) {
    g.fillStyle = "rgba(255,255,255,0.08)";
    g.fillRect(0, y, 512, 4);
    g.fillStyle = "rgba(0,0,0,0.28)";
    g.fillRect(0, y + 4, 512, 6);
  }
  // Yellow-black hazard warning stripe near top
  g.save();
  g.beginPath();
  g.rect(0, 28, 512, 42);
  g.clip();
  g.fillStyle = "#facc15";
  g.fillRect(0, 28, 512, 42);
  g.fillStyle = "#18181b";
  for (let x = -40; x < 560; x += 48) {
    g.beginPath();
    g.moveTo(x, 70);
    g.lineTo(x + 24, 28);
    g.lineTo(x + 42, 28);
    g.lineTo(x + 18, 70);
    g.fill();
  }
  g.restore();

  drawSticker(g, 370, 86, 58, 72, "WB");
  drawSticker(g, 434, 108, 54, 48, "QR");
  return makeTex(c, 1, 1);
}

export function createStartQRTexture() {
  const c = makeCanvas(512, 512);
  const g = c.getContext("2d");
  g.fillStyle = "#fdf4ff";
  g.fillRect(0, 0, 512, 512);
  g.strokeStyle = "#cb11ab";
  g.lineWidth = 20;
  g.strokeRect(10, 10, 492, 492);

  g.fillStyle = "#4c0a6e";
  g.fillRect(20, 20, 472, 74);
  g.fillStyle = "#ffffff";
  g.font = "bold 36px 'Segoe UI', Arial, sans-serif";
  g.textAlign = "center";
  g.fillText("QR ЗАДАНИЯ • СБОРКА", 256, 69);

  // Crisp giant QR matrix
  const cells = 15;
  const px = 20;
  const ox = (512 - cells * px) / 2;
  const oy = 118;
  g.fillStyle = "#111827";
  for (let ry = 0; ry < cells; ry++) {
    for (let rx = 0; rx < cells; rx++) {
      const inTL = rx < 4 && ry < 4;
      const inTR = rx >= cells - 4 && ry < 4;
      const inBL = rx < 4 && ry >= cells - 4;
      const corner = inTL || inTR || inBL;
      const bTL = inTL && (rx === 0 || ry === 0 || rx === 3 || ry === 3 || (rx >= 1 && rx <= 2 && ry >= 1 && ry <= 2));
      const bTR = inTR && (rx === cells - 4 || ry === 0 || rx === cells - 1 || ry === 3 || (rx >= cells - 3 && rx <= cells - 2 && ry >= 1 && ry <= 2));
      const bBL = inBL && (rx === 0 || ry === cells - 4 || rx === 3 || ry === cells - 1 || (rx >= 1 && rx <= 2 && ry >= cells - 3 && ry <= cells - 2));
      const bit = Math.abs(Math.sin(rx * 19.31 + ry * 47.77 + 2.1)) > 0.44;
      if (bTL || bTR || bBL || (!corner && bit)) {
        g.fillRect(ox + rx * px, oy + ry * px, px - 2, px - 2);
      }
    }
  }

  g.fillStyle = "#cb11ab";
  g.font = "bold 30px 'Segoe UI', Arial, sans-serif";
  g.fillText("ПИКНИ ЛАЗЕРОМ ТСД", 256, 462);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createRWBPenzaTexture() {
  const c = makeCanvas(1024, 320);
  const g = c.getContext("2d");

  // Deep matte black background with diagonal subtle glossy stripe
  g.fillStyle = "#0e0c12";
  g.fillRect(0, 0, 1024, 320);

  // Pink-magenta accent stripes & glowing border
  const pinkGrad = g.createLinearGradient(0, 0, 1024, 320);
  pinkGrad.addColorStop(0, "#ff2ea6");
  pinkGrad.addColorStop(0.5, "#cb11ab");
  pinkGrad.addColorStop(1, "#ff4fb8");
  g.strokeStyle = pinkGrad;
  g.lineWidth = 18;
  g.strokeRect(10, 10, 1004, 300);

  // Diagonal dark-pink slash motif behind text
  g.fillStyle = "rgba(255, 46, 166, 0.14)";
  g.beginPath();
  g.moveTo(0, 320);
  g.lineTo(280, 0);
  g.lineTo(540, 0);
  g.lineTo(260, 320);
  g.fill();

  g.beginPath();
  g.moveTo(640, 320);
  g.lineTo(920, 0);
  g.lineTo(1024, 0);
  g.lineTo(790, 320);
  g.fill();

  // Giant bold split logo: RWB (pink) + PENZA (white/pink outline)
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = "900 132px 'Segoe UI', Arial, sans-serif";
  g.shadowColor = "#ff2ea6";
  g.shadowBlur = 24;
  g.fillStyle = "#ff2ea6";
  g.fillText("RWB PENZA", 512, 134);

  g.shadowBlur = 8;
  g.fillStyle = "#0f0d14";
  g.fillRect(142, 222, 740, 52);
  g.strokeStyle = "#ff2ea6";
  g.lineWidth = 3;
  g.strokeRect(142, 222, 740, 52);

  g.shadowBlur = 0;
  g.fillStyle = "#f8fafc";
  g.font = "800 24px 'Segoe UI', Arial, sans-serif";
  g.fillText("ЛОГИСТИЧЕСКИЙ ЦЕНТР • СТАРШИЕ СМЕНЫ", 512, 249);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createCorrugatedWallTexture(rx = 10, ry = 2) {
  const c = makeCanvas(256, 256);
  const g = c.getContext("2d");
  g.fillStyle = "#4b515a";
  g.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 16) {
    g.fillStyle = "#393e46";
    g.fillRect(x, 0, 6, 256);
    g.fillStyle = "#626a75";
    g.fillRect(x + 6, 0, 3, 256);
    g.fillStyle = "#525963";
    g.fillRect(x + 9, 0, 7, 256);
  }
  // Subtle WB horizontal accent band at waist height
  g.fillStyle = "rgba(18, 16, 24, 0.35)";
  g.fillRect(0, 220, 256, 36);
  return makeTex(c, rx, ry);
}

export function createSafetyPosterTexture(title, sub, color = "#cb11ab") {
  const c = makeCanvas(384, 512);
  const g = c.getContext("2d");
  g.fillStyle = "#181420";
  g.fillRect(0, 0, 384, 512);
  g.strokeStyle = color;
  g.lineWidth = 16;
  g.strokeRect(8, 8, 368, 496);
  g.fillStyle = color;
  g.fillRect(16, 16, 352, 108);
  g.fillStyle = "#ffffff";
  g.textAlign = "center";
  g.font = "900 44px 'Segoe UI', Arial, sans-serif";
  g.fillText("⚠ WB", 192, 86);
  g.font = "900 36px 'Segoe UI', Arial, sans-serif";
  const lines = title.split("\n");
  lines.forEach((ln, i) => g.fillText(ln, 192, 220 + i * 48));
  g.fillStyle = "#fde68a";
  g.font = "bold 24px 'Segoe UI', Arial, sans-serif";
  sub.split("\n").forEach((ln, i) => g.fillText(ln, 192, 360 + i * 34));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createFaceTexture(mood = "neutral", skin = "#e5bfa0") {
  const c = makeCanvas(128, 128);
  const g = c.getContext("2d");
  g.fillStyle = skin;
  g.fillRect(0, 0, 128, 128);

  if (mood === "angry") {
    // Scowling red cheeks/forehead tint for Rafael!
    g.fillStyle = "rgba(220, 38, 38, 0.14)";
    g.fillRect(0, 0, 128, 128);
    // Steep V-shaped angry eyebrows
    g.strokeStyle = "#5c4a2e";
    g.lineWidth = 7;
    g.beginPath(); g.moveTo(18, 34); g.lineTo(54, 50); g.stroke();
    g.beginPath(); g.moveTo(110, 34); g.lineTo(74, 50); g.stroke();
    // Narrow irritated eyes
    g.fillStyle = "#18181b";
    g.fillRect(30, 52, 18, 10);
    g.fillRect(80, 52, 18, 10);
    // Sneering frown
    g.strokeStyle = "#3f1d1d";
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(32, 98);
    g.quadraticCurveTo(64, 78, 96, 98);
    g.stroke();
    // Grumpy wrinkles
    g.strokeStyle = "rgba(80,30,20,0.45)";
    g.lineWidth = 2;
    g.beginPath(); g.moveTo(56, 36); g.lineTo(58, 48); g.stroke();
    g.beginPath(); g.moveTo(72, 36); g.lineTo(70, 48); g.stroke();
  } else if (mood === "bossy") {
    // Angela: confident stern-friendly shift lead with lipstick
    g.strokeStyle = "#3b2416";
    g.lineWidth = 5;
    g.beginPath(); g.moveTo(22, 42); g.quadraticCurveTo(38, 34, 52, 42); g.stroke();
    g.beginPath(); g.moveTo(76, 42); g.quadraticCurveTo(90, 34, 106, 42); g.stroke();
    g.fillStyle = "#1f2937";
    g.beginPath(); g.arc(38, 56, 7, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(90, 56, 7, 0, Math.PI * 2); g.fill();
    // Rosy cheeks
    g.fillStyle = "rgba(244, 114, 182, 0.35)";
    g.beginPath(); g.arc(24, 74, 11, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(104, 74, 11, 0, Math.PI * 2); g.fill();
    // Confident slight smirk lipstick
    g.strokeStyle = "#be185d";
    g.lineWidth = 6;
    g.beginPath(); g.moveTo(42, 92); g.quadraticCurveTo(64, 102, 86, 88); g.stroke();
  } else if (mood === "gbr") {
    // Stern security guard face
    g.fillStyle = "#111827";
    g.fillRect(20, 38, 36, 7);
    g.fillRect(72, 38, 36, 7);
    g.fillStyle = "#09090b";
    g.fillRect(28, 50, 18, 9);
    g.fillRect(82, 50, 18, 9);
    // Flat serious mouth + stubble
    g.fillStyle = "rgba(30, 28, 28, 0.25)";
    g.fillRect(18, 84, 92, 40);
    g.strokeStyle = "#2b1d1d";
    g.lineWidth = 6;
    g.beginPath(); g.moveTo(38, 94); g.lineTo(90, 94); g.stroke();
  } else {
    // Default slightly mischievous (Kleshnya!)
    g.strokeStyle = "#292524";
    g.lineWidth = 5;
    g.beginPath(); g.moveTo(22, 44); g.lineTo(52, 40); g.stroke();
    g.beginPath(); g.moveTo(76, 42); g.lineTo(106, 46); g.stroke();
    g.fillStyle = "#18181b";
    g.beginPath(); g.arc(38, 58, 6, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(90, 58, 6, 0, Math.PI * 2); g.fill();
    g.strokeStyle = "#3f2e24";
    g.lineWidth = 5;
    g.beginPath(); g.moveTo(42, 92); g.quadraticCurveTo(64, 100, 86, 92); g.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSpeechBubbleTexture(text) {
  const c = makeCanvas(512, 160);
  const g = c.getContext("2d");
  g.clearRect(0, 0, 512, 160);
  g.fillStyle = "#ffffff";
  g.beginPath();
  g.roundRect(14, 10, 484, 114, 24);
  g.fill();
  g.strokeStyle = "#dc2626";
  g.lineWidth = 10;
  g.stroke();
  // Pointer triangle
  g.fillStyle = "#ffffff";
  g.beginPath();
  g.moveTo(234, 122);
  g.lineTo(256, 152);
  g.lineTo(278, 122);
  g.closePath();
  g.fill();

  g.fillStyle = "#991b1b";
  g.textAlign = "center";
  g.textBaseline = "middle";
  let sz = 36;
  while (sz > 18) {
    g.font = `900 ${sz}px 'Segoe UI', Arial, sans-serif`;
    if (g.measureText(text).width <= 440) break;
    sz -= 2;
  }
  g.fillText(text, 256, 67);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createNameplateTexture(name, sub = "") {
  const c = makeCanvas(256, 72);
  const g = c.getContext("2d");
  g.fillStyle = "rgba(22, 12, 34, 0.85)";
  g.roundRect(4, 4, 248, 64, 14);
  g.fill();
  g.strokeStyle = "#cb11ab";
  g.lineWidth = 4;
  g.stroke();
  g.fillStyle = "#ffffff";
  g.font = "bold 28px sans-serif";
  g.textAlign = "center";
  g.fillText(name.slice(0, 16), 128, sub ? 32 : 44);
  if (sub) {
    g.fillStyle = "#f0abfc";
    g.font = "bold 18px monospace";
    g.fillText(sub, 128, 56);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
