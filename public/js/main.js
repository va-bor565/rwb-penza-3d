import * as THREE from "three";
import * as CANNON from "cannon-es";
import {
  WAREHOUSE,
  BLOCK_ROWS,
  ITEM_CATALOG,
  FLOOR_H,
  FLOORS,
  floorToY,
  yToFloor,
  posToBlockLabel,
  formatAddress,
  addressCode,
  computeCellWorldPos,
  getItemsForTier,
  getRank,
} from "./config.js";
import { SoundEngine } from "./audio.js";
import { Warehouse } from "./warehouse.js";
import { createContactAO } from "./contactAO.js";
import { prepareInterior } from "./interior.js";
import { WarehouseNPCs } from "./npcs.js";
import { SecurityCameras } from "./cameras.js";
import { LobbyWing, LOBBY_COORDS } from "./lobby.js";
import { BOOST_CATALOG, createBoostInstance, HeldBoostRig } from "./boosts.js";
import { PoliceCutscene, MedicCutscene } from "./policeCutscene.js";
import { renderMarketplaceCardHTML } from "./productCards.js";
import { ItemManager } from "./items.js";
import { Cart } from "./cart.js";
import { TSDDevice } from "./tsd.js";
import { MultiplayerClient } from "./multiplayer.js";

// ==================== DOM REFS ====================
const canvas = document.getElementById("game-canvas");
const hudBalance = document.getElementById("hud-balance");
const hudLoc = document.getElementById("hud-loc");
const hudOnline = document.getElementById("hud-online");
const hudTask = document.getElementById("hud-task");
const hudTaskLabel = document.getElementById("hud-task-label");
const hudTaskAddr = document.getElementById("hud-task-addr");
const hudTaskItem = document.getElementById("hud-task-item");
const hudTaskStep = document.getElementById("hud-task-step");
const compassWrap = document.getElementById("compass-wrap");
const compassArrow = document.getElementById("compass-arrow");
const compassDist = document.getElementById("compass-dist");
const crosshair = document.getElementById("crosshair");
const promptPill = document.getElementById("prompt-pill");
const throwBarWrap = document.getElementById("throw-bar-wrap");
const throwBarFill = document.getElementById("throw-bar-fill");
const toastFeed = document.getElementById("toast-feed");
const bigBanner = document.getElementById("big-banner");
const tsdHotspot = document.getElementById("tsd-hotspot");
const tsdOverlay = document.getElementById("tsd-overlay");
const tsdBody = document.getElementById("tsd-body");
const tsdClock = document.getElementById("tsd-clock");
const tsdConn = document.getElementById("tsd-conn");
const tsdHdrBal = document.getElementById("tsd-hdr-bal");
const startOverlay = document.getElementById("start-overlay");
const startBtn = document.getElementById("start-btn");
const startNameInput = document.getElementById("start-name-input");
const supModal = document.getElementById("supervisor-modal");
const supTitle = document.getElementById("sup-title");
const supText = document.getElementById("sup-text");
const supOkBtn = document.getElementById("sup-ok-btn");
const gbrModal = document.getElementById("gbr-modal");
const gbrText = document.getElementById("gbr-text");
const gbrCalmBtn = document.getElementById("gbr-calm-btn");
const gbrRageBtn = document.getElementById("gbr-rage-btn");
const gbrBoostModal = document.getElementById("gbr-boost-modal");
const gbrBoostText = document.getElementById("gbr-boost-text");
const gbrBoostPayBtn = document.getElementById("gbr-boost-pay");
const gbrBoostBeatBtn = document.getElementById("gbr-boost-beat");
const lockerModal = document.getElementById("locker-modal");
const lockerBody = document.getElementById("locker-body");
const lockerCloseBtn = document.getElementById("locker-close-btn");
const shopModal = document.getElementById("shop-modal");
const shopBalEl = document.getElementById("shop-bal");
const shopItemsEl = document.getElementById("shop-items");
const shopCloseBtn = document.getElementById("shop-close-btn");
const kppModal = document.getElementById("kpp-modal");
const kppStepEl = document.getElementById("kpp-step");
const kppNeedleEl = document.getElementById("kpp-needle");
const kppZoneEl = document.getElementById("kpp-zone");
const kppHitBtn = document.getElementById("kpp-hit-btn");
const policeModal = document.getElementById("police-modal");
const policeBribeBtn = document.getElementById("police-bribe-btn");
const policeJailBtn = document.getElementById("police-jail-btn");
const buffBar = document.getElementById("buff-bar");
const hotbarEl = document.getElementById("hotbar");
const phoneOverlay = document.getElementById("phone-overlay");
const phoneBody = document.getElementById("phone-body");
const phClock = document.getElementById("ph-clock");
const phNavHome = document.getElementById("ph-nav-home");
const phNavClose = document.getElementById("ph-nav-close");
const fullscreenBtn = document.getElementById("fullscreen-btn");
const mobileControlsEl = document.getElementById("mobile-controls");
const mobJoyBase = document.getElementById("mobile-joy-base");
const mobJoyKnob = document.getElementById("mobile-joy-knob");
const mobBtnScan = document.getElementById("mob-btn-scan");
const mobBtnAct = document.getElementById("mob-btn-act");
const mobBtnE = document.getElementById("mob-btn-e");
const mobBtnRot = document.getElementById("mob-btn-rot");
const mobBtnJump = document.getElementById("mob-btn-jump");

const CAT_ICONS = {
  "Обувь": "👟",
  "Техника": "🔌",
  "Хрупкое": "🍷",
  "Одежда": "🧥",
  "Косметика": "💄",
  "Электроника": "🎧",
  "Кухня": "🍳",
  "Дом": "🛋",
  "Зоотовары": "🐱",
  "Свет": "💡",
};

const TIER_LABELS = {
  kgt: "КГТ • ящик внизу (01)",
  mid: "Среднегабарит • ящик",
  top_box: "Верх • коробка БЕЗ ящика",
};

// ==================== RENDERER & SCENE ====================
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1;

const scene = new THREE.Scene();
scene.matrixAutoUpdate = false;
scene.background = new THREE.Color(0x282b30);
scene.environmentIntensity = 0.52;
const warehouseLayer = new THREE.Group();
const lobbyLayer = new THREE.Group();
scene.add(warehouseLayer, lobbyLayer);

const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.05, 95);
scene.add(camera);

// Only High needs the reflection probe. Cache it across quality changes.
let envMapTex = null;
let contactAO = null;
function createReflectionProbe() {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x4a5362);
  const topLight = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, 22),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 3.5, 4), side: THREE.DoubleSide })
  );
  topLight.position.y = 8;
  topLight.rotation.x = Math.PI * 0.5;
  for (const x of [-7, 0, 7]) {
    const strip = topLight.clone();
    strip.position.x = x;
    envScene.add(strip);
  }
  const sidePink = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 8),
    new THREE.MeshBasicMaterial({ color: 0x8b267d, side: THREE.DoubleSide })
  );
  sidePink.position.set(-10, 2, 0);
  sidePink.rotation.y = Math.PI * 0.5;
  envScene.add(sidePink);
  const sideCool = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 8),
    new THREE.MeshBasicMaterial({ color: 0x8db2d6, side: THREE.DoubleSide })
  );
  sideCool.position.set(10, 2, 0);
  sideCool.rotation.y = -Math.PI * 0.5;
  envScene.add(sideCool);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const map = pmrem.fromScene(envScene, 0.04).texture;
  pmrem.dispose();
  for (const source of [topLight, sidePink, sideCool]) {
    source.geometry.dispose();
    source.material.dispose();
  }
  return map;
}

// ==================== PHYSICS WORLD ====================
const world = new CANNON.World({
  gravity: new CANNON.Vec3(0, -15.5, 0),
});
world.broadphase = new CANNON.SAPBroadphase(world);
world.solver.iterations = 10;

const physMats = {
  floor: new CANNON.Material("floor"),
  wall: new CANNON.Material("wall"),
  metal: new CANNON.Material("metal"),
  plastic: new CANNON.Material("plastic"),
  cardboard: new CANNON.Material("cardboard"),
  player: new CANNON.Material("player"),
};

world.addContactMaterial(new CANNON.ContactMaterial(physMats.cardboard, physMats.floor, { friction: 0.65, restitution: 0.14 }));
world.addContactMaterial(new CANNON.ContactMaterial(physMats.cardboard, physMats.plastic, { friction: 0.72, restitution: 0.08 }));
world.addContactMaterial(new CANNON.ContactMaterial(physMats.cardboard, physMats.metal, { friction: 0.45, restitution: 0.22 }));
world.addContactMaterial(new CANNON.ContactMaterial(physMats.cardboard, physMats.cardboard, { friction: 0.58, restitution: 0.12 }));
world.addContactMaterial(new CANNON.ContactMaterial(physMats.player, physMats.floor, { friction: 0.02, restitution: 0.0 }));
world.addContactMaterial(new CANNON.ContactMaterial(physMats.player, physMats.wall, { friction: 0.0, restitution: 0.0 }));
world.addContactMaterial(new CANNON.ContactMaterial(physMats.player, physMats.metal, { friction: 0.0, restitution: 0.0 }));

// ==================== GAME STATE ====================
const sound = new SoundEngine();
const warehouse = new Warehouse(warehouseLayer, world, physMats, scene);
const lobby = new LobbyWing(lobbyLayer, world, physMats);
lobby.buildWarehouseReturnDoor(warehouseLayer);
prepareInterior(warehouseLayer, [warehouse.liftGroup, warehouse.cellBeacon, warehouse.startQRBeacon, warehouse.supervisorBeacon]);
prepareInterior(lobbyLayer, [lobby.coatFlapL, lobby.coatFlapR]);
const npcs = new WarehouseNPCs(warehouseLayer);
const cameras = new SecurityCameras(warehouseLayer);
const policeCutscene = new PoliceCutscene(scene, camera);
const medicCutscene = new MedicCutscene(scene, camera);

// X-ray glowing target marker visible THROUGH ALL WALLS when Снюсик is active!
const snusBeacon = new THREE.Mesh(
  new THREE.OctahedronGeometry(0.24, 0),
  new THREE.MeshBasicMaterial({ color: 0x22c55e, depthTest: false, transparent: true, opacity: 0.92 })
);
snusBeacon.renderOrder = 999;
snusBeacon.visible = false;
scene.add(snusBeacon);

const savedMode = localStorage.getItem("wb_control_mode");
const savedQuality = localStorage.getItem("wb_graphics_quality");
const state = {
  started: false,
  pointerLocked: false,
  pointerLockWarmup: 0,
  controlMode: savedMode === "pc" || savedMode === "mobile" || savedMode === "auto" ? savedMode : "auto",
  graphicsQuality: savedQuality === "low" || savedQuality === "medium" || savedQuality === "high" ? savedQuality : "high",
  isMobileUI: false,
  yaw: LOBBY_COORDS.spawn.yaw,
  pitch: -0.05,
  mouseSens: 0.0022,
  showCompass: true,
  holdingCart: false,
  heldItem: null,
  heldSpinQuat: new THREE.Quaternion(),

  // Location & Clothes & Contraband Boosts
  location: "lobby", // 'lobby' | 'warehouse'
  inUniform: false,  // starts in civilian clothes holding Sber bank phone!
  hotbar: [null, null, null], // max 3 carried contraband boosts (slots 2,3,4)
  lockerStash: [],            // unlimited stash inside personal locker
  activeSlot: 0,              // 0 = TSD (or Sber phone in lobby), 1..3 = hotbar boost!
  invisTimer: 0,              // seconds left for Зелье невидимости
  snusTimer: 0,               // seconds left for Снюсик
  policeTimer: 0,             // 180s countdown after shooting someone!
  hasKilledSomeone: false,    // when true, ГБР flees in panic instead of busting for contraband!
  gbrPanicTimer: 0,           // shared multiplayer panic timer when ANYONE shoots!
  gbrBoostCooldown: 0,

  // Modal guards
  throwCharging: false,
  throwHoldTime: 0,
  throwCharge: 0,
  scanningInput: false,
  rotateMode: false,
  supModalOpen: false,
  gbrModalOpen: false,
  gbrBoostModalOpen: false,
  lockerModalOpen: false,
  shopModalOpen: false,
  kppModalOpen: false,
  policeModalOpen: false,
  phoneModalOpen: false,
  phonePage: "home", // home | sber | settings
  draggedByGBR: false,

  // KPP smuggling mini-game state
  kppNeedHits: 1,
  kppHitsDone: 0,
  kppNeedlePos: 0,
  kppNeedleDir: 1,
  kppZoneLeft: 38,
  kppZoneWidth: 24,

  // Economy & Role
  role: null,
  needStartQR: false,
  balance: 0,
  earnedTotal: 0,
  finesTotal: 0,
  pickedCount: 0,
  brokenCount: 0,
  history: [],
  tasksCompletedInWave: 0,
  waveSize: 3,
  waveFloor: null,

  // Active task (paused — NOT destroyed! — while state.defectCase is active!)
  task: null,
  needGofra: false,

  // Broken items waiting to be spotted by a spinning CCTV camera OR patrolling ГБР!
  unreportedBroken: [], // Array<item>
  defectCase: null,

  // Lift smooth local simulation
  liftY: 0,
  prevLiftY: 0,
  liftServerY: 0,
  liftTargetFloor: 1,
  liftFloor: 1,
  liftMoving: false,

  tsdPage: "home",
  lastScanAt: 0,
  stepAccum: 0,
  bannerTimer: 0,
  distanceWalked: 0,
  lastPosX: 0.4,
  lastPosZ: 15.6,
  firstTaskEver: true,
};

const playerRadius = 0.36;
const playerBody = new CANNON.Body({
  mass: 75,
  material: physMats.player,
  fixedRotation: true,
  allowSleep: false,
  linearDamping: 0.88,
});
playerBody.addShape(new CANNON.Sphere(playerRadius), new CANNON.Vec3(0, playerRadius, 0));
playerBody.addShape(new CANNON.Sphere(0.30), new CANNON.Vec3(0, 1.15, 0));
playerBody.position.set(LOBBY_COORDS.spawn.x, LOBBY_COORDS.spawn.y, LOBBY_COORDS.spawn.z);
world.addBody(playerBody);

const cart = new Cart(warehouseLayer, world, physMats, 1.55, 0, 13.6);
const tsd = new TSDDevice(camera, scene);
const heldBoost = new HeldBoostRig(camera);
const raycaster = new THREE.Raycaster();
const centerNDC = new THREE.Vector2(0, 0);

function anyModalOpen() {
  return tsd.zoomed || state.supModalOpen || state.gbrModalOpen || state.gbrBoostModalOpen ||
         state.lockerModalOpen || state.shopModalOpen || state.kppModalOpen || state.policeModalOpen || state.phoneModalOpen;
}

function setPhoneOpen(open) {
  state.phoneModalOpen = open;
  sound.beepClick();
  if (open) {
    state.phonePage = "home";
    document.exitPointerLock?.();
    phoneOverlay.classList.remove("hidden");
    tsdHotspot.style.display = "none";
    renderPhoneOverlay();
  } else {
    phoneOverlay.classList.add("hidden");
    tsdHotspot.style.display = "block";
    if (state.started && !state.isMobileUI) safeRequestPointerLock();
  }
}

function renderPhoneOverlay() {
  phClock.textContent = nowTimeStr();
  if (state.phonePage === "home") {
    phoneBody.innerHTML = `
      <div style="text-align:center;color:#e2e8f0;margin-top:8px;">
        <div style="font-size:38px;font-weight:200;font-family:monospace;">${nowTimeStr()}</div>
        <div style="font-size:12px;color:#cbd5e1;">RWB Пенза • ${state.location === "lobby" ? "Фойе / Гардероб" : "Склад"}</div>
      </div>
      <div class="ph-app-grid">
        <button class="ph-app" data-ph="sber">
          <div class="ph-app-ico sber">🟢</div>
          <span>Сбер</span>
        </button>
        <button class="ph-app" data-ph="settings">
          <div class="ph-app-ico settings">⚙️</div>
          <span>Настройки</span>
        </button>
      </div>
      <div style="margin-top:46px;background:rgba(255,255,255,0.08);border-radius:14px;padding:10px 12px;font-size:11px;color:#e2e8f0;text-align:center;">
        Переоденься в <b>МОЙ ШКАФЧИК</b> (зелёные уголки), чтобы получить рабочий ТСД!
      </div>
    `;
  } else if (state.phonePage === "sber") {
    const rows = state.history.slice(0, 10).map((h) => `
      <div class="log-row ${h.kind}" style="color:#f1f5f9;border-bottom-color:rgba(255,255,255,0.12);">
        <span>[${h.time}] ${h.text}</span>
        <b>${h.amount > 0 ? "+" : ""}${h.amount}\u00A0₽</b>
      </div>
    `).join("") || `<div style="font-size:12px;color:#94a3b8;text-align:center;padding:10px;">Операций пока нет</div>`;
    phoneBody.innerHTML = `
      <div class="sber-card">
        <div style="font-size:13px;font-weight:800;opacity:0.9;">СБЕР • WB ЗАРПЛАТА</div>
        <div style="font-size:11px;opacity:0.8;margin-top:2px;">Карта Мир • •••• 4821</div>
        <div style="font-size:28px;font-weight:900;font-family:monospace;margin-top:12px;">${state.balance}\u00A0₽</div>
        <div style="font-size:11px;margin-top:6px;opacity:0.9;">Заработано: +${state.earnedTotal}\u00A0₽ · Штрафы: -${state.finesTotal}\u00A0₽</div>
      </div>
      <div style="font-size:12px;font-weight:800;color:#86efac;margin-bottom:4px;">История операций</div>
      ${rows}
    `;
  } else if (state.phonePage === "settings") {
    const gq = state.graphicsQuality;
    const m = state.controlMode;
    const btnG = (k, lbl) => `<button class="tsd-btn ${gq === k ? "green" : ""}" data-pgfx="${k}" style="margin:0;padding:6px 4px;font-size:11px;">${lbl}</button>`;
    const btnM = (k, lbl) => `<button class="tsd-btn ${m === k ? "green" : ""}" data-pmode="${k}" style="margin:0;padding:6px 4px;font-size:11px;">${lbl}</button>`;
    phoneBody.innerHTML = `
      <div style="color:#fff;">
        <div style="font-size:14px;font-weight:800;margin-bottom:10px;">⚙️ Настройки</div>
        <div style="font-size:11px;color:#cbd5e1;margin-bottom:4px;">Графика (для слабых телефонов)</div>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:5px;margin-bottom:12px;">
          ${btnG("low", "Низкая")}${btnG("medium", "Средняя")}${btnG("high", "Высокая")}
        </div>
        <div style="font-size:11px;color:#cbd5e1;margin-bottom:4px;">Режим управления</div>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:5px;margin-bottom:12px;">
          ${btnM("auto", "Авто")}${btnM("pc", "ПК")}${btnM("mobile", "Мобила")}
        </div>
        <label style="font-size:11px;color:#cbd5e1;">Громкость: ${Math.round(sound.volume * 100)}%</label>
        <input id="ph-vol" type="range" min="0" max="100" value="${Math.round(sound.volume * 100)}" style="width:100%;margin:4px 0 10px;" />
        <label style="font-size:11px;color:#cbd5e1;">Чувствительность камеры</label>
        <input id="ph-sens" type="range" min="5" max="50" value="${Math.round(state.mouseSens * 10000)}" style="width:100%;margin:4px 0;" />
      </div>
    `;
  }

  phoneBody.querySelectorAll("[data-ph]").forEach((b) => {
    b.addEventListener("click", () => {
      sound.beepClick();
      state.phonePage = b.getAttribute("data-ph");
      renderPhoneOverlay();
    });
  });
  phoneBody.querySelectorAll("[data-pgfx]").forEach((b) => {
    b.addEventListener("click", () => {
      sound.beepClick();
      applyGraphicsQuality(b.getAttribute("data-pgfx"));
      renderPhoneOverlay();
    });
  });
  phoneBody.querySelectorAll("[data-pmode]").forEach((b) => {
    b.addEventListener("click", () => {
      sound.beepClick();
      state.controlMode = b.getAttribute("data-pmode");
      localStorage.setItem("wb_control_mode", state.controlMode);
      applyControlMode();
      renderPhoneOverlay();
    });
  });
  const pv = document.getElementById("ph-vol");
  if (pv) pv.addEventListener("input", () => sound.setVolume(Number(pv.value) / 100));
  const ps = document.getElementById("ph-sens");
  if (ps) ps.addEventListener("input", () => { state.mouseSens = Number(ps.value) / 10000; });
}

phNavHome.addEventListener("click", () => { sound.beepClick(); state.phonePage = "home"; renderPhoneOverlay(); });
phNavClose.addEventListener("click", () => setPhoneOpen(false));

function updateHotbarUI() {
  const icon0 = document.getElementById("hb-icon-0");
  const lbl0 = document.getElementById("hb-lbl-0");
  icon0.textContent = state.inUniform ? "📟" : "📱";
  lbl0.textContent = state.inUniform ? "ТСД" : "Телефон";

  for (let i = 0; i < 3; i++) {
    const it = state.hotbar[i];
    const ic = document.getElementById(`hb-icon-${i + 1}`);
    const lb = document.getElementById(`hb-lbl-${i + 1}`);
    ic.textContent = it ? it.icon : "";
    lb.textContent = it ? (it.maxUses > 1 ? `${it.short} ${it.usesLeft}` : it.short) : "Пусто";
  }
  hotbarEl.querySelectorAll(".hb-slot").forEach((el) => {
    el.classList.toggle("active", Number(el.getAttribute("data-slot")) === state.activeSlot);
  });

  // Toggle 3D TSD vs Sber Phone vs Held 3D Boost!
  if (state.activeSlot === 0) {
    if (state.inUniform) {
      tsd.rig.visible = tsd.zoomT < 0.85;
      heldBoost.setActive(null);
    } else {
      tsd.rig.visible = false;
      heldBoost.renderPhoneBalance(state.balance);
      heldBoost.setActive("phone");
    }
  } else {
    tsd.rig.visible = false;
    const boost = state.hotbar[state.activeSlot - 1];
    heldBoost.setActive(boost ? boost.id : null);
  }
}

function selectHotbarSlot(slot) {
  state.activeSlot = Math.max(0, Math.min(3, slot));
  if (state.activeSlot > 0 && !state.hotbar[state.activeSlot - 1]) {
    state.activeSlot = 0;
  }
  state.scanningInput = false;
  sound.beepClick();
  updateHotbarUI();
}

hotbarEl.querySelectorAll(".hb-slot").forEach((el) => {
  el.addEventListener("click", () => {
    if (!state.started || anyModalOpen()) return;
    selectHotbarSlot(Number(el.getAttribute("data-slot")));
  });
});

function formatMMSS(sec) {
  const s = Math.max(0, Math.ceil(sec));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

function updateBuffBar() {
  let html = "";
  if (state.invisTimer > 0) html += `<div class="buff-pill">🧪 Невидимка ${formatMMSS(state.invisTimer)}</div>`;
  if (state.snusTimer > 0) html += `<div class="buff-pill snus">🥫 Снюсик ${formatMMSS(state.snusTimer)}</div>`;
  if (state.policeTimer > 0) html += `<div class="buff-pill police">🚨 ПОЛИЦИЯ ${formatMMSS(state.policeTimer)}</div>`;
  buffBar.innerHTML = html;
}

// ==================== POINTER LOCK HELPER ====================
function safeRequestPointerLock() {
  try {
    const res = canvas.requestPointerLock?.();
    if (res && typeof res.catch === "function") res.catch(() => {});
  } catch {}
}

// ==================== ITEM IMPACT / FRAGILITY / SUPERVISOR CALL ====================
function applyGraphicsQuality(q) {
  state.graphicsQuality = q;
  localStorage.setItem("wb_graphics_quality", q);
  const cap = q === "high" ? 2 : q === "medium" ? 1.4 : 1;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
  if (q === "high" && !envMapTex) envMapTex = createReflectionProbe();
  scene.environment = q === "high" ? envMapTex : null;
  scene.fog = q === "low" ? null : new THREE.FogExp2(0x526581, 0.019);
  renderer.setSize(window.innerWidth, window.innerHeight);
  updateContactAO();
  warehouse.applyGraphicsQuality(q);
  lobby.applyGraphicsQuality(q);
}
function updateContactAO() {
  // Keep the multisampled scene buffer bounded on very large displays.
  if (state.graphicsQuality === "high" && canvas.width * canvas.height <= 3840000) {
    contactAO ??= createContactAO(renderer);
  } else {
    contactAO?.dispose();
    contactAO = null;
  }
}
if (!savedQuality && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent || "")) {
  state.graphicsQuality = "medium";
}
applyGraphicsQuality(state.graphicsQuality);

function triggerDefectCaught(item, source, gbrQuote = null) {
  if (item.reportedBroken) return;
  item.reportedBroken = true;
  state.unreportedBroken = state.unreportedBroken.filter((x) => x !== item);

  applyFine(item.def.fine, item.def.name, source === "camera" ? "камера засекла бой" : "ГБР спалил бой");

  const chosenIdx = Math.floor(Math.random() * WAREHOUSE.defectGofras.length);
  const chosenGofra = WAREHOUSE.defectGofras[chosenIdx];
  const speakers = ["Анжела", "Рафаэль", "Клешня"];
  state.defectCase = {
    itemId: item.id,
    itemName: item.def.name,
    fine: item.def.fine,
    sku: item.def.sku,
    speaker: speakers[Math.floor(Math.random() * speakers.length)],
    spokeToSupervisor: false,
    wasDragged: false,
    assignedIndex: chosenIdx,
    assignedNumber: chosenGofra.number,
    assignedLabel: chosenGofra.label,
  };

  if (source === "camera") {
    sound.cameraAlarm();
    showBigBanner(`КАМЕРА ЗАСЕКЛА БОЙ!\nШТРАФ -${item.def.fine}\u00A0₽`, "fine", 3.0);
    tsd.flash("#b91c1c", `КАМЕРА!\n-${item.def.fine} ₽\nК СТАРШИМ!`, 2.0);
    showToast(`Камера заметила разбитый «${item.def.name}»! Волна на паузе — иди к СТОЛУ СТАРШИХ!`, "fine");
  } else {
    sound.gbrYell();
    document.exitPointerLock?.();
    state.gbrModalOpen = true;
    gbrText.innerHTML =
      `«<b>${gbrQuote || "БЛЯ, ТЫ ЧЁ ТВОРИШЬ?!"}</b><br/><br/>` +
      `Разбил <b>«${item.def.name}»</b> — штраф <b>-${item.def.fine}\u00A0₽</b>!<br/>` +
      `Бери брак и пиздуй к столу старших!»`;
    gbrModal.classList.remove("hidden");
  }

  // NOTE: DO NOT clear state.task! Wave is only PAUSED until defect is resolved!
  updateHUD();
  refreshTSDScreen();
  if (tsd.zoomed) renderTSDOverlay();
}

// Check if a broken item is tucked safely inside ANY active shelf pull-out crate (hidden from cameras & ГБР!)
function isItemHiddenInShelfCrate(item) {
  const pos = item.body.position;
  for (const c of warehouse.activePullCrates.values()) {
    const dx = Math.abs(pos.x - c.group.position.x);
    const dz = Math.abs(pos.z - c.baseZ);
    const dy = pos.y - c.baseY;
    if (dx <= c.innerD * 0.58 && dz <= c.innerW * 0.58 && dy >= -0.05 && dy <= c.wallH + 0.16) {
      return true;
    }
  }
  return false;
}

function handleItemImpact(item, impactVel) {
  const isFragile = item.def.fragility >= 0.65;
  sound.impact(impactVel / 9.0, isFragile);

  if (item.broken || item.inGofra) return;

  const thresh = item.def.damageThreshold;
  if (impactVel < thresh) return;

  const excess = (impactVel - thresh) / thresh;
  const dmgAdd = isFragile ? 0.58 + excess * 0.75 : 0.38 + excess * 0.48;
  item.damage = Math.min(1, item.damage + dmgAdd);

  if (item.damage >= 0.45 && item.damage < 1) {
    itemManager.showCracked(item);
    sound.crunchBreak(false);
    showToast(`Хруст! «${item.def.name}» помялся (${Math.round(item.damage * 100)}%)`, "fine");
  }

  if (item.damage >= 1) {
    itemManager.markBroken(item);
    item.reportedBroken = false;
    item.wasWaveItem = Boolean(state.task && item.def.sku === state.task.item.sku && item.isTarget);
    sound.crunchBreak(isFragile);

    // Check immediately ONLY if item is NOT in cart, NOT hidden in shelf crate, and player is NOT invisible!
    const inCartNow = cart.isPointInsideCrate(item.body.position);
    const inShelfNow = isItemHiddenInShelfCrate(item);
    const hiddenNow = inCartNow || inShelfNow;
    const camHit = (!hiddenNow && state.invisTimer <= 0)
      ? cameras.checkSpotted(item.body.position, yToFloor(item.body.position.y))
      : null;
    const gbrQuote = (!camHit && !hiddenNow && state.invisTimer <= 0)
      ? npcs.notifyItemBreak(item.body.position, playerBody.position)
      : null;

    if (camHit) {
      triggerDefectCaught(item, "camera");
    } else if (gbrQuote) {
      triggerDefectCaught(item, "gbr", gbrQuote);
    } else {
      if (!state.unreportedBroken.includes(item)) state.unreportedBroken.push(item);
      showBigBanner(`ХРУСТ! ТОВАР РАЗБИТ\n${hiddenNow ? "В ЯЩИКЕ НЕ ВИДНО..." : "ПОКА НЕ СПАЛИЛИ..."}`, "bad", 2.0);
      showToast(`Тс-с! «${item.def.name}» разбит. В ящике/телеге камера и ГБР не увидят!`, "info");
    }
  }
}

const itemManager = new ItemManager(scene, world, physMats, handleItemImpact, ITEM_CATALOG);

// ==================== MULTIPLAYER ====================
const mp = new MultiplayerClient(scene, {
  onStatus: () => {
    updateHUD();
    if (tsd.zoomed) renderTSDOverlay();
  },
  onWelcome: (msg) => {
    if (startNameInput.value.trim()) {
      mp.send({ type: "rename", name: startNameInput.value.trim() });
      mp.name = startNameInput.value.trim();
    } else {
      startNameInput.value = mp.name;
    }
    if (msg.world) {
      state.liftY = msg.world.lift_y || 0;
      state.prevLiftY = state.liftY;
      state.liftServerY = state.liftY;
      state.liftFloor = msg.world.lift_floor || 1;
      state.liftTargetFloor = msg.world.lift_target || 1;
      state.liftMoving = Boolean(msg.world.lift_moving);
      warehouse.setLiftY(state.liftY, 0);
      (msg.world.gofra_counts || []).forEach((cnt, idx) => {
        if (cnt > 0) warehouse.addGofraVisualItem(idx, "#cb11ab", cnt, false);
      });
      if (msg.world.npc_dead_elapsed) {
        npcs.applyInitialNpcDead(msg.world.npc_dead_elapsed);
      }
    }
    updateHUD();
    if (tsd.zoomed) renderTSDOverlay();
  },
  onLiftUpdate: (msg) => {
    // Store target/server state ONLY — animate() glides smoothly every frame (ZERO teleport/jitter!)
    const wasMoving = state.liftMoving;
    state.liftServerY = msg.y;
    state.liftFloor = msg.floor;
    state.liftTargetFloor = msg.target;
    state.liftMoving = msg.moving;
    if (!wasMoving && msg.moving) sound.liftStart();
    if (wasMoving && !msg.moving) sound.liftDing();
  },
  onGofraUpdate: (counts) => {
    counts.forEach((cnt, idx) => {
      if (cnt > (warehouse.gofras[idx]?.count || 0)) {
        warehouse.addGofraVisualItem(idx, "#22c55e", cnt, false);
      }
    });
  },
  onEvent: (ev) => showToast(ev.text, ev.kind || "info"),
  onRosterChange: () => {
    updateHUD();
    if (tsd.zoomed && state.tsdPage === "online") renderTSDOverlay();
  },
  onProfileLoaded: (prof, name) => {
    state.balance = Number(prof.balance || 0);
    state.earnedTotal = Number(prof.earned || 0);
    state.finesTotal = Number(prof.fines || 0);
    state.pickedCount = Number(prof.picked || 0);
    state.brokenCount = Number(prof.broken || 0);
    heldBoost.renderPhoneBalance(state.balance);
    updateHUD();
    refreshTSDScreen();
    if (tsd.zoomed) renderTSDOverlay();
    if (state.phoneModalOpen) renderPhoneOverlay();
    showToast(`Загружен профиль «${name}»: ${state.balance}\u00A0₽`, "money");
  },
  onNpcKill: (msg) => {
    if (msg.targetType === "supervisor") {
      npcs.killSupervisorByName(msg.name);
      showToast(`${msg.name} вырублен! 1.5 мин никаких штрафов.`, "fine");
    } else if (msg.targetType === "gbr") {
      npcs.killGBR();
      showToast("ГБР вырублен! Скоро придёт новый из гардероба.", "fine");
    }
    state.gbrPanicTimer = Math.max(state.gbrPanicTimer, 60);
  },
  onGbrState: (msg) => {
    npcs.applyRemoteGBRState(msg);
  },
  onRemoteShot: () => {
    state.gbrPanicTimer = Math.max(state.gbrPanicTimer, 60);
  },
  onLocalShot: () => {
    if (medicCutscene.active || policeCutscene.active) return;
    document.exitPointerLock?.();
    forceResetForCutscene();
    state.defectCase = null;
    state.unreportedBroken = [];
    state.task = null;
    state.needGofra = false;
    state.needStartQR = false;
    state.waveFloor = null;
    state.tasksCompletedInWave = 0;
    state.gbrPanicTimer = Math.max(state.gbrPanicTimer, 60);
    document.body.classList.add("in-cutscene");
    tsd.rig.visible = false;
    tsd.setLaserTarget(false);
    heldBoost.setActive(null);
    medicCutscene.start(mp.name, playerBody.position, sound, () => {
      state.inUniform = false;
      state.location = "lobby";
      state.holdingCart = false;
      state.scanningInput = false;
      state.activeSlot = 0;
      state.policeTimer = 0;
      state.hasKilledSomeone = false;
      state.defectCase = null;
      state.unreportedBroken = [];
      playerBody.position.set(LOBBY_COORDS.spawn.x, LOBBY_COORDS.spawn.y, LOBBY_COORDS.spawn.z);
      playerBody.velocity.set(0, 0, 0);
      state.yaw = LOBBY_COORDS.spawn.yaw;
      state.pitch = -0.05;
      document.body.classList.remove("in-cutscene");
      updateHotbarUI();
      refreshTSDScreen();
      updateHUD();
      showToast("Скорая доставила тебя в фойе! Переоденься снова.", "info");
      if (!state.isMobileUI) safeRequestPointerLock();
    });
  },
});
mp.connect();

// ==================== UI HELPERS ====================
function nowTimeStr() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function showToast(text, kind = "info") {
  const el = document.createElement("div");
  el.className = `toast ${kind}`;
  el.textContent = text;
  toastFeed.appendChild(el);
  while (toastFeed.children.length > 5) toastFeed.removeChild(toastFeed.firstChild);
  setTimeout(() => {
    el.style.opacity = "0";
    el.style.transition = "opacity 0.35s";
    setTimeout(() => el.remove(), 380);
  }, 4600);
}

function showBigBanner(text, kind = "ok", dur = 1.8) {
  bigBanner.textContent = text;
  bigBanner.className = `show ${kind}`;
  state.bannerTimer = dur;
}

function applyFine(amount, itemName, reason) {
  // While supervisors are dead (90s / 1.5 min window), NO fines are issued!
  if (npcs.hasDeadSupervisor()) {
    showToast(`Старшие мертвы — штраф за «${itemName}» некому выписать!`, "info");
    return;
  }
  state.balance -= amount;
  state.finesTotal += amount;
  state.brokenCount += 1;
  state.history.unshift({
    kind: "fine",
    text: `${itemName} (${reason})`,
    amount: -amount,
    time: nowTimeStr(),
  });
  if (state.history.length > 40) state.history.pop();
  mp.send({ type: "fine", amount, itemName, reason });
  updateHUD();
  refreshTSDScreen();
}

function applyPayout(amount, count, gofraLabel) {
  state.balance += amount;
  state.earnedTotal += amount;
  state.pickedCount += count;
  state.history.unshift({
    kind: "money",
    text: `${gofraLabel} (${count} шт.)`,
    amount,
    time: nowTimeStr(),
  });
  if (state.history.length > 40) state.history.pop();
  showBigBanner(`ВЫГРУЗКА +${amount}\u00A0₽`, "ok", 2.0);
  tsd.flash("#15803d", `ВЫГРУЖЕНО\n+${amount} ₽`, 1.3);
  updateHUD();
  refreshTSDScreen();
}

// ==================== TASK / PICKING SYSTEM ====================
function getCurrentStepText() {
  if (state.defectCase) {
    if (!state.defectCase.spokeToSupervisor) {
      return `Положи брак в тележку → к СТОЛУ СТАРШИХ [E]`;
    }
    return `Отнеси брак в ${state.defectCase.assignedLabel} [E]`;
  }
  if (!state.role) return "Нажми TAB → Роли → Сборка";
  if (state.needGofra && !state.task) {
    return "Высыпь ящик на 01 этаже в ГОФРУ №1-4 [E]";
  }
  if (state.needStartQR && !state.task) {
    return "Отсканируй спец-QR на 01 этаже [ПКМ/F]";
  }
  if (!state.task) return "Ожидание задания...";
  if (!state.task.cellScanned) {
    return state.task.addr.shelf === 4
      ? "1. Подойди к верхней полке (04) и пикни QR [ПКМ/F]"
      : "1. Найди ячейку, пикни QR [ПКМ/F] и выдвини ящик [LMB]";
  }
  if (!state.task.itemScanned) {
    return "2. Выдвини ящик [LMB], крути товар [R/Q], пикни ШК";
  }
  return "3. Положи товар в ящик на тележке [LMB]";
}

// Spawn a real task using Penza numeric format ПЗ{b}.{floor}.{row}.{section}.{shelf}
// Shelf 01 = KGT inside big hollow pull-out crate
// Shelves 02 & 03 = Medium items inside standard hollow pull-out crates
// Shelf 04 = Big boxes directly on top shelf WITHOUT crates!
function assignNewTask() {
  const first = state.firstTaskEver;
  state.firstTaskEver = false;

  // Lock the ENTIRE wave (all 3 items) to ONE floor!
  if (state.waveFloor === null) {
    state.waveFloor = first ? 1 : FLOORS[Math.floor(Math.random() * FLOORS.length)];
  }
  const floor = state.waveFloor;
  const rowDef = first
    ? BLOCK_ROWS[2] // ПЗ1 • 03 right near atrium entrance
    : BLOCK_ROWS[Math.floor(Math.random() * BLOCK_ROWS.length)];
  const section = first ? 1 : (1 + Math.floor(Math.random() * 10));
  const shelf = first ? 2 : (1 + Math.floor(Math.random() * 4)); // 1..4 all tiers!

  const addr = {
    blockNum: rowDef.blockNum,
    block: rowDef.block,
    floor,
    rowNum: rowDef.rowNum,
    row: rowDef.row,
    section,
    shelf,
  };
  const code = addressCode(addr);
  const tier = WAREHOUSE.shelfTiers[shelf - 1];
  const tierItems = getItemsForTier(tier);
  const targetDef = tierItems[Math.floor(Math.random() * tierItems.length)];

  // Clear previous active unpicked crate/items cleanly
  if (state.task && state.task.cellCode && state.task.cellCode !== code) {
    itemManager.clearCellItems(state.task.cellCode);
    warehouse.removePullOutCrate(state.task.cellCode);
  }
  itemManager.clearCellItems(code);

  const cp = computeCellWorldPos(addr.blockNum, addr.floor, addr.rowNum, addr.section, addr.shelf, 2);

  // Pick 1 decoy for bulky kgt/top_box, or 2 decoys for medium crates so EVERYTHING fits cleanly inside!
  const decoys = [];
  const wantDecoys = tier === "mid" ? 2 : 1;
  while (decoys.length < wantDecoys && decoys.length < tierItems.length - 1) {
    const d = tierItems[Math.floor(Math.random() * tierItems.length)];
    if (d.sku !== targetDef.sku && !decoys.includes(d)) decoys.push(d);
  }
  const slotList = [targetDef, ...decoys];
  for (let i = slotList.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [slotList[i], slotList[j]] = [slotList[j], slotList[i]];
  }

  let pullCrate = null;
  if (tier === "top_box") {
    // Shelf 04: NO plastic crate — hide decorative boxes in that bay & place big boxes directly on shelf board!
    warehouse.hideDecorativeCell(code);
    slotList.forEach((def, idx) => {
      const slotPos = computeCellWorldPos(addr.blockNum, addr.floor, addr.rowNum, addr.section, addr.shelf, idx === 0 ? 1 : 3);
      const face = ["+x", "-x", "+z", "-z"][Math.floor(Math.random() * 4)];
      itemManager.spawnItem(def, slotPos.x, cp.y + def.size[1] * 0.5 + 0.008, slotPos.z, {
        startStaticOnShelf: true,
        stickerFace: face,
        cellCode: code,
        isTarget: def.sku === targetDef.sku,
        rotY: (Math.random() - 0.5) * 0.14,
      });
    });
  } else {
    // Shelves 01 (КГТ), 02 & 03 (средние): REAL hollow pull-out plastic crate!
    // Place items mathematically strictly INSIDE inner crate bounds — ZERO clipping!
    pullCrate = warehouse.createPullOutCrate(addr, 2);
    const faces = ["+x", "-x", "+y", "-y", "+z", "-z"];

    slotList.forEach((def, idx) => {
      // Spread cleanly along Z (across crate width) or X (front/back) so boxes NEVER overlap walls or each other!
      let lx = 0;
      let lz = 0;
      if (tier === "kgt") {
        // Big КГТ item in front/back of spacious crate (crate inner: ~0.616 W x 0.656 D)
        lx = slotList.length === 2 ? (idx === 0 ? -0.15 : 0.15) * cp.dir : 0;
        lz = 0;
      } else {
        // Medium items arranged neatly side-by-side inside crate (zero overlap!)
        const count = slotList.length;
        if (count === 3) {
          lz = (idx - 1) * 0.19;
          lx = (idx === 1 ? 0.12 : -0.11) * cp.dir;
        } else {
          lz = (idx === 0 ? -0.15 : 0.15);
          lx = 0;
        }
      }
      // Strictly clamp inside hollow crate interior!
      const maxX = Math.max(0, pullCrate.innerD * 0.5 - def.size[0] * 0.5 - 0.015);
      const maxZ = Math.max(0, pullCrate.innerW * 0.5 - def.size[2] * 0.5 - 0.015);
      lx = Math.max(-maxX, Math.min(maxX, lx));
      lz = Math.max(-maxZ, Math.min(maxZ, lz));

      const wx = pullCrate.group.position.x + lx;
      const wy = pullCrate.innerFloorY + def.size[1] * 0.5 + 0.004;
      const wz = pullCrate.baseZ + lz;
      const face = faces[Math.floor(Math.random() * faces.length)];

      const item = itemManager.spawnItem(def, wx, wy, wz, {
        startStaticOnShelf: true,
        stickerFace: face,
        cellCode: code,
        isTarget: def.sku === targetDef.sku,
      });
      pullCrate.attachedItems.push({
        item,
        localOffset: new THREE.Vector3(lx, 0, lz),
      });
    });
  }

  state.task = {
    addr,
    cellCode: code,
    worldPos: cp,
    item: targetDef,
    tier,
    cellScanned: false,
    itemScanned: false,
    pullCrate,
  };
  state.needStartQR = false;
  state.needGofra = false;

  warehouse.setTargetCellHighlight(code, addr);
  sound.beepOk();
  showBigBanner(`НОВОЕ ЗАДАНИЕ:\n${formatAddress(addr)}`, "ok", 2.0);
  tsd.flash("#15803d", `ЗАДАНИЕ\n${formatAddress(addr)}`, 1.4);
  updateHUD();
  refreshTSDScreen();
  if (tsd.zoomed) renderTSDOverlay();
}

function getValidCartItems() {
  return cart.getCartItems(itemManager.items).filter((it) => it.scannedOk && !it.broken);
}

// ==================== HUD & TSD SYNC ====================
function updateHUD() {
  const bal = state.balance;
  hudBalance.textContent = `${bal}\u00A0₽`;
  hudBalance.className = `hud-chip hud-balance${bal < 0 ? " negative" : ""}`;
  tsdHdrBal.textContent = `${bal}\u00A0₽`;

  // Toggle HUD task card off completely in foyer/locker room & rename bottom-right button to Телефон / ТСД!
  hudTask.style.display = state.location === "lobby" ? "none" : "block";
  tsdHotspot.textContent = state.inUniform ? "ТСД [TAB]" : "Телефон [TAB]";

  if (state.location === "lobby") {
    hudLoc.textContent = playerBody.position.x < -34 ? "ФОЙЕ • RWB" : "ГАРДЕРОБ (М)";
  } else {
    const f = yToFloor(playerBody.position.y);
    const blk = posToBlockLabel(playerBody.position.x, playerBody.position.z);
    hudLoc.textContent = `0${f} эт. • ${blk}`;
  }

  const onlineCnt = mp.remotes.size + 1;
  hudOnline.textContent = mp.connected ? `● ${onlineCnt} онлайн` : `○ локально`;
  tsdConn.textContent = mp.connected ? `WS ● ${onlineCnt}` : `ОФФЛАЙН`;
  tsdClock.textContent = nowTimeStr();

  const validInCart = getValidCartItems().length;
  if (state.defectCase) {
    hudTaskLabel.textContent = `⚠ ВОЛНА НА ПАУЗЕ • БРАК`;
    hudTaskAddr.textContent = state.defectCase.spokeToSupervisor
      ? `${state.defectCase.assignedLabel} (ЭТАЖ 01)`
      : `СТОЛ СТАРШИХ (ЭТАЖ 01)`;
    hudTaskItem.textContent = `Брак: ${state.defectCase.itemName}`;
    hudTaskItem.className = "hud-task-item fragile";
  } else if (state.task) {
    hudTaskLabel.textContent = `СБОРКА ${state.tasksCompletedInWave + 1}/${state.waveSize} • В ЯЩИКЕ: ${validInCart}`;
    hudTaskAddr.textContent = formatAddress(state.task.addr);
    const fr = state.task.item.fragility >= 0.65;
    hudTaskItem.textContent = `${fr ? "⚠ ХРУПКОЕ • " : ""}${state.task.item.name} (+${state.task.item.reward}\u00A0₽)`;
    hudTaskItem.className = `hud-task-item${fr ? " fragile" : ""}`;
  } else if (state.needGofra) {
    hudTaskLabel.textContent = `ВЫГРУЗКА • В ЯЩИКЕ: ${validInCart} ШТ.`;
    hudTaskAddr.textContent = `ЭТАЖ 01 • ГОФРА №1-4`;
    hudTaskItem.textContent = `Высыпь ящик в синюю гофру [E]`;
    hudTaskItem.className = "hud-task-item";
  } else if (state.needStartQR) {
    hudTaskLabel.textContent = `РОЛЬ: СБОРКА`;
    hudTaskAddr.textContent = `QR ЗАДАНИЯ (ЭТАЖ 01)`;
    hudTaskItem.textContent = `Стенд у лифта • пикни лазером [ПКМ/F]`;
    hudTaskItem.className = "hud-task-item";
  } else {
    hudTaskLabel.textContent = `ВЫБЕРИ РОЛЬ`;
    hudTaskAddr.textContent = `НАЖМИ [TAB]`;
    hudTaskItem.textContent = `Меню ТСД → Роли → Сборка`;
    hudTaskItem.className = "hud-task-item";
  }
  hudTaskStep.textContent = getCurrentStepText();
  compassWrap.style.display = state.showCompass ? "flex" : "none";
}

function refreshTSDScreen() {
  tsd.renderScreen({
    task: state.task,
    role: state.role,
    needStartQR: state.needStartQR,
    defectCase: state.defectCase,
    balance: state.balance,
    fines: state.finesTotal,
    cartCount: getValidCartItems().length,
    waveDone: state.tasksCompletedInWave,
    waveTotal: state.waveSize,
    stepLabel: state.defectCase
      ? (state.defectCase.spokeToSupervisor ? state.defectCase.assignedLabel : "К старшим!")
      : state.task
        ? (!state.task.cellScanned ? "Скан QR" : (!state.task.itemScanned ? "Скан ШК" : "В ящик!"))
        : (state.needGofra ? "В гофру!" : (state.needStartQR ? "Спец-QR" : "Роли")),
    name: mp.name,
    onlineCount: mp.remotes.size + 1,
  });
}

// ==================== INTERACTIVE ZOOMED TSD MENU (AllegroClient-WB) ====================
function setTSDZoom(zoomed) {
  if (!state.started) return;
  if (!state.inUniform) {
    setPhoneOpen(!state.phoneModalOpen);
    return;
  }
  if (tsd.zoomed === zoomed) return;
  tsd.zoomed = zoomed;
  sound.beepClick();

  if (zoomed) {
    // Open straight onto active product card / task when a wave or defect is active!
    if (state.task || state.defectCase || state.needGofra) {
      state.tsdPage = "task";
    }
    state.scanningInput = false;
    state.throwCharging = false;
    throwBarWrap.style.display = "none";
    document.exitPointerLock?.();
    tsdOverlay.classList.remove("hidden");
    hudTask.style.opacity = "0.2";
    tsdHotspot.style.display = "none";
    renderTSDOverlay();
  } else {
    tsdOverlay.classList.add("hidden");
    hudTask.style.opacity = "1";
    tsdHotspot.style.display = "block";
    if (state.started && !state.supModalOpen && !state.isMobileUI) safeRequestPointerLock();
  }
}

function renderTSDOverlay() {
  const page = state.tsdPage;
  const validInCart = getValidCartItems().length;

  if (page === "home") {
    tsdBody.innerHTML = `
      <div class="allegro-list">
        <button class="allegro-row" data-go="roles">
          <div class="allegro-dot"></div>
          <div>
            <div class="allegro-text">Роли</div>
            <div class="allegro-sub">${state.role === "picker" ? "Активна: Сборка" : "Выбери смену (Сборка)"}</div>
          </div>
        </button>
        ${(state.role === "picker" || state.task || state.defectCase) ? `
        <button class="allegro-row" data-go="task">
          <div class="allegro-dot orange"></div>
          <div>
            <div class="allegro-text">Текущее задание</div>
            <div class="allegro-sub">${state.defectCase ? "⚠ Вызов к столу старших!" : (state.task ? formatAddress(state.task.addr) : (state.needGofra ? "Неси в гофру №1-4" : "Пикни QR на 01 этаже"))}</div>
          </div>
        </button>` : ""}
        <button class="allegro-row" data-go="profile">
          <div class="allegro-dot blue"></div>
          <div>
            <div class="allegro-text">Профиль работника</div>
            <div class="allegro-sub">${mp.name} • ${getRank(state.pickedCount)}</div>
          </div>
        </button>
        <button class="allegro-row" data-go="finance">
          <div class="allegro-dot orange"></div>
          <div>
            <div class="allegro-text">Заработок и штрафы</div>
            <div class="allegro-sub">Баланс: ${state.balance}\u00A0₽ · Штрафы: -${state.finesTotal}\u00A0₽</div>
          </div>
        </button>
        <button class="allegro-row" data-go="online">
          <div class="allegro-dot"></div>
          <div>
            <div class="allegro-text">Сотрудники онлайн</div>
            <div class="allegro-sub">На складе сейчас: ${mp.remotes.size + 1} чел.</div>
          </div>
        </button>
        <button class="allegro-row" data-go="settings">
          <div class="allegro-dot red"></div>
          <div>
            <div class="allegro-text">Настройки / Тележка</div>
            <div class="allegro-sub">Звук, компас, возврат тележки</div>
          </div>
        </button>
      </div>
    `;
  } else if (page === "roles") {
    tsdBody.innerHTML = `
      <div class="tsd-card">
        <h3>ВЫБЕРИ РОЛЬ НА СКЛАДЕ</h3>
        <div style="font-size:11px;color:#475569;margin-bottom:6px;">Сейчас доступна только <b>Сборка</b>. После нажатия отсканируй спец-QR на 01 этаже мезонина!</div>
        <button class="allegro-row" id="role-btn-picker" style="width:100%;">
          <div class="allegro-dot"></div>
          <div>
            <div class="allegro-text">Сборка</div>
            <div class="allegro-sub">${state.role === "picker" ? "✓ Выбрано" : "Начать отбор по ячейкам"}</div>
          </div>
        </button>
        <div class="allegro-row" style="opacity:0.45;cursor:not-allowed;margin-top:6px;">
          <div class="allegro-dot blue"></div>
          <div>
            <div class="allegro-text">Приёмка (скоро)</div>
            <div class="allegro-sub">В разработке</div>
          </div>
        </div>
        <div class="allegro-row" style="opacity:0.45;cursor:not-allowed;margin-top:6px;">
          <div class="allegro-dot orange"></div>
          <div>
            <div class="allegro-text">Раскладка (скоро)</div>
            <div class="allegro-sub">В разработке</div>
          </div>
        </div>
      </div>
    `;
  } else if (page === "task") {
    if (state.defectCase) {
      tsdBody.innerHTML = `
        <div class="tsd-card" style="border-color:#dc2626;background:#fef2f2;">
          <h3 style="color:#991b1b;">⚠ РАЗБОР БРАКА</h3>
          <div style="margin:4px 0;"><b>Товар:</b> ${state.defectCase.itemName}</div>
          <div style="color:#dc2626;font-weight:800;">Штраф: -${state.defectCase.fine}\u00A0₽</div>
          <div style="margin-top:6px;font-size:12px;">
            ${state.defectCase.spokeToSupervisor
              ? `Старшие назначили: отнеси брак в отдельную <b>${state.defectCase.assignedLabel}</b> (01 этаж, красная зона)!`
              : `Положи разбитый товар в тележку и подойди к <b>СТОЛУ СТАРШИХ</b> [E] на 01 этаже!`}
          </div>
        </div>
      `;
    } else if (state.task) {
      const a = state.task.addr;
      const it = state.task.item;
      const f = String(a.floor).padStart(2, "0");
      const r = String(a.rowNum).padStart(2, "0");
      const s = String(a.section).padStart(2, "0");
      const p = String(a.shelf).padStart(2, "0");
      tsdBody.innerHTML = `
        ${renderMarketplaceCardHTML(it, TIER_LABELS[state.task.tier])}
        <div class="tsd-card">
          <h3>АДРЕС ЯЧЕЙКИ (ПЕНЗА)</h3>
          <div style="font-family:monospace;font-size:17px;font-weight:900;text-align:center;color:#4c0a6e;margin:2px 0;">ПЗ${a.blockNum}.${f}.${r}.${s}.${p}</div>
          <div class="addr-grid" style="grid-template-columns:repeat(5,1fr);">
            <div class="addr-box"><small>БЛОК</small><b>ПЗ${a.blockNum}</b></div>
            <div class="addr-box"><small>ЭТ.</small><b>${f}</b></div>
            <div class="addr-box"><small>РЯД</small><b>${r}</b></div>
            <div class="addr-box"><small>СТЕЛ.</small><b>${s}</b></div>
            <div class="addr-box"><small>ПОЛ.</small><b>${p}</b></div>
          </div>
          <div style="margin-top:5px;font-size:11px;line-height:1.35;">
            ${state.task.cellScanned ? "✅" : "⬜"} 1. Пикнуть QR ячейки (полка ${p})<br/>
            ${state.task.itemScanned ? "✅" : "⬜"} 2. ${a.shelf === 4 ? "Взять коробку" : "Выдвинуть ящик"}, крутить и пикнуть ШК<br/>
            ⬜ 3. Положить в тележку [LMB]
          </div>
        </div>
        <button class="tsd-btn green" id="tsd-toggle-compass">${state.showCompass ? "Компас: ВКЛ (скрыть)" : "Компас: ВЫКЛ (показать)"}</button>
        ${validInCart > 0 ? `<button class="tsd-btn" id="tsd-go-gofra">Завершить волну → в гофру</button>` : ""}
      `;
    } else if (state.needGofra) {
      tsdBody.innerHTML = `
        <div class="tsd-card">
          <h3>ВОЛНА СОБРАНА!</h3>
          <p style="margin:6px 0;">Спустись с тележкой на <b>Этаж 01</b> в <b>ЗОНА ГОФРЫ</b> и нажми <b>[E]</b> рядом с синей гофрой <b>№1–4</b>, чтобы высыпать <b>${validInCart} шт.</b> и получить деньги.</p>
          <p style="font-size:11px;color:#475569;">После выгрузки новое задание берётся повторным сканированием <b>QR задания</b> на 01 этаже!</p>
        </div>
      `;
    } else {
      tsdBody.innerHTML = `
        <div class="tsd-card">
          <h3>НУЖНО ЗАДАНИЕ</h3>
          <p style="margin:6px 0;">Подойди к стенду <b>СТАРТ СБОРКИ</b> (01 этаж, у грузового лифта) и <b>отсканируй QR задания</b> красным лазером ТСД (<b>ПКМ / F</b>).</p>
        </div>
      `;
    }
  } else if (page === "profile") {
    const total = state.pickedCount + state.brokenCount;
    const acc = total > 0 ? Math.round((state.pickedCount / total) * 100) : 100;
    tsdBody.innerHTML = `
      <div class="tsd-card">
        <h3>ПРОФИЛЬ СОТРУДНИКА WB</h3>
        <label style="font-size:12px;font-weight:700;">Позывной (виден всем):</label>
        <input class="tsd-input" id="tsd-name-input" maxlength="20" value="${mp.name.replace(/"/g, "&quot;")}" />
        <button class="tsd-btn" id="tsd-save-name">Сохранить имя</button>
      </div>
      <div class="tsd-card">
        <h3>СТАТИСТИКА СМЕНЫ</h3>
        <div>Роль: <b>${state.role === "picker" ? "Сборка" : "Не выбрана"}</b></div>
        <div>Ранг: <b>${getRank(state.pickedCount)}</b></div>
        <div>Сдано в гофру: <b>${state.pickedCount} шт.</b></div>
        <div>Бой / брак: <b style="color:#dc2626;">${state.brokenCount} шт.</b></div>
        <div>Аккуратность: <b>${acc}%</b></div>
        <div>Пройдено: <b>${Math.round(state.distanceWalked)} м</b></div>
      </div>
    `;
  } else if (page === "finance") {
    const rows = state.history.length
      ? state.history
          .map(
            (h) => `
          <div class="log-row ${h.kind}">
            <span>[${h.time}] ${h.text}</span>
            <b>${h.amount > 0 ? "+" : ""}${h.amount}\u00A0₽</b>
          </div>`
          )
          .join("")
      : `<div style="font-size:12px;color:#64748b;padding:8px 0;">Пока операций нет. Выбери роль «Сборка» и сдай товар!</div>`;
    tsdBody.innerHTML = `
      <div class="tsd-card">
        <h3>БАЛАНС СМЕНЫ</h3>
        <div style="font-size:22px;font-weight:900;font-family:monospace;color:${state.balance >= 0 ? "#16a34a" : "#dc2626"};">${state.balance}\u00A0₽</div>
        <div style="font-size:12px;margin-top:4px;">Заработано: <b style="color:#16a34a;">+${state.earnedTotal}\u00A0₽</b> · Штрафы: <b style="color:#dc2626;">-${state.finesTotal}\u00A0₽</b></div>
      </div>
      <div class="tsd-card">
        <h3>ИСТОРИЯ ОПЕРАЦИЙ</h3>
        ${rows}
      </div>
    `;
  } else if (page === "online") {
    const roster = mp.getRoster({
      floor: yToFloor(playerBody.position.y),
      block: posToBlockLabel(playerBody.position.x, playerBody.position.z),
      balance: state.balance,
      earned: state.earnedTotal,
      fines: state.finesTotal,
      picked: state.pickedCount,
      broken: state.brokenCount,
    });
    const listHtml = roster
      .map(
        (p) => `
        <div class="log-row ${p.balance >= 0 ? "money" : "fine"}">
          <span><b>${p.name}</b>${p.isSelf ? " (ты)" : ""} · 0${p.floor} ${p.block}</span>
          <b>${p.balance}\u00A0₽</b>
        </div>`
      )
      .join("");
    tsdBody.innerHTML = `
      <div class="tsd-card">
        <h3>МУЛЬТИПЛЕЕР</h3>
        <div>Статус: <b style="color:${mp.connected ? "#16a34a" : "#dc2626"};">${mp.connected ? "Подключено (WebSocket)" : "Переподключение..."}</b></div>
        <div style="font-size:11px;color:#475569;margin-top:4px;">Открой <b>${location.href}</b> во второй вкладке или на другом устройстве!</div>
      </div>
      <div class="tsd-card">
        <h3>РАБОТНИКИ НА СКЛАДЕ (${roster.length})</h3>
        ${listHtml}
      </div>
    `;
  } else if (page === "settings") {
    const m = state.controlMode;
    const gq = state.graphicsQuality;
    const modeBtn = (key, lbl) =>
      `<button class="tsd-btn ${m === key ? "green" : ""}" data-mode="${key}" style="margin-top:0;padding:6px 4px;font-size:11px;">${lbl}</button>`;
    const gfxBtn = (key, lbl) =>
      `<button class="tsd-btn ${gq === key ? "green" : ""}" data-gfx="${key}" style="margin-top:0;padding:6px 3px;font-size:10px;">${lbl}</button>`;
    tsdBody.innerHTML = `
      <div class="tsd-card">
        <h3>ГРАФИКА (ДЛЯ СЛАБЫХ ТЕЛ.)</h3>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:5px;margin-top:4px;">
          ${gfxBtn("low", "Низкая")}
          ${gfxBtn("medium", "Средняя")}
          ${gfxBtn("high", "Высокая")}
        </div>
        <div style="font-size:10px;color:#475569;margin-top:3px;">Низкая отключает доп. свет, отражения и туман (для Xiaomi Mi 9 и старых ПК).</div>
      </div>
      <div class="tsd-card">
        <h3>РЕЖИМ УПРАВЛЕНИЯ</h3>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:5px;margin-top:4px;">
          ${modeBtn("auto", "Авто")}
          ${modeBtn("pc", "ПК")}
          ${modeBtn("mobile", "Мобила")}
        </div>
        <div style="font-size:10px;color:#475569;margin-top:3px;">Сейчас активно: <b>${state.isMobileUI ? "Телефон (кнопки + джойстик)" : "ПК (мышь + клава)"}</b></div>
      </div>
      <div class="tsd-card">
        <h3>НАСТРОЙКИ</h3>
        <label style="font-size:12px;font-weight:700;">Громкость звуков: <span id="vol-lbl">${Math.round(sound.volume * 100)}%</span></label>
        <input id="tsd-vol" type="range" min="0" max="100" value="${Math.round(sound.volume * 100)}" style="width:100%;margin:4px 0 8px;" />
        <label style="font-size:12px;font-weight:700;">Чувствительность камеры</label>
        <input id="tsd-sens" type="range" min="5" max="50" value="${Math.round(state.mouseSens * 10000)}" style="width:100%;margin:4px 0 8px;" />
        <button class="tsd-btn green" id="tsd-set-compass">${state.showCompass ? "Скрыть компас" : "Показать компас"}</button>
        <button class="tsd-btn orange" id="tsd-respawn-cart">Подогнать тележку ко мне</button>
      </div>
    `;
  }

  tsdBody.querySelectorAll("[data-go]").forEach((btn) => {
    btn.addEventListener("click", () => {
      sound.beepClick();
      state.tsdPage = btn.getAttribute("data-go");
      renderTSDOverlay();
    });
  });

  tsdBody.querySelectorAll("[data-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      sound.beepClick();
      state.controlMode = btn.getAttribute("data-mode");
      localStorage.setItem("wb_control_mode", state.controlMode);
      applyControlMode();
      renderTSDOverlay();
    });
  });

  tsdBody.querySelectorAll("[data-gfx]").forEach((btn) => {
    btn.addEventListener("click", () => {
      sound.beepClick();
      applyGraphicsQuality(btn.getAttribute("data-gfx"));
      showToast(`Графика: ${btn.textContent}`, "info");
      renderTSDOverlay();
    });
  });

  const btnRolePicker = document.getElementById("role-btn-picker");
  if (btnRolePicker) {
    btnRolePicker.addEventListener("click", () => {
      sound.beepOk();
      state.role = "picker";
      if (!state.task && !state.needGofra) state.needStartQR = true;
      showToast("Роль «Сборка» выбрана! Отсканируй QR задания на 01 этаже", "info");
      updateHUD();
      refreshTSDScreen();
      setTSDZoom(false);
    });
  }

  const btnGoGofra = document.getElementById("tsd-go-gofra");
  if (btnGoGofra) {
    btnGoGofra.addEventListener("click", () => {
      sound.beepClick();
      state.task = null;
      state.needGofra = true;
      state.needStartQR = false;
      warehouse.setTargetCellHighlight(null);
      updateHUD();
      refreshTSDScreen();
      renderTSDOverlay();
    });
  }

  const btnToggleComp = document.getElementById("tsd-toggle-compass") || document.getElementById("tsd-set-compass");
  if (btnToggleComp) {
    btnToggleComp.addEventListener("click", () => {
      state.showCompass = !state.showCompass;
      sound.beepClick();
      updateHUD();
      renderTSDOverlay();
    });
  }

  const btnSaveName = document.getElementById("tsd-save-name");
  if (btnSaveName) {
    btnSaveName.addEventListener("click", () => {
      const val = document.getElementById("tsd-name-input").value.trim().slice(0, 20);
      if (val) {
        mp.name = val;
        mp.send({ type: "rename", name: val });
        sound.beepOk();
        showToast(`Новое имя: ${val}`, "info");
        renderTSDOverlay();
      }
    });
  }

  const volEl = document.getElementById("tsd-vol");
  if (volEl) {
    volEl.addEventListener("input", () => {
      sound.setVolume(Number(volEl.value) / 100);
      document.getElementById("vol-lbl").textContent = `${volEl.value}%`;
    });
  }
  const sensEl = document.getElementById("tsd-sens");
  if (sensEl) {
    sensEl.addEventListener("input", () => {
      state.mouseSens = Number(sensEl.value) / 10000;
    });
  }
  const btnRespawnCart = document.getElementById("tsd-respawn-cart");
  if (btnRespawnCart) {
    btnRespawnCart.addEventListener("click", () => {
      const fwdX = -Math.sin(state.yaw);
      const fwdZ = -Math.cos(state.yaw);
      cart.setPose(
        playerBody.position.x + fwdX * 1.4,
        Math.max(0, playerBody.position.y),
        playerBody.position.z + fwdZ * 1.4,
        state.yaw
      );
      sound.beepOk();
      showToast("Тележка подогнана!", "info");
    });
  }
}

document.getElementById("tsd-btn-home").addEventListener("click", () => {
  sound.beepClick(); state.tsdPage = "home"; renderTSDOverlay();
});
document.getElementById("tsd-nav-home").addEventListener("click", () => {
  sound.beepClick(); state.tsdPage = "home"; renderTSDOverlay();
});
document.getElementById("tsd-nav-back").addEventListener("click", () => {
  sound.beepClick();
  if (state.tsdPage === "home") setTSDZoom(false);
  else { state.tsdPage = "home"; renderTSDOverlay(); }
});
document.getElementById("tsd-nav-close").addEventListener("click", () => setTSDZoom(false));
document.getElementById("tsd-kp-close").addEventListener("click", () => setTSDZoom(false));
document.getElementById("tsd-kp-scan").addEventListener("click", () => {
  setTSDZoom(false);
  state.scanningInput = true;
  setTimeout(() => { state.scanningInput = false; }, 1200);
});
document.getElementById("tsd-kp-ent").addEventListener("click", () => {
  sound.beepClick();
  if (state.tsdPage === "home") { state.tsdPage = "roles"; renderTSDOverlay(); }
  else setTSDZoom(false);
});
document.querySelectorAll("[data-kp]").forEach((el) => {
  el.addEventListener("click", () => {
    sound.beepClick();
    state.tsdPage = el.getAttribute("data-kp");
    renderTSDOverlay();
  });
});
tsdHotspot.addEventListener("click", () => setTSDZoom(!tsd.zoomed));

supOkBtn.addEventListener("click", () => {
  state.supModalOpen = false;
  supModal.classList.add("hidden");
  if (!state.isMobileUI) safeRequestPointerLock();
  updateHUD();
  refreshTSDScreen();
});

// ГБР Dialogue Buttons
gbrCalmBtn.addEventListener("click", () => {
  sound.beepClick();
  state.gbrModalOpen = false;
  gbrModal.classList.add("hidden");
  showToast("Волна на паузе — положи брак в тележку и иди к СТОЛУ СТАРШИХ [E]!", "info");
  if (!state.isMobileUI) safeRequestPointerLock();
  updateHUD();
  refreshTSDScreen();
});

gbrRageBtn.addEventListener("click", () => {
  sound.gbrYell();
  state.gbrModalOpen = false;
  gbrModal.classList.add("hidden");
  state.holdingCart = false;
  state.scanningInput = false;
  state.draggedByGBR = true;

  // Cancel entire wave & issue extra fine!
  if (state.task && state.task.cellCode) {
    warehouse.removePullOutCrate(state.task.cellCode);
  }
  state.task = null;
  state.tasksCompletedInWave = 0;
  state.waveFloor = null;
  state.needGofra = false;
  state.needStartQR = true;
  warehouse.setTargetCellHighlight(null);

  applyFine(500, "Слёт волны", "послал ГБР");
  if (state.defectCase) state.defectCase.wasDragged = true;
  showBigBanner("ГБР СХВАТИЛ ЗА УШИ!\nВОЛНА СЛЕТЕЛА (-500\u00A0₽)", "fine", 3.2);

  // Lock movement and physically drag player down the stairs to СТОЛ СТАРШИХ!
  playerBody.collisionResponse = false;
  npcs.startDragToDesk(playerBody.position, () => {
    playerBody.collisionResponse = true;
    state.draggedByGBR = false;
    sound.supervisorCall();
    if (state.defectCase) {
      state.defectCase.spokeToSupervisor = true;
      document.exitPointerLock?.();
      state.supModalOpen = true;
      const sp = state.defectCase.speaker || "Рафаэль";
      supTitle.textContent = `${sp} (стол старших):`;
      supText.innerHTML =
        `«Ну ты вообще охуел, ещё и <b>ГБР</b> послал!<br/>` +
        `Волна слетела, штраф <b>-500\u00A0₽</b> сверху к бою!<br/><br/>` +
        `А свой брак <b>«${state.defectCase.itemName}»</b> неси строго в красную <b>${state.defectCase.assignedLabel}</b>!»`;
      supModal.classList.remove("hidden");
    }
    updateHUD();
    refreshTSDScreen();
  });
  updateHUD();
  refreshTSDScreen();
});

// ==================== CONTROL MODE (AUTO / PC / MOBILE) & FULLSCREEN ====================
function detectMobile() {
  const coarse = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
  const touch = "ontouchstart" in window || navigator.maxTouchPoints > 0;
  const ua = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || "");
  return coarse || ua || (touch && window.innerWidth <= 1024);
}

function applyControlMode() {
  const mobile = state.controlMode === "mobile"
    ? true
    : state.controlMode === "pc"
      ? false
      : detectMobile();
  state.isMobileUI = mobile;
  document.body.classList.toggle("is-mobile", mobile);
  if (mobile && state.started && !tsd.zoomed && !state.supModalOpen) {
    mobileControlsEl.classList.remove("hidden");
  } else {
    mobileControlsEl.classList.add("hidden");
  }
}
applyControlMode();
window.addEventListener("resize", () => {
  if (state.controlMode === "auto") applyControlMode();
});

fullscreenBtn.addEventListener("click", () => {
  sound.unlock();
  sound.beepClick();
  const docEl = document.documentElement;
  const isFull = document.fullscreenElement || document.webkitFullscreenElement;
  if (!isFull) {
    const fn = docEl.requestFullscreen || docEl.webkitRequestFullscreen;
    if (fn) {
      try {
        const res = fn.call(docEl);
        if (res && typeof res.catch === "function") res.catch(() => {});
      } catch {}
    } else {
      showToast("На iPhone: Поделиться → «На экран Домой» для полного экрана!", "info");
    }
  } else {
    const exit = document.exitFullscreen || document.webkitExitFullscreen;
    if (exit) try { exit.call(document); } catch {}
  }
});

// Virtual joystick + multi-touch camera look
let joyTouchId = null;
let joyX = 0;
let joyY = 0;
let joyOriginX = 0;
let joyOriginY = 0;
const JOY_MAX = 42;

mobJoyBase.addEventListener("touchstart", (e) => {
  e.preventDefault();
  sound.unlock();
  const t = e.changedTouches[0];
  joyTouchId = t.identifier;
  const rect = mobJoyBase.getBoundingClientRect();
  joyOriginX = rect.left + rect.width * 0.5;
  joyOriginY = rect.top + rect.height * 0.5;
}, { passive: false });

mobJoyBase.addEventListener("touchmove", (e) => {
  e.preventDefault();
  for (const t of e.changedTouches) {
    if (t.identifier !== joyTouchId) continue;
    let dx = t.clientX - joyOriginX;
    let dy = t.clientY - joyOriginY;
    const d = Math.hypot(dx, dy);
    if (d > JOY_MAX) { dx = (dx / d) * JOY_MAX; dy = (dy / d) * JOY_MAX; }
    joyX = dx / JOY_MAX;
    joyY = -dy / JOY_MAX;
    mobJoyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
  }
}, { passive: false });

const endJoy = (e) => {
  for (const t of e.changedTouches) {
    if (t.identifier === joyTouchId) {
      joyTouchId = null;
      joyX = 0;
      joyY = 0;
      mobJoyKnob.style.transform = "translate(0px, 0px)";
    }
  }
};
mobJoyBase.addEventListener("touchend", endJoy);
mobJoyBase.addEventListener("touchcancel", endJoy);

// Right-side canvas touch drag for looking around (independent from joystick!)
let lookTouchId = null;
let lookLastX = 0;
let lookLastY = 0;

canvas.addEventListener("touchstart", (e) => {
  if (!state.started || tsd.zoomed || state.supModalOpen || state.gbrModalOpen || state.draggedByGBR) return;
  sound.unlock();
  for (const t of e.changedTouches) {
    if (lookTouchId === null) {
      lookTouchId = t.identifier;
      lookLastX = t.clientX;
      lookLastY = t.clientY;
    }
  }
}, { passive: true });

canvas.addEventListener("touchmove", (e) => {
  if (!state.started || tsd.zoomed || state.supModalOpen || state.gbrModalOpen || state.draggedByGBR) return;
  for (const t of e.changedTouches) {
    if (t.identifier !== lookTouchId) continue;
    const dx = t.clientX - lookLastX;
    const dy = t.clientY - lookLastY;
    lookLastX = t.clientX;
    lookLastY = t.clientY;
    state.yaw -= dx * state.mouseSens * 1.9;
    state.pitch = Math.max(-1.32, Math.min(1.32, state.pitch - dy * state.mouseSens * 1.7));
  }
}, { passive: true });

const endLook = (e) => {
  for (const t of e.changedTouches) {
    if (t.identifier === lookTouchId) lookTouchId = null;
  }
};
canvas.addEventListener("touchend", endLook);
canvas.addEventListener("touchcancel", endLook);

// Mobile action buttons
mobBtnScan.addEventListener("touchstart", (e) => { e.preventDefault(); sound.unlock(); state.scanningInput = true; }, { passive: false });
mobBtnScan.addEventListener("touchend", () => { state.scanningInput = false; });
mobBtnScan.addEventListener("touchcancel", () => { state.scanningInput = false; });

mobBtnAct.addEventListener("touchstart", (e) => {
  e.preventDefault();
  sound.unlock();
  if (!state.started || anyModalOpen() || state.draggedByGBR) return;
  if (state.activeSlot > 0) {
    useActiveBoost();
  } else if (state.heldItem) {
    state.throwCharging = true;
    state.throwHoldTime = 0;
    state.throwCharge = 0;
  } else {
    tryInteractLeftClick();
  }
}, { passive: false });
mobBtnAct.addEventListener("touchend", () => {
  if (state.throwCharging) {
    const isThrow = state.throwHoldTime >= 0.35;
    releaseHeldItem(isThrow ? state.throwCharge : 0, isThrow);
    state.throwCharging = false;
    state.throwHoldTime = 0;
    state.throwCharge = 0;
    throwBarWrap.style.display = "none";
  }
});

mobBtnE.addEventListener("touchstart", (e) => { e.preventDefault(); sound.unlock(); if (state.started && !tsd.zoomed && !state.supModalOpen) handleContextInteract(); }, { passive: false });
mobBtnJump.addEventListener("touchstart", (e) => { e.preventDefault(); sound.unlock(); if (state.started && !state.holdingCart) tryJump(); }, { passive: false });
mobBtnRot.addEventListener("touchstart", (e) => {
  e.preventDefault();
  sound.unlock();
  if (!state.heldItem) return;
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0.35, 1, 0).normalize(), Math.PI * 0.5);
  state.heldSpinQuat.premultiply(q);
  sound.beepClick();
}, { passive: false });

// ==================== LOCKER, DEALER SHOP, KPP MINI-GAME, POLICE ====================
function openLockerModal() {
  document.exitPointerLock?.();
  state.lockerModalOpen = true;
  lockerModal.classList.remove("hidden");
  renderLockerModal();
}

function renderLockerModal() {
  const hotbarHtml = [0, 1, 2].map((i) => {
    const it = state.hotbar[i];
    return `<div class="shop-row">
      <div class="shop-row-info"><b>Слот ${i + 2}: ${it ? `${it.icon} ${it.name}` : "Пусто"}</b><small>${it ? `Исп.: ${it.usesLeft}/${it.maxUses}` : "С собой (макс 3)"}</small></div>
      ${it ? `<button class="shop-buy-btn" data-stash="${i}" style="background:#475569;">В шкаф</button>` : ""}
    </div>`;
  }).join("");

  const stashHtml = state.lockerStash.length
    ? state.lockerStash.map((it, idx) => `<div class="shop-row">
        <div class="shop-row-info"><b>${it.icon} ${it.name}</b><small>Исп.: ${it.usesLeft}/${it.maxUses}</small></div>
        <button class="shop-buy-btn" data-take="${idx}">Взять</button>
      </div>`).join("")
    : `<div style="font-size:12px;color:#94a3b8;padding:6px 0;">Тайник пуст. Купи бусты у Барыги в чёрном плаще!</div>`;

  lockerBody.innerHTML = `
    <button class="tsd-btn ${state.inUniform ? "orange" : "green"}" id="toggle-uniform-btn" style="padding:10px;font-size:14px;margin-bottom:10px;">
      ${state.inUniform ? "Снять форму WB (Сбер-телефон)" : "Переодеться в форму WB + взять ТСД"}
    </button>
    <div style="text-align:left;font-size:12px;font-weight:800;color:#86efac;margin-bottom:4px;">С СОБОЙ (ХОТБАР 2–4):</div>
    ${hotbarHtml}
    <div style="text-align:left;font-size:12px;font-weight:800;color:#f0abfc;margin:8px 0 4px;">В ШКАФЧИКЕ (ХРАНЕНИЕ):</div>
    <div style="max-height:150px;overflow-y:auto;">${stashHtml}</div>
  `;

  document.getElementById("toggle-uniform-btn").addEventListener("click", () => {
    sound.beepOk();
    state.inUniform = !state.inUniform;
    if (!state.inUniform) state.activeSlot = 0;
    updateHotbarUI();
    updateHUD();
    showToast(state.inUniform ? "Ты в форме WB! ТСД в руке — иди к розовому КПП." : "Ты в гражданке (Сбер-телефон).", "info");
    renderLockerModal();
  });

  lockerBody.querySelectorAll("[data-stash]").forEach((b) => {
    b.addEventListener("click", () => {
      const i = Number(b.getAttribute("data-stash"));
      const it = state.hotbar[i];
      if (!it) return;
      state.hotbar[i] = null;
      state.lockerStash.push(it);
      if (state.activeSlot === i + 1) state.activeSlot = 0;
      sound.beepClick();
      updateHotbarUI();
      renderLockerModal();
    });
  });

  lockerBody.querySelectorAll("[data-take]").forEach((b) => {
    b.addEventListener("click", () => {
      const idx = Number(b.getAttribute("data-take"));
      const free = state.hotbar.findIndex((x) => x === null);
      if (free === -1) {
        sound.beepBad();
        showToast("С собой можно взять только 3 вещи! Положи что-нибудь в шкаф.", "fine");
        return;
      }
      const [it] = state.lockerStash.splice(idx, 1);
      state.hotbar[free] = it;
      sound.beepClick();
      updateHotbarUI();
      renderLockerModal();
    });
  });
}

lockerCloseBtn.addEventListener("click", () => {
  state.lockerModalOpen = false;
  lockerModal.classList.add("hidden");
  if (!state.isMobileUI) safeRequestPointerLock();
});

function openShopModal() {
  document.exitPointerLock?.();
  state.shopModalOpen = true;
  shopModal.classList.remove("hidden");
  renderShopModal();
}

function renderShopModal() {
  shopBalEl.textContent = `${state.balance}\u00A0₽`;
  shopItemsEl.innerHTML = Object.values(BOOST_CATALOG).map((def) => `
    <div class="shop-row">
      <div class="shop-row-info">
        <b>${def.icon} ${def.name}</b>
        <small>${def.desc}</small>
      </div>
      <button class="shop-buy-btn" data-buy="${def.id}">${def.price}\u00A0₽</button>
    </div>
  `).join("");

  shopItemsEl.querySelectorAll("[data-buy]").forEach((b) => {
    b.addEventListener("click", () => {
      const def = BOOST_CATALOG[b.getAttribute("data-buy")];
      if (!def) return;
      if (state.balance < def.price) {
        sound.beepBad();
        showToast(`Не хватает денег! Нужно ${def.price}\u00A0₽`, "fine");
        return;
      }
      state.balance -= def.price;
      state.history.unshift({ kind: "fine", text: `Барыга: ${def.name}`, amount: -def.price, time: nowTimeStr() });
      const inst = createBoostInstance(def.id);
      const free = state.hotbar.findIndex((x) => x === null);
      if (free !== -1) {
        state.hotbar[free] = inst;
        showToast(`Куплено «${def.name}» → слот [${free + 2}]!`, "money");
      } else {
        state.lockerStash.push(inst);
        showToast(`Руки полны (3/3)! «${def.name}» положен в шкафчик.`, "info");
      }
      sound.cashPayout();
      updateHotbarUI();
      updateHUD();
      renderShopModal();
    });
  });
}

shopCloseBtn.addEventListener("click", () => {
  state.shopModalOpen = false;
  shopModal.classList.add("hidden");
  if (!state.isMobileUI) safeRequestPointerLock();
});

function enterWarehouse() {
  state.location = "warehouse";
  state.holdingCart = false;
  playerBody.position.set(LOBBY_COORDS.warehouseEntry.x, LOBBY_COORDS.warehouseEntry.y, LOBBY_COORDS.warehouseEntry.z);
  playerBody.velocity.set(0, 0, 0);
  state.yaw = LOBBY_COORDS.warehouseEntry.yaw;
  state.pitch = 0;
  updateHotbarUI();
  updateHUD();
  showToast("Ты на складе RWB PENZA!", "info");
  if (!state.isMobileUI) safeRequestPointerLock();
}

function enterLockerRoom() {
  state.location = "lobby";
  state.holdingCart = false;
  state.scanningInput = false;
  playerBody.position.set(-24.2, 0.05, 14.4);
  playerBody.velocity.set(0, 0, 0);
  state.yaw = Math.PI * 0.5;
  state.pitch = 0;
  updateHotbarUI();
  updateHUD();
  showToast("Ты в мужском гардеробе.", "info");
}

function tryPassKppToWarehouse() {
  if (!state.inUniform) {
    sound.beepBad();
    showBigBanner("СНАЧАЛА ПЕРЕОДЕНЬСЯ\nВ ШКАФЧИКЕ!", "bad", 2.0);
    return;
  }
  const carriedCount = state.hotbar.filter(Boolean).length;
  if (carriedCount === 0) {
    enterWarehouse();
    return;
  }
  // Trigger smuggling stealth mini-game!
  document.exitPointerLock?.();
  state.kppModalOpen = true;
  state.kppNeedHits = carriedCount;
  state.kppHitsDone = 0;
  state.kppNeedlePos = 0;
  state.kppNeedleDir = 1;
  state.kppZoneWidth = carriedCount === 3 ? 20 : 25;
  state.kppZoneLeft = 22 + Math.random() * (56 - state.kppZoneWidth);
  kppZoneEl.style.left = `${state.kppZoneLeft}%`;
  kppZoneEl.style.width = `${state.kppZoneWidth}%`;
  kppStepEl.textContent = `1/${state.kppNeedHits}`;
  kppModal.classList.remove("hidden");
}

function triggerKppAttempt() {
  if (!state.kppModalOpen) return;
  const hit = state.kppNeedlePos >= state.kppZoneLeft - 2 && state.kppNeedlePos <= state.kppZoneLeft + state.kppZoneWidth + 2;
  if (hit) {
    sound.beepOk();
    state.kppHitsDone += 1;
    if (state.kppHitsDone >= state.kppNeedHits) {
      state.kppModalOpen = false;
      kppModal.classList.add("hidden");
      showBigBanner("ПРОСКОЧИЛ КПП!", "ok", 1.8);
      enterWarehouse();
    } else {
      state.kppZoneLeft = 18 + Math.random() * (64 - state.kppZoneWidth);
      kppZoneEl.style.left = `${state.kppZoneLeft}%`;
      kppStepEl.textContent = `${state.kppHitsDone + 1}/${state.kppNeedHits}`;
    }
  } else {
    sound.beepBad();
    state.kppModalOpen = false;
    kppModal.classList.add("hidden");
    // Confiscate carried contraband + small fine!
    state.hotbar = [null, null, null];
    state.activeSlot = 0;
    applyFine(300, "Охрана КПП", "спалили запрещёнку");
    updateHotbarUI();
    showBigBanner("СПАЛИЛИ НА КПП!\nЗАПРЕЩЁНКУ ЗАБРАЛИ (-300\u00A0₽)", "fine", 2.5);
    if (!state.isMobileUI) safeRequestPointerLock();
  }
}
kppHitBtn.addEventListener("click", triggerKppAttempt);

// ГБР caught player holding a contraband boost instead of TSD!
gbrBoostPayBtn.addEventListener("click", () => {
  if (state.balance < 800) {
    sound.beepBad();
    showToast("Не хватает 800 ₽ на откуп!", "fine");
    return;
  }
  state.balance -= 800;
  state.history.unshift({ kind: "fine", text: "Откуп от ГБР (буст)", amount: -800, time: nowTimeStr() });
  state.gbrBoostModalOpen = false;
  gbrBoostModal.classList.add("hidden");
  state.gbrBoostCooldown = 14.0;
  sound.beepOk();
  showToast("Откупился от ГБР за 800 ₽! Убери буст на [1]!", "info");
  if (!state.isMobileUI) safeRequestPointerLock();
  updateHUD();
});

gbrBoostBeatBtn.addEventListener("click", () => {
  sound.gbrYell();
  state.gbrBoostModalOpen = false;
  gbrBoostModal.classList.add("hidden");
  state.activeSlot = 0;
  state.holdingCart = false;
  state.draggedByGBR = true;
  updateHotbarUI();

  if (state.task && state.task.cellCode) warehouse.removePullOutCrate(state.task.cellCode);
  state.task = null;
  state.tasksCompletedInWave = 0;
  state.waveFloor = null;
  state.needGofra = false;
  state.needStartQR = true;
  warehouse.setTargetCellHighlight(null);

  applyFine(450, "Буст в руках", "ГБР поймал");
  applyFine(500, "Слёт волны", "разбор с ГБР");
  showBigBanner("ПОЛУЧИЛ ПИЗДЫ!\n-950\u00A0₽ + ВОЛНА СЛЕТЕЛА", "fine", 3.2);

  playerBody.collisionResponse = false;
  npcs.startDragToDesk(playerBody.position, () => {
    playerBody.collisionResponse = true;
    state.draggedByGBR = false;
    sound.supervisorCall();
    document.exitPointerLock?.();
    state.supModalOpen = true;
    supTitle.textContent = "Анжела, Рафаэль и Клешня:";
    supText.innerHTML =
      `«Ты чё совсем берега попутал?! Ходишь по складу с какой-то хуйнёй вместо ТСД!<br/>` +
      `ГБР еле отобрал! Списали <b>-450\u00A0₽</b> за залёт и <b>-500\u00A0₽</b> за слёт волны!<br/><br/>` +
      `Ещё раз увидим — вообще нахуй уволим! Бери ТСД и иди работать!»`;
    supModal.classList.remove("hidden");
    updateHUD();
    refreshTSDScreen();
  });
});

// Police Cutscene buttons
policeBribeBtn.addEventListener("click", () => {
  if (state.balance < 3500) {
    sound.beepBad();
    showToast("Нужно 3 500 ₽, чтобы откупиться от полиции!", "fine");
    return;
  }
  state.balance -= 3500;
  state.history.unshift({ kind: "fine", text: "Взятка полиции", amount: -3500, time: nowTimeStr() });
  state.policeModalOpen = false;
  policeModal.classList.add("hidden");
  sound.cashPayout();
  showBigBanner("ОТКУПИЛСЯ ОТ МЕНТОВ!", "ok", 2.2);
  if (!state.isMobileUI) safeRequestPointerLock();
  updateHUD();
});

function forceResetForCutscene() {
  state.supModalOpen = false; supModal.classList.add("hidden");
  state.gbrModalOpen = false; gbrModal.classList.add("hidden");
  state.gbrBoostModalOpen = false; gbrBoostModal.classList.add("hidden");
  state.lockerModalOpen = false; lockerModal.classList.add("hidden");
  state.shopModalOpen = false; shopModal.classList.add("hidden");
  state.kppModalOpen = false; kppModal.classList.add("hidden");
  state.policeModalOpen = false; policeModal.classList.add("hidden");
  state.phoneModalOpen = false; phoneOverlay.classList.add("hidden");
  if (tsd.zoomed) setTSDZoom(false);
  if (state.heldItem) releaseHeldItem(0, false);
  state.holdingCart = false;
  state.scanningInput = false;
  state.draggedByGBR = false;
  npcs.gbrDragging = false;
}

policeJailBtn.addEventListener("click", () => {
  document.exitPointerLock?.();
  forceResetForCutscene();
  state.defectCase = null;
  state.unreportedBroken = [];
  document.body.classList.add("in-cutscene");
  tsd.rig.visible = false;
  tsd.setLaserTarget(false);
  heldBoost.setActive(null);
  // Launch full 3-stage cinematic arrest cutscene: warehouse cops drag (5s) -> street bobik -> jail bars & "5 ЛЕТ СПУСТЯ..."
  policeCutscene.start(mp.name, playerBody.position, sound, () => {
    state.hotbar = [null, null, null];
    state.activeSlot = 0;
    state.inUniform = false;
    state.task = null;
    state.defectCase = null;
    state.unreportedBroken = [];
    state.needGofra = false;
    state.needStartQR = false;
    state.waveFloor = null;
    state.tasksCompletedInWave = 0;
    state.hasKilledSomeone = false;
    state.policeTimer = 0;
    state.balance = Math.max(0, state.balance - 1500);
    enterLockerRoom();
    playerBody.position.set(LOBBY_COORDS.spawn.x, LOBBY_COORDS.spawn.y, LOBBY_COORDS.spawn.z);
    playerBody.velocity.set(0, 0, 0);
    state.yaw = LOBBY_COORDS.spawn.yaw;
    state.pitch = -0.05;
    document.body.classList.remove("in-cutscene");
    updateHotbarUI();
    refreshTSDScreen();
    updateHUD();
    showToast("Прошло 5 лет… Вышел на свободу в фойе!", "info");
    if (!state.isMobileUI) safeRequestPointerLock();
  });
});

// Use active hotbar boost item (Potion / Snus / Duct Tape / Pistol)!
function useActiveBoost() {
  const slotIdx = state.activeSlot - 1;
  const boost = state.hotbar[slotIdx];
  if (!boost) return;

  if (boost.id === "invis") {
    state.invisTimer = BOOST_CATALOG.invis.duration;
    state.hotbar[slotIdx] = null;
    state.activeSlot = 0;
    sound.potionDrink();
    showBigBanner("НЕВИДИМКА ВКЛ (3:00)\nКАМЕРЫ НЕ ВИДЯТ!", "ok", 2.2);
    updateHotbarUI();
    updateBuffBar();
    return;
  }

  if (boost.id === "snus") {
    state.snusTimer = BOOST_CATALOG.snus.duration;
    state.hotbar[slotIdx] = null;
    state.activeSlot = 0;
    sound.potionDrink();
    showBigBanner("СНЮСИК ВКИНУТ (3:00)\nТОВАР ВИДНО СКВОЗЬ СТЕНЫ!", "ok", 2.2);
    updateHotbarUI();
    updateBuffBar();
    return;
  }

  if (boost.id === "tape") {
    // Repair broken item (either currently held or aimed at!)
    let targetItem = state.heldItem && state.heldItem.broken ? state.heldItem : null;
    if (!targetItem) {
      raycaster.setFromCamera(centerNDC, camera);
      const hits = raycaster.intersectObjects(itemManager.itemMeshes, false);
      if (hits.length && hits[0].distance < 3.4) {
        const it = itemManager.getItemById(hits[0].object.userData.itemId);
        if (it && it.broken) targetItem = it;
      }
    }
    if (!targetItem) {
      sound.beepBad();
      showToast("Наведи на разбитый товар (или держи в руке), чтобы заклеить!", "info");
      return;
    }
    // Clean repair!
    targetItem.broken = false;
    targetItem.damage = 0;
    targetItem.reportedBroken = false;
    targetItem.dmgOverlay.visible = false;
    targetItem.mesh.scale.set(1, 1, 1);
    targetItem.mesh.rotation.z = 0;
    state.unreportedBroken = state.unreportedBroken.filter((x) => x !== targetItem);
    if (state.defectCase && state.defectCase.itemId === targetItem.id) {
      state.defectCase = null;
    }
    sound.tapeRip();
    boost.usesLeft -= 1;
    if (boost.usesLeft <= 0) {
      state.hotbar[slotIdx] = null;
      state.activeSlot = 0;
    }
    showBigBanner("ЗАКЛЕЕНО СКОТЧЕМ!\nКАК НОВЫЙ!", "ok", 1.8);
    updateHotbarUI();
    updateHUD();
    return;
  }

  if (boost.id === "pistol") {
    sound.gunshot();
    heldBoost.triggerRecoil();
    boost.usesLeft -= 1;
    if (boost.usesLeft <= 0) {
      state.hotbar[slotIdx] = null;
      state.activeSlot = 0;
    }
    updateHotbarUI();

    raycaster.setFromCamera(centerNDC, camera);
    // Check NPC targets (Анжела, Рафаэль, Клешня, ГБР)
    const npcHits = raycaster.intersectObjects(npcs.shootableMeshes, false);
    if (npcHits.length && npcHits[0].distance < 24) {
      const info = npcHits[0].object.userData.npcTarget;
      let killed = false;
      let who = "";
      if (info.type === "supervisor") {
        killed = npcs.killSupervisor(info.obj);
        who = info.obj.name;
      } else if (info.type === "gbr") {
        killed = npcs.killGBR();
        who = "ГБР";
      }
      if (killed) {
        state.hasKilledSomeone = true;
        state.gbrPanicTimer = 60;
        if (state.policeTimer <= 0) state.policeTimer = 180;
        mp.send({ type: "npc_kill", targetType: info.type, name: who });
        showBigBanner(`ПОДСТРЕЛИЛ: ${who}!\nПОЛИЦИЯ ЧЕРЕЗ ${formatMMSS(state.policeTimer)}`, "fine", 2.8);
        showToast(
          info.type === "supervisor"
            ? `${who} убит! 1.5 мин никаких штрафов! ГБР в панике убегает.`
            : `${who} убит! Полиция уже едет.`,
          "fine"
        );
        updateBuffBar();
        return;
      }
    }
    // Check remote multiplayer workers!
    for (const [rid, av] of mp.remotes.entries()) {
      if (av.deadTimer > 0) continue;
      const d = av.group.position.distanceTo(camera.position);
      if (d < 22) {
        const toAv = av.group.position.clone().add(new THREE.Vector3(0, 1.1, 0)).sub(camera.position).normalize();
        const camDir = new THREE.Vector3();
        camera.getWorldDirection(camDir);
        if (toAv.dot(camDir) > 0.96) {
          av.markDead();
          mp.send({ type: "shoot_player", targetId: rid });
          state.hasKilledSomeone = true;
          state.gbrPanicTimer = 60;
          if (state.policeTimer <= 0) state.policeTimer = 180;
          showBigBanner(`ПОДСТРЕЛИЛ ${av.name}!\nПОЛИЦИЯ ЧЕРЕЗ ${formatMMSS(state.policeTimer)}`, "fine", 2.6);
          updateBuffBar();
          return;
        }
      }
    }
  }
}

// ==================== INPUT HANDLING ====================
const keys = new Set();
let dragLookActive = false;
let lastMouseX = 0;
let lastMouseY = 0;

startBtn.addEventListener("click", () => {
  sound.unlock();
  sound.beepOk();
  const custom = startNameInput.value.trim().slice(0, 20);
  if (custom) {
    mp.name = custom;
    mp.send({ type: "rename", name: custom });
  }
  state.started = true;
  startOverlay.classList.add("hidden");
  applyControlMode();
  updateHotbarUI();
  if (!state.isMobileUI) safeRequestPointerLock();
  showToast("Ты в фойе! Иди в синюю дверь (мужской гардероб) → переоденься в шкафчике!", "info");
});

document.addEventListener("pointerlockchange", () => {
  const locked = document.pointerLockElement === canvas;
  state.pointerLocked = locked;
  if (locked) {
    // Drop first 2 movement events to eliminate Chromium Windows pointer-lock snap spike!
    state.pointerLockWarmup = 2;
  }
  dragLookActive = false;
});

window.addEventListener("blur", () => {
  dragLookActive = false;
  keys.clear();
});

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  updateContactAO();
});

window.addEventListener("keydown", (e) => {
  if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
  keys.add(e.code);

  if (e.code === "Tab" || e.code === "KeyV") {
    e.preventDefault();
    if (state.started && !state.supModalOpen && !state.gbrModalOpen && !state.gbrBoostModalOpen && !state.lockerModalOpen && !state.shopModalOpen && !state.kppModalOpen && !state.policeModalOpen) {
      if (!state.inUniform) setPhoneOpen(!state.phoneModalOpen);
      else setTSDZoom(!tsd.zoomed);
    }
    return;
  }
  if (e.code === "Space" && state.kppModalOpen) {
    e.preventDefault();
    triggerKppAttempt();
    return;
  }
  if (e.code === "Escape") {
    if (state.phoneModalOpen) { e.preventDefault(); setPhoneOpen(false); }
    else if (tsd.zoomed) { e.preventDefault(); setTSDZoom(false); }
    else if (state.lockerModalOpen) { state.lockerModalOpen = false; lockerModal.classList.add("hidden"); }
    else if (state.shopModalOpen) { state.shopModalOpen = false; shopModal.classList.add("hidden"); }
    return;
  }
  if (!state.started || anyModalOpen() || state.draggedByGBR) return;

  if (e.code === "KeyE") handleContextInteract();
  else if (e.code === "KeyF") { if (state.inUniform && state.activeSlot === 0) state.scanningInput = true; }
  else if (e.code === "KeyR") state.rotateMode = true;
  else if (e.code === "KeyQ" && state.heldItem) {
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI * 0.5);
    state.heldSpinQuat.premultiply(q);
    sound.beepClick();
  } else if (e.code === "KeyZ" && state.heldItem) {
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI * 0.5);
    state.heldSpinQuat.premultiply(q);
    sound.beepClick();
  } else if (e.code === "Space" && !state.holdingCart) {
    tryJump();
  } else if (e.code === "Digit1" || e.code === "Digit2" || e.code === "Digit3" || e.code === "Digit4") {
    const num = Number(e.code.slice(-1));
    if (num <= 3 && isInsideLiftShaft(playerBody.position) && state.location === "warehouse") {
      callLift(num);
    } else {
      selectHotbarSlot(num - 1);
    }
  }
});

window.addEventListener("keyup", (e) => {
  keys.delete(e.code);
  if (e.code === "KeyF") state.scanningInput = false;
  if (e.code === "KeyR") state.rotateMode = false;
});

window.addEventListener("mousemove", (e) => {
  if (!state.started || tsd.zoomed || state.supModalOpen || state.gbrModalOpen || state.draggedByGBR) return;
  const activeDrag = !state.pointerLocked && dragLookActive;
  if (!state.pointerLocked && !activeDrag) return;

  if (state.pointerLocked && state.pointerLockWarmup > 0) {
    state.pointerLockWarmup -= 1;
    return;
  }

  const dx = state.pointerLocked ? e.movementX : (e.clientX - lastMouseX);
  const dy = state.pointerLocked ? e.movementY : (e.clientY - lastMouseY);
  lastMouseX = e.clientX;
  lastMouseY = e.clientY;

  // Reject bogus Chromium/high-Hz Windows pointer-lock spike deltas (>110 px in 1 event)!
  if (Math.abs(dx) > 110 || Math.abs(dy) > 110) return;

  if (state.rotateMode && state.heldItem) {
    const qY = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), dx * 0.012);
    const qX = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), dy * 0.012);
    state.heldSpinQuat.premultiply(qY).premultiply(qX);
  } else {
    state.yaw -= dx * state.mouseSens;
    state.pitch = Math.max(-1.32, Math.min(1.32, state.pitch - dy * state.mouseSens));
  }
});

window.addEventListener("wheel", (e) => {
  if (!state.started || tsd.zoomed || state.supModalOpen || !state.heldItem) return;
  const q = new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(1, 0.4, 0).normalize(),
    e.deltaY > 0 ? 0.48 : -0.48
  );
  state.heldSpinQuat.premultiply(q);
});

canvas.addEventListener("mousedown", (e) => {
  sound.unlock();
  if (!state.started || tsd.zoomed || state.supModalOpen || state.gbrModalOpen || state.draggedByGBR) return;
  if (!state.pointerLocked) {
    safeRequestPointerLock();
    dragLookActive = true;
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
    if (e.button === 2) state.scanningInput = true;
    return;
  }

  if (e.button === 2) {
    if (state.inUniform && state.activeSlot === 0) state.scanningInput = true;
  } else if (e.button === 0) {
    if (state.activeSlot > 0) {
      useActiveBoost();
    } else if (state.heldItem) {
      state.throwCharging = true;
      state.throwHoldTime = 0;
      state.throwCharge = 0;
    } else {
      tryInteractLeftClick();
    }
  }
});

window.addEventListener("mouseup", (e) => {
  dragLookActive = false;
  if (e.button === 2) {
    state.scanningInput = false;
  } else if (e.button === 0 && state.throwCharging) {
    const isThrow = state.throwHoldTime >= 0.35;
    releaseHeldItem(isThrow ? state.throwCharge : 0, isThrow);
    state.throwCharging = false;
    state.throwHoldTime = 0;
    state.throwCharge = 0;
    throwBarWrap.style.display = "none";
  }
});

canvas.addEventListener("contextmenu", (e) => e.preventDefault());

// ==================== ACTIONS ====================
function isInsideLiftShaft(pos) {
  const lf = WAREHOUSE.lift;
  return pos.x >= lf.minX - 0.1 && pos.x <= lf.maxX + 0.1 && pos.z >= lf.minZ - 0.1 && pos.z <= lf.maxZ + 0.1;
}

function callLift(floor) {
  sound.beepClick();
  mp.send({ type: "call_lift", floor });
  showToast(`Лифт вызван на Этаж 0${floor}`, "info");
  if (!mp.connected) {
    state.liftTargetFloor = floor;
    state.liftMoving = true;
    sound.liftStart();
  }
}

function tryJump() {
  if (Math.abs(playerBody.velocity.y) < 0.85) playerBody.velocity.y = 6.2;
}

// Strict look-raycast check so player can ONLY grab the cart when actually looking at it!
function isLookingAtCart() {
  if (Math.abs(playerBody.position.y - cart.y) > 1.5) return false;
  raycaster.setFromCamera(centerNDC, camera);
  const hits = raycaster.intersectObjects(cart.raycastMeshes, false);
  return hits.length > 0 && hits[0].distance < 2.85;
}

function isLookingAtSupervisorDesk() {
  if (playerBody.position.y > 1.8) return false;
  raycaster.setFromCamera(centerNDC, camera);
  const hits = raycaster.intersectObjects(warehouse.supervisorHitMeshes, false);
  if (hits.length > 0 && hits[0].distance < 3.6) return true;
  const dist = Math.hypot(
    playerBody.position.x - WAREHOUSE.supervisorDesk.x,
    playerBody.position.z - WAREHOUSE.supervisorDesk.z
  );
  return dist < 2.4 && state.defectCase !== null && !state.defectCase.spokeToSupervisor;
}

function getNearbyAnyGofra(pos, list, maxDist = 3.0) {
  if (pos.y > 1.8) return null;
  let best = null;
  let bestD = maxDist;
  for (const g of list) {
    const d = Math.hypot(pos.x - g.x, pos.z - g.z);
    if (d < bestD) { bestD = d; best = g; }
  }
  return best;
}

function handleContextInteract() {
  raycaster.setFromCamera(centerNDC, camera);

  // 0) Lobby / Locker Room / KPP interactions!
  if (state.location === "lobby") {
    const lHits = raycaster.intersectObjects(lobby.lockerHitMeshes, false);
    if ((lHits.length && lHits[0].distance < 3.4) || Math.hypot(playerBody.position.x - LOBBY_COORDS.personalLocker.x, playerBody.position.z - LOBBY_COORDS.personalLocker.z) < 2.2) {
      openLockerModal();
      return;
    }
    const dHits = raycaster.intersectObjects(lobby.dealerHitMeshes, false);
    if ((dHits.length && dHits[0].distance < 3.6) || Math.hypot(playerBody.position.x - LOBBY_COORDS.dealer.x, playerBody.position.z - LOBBY_COORDS.dealer.z) < 2.6) {
      openShopModal();
      return;
    }
    const rHits = raycaster.intersectObjects(lobby.redDoorHitMeshes, false);
    if (rHits.length && rHits[0].distance < 3.0) {
      sound.beepBad();
      showToast("Женский гардероб закрыт на ремонт!", "info");
      return;
    }
    const kHits = raycaster.intersectObjects(lobby.kppHitMeshes, false);
    if ((kHits.length && kHits[0].distance < 3.8) || Math.hypot(playerBody.position.x - LOBBY_COORDS.kppDoor.x, playerBody.position.z - LOBBY_COORDS.kppDoor.z) < 2.5) {
      tryPassKppToWarehouse();
      return;
    }
    return;
  }

  // Return door inside warehouse -> back to Male Locker Room!
  const retHits = raycaster.intersectObjects(lobby.returnDoorHitMeshes, false);
  if (retHits.length && retHits[0].distance < 3.6) {
    enterLockerRoom();
    return;
  }

  // 1) Lift button
  const btnHits = raycaster.intersectObjects(warehouse.liftButtons, false);
  if (btnHits.length && btnHits[0].distance < 3.4) {
    callLift(btnHits[0].object.userData.targetFloor);
    return;
  }

  // 2) Supervisor Desk interaction (Анжела / Рафаэль / Клешня!)
  if (state.defectCase && isLookingAtSupervisorDesk()) {
    state.defectCase.spokeToSupervisor = true;
    sound.supervisorCall();
    document.exitPointerLock?.();
    state.supModalOpen = true;
    const sp = state.defectCase.speaker || "Анжела";
    supTitle.textContent = `${sp} (стол старших):`;
    const tone = sp === "Рафаэль"
      ? `«Чё ты творишь вообще?! Опять бой! `
      : sp === "Клешня"
        ? `«*Щёлк клешнёй* Ну ты дал... `
        : `«Ну ё-моё, аккуратнее надо! `;
    supText.innerHTML =
      `${tone}Оформлен штраф <b>-${state.defectCase.fine}\u00A0₽</b> за <b>«${state.defectCase.itemName}»</b>.»<br/><br/>` +
      `Положи бракованную вещь в тележку и отнеси строго в отдельную красную <b>${state.defectCase.assignedLabel}</b> (01 этаж, зона брака за синими гофрами).`;
    supModal.classList.remove("hidden");
    updateHUD();
    refreshTSDScreen();
    return;
  }

  // 3) Defect Gofra dump (#5 / #6)
  const nearDefGofra = getNearbyAnyGofra(playerBody.position, warehouse.defectGofras, 3.0);
  if (nearDefGofra) {
    const brokenInCart = cart.getCartItems(itemManager.items).filter((it) => it.broken);
    const carryingBroken = state.heldItem && state.heldItem.broken;
    if (brokenInCart.length > 0 || carryingBroken) {
      if (state.defectCase && state.defectCase.spokeToSupervisor && nearDefGofra.number !== state.defectCase.assignedNumber) {
        sound.beepBad();
        showBigBanner(`НЕ ТА ГОФРА!\nНУЖНА ${state.defectCase.assignedLabel}`, "bad", 1.8);
        return;
      }
      if (state.defectCase && !state.defectCase.spokeToSupervisor) {
        sound.beepBad();
        showToast("Сначала подойди к СТОЛУ СТАРШИХ — они скажут номер гофры!", "fine");
        return;
      }
      dumpDefectIntoGofra(nearDefGofra, brokenInCart, carryingBroken ? state.heldItem : null);
      return;
    }
  }

  // 4) Normal Blue Gofra dump (#1-#4) — allows sneaking broken items inside (70% chance 1/3 audit fine!)
  const nearGofra = getNearbyAnyGofra(playerBody.position, warehouse.gofras, 3.0);
  const cartNearGofra = nearGofra && Math.hypot(cart.x - nearGofra.x, cart.z - nearGofra.z) < 3.2;
  if (nearGofra && cartNearGofra) {
    const itemsInCart = cart.getCartItems(itemManager.items);
    const valid = itemsInCart.filter((it) => it.scannedOk && !it.broken);
    const brokenHidden = itemsInCart.filter((it) => it.broken && !state.defectCase);
    if (valid.length > 0 || brokenHidden.length > 0) {
      if (state.defectCase && itemsInCart.some((it) => it.id === state.defectCase.itemId)) {
        sound.beepBad();
        showToast("Сначала сдай оформленный брак в красную гофру №5/6!", "fine");
        return;
      }
      dumpCartIntoGofra(nearGofra, itemsInCart);
      return;
    }
  }

  // 5) Toggle holding cart — release anytime, grab ONLY when looking directly at the cart!
  if (state.holdingCart) {
    state.holdingCart = false;
    sound.beepClick();
    return;
  }
  if (isLookingAtCart()) {
    state.holdingCart = true;
    sound.beepClick();
    showToast("Тележка взята — жми WASD (E отпустить)", "info");
    return;
  }
}

function dumpDefectIntoGofra(gofra, brokenList, heldBroken) {
  cart.triggerDumpAnimation();
  sound.gofraDump();
  sound.beepOk();

  const all = [...brokenList];
  if (heldBroken) {
    all.push(heldBroken);
    state.heldItem = null;
  }

  all.forEach((it, idx) => {
    it.inCart = false;
    it.inGofra = true;
    itemManager.wakeItemPhysics(it);
    it.body.position.set(gofra.x + (Math.random() - 0.5) * 0.4, 1.65 + idx * 0.25, gofra.z + (Math.random() - 0.5) * 0.4);
    warehouse.addGofraVisualItem(gofra.index, "#dc2626", null, true);
    setTimeout(() => itemManager.removeItem(it), 1100 + idx * 120);
  });

  const prevDefectSku = state.defectCase?.sku || null;
  state.defectCase = null;
  showBigBanner(`БРАК СДАН В ${gofra.label}`, "ok", 2.0);
  if (state.task) {
    if (prevDefectSku && prevDefectSku === state.task.item.sku) {
      // Broken item WAS the active task item: SKIP it cleanly and advance to the NEXT item in the wave!
      state.tasksCompletedInWave += 1;
      if (state.task.cellCode) warehouse.removePullOutCrate(state.task.cellCode);
      if (state.tasksCompletedInWave >= state.waveSize) {
        state.task = null;
        warehouse.setTargetCellHighlight(null);
        if (getValidCartItems().length > 0) {
          state.needGofra = true;
          showToast(`Брак сдан! Волна закрыта — высыпь оставшиеся товары в синюю гофру №1–4!`, "money");
        } else {
          state.waveFloor = null;
          state.tasksCompletedInWave = 0;
          state.needStartQR = true;
          showToast(`Брак сдан! Волна завершена — отсканируй спец-QR на 01 этаже!`, "info");
        }
      } else {
        showToast(`Брак сдан — пропускаем и берём следующий товар (${state.tasksCompletedInWave}/${state.waveSize})!`, "money");
        assignNewTask();
      }
    } else {
      showToast(`Брак убран в ${gofra.label}. Возвращайся к сборке: ${formatAddress(state.task.addr)}!`, "money");
    }
  } else {
    showToast(`Брак убран в ${gofra.label}. Можно продолжать работу!`, "money");
    if (!state.needGofra && state.role === "picker") state.needStartQR = true;
  }
  updateHUD();
  refreshTSDScreen();
}

function dumpCartIntoGofra(gofra, itemsInCart) {
  cart.triggerDumpAnimation();
  sound.gofraDump();

  let earned = 0;
  let validCount = 0;
  let hiddenBrokenList = [];

  itemsInCart.forEach((it, idx) => {
    it.inCart = false;
    it.inGofra = true;
    state.unreportedBroken = state.unreportedBroken.filter((x) => x !== it);
    itemManager.wakeItemPhysics(it);
    it.body.position.set(
      gofra.x + (Math.random() - 0.5) * 0.45,
      1.65 + idx * 0.25,
      gofra.z + (Math.random() - 0.5) * 0.45
    );
    it.body.velocity.set((Math.random() - 0.5) * 0.8, -1.2, (Math.random() - 0.5) * 0.8);

    if (it.broken) {
      hiddenBrokenList.push(it);
    } else if (it.scannedOk) {
      earned += it.def.reward;
      validCount++;
      warehouse.addGofraVisualItem(gofra.index, it.def.color, null, false);
    }
    setTimeout(() => itemManager.removeItem(it), 1400 + idx * 150);
  });

  // Hidden broken items dumped into blue gofra: 70% chance delayed audit fine at 1/3 normal amount!
  hiddenBrokenList.forEach((it) => {
    if (Math.random() < 0.70) {
      const reducedFine = Math.max(50, Math.round(it.def.fine / 3));
      setTimeout(() => {
        sound.beepBad();
        applyFine(reducedFine, it.def.name, "брак в гофре (1/3)");
        showToast(`Упс! В гофре заметили битый «${it.def.name}» — малый штраф -${reducedFine}\u00A0₽`, "fine");
      }, 1500);
    } else {
      setTimeout(() => showToast(`Пронесло! Битый «${it.def.name}» проскочил в гофре!`, "money"), 1500);
    }
  });

  // Check unreported broken items left behind in shelf crates OR on floor when dumping the wave!
  const remainingBroken = [...state.unreportedBroken];
  remainingBroken.forEach((it) => {
    if (it.inGofra || it.reportedBroken) return;
    if (it.wasWaveItem) {
      // Active wave item left behind broken in crate or on floor -> medium lost-item fine!
      it.reportedBroken = true;
      state.unreportedBroken = state.unreportedBroken.filter((x) => x !== it);
      const lostFine = Math.max(120, Math.round(it.def.fine * 0.55));
      state.balance -= lostFine;
      state.finesTotal += lostFine;
      state.history.unshift({
        kind: "fine",
        text: `Потеряшка (товар из волны): ${it.def.name}`,
        amount: -lostFine,
        time: nowTimeStr(),
      });
      if (state.history.length > 40) state.history.pop();
      showToast(`Штраф за потеряшку: «${it.def.name}» (-${lostFine}\u00A0₽)`, "fine");
    } else if (isItemHiddenInShelfCrate(it)) {
      // Non-wave broken item tucked back into shelf crate: 20% chance SILENT small fine ONLY visible in TSD!
      it.reportedBroken = true;
      state.unreportedBroken = state.unreportedBroken.filter((x) => x !== it);
      if (Math.random() < 0.20) {
        const smallFine = Math.max(50, Math.round(it.def.fine * 0.20));
        state.balance -= smallFine;
        state.finesTotal += smallFine;
        state.history.unshift({
          kind: "fine",
          text: `Разделение ответственности по ШК (${it.def.sku})`,
          amount: -smallFine,
          time: nowTimeStr(),
        });
        if (state.history.length > 40) state.history.pop();
      }
    }
  });

  if (validCount > 0) {
    sound.cashPayout();
    applyPayout(earned, validCount, gofra.label);
    mp.send({ type: "gofra_dump", gofraIndex: gofra.index, count: validCount, earned });
    // Do NOT auto-assign new task! Must scan special QR stand on Floor 1!
    // Reset waveFloor so next QR scan rolls a fresh floor!
    state.tasksCompletedInWave = 0;
    state.waveFloor = null;
    state.needGofra = false;
    state.task = null;
    state.needStartQR = true;
    warehouse.setTargetCellHighlight(null);
    showToast("Для нового задания отсканируй QR задания на 01 этаже!", "info");
    updateHUD();
    refreshTSDScreen();
  } else {
    sound.beepBad();
    showToast("В ящике нет принятых целых товаров!", "fine");
  }
}

function tryInteractLeftClick() {
  raycaster.setFromCamera(centerNDC, camera);

  // Check items FIRST (so you grab items inside an opened crate effortlessly!)
  const itemHits = raycaster.intersectObjects(itemManager.itemMeshes, false);
  const crateHits = raycaster.intersectObjects(warehouse.pullCrateMeshes, false);

  const itemDist = itemHits.length ? itemHits[0].distance : Infinity;
  const crateDist = crateHits.length ? crateHits[0].distance : Infinity;

  if (itemDist < 3.2 && itemDist <= crateDist + 0.12) {
    const item = itemManager.getItemById(itemHits[0].object.userData.itemId);
    if (item && !item.inGofra) {
      // If item belongs to a closed pull-out crate, slide the crate open automatically first?
      // Better: let player grab ONLY if crate is open (or item already loose/top shelf)!
      const crate = item.cellCode ? warehouse.activePullCrates.get(item.cellCode) : null;
      if (crate && item.isStaticOnShelf && !crate.isOpen) {
        crate.isOpen = true;
        sound.crateSlide();
        showToast("Ящик выдвинут — бери товар!", "info");
        return;
      }
      grabItemObject(item);
      return;
    }
  }

  // Otherwise slide the hollow pull-out crate in/out!
  if (crateDist < 3.4) {
    const code = crateHits[0].object.userData.cellCode;
    const crate = warehouse.activePullCrates.get(code);
    if (crate) {
      crate.isOpen = !crate.isOpen;
      sound.crateSlide();
      showToast(crate.isOpen ? "Ящик выдвинут!" : "Ящик задвинут", "info");
    }
  }
}

function grabItemObject(item) {
  itemManager.wakeItemPhysics(item);
  item.isHeld = true;
  item.inCart = false;
  // Detach from shelf pull-out crate so it never snaps back
  if (item.cellCode) {
    const crate = warehouse.activePullCrates.get(item.cellCode);
    if (crate) {
      crate.attachedItems = crate.attachedItems.filter((e) => e.item !== item);
    }
  }
  item.body.type = CANNON.Body.KINEMATIC;
  item.body.mass = 0;
  item.body.velocity.set(0, 0, 0);
  item.body.angularVelocity.set(0, 0, 0);
  item.body.updateMassProperties();
  item.body.collisionResponse = false;

  state.heldItem = item;
  state.heldSpinQuat.identity();
  sound.itemGrab();
  updateHUD();
}

// Gentle place (short click) vs charged throw (held >= 0.35s)
function releaseHeldItem(charge = 0, isThrow = false) {
  const item = state.heldItem;
  if (!item) return;

  item.isHeld = false;
  item.body.collisionResponse = true;
  item.body.type = CANNON.Body.DYNAMIC;
  item.body.mass = item.def.mass;
  item.body.updateMassProperties();
  item.body.position.copy(item.group.position);
  item.body.quaternion.copy(item.group.quaternion);
  item.body.wakeUp();

  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);

  if (isThrow) {
    const speed = 2.4 + charge * 7.2;
    item.body.velocity.set(
      dir.x * speed + playerBody.velocity.x * 0.4,
      dir.y * speed + 1.3 + charge * 1.6,
      dir.z * speed + playerBody.velocity.z * 0.4
    );
    item.body.angularVelocity.set(
      (Math.random() - 0.5) * 4.5,
      (Math.random() - 0.5) * 4.5,
      (Math.random() - 0.5) * 4.5
    );
    sound.itemThrow();
  } else {
    // Gentle careful placement straight down/forward — zero reckless tossing!
    item.body.velocity.set(dir.x * 0.85, Math.min(0.25, dir.y * 0.55 - 0.4), dir.z * 0.85);
    item.body.angularVelocity.set(0, 0, 0);
    sound.beepClick();
  }
  state.heldItem = null;
}

// ==================== LASER SCANNER ====================
function updateLaserScanner() {
  if (!state.scanningInput || tsd.zoomed || state.supModalOpen) {
    if (tsd.scanning) tsd.setLaserTarget(false);
    if (crosshair.classList.contains("scanning")) crosshair.classList.remove("scanning", "hit-ok");
    return;
  }

  crosshair.classList.add("scanning");
  camera.updateWorldMatrix(true, false);
  raycaster.setFromCamera(centerNDC, camera);

  const hitsStartQR = raycaster.intersectObjects(warehouse.startQRMeshes, false);
  const hitsItemQR = raycaster.intersectObjects(itemManager.barcodeMeshes, false);
  // Fast floor-scoped raycast: only checks QR plaques on the player's current floor (3x faster!)
  const pFloor = yToFloor(playerBody.position.y);
  const floorCells = warehouse.cellMeshesByFloor[pFloor] || [];
  const hitsCellQR = raycaster.intersectObjects(floorCells, false);
  const hitsItemBody = raycaster.intersectObjects(itemManager.itemMeshes, false);

  let hitPoint = null;
  let nearestDist = 5.2;
  for (const hArr of [hitsStartQR, hitsItemQR, hitsCellQR, hitsItemBody]) {
    if (hArr.length && hArr[0].distance < nearestDist) {
      nearestDist = hArr[0].distance;
      hitPoint = hArr[0].point;
    }
  }
  if (!hitPoint) {
    hitPoint = new THREE.Vector3();
    raycaster.ray.at(4.5, hitPoint);
  }
  tsd.setLaserTarget(true, hitPoint);

  const now = performance.now();
  if (now - state.lastScanAt < 650) return;

  // 1) Special Assignment QR Stand on Floor 1!
  if (hitsStartQR.length && hitsStartQR[0].distance < 4.5) {
    state.lastScanAt = now;
    if (state.role !== "picker") {
      sound.beepBad();
      tsd.flash("#b91c1c", "ВЫБЕРИ РОЛЬ\nTAB → РОЛИ\n→ СБОРКА", 1.3);
      showToast("Сначала открой ТСД [TAB] → Роли → Сборка!", "fine");
      return;
    }
    if (state.defectCase) {
      sound.beepBad();
      showToast("Сначала сдай брак по указанию старших!", "fine");
      return;
    }
    if (state.needGofra) {
      sound.beepBad();
      showToast("Сначала высыпь собранный ящик в синюю гофру №1-4!", "fine");
      return;
    }
    if (state.task) {
      sound.beepBad();
      showToast(`У тебя уже есть задание: ${formatAddress(state.task.addr)}`, "info");
      return;
    }
    assignNewTask();
    crosshair.classList.add("hit-ok");
    return;
  }

  // 2) Item barcode sticker scan (plays ICQ "аська" sound if wrong!)
  if (hitsItemQR.length && hitsItemQR[0].distance < 3.6) {
    const item = itemManager.getItemById(hitsItemQR[0].object.userData.itemId);
    if (item && state.task) {
      state.lastScanAt = now;
      if (!state.task.cellScanned) {
        sound.beepBad();
        tsd.flash("#b91c1c", "СНАЧАЛА\nСКАНИРУЙ\nQR ЯЧЕЙКИ", 1.1);
        showToast("Сначала пикни QR ячейки на полке!", "fine");
        return;
      }
      if (item.broken) {
        sound.beepBad();
        tsd.flash("#b91c1c", "БРАК / БОЙ!", 1.0);
        return;
      }
      if (item.def.sku === state.task.item.sku) {
        if (state.defectCase) {
          sound.beepBad();
          showToast("Волна на паузе! Сначала разберись с браком!", "fine");
          return;
        }
        if (!item.scannedOk) {
          itemManager.markScannedOk(item);
          // Explicitly flag this scanned item as the active target so the 3rd item ALWAYS counts!
          item.isTarget = true;
          state.task.itemScanned = true;
          sound.beepOk();
          crosshair.classList.add("hit-ok");
          tsd.flash("#15803d", "ТОВАР ПРИНЯТ!\nПОЛОЖИ В ЯЩИК", 1.2);
          showBigBanner("✓ ВЕРНЫЙ ТОВАР! ПОЛОЖИ В ЯЩИК", "ok", 1.4);
          updateHUD();
          refreshTSDScreen();
        }
      } else {
        sound.beepBad(); // REAL ICQ sound!
        tsd.flash("#b91c1c", `НЕ ТО!\n${item.def.name.slice(0, 14)}`, 1.2);
        showBigBanner("✕ НЕВЕРНЫЙ ШТРИХКОД!", "bad", 1.1);
      }
      return;
    }
  }

  // 3) Shelf cell QR scan (plays ICQ "аська" sound if wrong cell!)
  if (hitsCellQR.length && hitsCellQR[0].distance < 3.8) {
    const cellCode = hitsCellQR[0].object.userData.cellCode;
    if (state.task && !state.task.cellScanned) {
      if (cellCode === state.task.cellCode) {
        state.lastScanAt = now;
        state.task.cellScanned = true;
        sound.beepCell();
        crosshair.classList.add("hit-ok");
        tsd.flash("#15803d", "ЯЧЕЙКА ОК!\nИЩИ ТОВАР", 1.1);
        showBigBanner("✓ ЯЧЕЙКА ПОДТВЕРЖДЕНА!", "ok", 1.4);
        updateHUD();
        refreshTSDScreen();
      } else {
        state.lastScanAt = now;
        sound.beepBad(); // REAL ICQ sound!
        const a = hitsCellQR[0].object.userData.addr;
        tsd.flash("#b91c1c", `НЕ ТА ЯЧЕЙКА\n${formatAddress(a)}`, 1.1);
      }
    }
  }
}

// ==================== CONTEXT PROMPT ====================
function updatePrompt() {
  if (!state.started || anyModalOpen() || state.draggedByGBR) {
    promptPill.style.display = "none";
    return;
  }

  camera.updateWorldMatrix(true, false);
  raycaster.setFromCamera(centerNDC, camera);
  let msg = "";

  if (state.location === "lobby") {
    const lHits = raycaster.intersectObjects(lobby.lockerHitMeshes, false);
    const dHits = raycaster.intersectObjects(lobby.dealerHitMeshes, false);
    const rHits = raycaster.intersectObjects(lobby.redDoorHitMeshes, false);
    const kHits = raycaster.intersectObjects(lobby.kppHitMeshes, false);
    if ((lHits.length && lHits[0].distance < 3.4) || Math.hypot(playerBody.position.x - LOBBY_COORDS.personalLocker.x, playerBody.position.z - LOBBY_COORDS.personalLocker.z) < 2.2) {
      msg = `[E] Мой шкафчик (форма / вещи)`;
    } else if ((dHits.length && dHits[0].distance < 3.6) || Math.hypot(playerBody.position.x - LOBBY_COORDS.dealer.x, playerBody.position.z - LOBBY_COORDS.dealer.z) < 2.6) {
      msg = `[E] Открыть магазин (Барыга)`;
    } else if (rHits.length && rHits[0].distance < 3.0) {
      msg = `Женский гардероб — ЗАКРЫТ НА РЕМОНТ`;
    } else if ((kHits.length && kHits[0].distance < 3.8) || Math.hypot(playerBody.position.x - LOBBY_COORDS.kppDoor.x, playerBody.position.z - LOBBY_COORDS.kppDoor.z) < 2.5) {
      msg = state.inUniform ? `[E] Пройти КПП на склад` : `Сначала переоденься в шкафчике [E]!`;
    }
    if (msg) { promptPill.textContent = msg; promptPill.style.display = "block"; }
    else promptPill.style.display = "none";
    return;
  }

  if (state.activeSlot > 0) {
    const b = state.hotbar[state.activeSlot - 1];
    if (b) {
      msg = `[LMB] Использовать: ${b.icon} ${b.name} (${b.usesLeft}/${b.maxUses})`;
      promptPill.textContent = msg;
      promptPill.style.display = "block";
      return;
    }
  }

  const retHits = raycaster.intersectObjects(lobby.returnDoorHitMeshes, false);
  if (retHits.length && retHits[0].distance < 3.6) {
    promptPill.textContent = `[E] Выйти в гардероб / магазин`;
    promptPill.style.display = "block";
    return;
  }

  const btnHits = raycaster.intersectObjects(warehouse.liftButtons, false);
  const startHits = raycaster.intersectObjects(warehouse.startQRMeshes, false);

  if (btnHits.length && btnHits[0].distance < 3.4) {
    msg = `[E] Вызвать лифт → Этаж 0${btnHits[0].object.userData.targetFloor}`;
  } else if (startHits.length && startHits[0].distance < 4.2) {
    msg = state.role === "picker"
      ? `[ПКМ / F] Сканировать QR задания`
      : `Сначала выбери роль: [TAB] → Роли → Сборка`;
  } else if (state.defectCase && !state.defectCase.spokeToSupervisor && isLookingAtSupervisorDesk()) {
    msg = `[E] Поговорить со старшими (разбор брака)`;
  } else if (state.heldItem) {
    msg = state.heldItem.scannedOk
      ? `[LMB тап] Положить в ящик · [удерж.] Бросить`
      : `[R+мышь / Q] Крутить • [ПКМ / F] Скан ШК • [LMB] Положить`;
  } else {
    const nearDef = getNearbyAnyGofra(playerBody.position, warehouse.defectGofras, 3.0);
    const brokenInCart = cart.getCartItems(itemManager.items).filter((it) => it.broken).length;
    if (nearDef && brokenInCart > 0) {
      msg = `[E] Сдать брак в ${nearDef.label}`;
    } else {
      const nearGofra = getNearbyAnyGofra(playerBody.position, warehouse.gofras, 3.0);
      const validCnt = getValidCartItems().length;
      if (nearGofra && validCnt > 0 && Math.hypot(cart.x - nearGofra.x, cart.z - nearGofra.z) < 3.2) {
        msg = `[E] Высыпать ${validCnt} шт. в ${nearGofra.label}!`;
      } else {
        const itemHits = raycaster.intersectObjects(itemManager.itemMeshes, false);
        const crateHits = raycaster.intersectObjects(warehouse.pullCrateMeshes, false);
        const itemDist = itemHits.length ? itemHits[0].distance : Infinity;
        const crateDist = crateHits.length ? crateHits[0].distance : Infinity;

        if (itemDist < 3.2 && itemDist <= crateDist + 0.12) {
          const it = itemManager.getItemById(itemHits[0].object.userData.itemId);
          if (it) {
            msg = `[LMB] Взять: ${it.def.name}${it.broken ? " (БРАК)" : it.scannedOk ? " (✓)" : ""}`;
          }
        } else if (crateDist < 3.4) {
          const code = crateHits[0].object.userData.cellCode;
          const crate = warehouse.activePullCrates.get(code);
          if (crate) msg = `[LMB] ${crate.isOpen ? "Задвинуть ящик" : "Выдвинуть ящик (ячейку)"}`;
        } else if (state.holdingCart) {
          msg = `[E] Отпустить тележку • [WASD] Вести`;
        } else if (isLookingAtCart()) {
          msg = `[E] Взять тележку`;
        } else if (isInsideLiftShaft(playerBody.position)) {
          msg = `В лифте: [1] [2] [3] — выбрать этаж`;
        }
      }
    }
  }

  if (msg) {
    promptPill.textContent = msg;
    promptPill.style.display = "block";
  } else {
    promptPill.style.display = "none";
  }
}

// ==================== CHECK PROGRESS ====================
function checkCartProgress() {
  if (!state.task || !state.task.itemScanned || state.defectCase) return;
  const inside = cart.getCartItems(itemManager.items);
  const found = inside.find((it) => it.scannedOk && !it.broken && it.def.sku === state.task.item.sku && it.isTarget);
  if (found) {
    found.isTarget = false;
    sound.itemInCrate();
    state.tasksCompletedInWave += 1;
    if (state.tasksCompletedInWave >= state.waveSize) {
      state.task = null;
      state.needGofra = true;
      warehouse.setTargetCellHighlight(null);
      showBigBanner("ЯЩИК ГОТОВ!\nНЕСИ В ГОФРУ №1-4 (01 эт.)", "ok", 2.6);
      tsd.flash("#15803d", "ВОЛНА ГОТОВА!\nВ ГОФРУ 01", 1.8);
    } else {
      showBigBanner(`В ЯЩИКЕ! (${state.tasksCompletedInWave}/${state.waveSize})`, "ok", 1.5);
      assignNewTask();
    }
    updateHUD();
    refreshTSDScreen();
  }
}

// Allow manual toss/place of broken item straight into assigned defect gofra!
function checkDefectItemInGofra() {
  if (!state.defectCase || !state.defectCase.spokeToSupervisor) return;
  const targetG = warehouse.defectGofras[state.defectCase.assignedIndex];
  const brokenItem = itemManager.getItemById(state.defectCase.itemId);
  if (!targetG || !brokenItem || brokenItem.isHeld || brokenItem.inGofra) return;
  const dx = brokenItem.body.position.x - targetG.x;
  const dz = brokenItem.body.position.z - targetG.z;
  if (Math.abs(dx) < 0.62 && Math.abs(dz) < 0.62 && brokenItem.body.position.y < 1.35) {
    dumpDefectIntoGofra(targetG, [brokenItem], null);
  }
}

// ==================== COMPASS ====================
function setLabel(element, value) {
  if (element.textContent !== value) element.textContent = value;
}

const compassTarget = new THREE.Vector3();
function updateCompass() {
  if (!state.showCompass) return;
  const targetPos = compassTarget;
  let floorHint = "";
  const pFloor = yToFloor(playerBody.position.y);

  if (state.location === "lobby") {
    if (!state.inUniform && playerBody.position.x < -34.2) {
      targetPos.set(-34.0, 1.0, 15.3);
      floorHint = "→ М ";
    } else if (!state.inUniform) {
      targetPos.set(LOBBY_COORDS.personalLocker.x, 1.0, LOBBY_COORDS.personalLocker.z);
      floorHint = "ФОРМА ";
    } else {
      targetPos.set(LOBBY_COORDS.kppDoor.x, 1.0, LOBBY_COORDS.kppDoor.z);
      floorHint = "КПП ";
    }
  } else if (state.defectCase) {
    if (pFloor !== 1) {
      targetPos.set(0, floorToY(pFloor), 8.4);
      floorHint = "→ 01 ";
    } else if (!state.defectCase.spokeToSupervisor) {
      targetPos.set(WAREHOUSE.supervisorDesk.x, 1.0, WAREHOUSE.supervisorDesk.z);
    } else {
      const dg = warehouse.defectGofras[state.defectCase.assignedIndex];
      targetPos.set(dg.x, 1.0, dg.z);
    }
  } else if (state.task) {
    const tFloor = state.task.addr.floor;
    if (tFloor !== pFloor) {
      targetPos.set(0, floorToY(pFloor), 8.4);
      floorHint = `→ 0${tFloor} `;
    } else {
      targetPos.copy(state.task.worldPos);
    }
  } else if (state.needGofra) {
    if (pFloor !== 1) {
      targetPos.set(0, floorToY(pFloor), 8.4);
      floorHint = "→ 01 ";
    } else {
      targetPos.set(WAREHOUSE.gofras[0].x, 1.0, WAREHOUSE.gofras[0].z);
    }
  } else if (state.needStartQR) {
    if (pFloor !== 1) {
      targetPos.set(0, floorToY(pFloor), 8.4);
      floorHint = "→ 01 ";
    } else {
      targetPos.set(WAREHOUSE.startQR.x, 1.5, WAREHOUSE.startQR.z);
    }
  } else {
    compassArrow.style.transform = "rotate(0deg)";
    setLabel(compassDist, "TAB");
    return;
  }

  const dx = targetPos.x - playerBody.position.x;
  const dz = targetPos.z - playerBody.position.z;
  const dist = Math.hypot(dx, dz);
  const worldAngle = Math.atan2(-dx, -dz);
  const relDeg = ((worldAngle - state.yaw) * 180) / Math.PI;
  compassArrow.style.transform = `rotate(${-relDeg}deg)`;
  setLabel(compassDist, `${floorHint}${Math.round(dist)} м`);
}

// ==================== MAIN LOOP ====================
let lastTime = performance.now();
let netAccum = 0;
let hudAccum = 0;
let promptAccum = 0;
let clockAccum = 0;
let camCheckAccum = 0;
let gbrNetAccum = 0;

// The scanner is equipped in the lobby and then carried through the checkpoint.
// Compile for both light counts at startup, using the same output colour space
// as renderFrame. This submits shader work without waiting for a second draw.
function prepareWarehouse() {
  const previous = renderer.getRenderTarget();
  let materials;
  try {
    if (contactAO) renderer.setRenderTarget(contactAO.sceneTarget);
    warehouseLayer.visible = false;
    lobbyLayer.visible = true;
    renderer.compile(tsd.rig, camera, scene);
    warehouseLayer.visible = true;
    lobbyLayer.visible = false;
    materials = renderer.compile(scene, camera);
  } finally {
    renderer.setRenderTarget(previous);
    warehouseLayer.visible = false;
    lobbyLayer.visible = true;
  }

  // Upload procedural maps in small batches. Browsers without idle callbacks
  // can still upload each texture on first use as usual.
  if (!window.requestIdleCallback) return;
  const textures = new Set();
  for (const mat of materials) {
    for (const map of [mat.map, mat.bumpMap, mat.lightMap]) {
      if (map?.isCanvasTexture) textures.add(map);
    }
  }
  const queue = [...textures];
  function upload(deadline) {
    if (state.location !== "lobby" || renderer.getContext().isContextLost()) return;
    for (let i = 0; i < 3 && queue.length; i++) {
      renderer.initTexture(queue.pop());
      if (deadline.timeRemaining() < 1) break;
    }
    if (queue.length) window.requestIdleCallback(upload);
  }
  window.requestIdleCallback(upload);
}

function renderFrame() {
  // The checkpoint teleports between two closed buildings. Use the actual
  // camera so cutscenes and respawns also select the correct interior.
  const inLobby = camera.position.x < (LOBBY_COORDS.kppDoor.x + WAREHOUSE.minX) / 2;
  warehouseLayer.visible = !inLobby;
  lobbyLayer.visible = inLobby;
  if (!inLobby) warehouse.updateRackVisibility(camera);
  if (contactAO) contactAO.render(scene, camera);
  else renderer.render(scene, camera);
}

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  const t = now / 1000;

  // Smooth continuous Cargo Lift simulation (ZERO teleporting or physics tunneling!)
  state.prevLiftY = state.liftY;
  const liftTargetY = floorToY(state.liftTargetFloor);
  let liftVelY = 0;
  if (Math.abs(liftTargetY - state.liftY) > 0.004) {
    const diff = liftTargetY - state.liftY;
    const step = WAREHOUSE.lift.speed * dt;
    if (Math.abs(diff) <= step) {
      state.liftY = liftTargetY;
      state.liftFloor = state.liftTargetFloor;
      if (!mp.connected && state.liftMoving) {
        state.liftMoving = false;
        sound.liftDing();
      }
    } else {
      const dir = diff > 0 ? 1 : -1;
      state.liftY += dir * step;
      liftVelY = dir * WAREHOUSE.lift.speed;
      // Gentle sync nudging with server height without snapping
      if (mp.connected && Math.abs(state.liftServerY - state.liftY) > 0.45) {
        state.liftY += (state.liftServerY - state.liftY) * Math.min(1, dt * 3.0);
      }
    }
  } else {
    state.liftY = liftTargetY;
  }
  const liftDeltaY = state.liftY - state.prevLiftY;
  warehouse.setLiftY(state.liftY, liftVelY);

  // Hide ALL HUD + 3D handheld devices during Police & Medic cutscenes!
  const inCutscene = policeCutscene.active || medicCutscene.active;
  document.body.classList.toggle("in-cutscene", inCutscene);
  if (inCutscene) {
    tsd.rig.visible = false;
    tsd.setLaserTarget(false);
    heldBoost.setActive(null);
    if (policeCutscene.active) policeCutscene.update(dt, t);
    else medicCutscene.update(dt, t);
    renderFrame();
    return;
  }

  // Sync mobile button visibility & label
  const showMob = state.isMobileUI && state.started && !anyModalOpen() && !state.draggedByGBR;
  mobileControlsEl.classList.toggle("hidden", !showMob);
  if (showMob) {
    if (state.activeSlot > 0 && state.hotbar[state.activeSlot - 1]) {
      const id = state.hotbar[state.activeSlot - 1].id;
      setLabel(mobBtnAct, id === "invis" ? "ПИТЬ" : id === "snus" ? "ВКИД" : id === "tape" ? "КЛЕЙ" : "ОГОНЬ");
    } else {
      setLabel(mobBtnAct, state.heldItem ? (state.throwHoldTime >= 0.35 ? "БРОС!" : "ПОЛОЖ.") : "ВЗЯТЬ");
    }
  }

  // KPP smuggling mini-game needle sweep
  if (state.kppModalOpen) {
    const spd = 115 + state.kppNeedHits * 25;
    state.kppNeedlePos += state.kppNeedleDir * spd * dt;
    if (state.kppNeedlePos >= 98) { state.kppNeedlePos = 98; state.kppNeedleDir = -1; }
    if (state.kppNeedlePos <= 0) { state.kppNeedlePos = 0; state.kppNeedleDir = 1; }
    kppNeedleEl.style.left = `${state.kppNeedlePos}%`;
  }

  // Buff & Police timers countdown
  if (state.invisTimer > 0) state.invisTimer = Math.max(0, state.invisTimer - dt);
  if (state.snusTimer > 0) state.snusTimer = Math.max(0, state.snusTimer - dt);
  if (state.gbrBoostCooldown > 0) state.gbrBoostCooldown = Math.max(0, state.gbrBoostCooldown - dt);
  if (state.gbrPanicTimer > 0) state.gbrPanicTimer = Math.max(0, state.gbrPanicTimer - dt);
  if (state.policeTimer > 0 && !state.policeModalOpen) {
    state.policeTimer -= dt;
    if (state.policeTimer <= 0) {
      state.policeTimer = 0;
      sound.policeSiren();
      document.exitPointerLock?.();
      state.policeModalOpen = true;
      policeModal.classList.remove("hidden");
    }
  }

  // Snus X-ray target beacon visible THROUGH ALL WALLS!
  if (state.snusTimer > 0 && state.task) {
    const tgtItem = itemManager.items.find(
      (it) => !it.broken && !it.inGofra && it.def.sku === state.task.item.sku && it.cellCode === state.task.cellCode
    );
    if (tgtItem) {
      snusBeacon.visible = true;
      snusBeacon.position.copy(tgtItem.group.position).add(new THREE.Vector3(0, 0.25 + Math.sin(t * 6) * 0.08, 0));
      snusBeacon.rotation.y = t * 4;
    } else {
      snusBeacon.visible = false;
    }
  } else {
    snusBeacon.visible = false;
  }

  let walkSpeed = 0;
  if (state.draggedByGBR) {
    // Player is physically locked and dragged by ГБР straight down to СТОЛ СТАРШИХ!
    const dp = npcs.getDragPlayerPos();
    playerBody.position.set(dp.x, dp.y, dp.z);
    playerBody.velocity.set(0, 0, 0);
    const dx = dp.lookX - dp.x;
    const dz = dp.lookZ - dp.z;
    state.yaw = Math.atan2(-dx, -dz) + Math.sin(t * 14) * 0.04;
    state.pitch = -0.05 + Math.cos(t * 12) * 0.03;
  } else if (state.started && !anyModalOpen()) {
    const kFwd = (keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0) - (keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0);
    const kRight = (keys.has("KeyD") || keys.has("ArrowRight") ? 1 : 0) - (keys.has("KeyA") || keys.has("ArrowLeft") ? 1 : 0);
    const fwd = kFwd !== 0 ? kFwd : joyY;
    const right = kRight !== 0 ? kRight : joyX;
    const joyFull = Math.hypot(joyX, joyY) > 0.85;
    const sprinting = keys.has("ShiftLeft") || keys.has("ShiftRight") || joyFull;
    const maxSpeed = state.holdingCart ? (sprinting ? 5.8 : 3.9) : (sprinting ? 6.6 : 4.5);

    const sinY = Math.sin(state.yaw);
    const cosY = Math.cos(state.yaw);
    let vx = (-sinY * fwd + cosY * right);
    let vz = (-cosY * fwd - sinY * right);
    const len = Math.hypot(vx, vz);
    if (len > 0.01) {
      const mag = Math.min(1, len);
      vx = (vx / len) * maxSpeed * mag;
      vz = (vz / len) * maxSpeed * mag;
      playerBody.velocity.x = vx;
      playerBody.velocity.z = vz;
    } else {
      playerBody.velocity.x *= 0.72;
      playerBody.velocity.z *= 0.72;
    }
    walkSpeed = Math.hypot(playerBody.velocity.x, playerBody.velocity.z);
  } else {
    playerBody.velocity.x *= 0.6;
    playerBody.velocity.z *= 0.6;
  }

  // Detect objects resting on lift BEFORE physics step
  const onLiftBefore = isInsideLiftShaft(playerBody.position) && Math.abs(playerBody.position.y - state.prevLiftY) < 0.75;
  const cartOnLift = isInsideLiftShaft(new THREE.Vector3(cart.x, cart.y, cart.z)) && Math.abs(cart.y - state.prevLiftY) < 0.75;

  // Apply smooth lift displacement to player, cart, AND loose items inside lift shaft BEFORE world.step!
  if (Math.abs(liftDeltaY) > 0.0001) {
    if (onLiftBefore) {
      playerBody.position.y += liftDeltaY;
      if (playerBody.position.y < state.liftY) playerBody.position.y = state.liftY;
      if (playerBody.velocity.y < 0) playerBody.velocity.y = 0;
    }
    if (cartOnLift) {
      cart.setPose(cart.x, state.liftY, cart.z, cart.yaw);
    }
    for (const it of itemManager.items) {
      if (it.isHeld || it.isStaticOnShelf || it.inGofra) continue;
      if (isInsideLiftShaft(it.body.position) && Math.abs(it.body.position.y - state.prevLiftY) < 1.35) {
        it.body.position.y += liftDeltaY;
        const minY = state.liftY + it.def.size[1] * 0.5 + 0.015;
        if (it.body.position.y < minY) it.body.position.y = minY;
        if (liftDeltaY > 0 && it.body.velocity.y < 0) it.body.velocity.y = 0;
      }
    }
  }

  world.step(1 / 60, dt, 3);

  // Post-step hard floor clamp for player & loose items on lift (100% eliminates falling through!)
  if (onLiftBefore && playerBody.position.y < state.liftY - 0.05) {
    playerBody.position.y = state.liftY;
    playerBody.velocity.y = 0;
  }
  for (const it of itemManager.items) {
    if (it.isHeld || it.isStaticOnShelf || it.inGofra || it.inCart) continue;
    if (isInsideLiftShaft(it.body.position) && it.body.position.y < state.liftY + it.def.size[1] * 0.5 && it.body.position.y > state.liftY - 0.6) {
      it.body.position.y = state.liftY + it.def.size[1] * 0.5 + 0.01;
      if (it.body.velocity.y < 0) it.body.velocity.y = 0;
    }
  }

  if (state.holdingCart && !tsd.zoomed && !state.supModalOpen) {
    const fwdX = -Math.sin(state.yaw);
    const fwdZ = -Math.cos(state.yaw);
    let targetCartX = playerBody.position.x + fwdX * 1.18;
    let targetCartZ = playerBody.position.z + fwdZ * 1.18;
    targetCartX = Math.max(WAREHOUSE.minX + 0.9, Math.min(WAREHOUSE.maxX - 0.9, targetCartX));
    targetCartZ = Math.max(WAREHOUSE.minZ + 0.9, Math.min(WAREHOUSE.maxZ - 0.9, targetCartZ));
    if (targetCartZ < WAREHOUSE.rackFrontZ + 0.35 && targetCartZ > WAREHOUSE.rackFrontZ - WAREHOUSE.bayLength * WAREHOUSE.baysPerSide - 0.35) {
      const rackBands = [
        [-15.5, -14.5], [-11.9, -10.1], [-7.5, -5.7], [-3.1, -2.1],
        [2.1, 3.1], [5.7, 7.5], [10.1, 11.9], [14.5, 15.5],
      ];
      for (const [bx0, bx1] of rackBands) {
        if (targetCartX > bx0 - 0.36 && targetCartX < bx1 + 0.36) {
          targetCartX = (Math.abs(targetCartX - bx0) < Math.abs(targetCartX - bx1)) ? bx0 - 0.36 : bx1 + 0.36;
        }
      }
    }
    const cartTargetY = cartOnLift ? state.liftY : Math.max(0, Math.round(playerBody.position.y / FLOOR_H) * FLOOR_H);
    const followK = Math.min(1, dt * 11);
    cart.setPose(
      THREE.MathUtils.lerp(cart.x, targetCartX, followK),
      cartOnLift ? state.liftY : THREE.MathUtils.lerp(cart.y, cartTargetY, followK),
      THREE.MathUtils.lerp(cart.z, targetCartZ, followK),
      state.yaw
    );
  } else if (cartOnLift) {
    cart.setPose(cart.x, state.liftY, cart.z, cart.yaw);
  }

  cart.update(dt, itemManager.items, state.holdingCart, walkSpeed);
  itemManager.syncVisuals();

  if (state.heldItem) {
    const offset = new THREE.Vector3(-0.20, -0.04, -0.58);
    if (state.rotateMode || state.scanningInput) offset.set(-0.02, -0.01, -0.48);
    offset.applyQuaternion(camera.quaternion);
    const worldHoldPos = camera.position.clone().add(offset);
    state.heldItem.group.position.lerp(worldHoldPos, Math.min(1, dt * 18));
    const targetQ = camera.quaternion.clone().multiply(state.heldSpinQuat);
    state.heldItem.group.quaternion.slerp(targetQ, Math.min(1, dt * 16));
  }

  // Gentle-place vs hold-to-throw timing (must hold >= 0.35s before throwing kicks in!)
  if (state.throwCharging) {
    state.throwHoldTime += dt;
    if (state.throwHoldTime >= 0.35) {
      throwBarWrap.style.display = "block";
      state.throwCharge = Math.min(1, (state.throwHoldTime - 0.35) / 0.9);
      throwBarFill.style.width = `${Math.round(state.throwCharge * 100)}%`;
    }
  }

  // Cannon steps at 60 Hz. Follow its interpolated pose between steps, but
  // never blend a teleport, a scripted drag or the lift's per-frame height.
  const pos = playerBody.position;
  const snap = state.draggedByGBR || playerBody.previousPosition.distanceSquared(pos) > 0.25;
  const eye = snap ? pos : playerBody.interpolatedPosition;
  camera.position.set(eye.x, (onLiftBefore ? pos.y : eye.y) + 1.56, eye.z);
  camera.rotation.set(state.pitch, state.yaw, 0, "YXZ");

  const movedStep = Math.hypot(playerBody.position.x - state.lastPosX, playerBody.position.z - state.lastPosZ);
  state.distanceWalked += movedStep;
  state.lastPosX = playerBody.position.x;
  state.lastPosZ = playerBody.position.z;
  if (walkSpeed > 0.7 && Math.abs(playerBody.velocity.y) < 0.7) {
    state.stepAccum += dt * (walkSpeed > 5.0 ? 3.2 : 2.1);
    if (state.stepAccum >= 1) {
      state.stepAccum = 0;
      const isGrate = playerBody.position.z < WAREHOUSE.mezzFrontZ || playerBody.position.y > 1.0;
      sound.step(isGrate);
    }
  }

  if (state.bannerTimer > 0) {
    state.bannerTimer -= dt;
    if (state.bannerTimer <= 0) bigBanner.classList.remove("show");
  }

  const pCurFloor = yToFloor(playerBody.position.y);
  cameras.update(dt, t, pCurFloor, state.graphicsQuality);
  lobby.update(dt, playerBody.position);
  heldBoost.update(dt, walkSpeed);

  // Periodically check if any EXPOSED (NOT in cart, NOT invisible!) broken item enters a camera cone or ГБР sightline!
  camCheckAccum += dt;
  if (camCheckAccum > 0.22 && state.location === "warehouse" && !state.draggedByGBR && !anyModalOpen()) {
    camCheckAccum = 0;

    // 1) ГБР catches player holding a contraband boost ONLY if player hasn't killed anyone yet (otherwise ГБР flees!)
    if (!state.hasKilledSomeone && state.gbrPanicTimer <= 0 && !npcs.hasDeadSupervisor() && state.activeSlot > 0 && state.gbrBoostCooldown <= 0 && npcs.canSeePlayer(playerBody.position)) {
      const b = state.hotbar[state.activeSlot - 1];
      if (b) {
        sound.gbrYell();
        document.exitPointerLock?.();
        state.gbrBoostModalOpen = true;
        gbrBoostText.innerHTML =
          `ГБР спалил у тебя в руках <b>${b.icon} ${b.name}</b> вместо ТСД!<br/><br/>` +
          `Можно откупиться за <b>800\u00A0₽</b> или получить пизды (штраф <b>-450\u00A0₽</b> + слёт волны <b>-500\u00A0₽</b> + к старшим!).`;
        gbrBoostModal.classList.remove("hidden");
      }
    }

    // 2) Stealth-broken item spot check (IGNORES items in cart/crates, while invisible, OR while supervisors are dead!)
    if (state.invisTimer <= 0 && !npcs.hasDeadSupervisor() && state.unreportedBroken.length > 0) {
      for (const it of [...state.unreportedBroken]) {
        if (it.inGofra || it.reportedBroken || cart.isPointInsideCrate(it.body.position) || isItemHiddenInShelfCrate(it)) continue;
        const itFloor = yToFloor(it.body.position.y);
        const camHit = cameras.checkSpotted(it.body.position, itFloor);
        if (camHit) {
          triggerDefectCaught(it, "camera");
          break;
        }
        const gbrQuote = npcs.notifyItemBreak(it.body.position, playerBody.position);
        if (gbrQuote) {
          triggerDefectCaught(it, "gbr", gbrQuote);
          break;
        }
      }
    }
  }

  updateLaserScanner();
  promptAccum += dt;
  if (promptAccum > 0.1) {
    promptAccum = 0;
    updatePrompt();
  }
  checkCartProgress();
  checkDefectItemInGofra();
  updateCompass();
  // Leader-elected ГБР sync so every classmate sees ГБР in the exact same aisle/floor!
  const isGbrLeader = !mp.connected || npcs.gbrDragging || !mp.remotes.size || [...mp.remotes.keys()].every((id) => (mp.id || "") < id);
  const panicNow = state.hasKilledSomeone || state.gbrPanicTimer > 0;
  npcs.update(dt, t, playerBody.position, panicNow, mp.connected && !isGbrLeader);
  gbrNetAccum += dt;
  if (gbrNetAccum > 0.11 && mp.connected && isGbrLeader) {
    gbrNetAccum = 0;
    mp.send({ type: "gbr_state", ...npcs.getGBRState() });
  }

  tsd.update(dt, walkSpeed, Boolean(state.heldItem), refreshTSDScreen, !state.inUniform || state.activeSlot !== 0);

  warehouse.update(
    dt,
    t,
    getValidCartItems().length > 0,
    state.needStartQR && state.role === "picker" && !state.task,
    state.defectCase
  );
  mp.update(dt);

  hudAccum += dt;
  if (hudAccum > 0.25) {
    hudAccum = 0;
    updateHUD();
    updateBuffBar();
    if (!state.inUniform && state.activeSlot === 0) heldBoost.renderPhoneBalance(state.balance);
  }
  clockAccum += dt;
  if (clockAccum > 1.5) { clockAccum = 0; refreshTSDScreen(); }

  netAccum += dt;
  if (netAccum > 0.072 && mp.connected) {
    netAccum = 0;
    let laserEnd = null;
    if (tsd.laserDot.visible) {
      laserEnd = [
        Number(tsd.laserDot.position.x.toFixed(2)),
        Number(tsd.laserDot.position.y.toFixed(2)),
        Number(tsd.laserDot.position.z.toFixed(2)),
      ];
    }
    mp.sendState({
      x: Number(playerBody.position.x.toFixed(2)),
      y: Number(playerBody.position.y.toFixed(2)),
      z: Number(playerBody.position.z.toFixed(2)),
      yaw: Number(state.yaw.toFixed(3)),
      pitch: Number(state.pitch.toFixed(3)),
      floor: yToFloor(playerBody.position.y),
      block: posToBlockLabel(playerBody.position.x, playerBody.position.z),
      balance: state.balance,
      earned: state.earnedTotal,
      fines: state.finesTotal,
      picked: state.pickedCount,
      broken: state.brokenCount,
      scanning: tsd.scanning,
      laserEnd,
      holdingCart: state.holdingCart,
      holdingItem: state.heldItem ? state.heldItem.def.sku : null,
      cart: cart.serialize(itemManager.items),
      walkSpeed: Number(walkSpeed.toFixed(2)),
    });
  }

  renderFrame();
}

refreshTSDScreen();
updateHotbarUI();
updateHUD();
prepareWarehouse();
requestAnimationFrame(animate);
