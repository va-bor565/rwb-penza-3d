export const FLOOR_H = 3.6;
export const SLAB_THICKNESS = 0.24;
export const ROOF_Y = 11.2;
export const FLOORS = [1, 2, 3];

export const WAREHOUSE = {
  minX: -16.2,
  maxX: 16.2,
  minZ: -13.2,
  maxZ: 20.5,
  mezzFrontZ: 10.2,
  crossFrontZ: 6.6,
  rackFrontZ: 2.8,
  bayLength: 2.5,
  baysPerSide: 5, // S01..S05 left side (+X facing), S06..S10 right side (-X facing)
  rackDepth: 0.84,
  rackHeight: 2.94,
  // Tier rules:
  // 01 (P1 bottom): КГТ — large items inside a large pull-out crate
  // 02 (P2 mid):    Обычная ячейка — medium items inside a pull-out crate
  // 03 (P3 mid):    Обычная ячейка — medium items inside a pull-out crate
  // 04 (P4 top):    БЕЗ ящиков — large boxed items directly on the shelf
  shelfLevels: [0.14, 0.94, 1.58, 2.22],
  shelfClearance: [0.76, 0.60, 0.60, 0.68],
  shelfTiers: ["kgt", "mid", "mid", "top_box"],
  cellsPerBay: 3, // 3 crate slots per bay along Z
  lift: {
    minX: -1.9,
    maxX: 1.9,
    minZ: 6.6,
    maxZ: 10.2,
    speed: 2.4,
  },
  stair1: {
    minX: -14.8,
    maxX: -12.4,
    bottomZ: 16.2,
    topZ: 10.2,
    bottomY: 0.0,
    topY: FLOOR_H,
  },
  stair2: {
    minZ: 10.2,
    maxZ: 12.4,
    bottomX: -11.6,
    topX: -5.6,
    landingMaxX: -3.4,
    bottomY: FLOOR_H,
    topY: FLOOR_H * 2,
  },
  // Special assignment QR stand on Floor 1 (required to start picking!)
  startQR: {
    x: -3.1,
    z: 11.4,
  },
  // Blue normal gofras on ground floor (E1)
  gofras: [
    { x: 6.4, z: 13.6, rotY: -Math.PI * 0.5, label: "ГОФРА №1", number: 1, isDefect: false },
    { x: 6.4, z: 15.8, rotY: -Math.PI * 0.5, label: "ГОФРА №2", number: 2, isDefect: false },
    { x: 9.6, z: 13.6, rotY: -Math.PI * 0.5, label: "ГОФРА №3", number: 3, isDefect: false },
    { x: 9.6, z: 15.8, rotY: -Math.PI * 0.5, label: "ГОФРА №4", number: 4, isDefect: false },
  ],
  // Separate defect/reject gofras named by supervisor desk ("СТОЛ СТАРШИХ")
  defectGofras: [
    { x: 6.4, z: 18.4, rotY: -Math.PI * 0.5, label: "БРАК №5", number: 5, isDefect: true },
    { x: 9.6, z: 18.4, rotY: -Math.PI * 0.5, label: "БРАК №6", number: 6, isDefect: true },
  ],
  supervisorDesk: {
    x: -7.2,
    z: 16.6,
  },
  forklift: {
    x: 13.2,
    z: 17.8,
    rotY: -2.4,
  },
};

// Block and row definitions: Penza numeric format ПЗ1 / ПЗ2
export const BLOCK_ROWS = [
  { blockNum: 1, block: "ПЗ1", rowNum: 1, row: "01", centerX: -13.2, leftFrontX: -14.6, rightFrontX: -11.8 },
  { blockNum: 1, block: "ПЗ1", rowNum: 2, row: "02", centerX: -8.8,  leftFrontX: -10.2, rightFrontX: -7.4  },
  { blockNum: 1, block: "ПЗ1", rowNum: 3, row: "03", centerX: -4.4,  leftFrontX: -5.8,  rightFrontX: -3.0  },
  { blockNum: 2, block: "ПЗ2", rowNum: 1, row: "01", centerX: 4.4,   leftFrontX: 3.0,   rightFrontX: 5.8   },
  { blockNum: 2, block: "ПЗ2", rowNum: 2, row: "02", centerX: 8.8,   leftFrontX: 7.4,   rightFrontX: 10.2  },
  { blockNum: 2, block: "ПЗ2", rowNum: 3, row: "03", centerX: 13.2,  leftFrontX: 11.8,  rightFrontX: 14.6  },
];

export function floorToY(floor) {
  return (floor - 1) * FLOOR_H;
}

export function yToFloor(y) {
  if (y < FLOOR_H - 0.6) return 1;
  if (y < FLOOR_H * 2 - 0.6) return 2;
  return 3;
}

export function posToBlockLabel(x, z) {
  if (z > WAREHOUSE.rackFrontZ + 1.0) {
    if (z > WAREHOUSE.mezzFrontZ) return "АТРИУМ";
    return "ПРОХОД";
  }
  if (x < -2.2) return "ПЗ1";
  if (x > 2.2) return "ПЗ2";
  return "ЦЕНТР";
}

// New Penza numeric address format: ПЗ1.02.03.05.02
// (блок ПЗ1/ПЗ2 . этаж 01-03 . ряд 01-03 . стеллаж 01-10 . полка 01-04)
export function formatAddress(a) {
  const f = String(a.floor).padStart(2, "0");
  const r = String(a.rowNum).padStart(2, "0");
  const s = String(a.section).padStart(2, "0");
  const p = String(a.shelf).padStart(2, "0");
  return `ПЗ${a.blockNum}.${f}.${r}.${s}.${p}`;
}

export function addressCode(a) {
  const f = String(a.floor).padStart(2, "0");
  const r = String(a.rowNum).padStart(2, "0");
  const s = String(a.section).padStart(2, "0");
  const p = String(a.shelf).padStart(2, "0");
  return `PZ${a.blockNum}.${f}.${r}.${s}.${p}`;
}

// Compute slot world position inside a shelf section (cell slot 1..3 inside the bay)
export function computeCellWorldPos(blockNum, floor, rowNum, section, shelf, cell = 2) {
  const rowDef = BLOCK_ROWS.find((r) => r.blockNum === blockNum && r.rowNum === rowNum);
  const isLeftSide = section <= WAREHOUSE.baysPerSide;
  const bayIdx = isLeftSide ? section - 1 : section - WAREHOUSE.baysPerSide - 1;
  const dir = isLeftSide ? 1 : -1;
  const frontX = isLeftSide ? rowDef.leftFrontX : rowDef.rightFrontX;

  const bayCenterZ = WAREHOUSE.rackFrontZ - (bayIdx + 0.5) * WAREHOUSE.bayLength;
  const slotPitch = WAREHOUSE.bayLength / WAREHOUSE.cellsPerBay;
  const cellOffset = (cell - 2) * (slotPitch - 0.03);
  const cellZ = dir === 1 ? bayCenterZ - cellOffset : bayCenterZ + cellOffset;
  const shelfY = floorToY(floor) + WAREHOUSE.shelfLevels[shelf - 1];
  const centerX = frontX - dir * (WAREHOUSE.rackDepth * 0.48);

  return {
    x: centerX,
    y: shelfY,
    z: cellZ,
    frontX,
    dir,
    bayCenterZ,
    aisleX: rowDef.centerX,
    bayIdx,
    side: isLeftSide ? 0 : 1,
    tier: WAREHOUSE.shelfTiers[shelf - 1],
  };
}

// Product catalog split by authentic WB shelf tier rules:
// - kgt (shelf 01): big items fitting cleanly inside a large pull-out crate
// - mid (shelves 02 & 03): medium items inside standard pull-out crates
// - top_box (shelf 04): bulky boxed items sitting directly on top shelf WITHOUT crates
export const ITEM_CATALOG = [
  // ---- MEDIUM (Shelves 02 & 03) ----
  {
    sku: "WB-104821",
    name: "Кроссовки Abibas",
    category: "Обувь",
    tier: "mid",
    size: [0.30, 0.14, 0.21],
    color: "#22468a",
    accent: "#f4f6fb",
    mass: 0.9,
    fragility: 0.18,
    damageThreshold: 7.8,
    reward: 150,
    fine: 320,
    style: "box",
  },
  {
    sku: "WB-229104",
    name: "Фен Dyson-копия",
    category: "Техника",
    tier: "mid",
    size: [0.28, 0.12, 0.22],
    color: "#39294f",
    accent: "#ff4db2",
    mass: 1.05,
    fragility: 0.72,
    damageThreshold: 4.4,
    reward: 290,
    fine: 650,
    style: "box",
  },
  {
    sku: "WB-330912",
    name: "Ваза хрустальная",
    category: "Хрупкое",
    tier: "mid",
    size: [0.19, 0.26, 0.19],
    color: "#d9ecf5",
    accent: "#e53935",
    mass: 0.8,
    fragility: 0.96,
    damageThreshold: 3.1,
    reward: 350,
    fine: 850,
    style: "fragile_box",
  },
  {
    sku: "WB-441028",
    name: "Худи фиолетовое WB",
    category: "Одежда",
    tier: "mid",
    size: [0.28, 0.08, 0.23],
    color: "#cb11ab",
    accent: "#ffffff",
    mass: 0.55,
    fragility: 0.05,
    damageThreshold: 12.0,
    reward: 110,
    fine: 180,
    style: "polybag",
  },
  {
    sku: "WB-552817",
    name: "Сыворотка для лица",
    category: "Косметика",
    tier: "mid",
    size: [0.15, 0.19, 0.15],
    color: "#f6e9f2",
    accent: "#d81b60",
    mass: 0.35,
    fragility: 0.84,
    damageThreshold: 3.7,
    reward: 220,
    fine: 480,
    style: "fragile_box",
  },
  {
    sku: "WB-663410",
    name: "Наушники Pro Pods",
    category: "Электроника",
    tier: "mid",
    size: [0.18, 0.11, 0.18],
    color: "#f2f4f7",
    accent: "#2d2f36",
    mass: 0.42,
    fragility: 0.65,
    damageThreshold: 4.8,
    reward: 260,
    fine: 590,
    style: "box",
  },
  {
    sku: "WB-991045",
    name: "Кружка с мемом",
    category: "Хрупкое",
    tier: "mid",
    size: [0.17, 0.16, 0.17],
    color: "#fff8ee",
    accent: "#e53935",
    mass: 0.48,
    fragility: 0.90,
    damageThreshold: 3.3,
    reward: 230,
    fine: 540,
    style: "fragile_box",
  },
  {
    sku: "WB-205619",
    name: "Джинсы Mom Fit",
    category: "Одежда",
    tier: "mid",
    size: [0.26, 0.07, 0.22],
    color: "#3b5998",
    accent: "#e0e7ff",
    mass: 0.6,
    fragility: 0.05,
    damageThreshold: 12.5,
    reward: 115,
    fine: 190,
    style: "polybag",
  },
  {
    sku: "WB-319482",
    name: "Лампа настольная",
    category: "Свет",
    tier: "mid",
    size: [0.20, 0.26, 0.19],
    color: "#d9c2a3",
    accent: "#ef4444",
    mass: 1.0,
    fragility: 0.78,
    damageThreshold: 4.0,
    reward: 270,
    fine: 620,
    style: "fragile_box",
  },

  // ---- КГТ IN BOTTOM CRATE (Shelf 01) ----
  {
    sku: "WB-701204",
    name: "Пылесос циклон КГТ",
    category: "Техника",
    tier: "kgt",
    size: [0.42, 0.30, 0.30],
    color: "#374151",
    accent: "#f97316",
    mass: 2.1,
    fragility: 0.55,
    damageThreshold: 4.9,
    reward: 320,
    fine: 700,
    style: "cardboard",
  },
  {
    sku: "WB-774199",
    name: "Набор сковород КГТ",
    category: "Кухня",
    tier: "kgt",
    size: [0.40, 0.24, 0.30],
    color: "#c89660",
    accent: "#2a2a2a",
    mass: 1.9,
    fragility: 0.30,
    damageThreshold: 6.5,
    reward: 260,
    fine: 480,
    style: "cardboard",
  },
  {
    sku: "WB-118743",
    name: "Корм мешок 5 кг КГТ",
    category: "Зоотовары",
    tier: "kgt",
    size: [0.38, 0.34, 0.28],
    color: "#2e7d32",
    accent: "#ffca28",
    mass: 2.4,
    fragility: 0.20,
    damageThreshold: 8.2,
    reward: 250,
    fine: 420,
    style: "cardboard",
  },

  // ---- TOP SHELF BIG BOXES WITHOUT CRATES (Shelf 04) ----
  {
    sku: "WB-885201",
    name: "Микроволновка (кор.)",
    category: "Техника",
    tier: "top_box",
    size: [0.48, 0.34, 0.38],
    color: "#b88c5d",
    accent: "#dc2626",
    mass: 2.6,
    fragility: 0.72,
    damageThreshold: 4.2,
    reward: 390,
    fine: 920,
    style: "fragile_box",
  },
  {
    sku: "WB-889310",
    name: "Обогреватель XXL",
    category: "Дом",
    tier: "top_box",
    size: [0.46, 0.36, 0.32],
    color: "#c19a6b",
    accent: "#2563eb",
    mass: 2.3,
    fragility: 0.55,
    damageThreshold: 5.0,
    reward: 340,
    fine: 750,
    style: "cardboard",
  },
  {
    sku: "WB-892415",
    name: "Подгузники мегапак",
    category: "Дом",
    tier: "top_box",
    size: [0.44, 0.32, 0.36],
    color: "#d4a977",
    accent: "#cb11ab",
    mass: 1.6,
    fragility: 0.12,
    damageThreshold: 9.0,
    reward: 240,
    fine: 360,
    style: "cardboard",
  },
];

export const ITEM_BY_SKU = Object.fromEntries(ITEM_CATALOG.map((i) => [i.sku, i]));

export function getItemsForTier(tier) {
  return ITEM_CATALOG.filter((it) => it.tier === tier);
}

export function getRank(picked) {
  if (picked < 5) return "Стажёр";
  if (picked < 15) return "Сборщик 1 разряда";
  if (picked < 30) return "Опытный пикер";
  if (picked < 60) return "Король мезонина";
  return "Легенда склада WB";
}
