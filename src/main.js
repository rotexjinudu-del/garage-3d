import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import QRCode from 'qrcode';
import { buildGarage } from './garage.js';
import { PAINTS, getPaintById } from './paints.js';
import { EngineAudio } from './audio.js';
import { ExhaustSmoke } from './exhaust.js';
import {
  NIGERIAN_STATES,
  PLATE_STYLES,
  getStateInfo,
  sanitizePlateText,
  generateRandomNigerianPlate,
  drawNigerianPlate,
  LicensePlateSystem
} from './plate.js';
import { captureShowroomSnapshot } from './snapshot.js';
import {

  DEFAULT_STATE,
  sanitizeRoomId,
  generateRoomId,
  ensureRoomState,
  getRoomRef,
  getPresenceRef,
  getShowroomPresenceRef,
  getConnectedRef,
  onValue,
  set,
  update,
  onDisconnect
} from './firebase.js';

const IS_MOBILE = typeof window !== 'undefined' && (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (window.matchMedia('(hover: none) and (pointer: coarse)').matches && window.innerWidth <= 920));

// ---------- Car Catalog ----------
const CARS = [
  {
    id: 'panamera',
    brand: 'PANAMERA',
    name: 'Porsche Panamera',
    specs: '4.8L V8 • Custom Finishes & Plates • Live Key Fob',
    model: '/car.glb',
    length: 4.8,
    engineLabel: 'V8',
    available: true
  },
  {
    id: 'w206',
    brand: 'C-CLASS W206',
    name: 'Mercedes-Benz C220',
    specs: '2.0L Turbo • MBUX Cabin & Doors • Live Key Fob',
    model: '/w206.glb',
    length: 4.75,
    engineLabel: '2.0L turbo',
    plateHeights: { front: [0.33], rear: [0.75] },
    available: true
  },
  {
    id: 'pagani',
    brand: 'HUAYRA CODALUNGA',
    name: 'Pagani Huayra Codalunga',
    specs: '6.0L V12 BiTurbo • Dihedral Doors & Active Aero • Live Key Fob',
    model: '/pagani.glb',
    length: 4.95,
    engineLabel: '6.0L V12',
    defaultPlateMode: 'none',
    exhaustLayout: 'quad-center',
    available: true
  }
];
let activeCarId = 'panamera';
let loadedCarId = null;

function getCarById(id) {
  return CARS.find((c) => c.id === id) || CARS[0];
}

// ---------- Toast Helper ----------
const toastEl = document.getElementById('toast');
const shutterFlash = document.getElementById('shutter-flash');
let toastTimer = null;

function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2600);
}

// ---------- Title Screen & Car Selector UI ----------
const titleScreen = document.getElementById('title-screen');
const selectScreen = document.getElementById('select-screen');
const enterBtn = document.getElementById('enter-btn');
const carsBtn = document.getElementById('cars-btn');
const carGrid = document.getElementById('car-grid');
const carBrandEl = document.getElementById('car-brand');

function renderCarGrid() {
  carGrid.innerHTML = '';
  CARS.forEach((car) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `car-card${car.id === activeCarId ? ' active' : ''}${!car.available ? ' locked' : ''}`;
    card.disabled = !car.available;
    card.innerHTML = `
      <span class="car-badge">${car.available ? (car.id === activeCarId ? 'Selected' : 'Ready') : 'Locked'}</span>
      <div class="car-name">${car.name}</div>
      <div class="car-meta">${car.specs}</div>
      <div class="car-cta">${car.available ? 'Drive Into Showroom →' : 'Coming Soon'}</div>
    `;
    if (car.available) {
      card.addEventListener('click', () => {
        activeCarId = car.id;
        carBrandEl.textContent = car.brand;
        selectScreen.classList.add('hidden');
        if (!userMuted) enableAudio();
        renderCarGrid();
        if (car.id !== loadedCarId) loadCar(car.id);
      });
    }
    carGrid.appendChild(card);
  });
}
renderCarGrid();

enterBtn.addEventListener('click', () => {
  userMuted = false;
  enableAudio();
  titleScreen.classList.add('hidden');
  selectScreen.classList.remove('hidden');
});

carsBtn.addEventListener('click', () => {
  selectScreen.classList.remove('hidden');
});

// ---------- Room Setup ----------
const params = new URLSearchParams(window.location.search);
let roomId = sanitizeRoomId(params.get('room'));
if (!roomId || params.get('room') !== roomId) {
  roomId = roomId || generateRoomId();
  const nextUrl = new URL(window.location.href);
  nextUrl.searchParams.set('room', roomId);
  window.history.replaceState({}, '', nextUrl.toString());
}

const remoteUrl = `${window.location.origin}/controller.html?room=${roomId}`;
document.getElementById('room-label').textContent = roomId;
document.getElementById('open-remote').href = remoteUrl;
QRCode.toCanvas(document.getElementById('qr-canvas'), remoteUrl, {
  width: 148,
  margin: 1,
  color: { dark: '#000000', light: '#ffffff' }
});

const qrCard = document.getElementById('qr-card');
const recenterBtn = document.getElementById('recenter-btn');
if (window.innerWidth <= 760) {
  qrCard.classList.add('hidden');
}
document.getElementById('qr-toggle').addEventListener('click', () => {
  qrCard.classList.toggle('hidden');
});

// ---------- State ----------
let state = { ...DEFAULT_STATE };
let fbOnline = false;
let roomReady = false;
let controllerLive = false;
let wasControllerLive = false;
let dbError = null;
let prevEngineOn = false;
let prevLaunching = false;
let prevThrottleActive = false;
let displayRpm = 0;
let virtualSpeedKmh = 0;
let wheelOmega = 0;
let tireRadius = 0.35;
let doorProgress = 0;
let doorOpenTime = 0;
let exteriorLightProgress = 0;
let dashLightProgress = 0;
let cabinLightProgress = 0;
let launchTimer = -1;
let launchResetTimeout = null;
let desktopRevving = false;
let userMuted = false;
let userInteracting = false;
let userOrbited = false;
let activeCamPreset = 'hero';
let activeSeat = 'driver';
let interiorLocked = false;
let targetCamPos = new THREE.Vector3(4.8, 1.5, 4.1);
let targetLookAt = new THREE.Vector3(0, 0.72, 0);
let hasAutoCam = true;
const interiorSeats = {};

// ---------- Paint & Plate Popover Controls ----------
const paintCard = document.getElementById('paint-card');
const paintToggle = document.getElementById('paint-toggle');
const paintDot = document.getElementById('paint-dot');
const paintNameEl = document.getElementById('paint-name');
const paintSwatchesEl = document.getElementById('paint-swatches');

const plateCard = document.getElementById('plate-card');
const plateToggle = document.getElementById('plate-toggle');
const platePreviewCanvas = document.getElementById('plate-preview');
const plateStateSelect = document.getElementById('plate-state');
const plateInput = document.getElementById('plate-input');
const plateStylesEl = document.getElementById('plate-styles');
const platePlacementEl = document.getElementById('plate-placement');
const plateSloganEl = document.getElementById('plate-slogan-label');
const plateRandomBtn = document.getElementById('plate-random');
const plateViewRearBtn = document.getElementById('plate-view-rear');

let activePaint = getPaintById(DEFAULT_STATE.color);
const targetPaintColor = new THREE.Color(activePaint.hex);
const paintMats = [];

const plateSystem = new LicensePlateSystem();
let plateSyncTimer = null;

paintToggle.addEventListener('click', () => {
  plateCard.classList.add('hidden');
  paintCard.classList.toggle('hidden');
});

plateToggle.addEventListener('click', () => {
  paintCard.classList.add('hidden');
  plateCard.classList.toggle('hidden');
});

function renderPaintUI() {
  paintDot.style.background = activePaint.swatch;
  paintNameEl.textContent = activePaint.name;
  paintSwatchesEl.querySelectorAll('.swatch-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.paintId === activePaint.id);
  });
}

function applyPaint(paintId) {
  activePaint = getPaintById(paintId);
  targetPaintColor.set(activePaint.hex);
  renderPaintUI();
}

PAINTS.forEach((p) => {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'swatch-btn';
  btn.dataset.paintId = p.id;
  btn.title = p.name;
  btn.ariaLabel = p.name;
  btn.style.background = p.swatch;
  btn.addEventListener('click', () => patchRoom({ color: p.id }));
  paintSwatchesEl.appendChild(btn);
});
renderPaintUI();

// Populate Nigerian states dropdown & style buttons
NIGERIAN_STATES.forEach((st) => {
  const opt = document.createElement('option');
  opt.value = st.name;
  opt.textContent = `${st.name} — ${st.slogan}`;
  plateStateSelect.appendChild(opt);
});

PLATE_STYLES.forEach((st) => {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'style-btn';
  btn.dataset.styleId = st.id;
  btn.textContent = st.label;
  btn.addEventListener('click', () => {
    patchRoom({ plateStyle: st.id });
  });
  plateStylesEl.appendChild(btn);
});

let preferredPlateMode = 'both';

function getEffectivePlateMode(s = state) {
  if (s.plateMode === 'both' || s.plateMode === 'front' || s.plateMode === 'rear' || s.plateMode === 'none') {
    return s.plateMode;
  }
  return s.frontPlate === false ? 'rear' : 'both';
}

platePlacementEl.querySelectorAll('.style-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const mode = btn.dataset.placement || 'both';
    if (getCarById(activeCarId).defaultPlateMode !== 'none' && mode !== 'none') {
      preferredPlateMode = mode;
    }
    patchRoom({ plateMode: mode, frontPlate: mode === 'both' || mode === 'front' });
  });
});

function renderPlateUI() {
  const stInfo = getStateInfo(state.plateState);
  const cleanText = sanitizePlateText(state.plateText);
  const styleId = PLATE_STYLES.some((s) => s.id === state.plateStyle) ? state.plateStyle : 'private';

  plateSloganEl.textContent = stInfo.slogan;
  if (plateStateSelect.value !== stInfo.name) plateStateSelect.value = stInfo.name;
  if (document.activeElement !== plateInput) plateInput.value = cleanText;

  plateStylesEl.querySelectorAll('.style-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.styleId === styleId);
  });

  const payload = { text: cleanText || 'MAHD-01', state: stInfo.name, style: styleId };
  drawNigerianPlate(platePreviewCanvas, payload);
  plateSystem.updatePlate(payload);

  const plateMode = getEffectivePlateMode(state);
  platePlacementEl.querySelectorAll('.style-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.placement === plateMode);
  });
  plateSystem.setPlacement(plateMode);
}

plateStateSelect.addEventListener('change', () => {
  patchRoom({ plateState: plateStateSelect.value });
});

plateInput.addEventListener('input', () => {
  const clean = sanitizePlateText(plateInput.value);
  if (plateInput.value !== clean) plateInput.value = clean;
  state.plateText = clean;
  renderPlateUI();
  clearTimeout(plateSyncTimer);
  plateSyncTimer = setTimeout(() => {
    patchRoom({ plateText: clean });
  }, 180);
});

plateRandomBtn.addEventListener('click', () => {
  const nextPlate = generateRandomNigerianPlate(state.plateState);
  plateInput.value = nextPlate;
  patchRoom({ plateText: nextPlate });
});

plateViewRearBtn.addEventListener('click', () => {
  plateCard.classList.add('hidden');
  setCameraPreset('rear', true);
});

renderPlateUI();

// ---------- Desktop Quick Controls UI ----------
const qcLock = document.getElementById('qc-lock');
const qcLockLabel = document.getElementById('qc-lock-label');
const qcDoors = document.getElementById('qc-doors');
const qcLights = document.getElementById('qc-lights');
const qcEngine = document.getElementById('qc-engine');
const qcRev = document.getElementById('qc-rev');
const qcLaunch = document.getElementById('qc-launch');

function renderQuickDock() {
  qcLockLabel.textContent = state.locked ? 'Unlock' : 'Lock';
  qcLock.classList.toggle('active', !state.locked);

  qcDoors.disabled = state.locked;
  qcDoors.classList.toggle('active', state.doorsOpen);

  qcLights.disabled = state.locked;
  qcLights.classList.toggle('active', state.lightsOn);

  qcEngine.disabled = state.locked;
  qcEngine.classList.toggle('engine-on', state.engineOn);

  const driveDisabled = !state.engineOn;
  qcRev.disabled = driveDisabled;
  qcRev.classList.toggle('revving', state.engineOn && (desktopRevving || (state.throttle || 0) > 0.25));

  qcLaunch.disabled = driveDisabled;
  qcLaunch.classList.toggle('launch-ready', !driveDisabled);
  qcLaunch.classList.toggle('active', state.launching || launchTimer >= 0);
}

function patchRoom(patchData) {
  if (!engineAudio.enabled && !userMuted) enableAudio();
  const payload = { ...patchData, updatedAt: Date.now() };
  applyRoomState({ ...state, ...payload });
  if (fbOnline && roomReady) {
    update(getRoomRef(roomId), payload).catch((err) => {
      dbError = err?.code || 'DB_ERROR';
      updateConnPill();
    });
  }
}

function toggleLock() {
  if (state.locked) {
    patchRoom({ locked: false });
  } else {
    clearTimeout(launchResetTimeout);
    desktopRevving = false;
    patchRoom({
      locked: true,
      doorsOpen: false,
      lightsOn: false,
      engineOn: false,
      throttle: 0,
      launching: false
    });
  }
}

function toggleDoors() {
  if (state.locked) return;
  patchRoom({ doorsOpen: !state.doorsOpen });
}

function toggleLights() {
  if (state.locked) return;
  patchRoom({ lightsOn: !state.lightsOn });
}

function toggleEngine() {
  if (state.locked) return;
  if (state.engineOn) {
    clearTimeout(launchResetTimeout);
    desktopRevving = false;
    patchRoom({ engineOn: false, throttle: 0, launching: false });
  } else {
    patchRoom({ engineOn: true });
  }
}

function startDesktopRev() {
  if (!state.engineOn || desktopRevving) return;
  desktopRevving = true;
  patchRoom({ throttle: 1 });
}

function stopDesktopRev() {
  if (!desktopRevving) return;
  desktopRevving = false;
  patchRoom({ throttle: 0 });
}

function triggerLaunch() {
  if (!state.engineOn) return;
  clearTimeout(launchResetTimeout);
  patchRoom({ launching: true });
  launchResetTimeout = setTimeout(() => {
    patchRoom({ launching: false });
  }, 3300);
}

qcLock.addEventListener('click', toggleLock);
qcDoors.addEventListener('click', toggleDoors);
qcLights.addEventListener('click', toggleLights);
qcEngine.addEventListener('click', toggleEngine);
qcLaunch.addEventListener('click', triggerLaunch);

qcRev.addEventListener('pointerdown', (e) => {
  if (!state.engineOn) return;
  try { qcRev.setPointerCapture(e.pointerId); } catch {}
  startDesktopRev();
});
qcRev.addEventListener('pointerup', stopDesktopRev);
qcRev.addEventListener('pointercancel', stopDesktopRev);
window.addEventListener('blur', stopDesktopRev);

renderQuickDock();

// ---------- Three.js Scene ----------
const wrap = document.getElementById('canvas-wrap');
const scene = new THREE.Scene();
scene.background = new THREE.Color('#0b0c10');
scene.fog = new THREE.Fog('#0b0c10', 18, 42);

const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.04, 80);
camera.position.copy(targetCamPos);

const renderer = new THREE.WebGLRenderer({ antialias: !IS_MOBILE, powerPreference: IS_MOBILE ? 'default' : 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(IS_MOBILE ? 1 : Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = !IS_MOBILE;
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;
let shadowFrames = 90;
let lastShadowDoorState = null;
renderer.shadowMap.type = IS_MOBILE ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.outputColorSpace = THREE.SRGBColorSpace;
wrap.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.enablePan = false;
controls.minDistance = 2.3;
controls.maxDistance = 7.2;
controls.minPolarAngle = 0.92;
controls.maxPolarAngle = Math.PI / 2 - 0.04;
controls.target.copy(targetLookAt);

controls.addEventListener('start', () => {
  userInteracting = true;
  hasAutoCam = false;
  if (activeCamPreset !== 'interior') {
    userOrbited = true;
    recenterBtn.classList.remove('hidden');
    updateCamRailUI();
  } else {
    lockInteriorLookBounds();
  }
});
controls.addEventListener('end', () => {
  userInteracting = false;
});

// ---------- Save Studio Snapshot ----------
const photoBtn = document.getElementById('photo-btn');
let capturingPhoto = false;

async function takeShowroomPhoto() {
  if (capturingPhoto) return;
  capturingPhoto = true;
  try {
    shutterFlash.classList.add('flash');
    requestAnimationFrame(() => {
      requestAnimationFrame(() => shutterFlash.classList.remove('flash'));
    });

    const carObj = CARS.find((c) => c.id === activeCarId) || CARS[0];
    const { filename } = await captureShowroomSnapshot({
      renderer,
      scene,
      camera,
      carName: carObj.name,
      carSlug: carObj.id,
      paintName: activePaint.name,
      plateState: getStateInfo(state.plateState).name,
      plateText: sanitizePlateText(state.plateText) || 'MAHD-01'
    });
    showToast(`Saved ${filename}`);
  } catch (err) {
    console.error('Snapshot error:', err);
    showToast('Could not save photo');
  } finally {
    capturingPhoto = false;
  }
}

photoBtn.addEventListener('click', takeShowroomPhoto);

// ---------- Camera & Interior Presets ----------
const camButtons = Array.from(document.querySelectorAll('.cam-btn'));
const interiorBar = document.getElementById('interior-bar');
const seatButtons = Array.from(document.querySelectorAll('.int-btn[data-seat]'));
const intExitBtn = document.getElementById('int-exit');

function updateCamRailUI() {
  camButtons.forEach((btn) => {
    btn.classList.toggle('active', !userOrbited && btn.dataset.cam === activeCamPreset);
  });
  interiorBar.classList.toggle('hidden', activeCamPreset !== 'interior');
  seatButtons.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.seat === activeSeat);
  });
}

function setExteriorBounds() {
  interiorLocked = false;
  controls.enableZoom = true;
  controls.rotateSpeed = 1.0;
  controls.minDistance = 2.3;
  controls.maxDistance = 7.2;
  controls.minPolarAngle = 0.92;
  controls.maxPolarAngle = Math.PI / 2 - 0.04;
}

function setInteriorGlideBounds() {
  interiorLocked = false;
  controls.enableZoom = false;
  controls.rotateSpeed = -0.45;
  controls.minDistance = 0.05;
  controls.maxDistance = 12;
  controls.minPolarAngle = 0.35;
  controls.maxPolarAngle = Math.PI - 0.35;
}

function lockInteriorLookBounds() {
  if (interiorLocked) return;
  interiorLocked = true;
  controls.enableZoom = false;
  controls.rotateSpeed = -0.45;
  controls.minDistance = 0.08;
  controls.maxDistance = 0.16;
  controls.minPolarAngle = 0.42;
  controls.maxPolarAngle = Math.PI - 0.42;
}

function setInteriorSeat(seatId) {
  activeSeat = seatId;
  activeCamPreset = 'interior';
  userOrbited = false;
  hasAutoCam = true;
  recenterBtn.classList.add('hidden');
  setInteriorGlideBounds();

  const seat = interiorSeats[seatId] || interiorSeats.driver;
  if (seat) {
    targetCamPos.copy(seat.pos);
    const dir = new THREE.Vector3().subVectors(seat.lookAt, seat.pos).normalize();
    targetLookAt.copy(seat.pos).addScaledVector(dir, 0.12);
  } else {
    targetCamPos
      .copy(forwardDir).multiplyScalar(-0.18)
      .addScaledVector(rightDir, -0.36)
      .add(new THREE.Vector3(0, 1.12, 0));
    targetLookAt.copy(targetCamPos).addScaledVector(forwardDir, 0.12);
  }

  updateCamRailUI();
}

function setCameraPreset(mode, isUserChoice = false) {
  if (mode === 'interior') {
    setInteriorSeat(activeSeat || 'driver');
    return;
  }

  hasAutoCam = true;
  if (isUserChoice) {
    activeCamPreset = mode;
    userOrbited = false;
    recenterBtn.classList.add('hidden');
  }

  setExteriorBounds();

  if (mode === 'front') {
    targetCamPos
      .copy(forwardDir).multiplyScalar(4.8)
      .addScaledVector(rightDir, 0.25)
      .add(new THREE.Vector3(0, 1.02, 0));
    targetLookAt.set(0, 0.58, 0);
  } else if (mode === 'side') {
    targetCamPos
      .copy(forwardDir).multiplyScalar(0.0)
      .addScaledVector(rightDir, 5.4)
      .add(new THREE.Vector3(0, 1.15, 0));
    targetLookAt.set(0, 0.68, 0);
  } else if (mode === 'rear') {
    targetCamPos
      .copy(forwardDir).multiplyScalar(-4.5)
      .addScaledVector(rightDir, -1.65)
      .add(new THREE.Vector3(0, 1.02, 0));
    targetLookAt
      .copy(forwardDir).multiplyScalar(-1.3)
      .add(new THREE.Vector3(0, 0.54, 0));
  } else if (mode === 'doors') {
    targetCamPos
      .copy(forwardDir).multiplyScalar(3.5)
      .addScaledVector(rightDir, 4.6)
      .add(new THREE.Vector3(0, 1.9, 0));
    targetLookAt.set(0, 0.72, 0);
  } else if (mode === 'rev') {
    targetCamPos
      .copy(forwardDir).multiplyScalar(-0.4)
      .addScaledVector(rightDir, 5.2)
      .add(new THREE.Vector3(0, 1.22, 0));
    targetLookAt.set(0, 0.65, 0);
  } else {
    targetCamPos
      .copy(forwardDir).multiplyScalar(4.8)
      .addScaledVector(rightDir, 4.1)
      .add(new THREE.Vector3(0, 1.5, 0));
    targetLookAt.set(0, 0.72, 0);
  }

  updateCamRailUI();
}

camButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    setCameraPreset(btn.dataset.cam, true);
  });
});

seatButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    setInteriorSeat(btn.dataset.seat);
  });
});

intExitBtn.addEventListener('click', () => {
  setCameraPreset('hero', true);
});

function recenterCamera() {
  userOrbited = false;
  recenterBtn.classList.add('hidden');
  if (activeCamPreset === 'interior') {
    setInteriorSeat(activeSeat);
  } else if (activeCamPreset !== 'hero') {
    setCameraPreset(activeCamPreset, true);
  } else if (launchTimer >= 0 || (state.throttle || 0) > 0.25) {
    setCameraPreset('rev');
  } else if (state.doorsOpen) {
    setCameraPreset('doors');
  } else {
    setCameraPreset('hero', true);
  }
}
recenterBtn.addEventListener('click', recenterCamera);
wrap.addEventListener('dblclick', recenterCamera);

// Keyboard shortcuts (safely disabled while typing in Plate Editor)
function isOverlayOpen() {
  return !titleScreen.classList.contains('hidden') || !selectScreen.classList.contains('hidden');
}

function isTypingInField() {
  const tag = document.activeElement?.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

window.addEventListener('keydown', (e) => {
  if (isOverlayOpen() || isTypingInField() || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'KeyU') toggleLock();
  else if (e.code === 'KeyD') toggleDoors();
  else if (e.code === 'KeyL') toggleLights();
  else if (e.code === 'KeyE') toggleEngine();
  else if (e.code === 'KeyF') triggerLaunch();
  else if (e.code === 'KeyP') takeShowroomPhoto();
  else if (e.code === 'Digit1') setCameraPreset('hero', true);
  else if (e.code === 'Digit2') setCameraPreset('front', true);
  else if (e.code === 'Digit3') setCameraPreset('side', true);
  else if (e.code === 'Digit4') setCameraPreset('rear', true);
  else if (e.code === 'Digit5') setCameraPreset('interior', true);
  else if (e.code === 'Escape' && activeCamPreset === 'interior') setCameraPreset('hero', true);
  else if (e.code === 'Space') {
    e.preventDefault();
    startDesktopRev();
  }
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'Space' && !isTypingInField()) stopDesktopRev();
});

// Studio Environment HDRI
const pmrem = new THREE.PMREMGenerator(renderer);
new RGBELoader().load(
  '/studio.hdr',
  (hdr) => {
    hdr.mapping = THREE.EquirectangularReflectionMapping;
    scene.environment = pmrem.fromEquirectangular(hdr).texture;
    hdr.dispose();
    pmrem.dispose();
  },
  undefined,
  () => {
    console.warn('Could not load studio.hdr; using fallback lights.');
  }
);

// Architectural Garage Environment + Exhaust Smoke System
const garage = buildGarage(scene, renderer);
const exhaustSmoke = new ExhaustSmoke(scene, 96);

// Garage Lighting Rig
const keyLight = new THREE.DirectionalLight('#ffffff', 1.95);
keyLight.position.set(3.5, 5.6, 4.5);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(IS_MOBILE ? 1024 : 2048, IS_MOBILE ? 1024 : 2048);
keyLight.shadow.camera.near = 0.5;
keyLight.shadow.camera.far = 18;
keyLight.shadow.camera.left = -5.2;
keyLight.shadow.camera.right = 5.2;
keyLight.shadow.camera.top = 5.2;
keyLight.shadow.camera.bottom = -5.2;
keyLight.shadow.bias = -0.0004;
keyLight.shadow.normalBias = 0.025;
keyLight.shadow.radius = 2.8;
scene.add(keyLight);

const fillLight = new THREE.DirectionalLight('#c5d4f0', 1.15);
fillLight.position.set(-5.5, 4.0, 3.5);
scene.add(fillLight);

const rimLight = new THREE.DirectionalLight('#f4ebdc', 1.75);
rimLight.position.set(-2.5, 4.8, -6.5);
scene.add(rimLight);

const hemiLight = new THREE.HemisphereLight('#d6deee', '#15171e', 0.72);
scene.add(hemiLight);

function makeRadialTexture(innerColor, outerColor) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 8, 128, 128, 124);
  g.addColorStop(0, innerColor);
  g.addColorStop(1, outerColor);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

const whiteGlowTex = makeRadialTexture('rgba(255,255,255,0.95)', 'rgba(190,220,255,0)');
const redGlowTex = makeRadialTexture('rgba(255,40,30,0.95)', 'rgba(255,0,0,0)');

// Car Container + Warm Interior Dome Light
const carGroup = new THREE.Group();
scene.add(carGroup);

const cabinDomeLight = new THREE.PointLight('#fff1dc', 0, 3.6, 1.5);
cabinDomeLight.position.set(0, 1.24, 0);
carGroup.add(cabinDomeLight);

let doorMixer = null;
let doorClip = null;
let doorAction = null;
const headlightMats = [];
const taillightMats = [];
const gaugeMats = [];
const headlightSprites = [];
const taillightSprites = [];
const headSpotLights = [];
const tailPointLights = [];
const wheelNodes = [];
let tachoNeedle = null;
let speedoNeedle = null;
let forwardDir = new THREE.Vector3(0, 0, -1);
let rightDir = new THREE.Vector3(1, 0, 0);

// Multi-car GLB loader with full disposal & per-car rig mapping
const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);

const loaderFill = document.getElementById('loader-fill');
const loaderText = document.getElementById('loader-text');

let currentCarModel = null;
let loadToken = 0;
const carAuxObjects = [];
const boneDoors = [];
const boneAeroFlaps = [];
let aeroProgress = 0;
const boneDeltaQ = new THREE.Quaternion();

function clearCurrentCar() {
  if (doorMixer) {
    doorMixer.stopAllAction();
    doorMixer = null;
  }
  doorClip = null;
  doorAction = null;
  doorProgress = 0;
  doorOpenTime = 0;
  tachoNeedle = null;
  speedoNeedle = null;

  paintMats.length = 0;
  headlightMats.length = 0;
  taillightMats.length = 0;
  gaugeMats.length = 0;
  headlightSprites.length = 0;
  taillightSprites.length = 0;
  headSpotLights.length = 0;
  tailPointLights.length = 0;
  wheelNodes.length = 0;
  boneDoors.length = 0;
  boneAeroFlaps.length = 0;
  aeroProgress = 0;

  while (carAuxObjects.length > 0) {
    const aux = carAuxObjects.pop();
    carGroup.remove(aux);
    if (aux.material && typeof aux.material.dispose === 'function') {
      aux.material.dispose();
    }
  }

  if (currentCarModel) {
    carGroup.remove(currentCarModel);
    const disposedMats = new Set();
    currentCarModel.traverse((obj) => {
      if (obj.geometry && typeof obj.geometry.dispose === 'function') {
        obj.geometry.dispose();
      }
      if (!obj.material) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => {
        if (!m || disposedMats.has(m)) return;
        disposedMats.add(m);
        for (const val of Object.values(m)) {
          if (val && val.isTexture && val !== whiteGlowTex && val !== redGlowTex) {
            val.dispose();
          }
        }
        m.dispose();
      });
    });
    currentCarModel = null;
  }
}

const glbBufferCache = new Map();
const glbFetchInflight = new Map();
let carsPrefetched = false;

function fetchGlbBuffer(url, onProgress) {
  if (glbBufferCache.has(url)) return Promise.resolve(glbBufferCache.get(url));
  if (glbFetchInflight.has(url)) return glbFetchInflight.get(url);
  const req = fetch(url)
    .then(async (res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      if (!onProgress || !res.body) {
        const buf = await res.arrayBuffer();
        if (!IS_MOBILE) glbBufferCache.set(url, buf);
        return buf;
      }
      const total = Number(res.headers.get('content-length')) || 0;
      const reader = res.body.getReader();
      const chunks = [];
      let loaded = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        loaded += value.byteLength;
        onProgress({ lengthComputable: total > 0, loaded, total });
      }
      const merged = new Uint8Array(loaded);
      let off = 0;
      for (const c of chunks) { merged.set(c, off); off += c.byteLength; }
      if (!IS_MOBILE) glbBufferCache.set(url, merged.buffer);
      return merged.buffer;
    })
    .finally(() => glbFetchInflight.delete(url));
  glbFetchInflight.set(url, req);
  return req;
}

function loadGltfCached(url, onLoad, onProgress, onError) {
  fetchGlbBuffer(url, onProgress)
    .then((buf) => {
      if (onProgress) onProgress({ lengthComputable: true, loaded: buf.byteLength, total: buf.byteLength });
      loader.parse(buf.slice(0), '', onLoad, onError);
    })
    .catch((err) => { if (onError) onError(err); });
}

function prefetchOtherCars(currentId) {
  if (IS_MOBILE || carsPrefetched) return;
  carsPrefetched = true;
  CARS.filter((c) => c.available && c.model && c.id !== currentId).forEach((c, idx) => {
    setTimeout(() => { fetchGlbBuffer(c.model).catch(() => {}); }, 800 + idx * 1000);
  });
  setTimeout(() => {
    fetch('/w206-start.mp3').catch(() => {});
    fetch('/w206-loop.mp3').catch(() => {});
  }, 1400);
}

function loadCar(carId) {
  const car = getCarById(carId);
  if (!car || !car.model) return;
  const reqId = ++loadToken;
  const isSwitch = loadedCarId !== null;

  if (isSwitch) {
    showToast(`Loading ${car.name}...`);
  }
  loaderFill.style.width = '5%';
  loaderText.textContent = `Loading...`;

  loadGltfCached(
    car.model,
    (gltf) => {
      if (reqId !== loadToken) return;

      const prevCar = loadedCarId ? getCarById(loadedCarId) : null;
      clearCurrentCar();
      loadedCarId = car.id;

      const curPlateMode = getEffectivePlateMode(state);
      let nextPlateMode = null;
      if (car.defaultPlateMode === 'none' && curPlateMode !== 'none') {
        preferredPlateMode = curPlateMode;
        nextPlateMode = 'none';
      } else if (prevCar?.defaultPlateMode === 'none' && !car.defaultPlateMode && curPlateMode === 'none') {
        nextPlateMode = preferredPlateMode || 'both';
      }
      if (nextPlateMode) {
        state = { ...state, plateMode: nextPlateMode, frontPlate: nextPlateMode === 'both' || nextPlateMode === 'front' };
        renderPlateUI();
        if (fbOnline && roomReady) {
          update(getRoomRef(roomId), {
            plateMode: nextPlateMode,
            frontPlate: nextPlateMode === 'both' || nextPlateMode === 'front',
            updatedAt: Date.now()
          }).catch(() => {});
        }
      }
      carBrandEl.textContent = car.brand;
      engineAudio.setCar(car.id);

      const model = gltf.scene;
      currentCarModel = model;

      const loadT0 = performance.now();
      const rawBox = new THREE.Box3().setFromObject(model);
      const rawSize = rawBox.getSize(new THREE.Vector3());
      const maxLen = Math.max(rawSize.x, rawSize.z);
      const targetLen = car.length || 4.8;
      const scaleFactor = maxLen > 0 ? targetLen / maxLen : 1;
      const p0 = model.position.clone();
      model.scale.setScalar(scaleFactor);

      const scaledMin = rawBox.min.clone().sub(p0).multiplyScalar(scaleFactor).add(p0);
      const scaledMax = rawBox.max.clone().sub(p0).multiplyScalar(scaleFactor).add(p0);
      const scaledCenter = scaledMin.clone().add(scaledMax).multiplyScalar(0.5);
      model.position.x -= scaledCenter.x;
      model.position.z -= scaledCenter.z;
      model.position.y -= scaledMin.y;
      model.updateMatrixWorld(true);

      const carBox = new THREE.Box3(
        new THREE.Vector3(scaledMin.x - scaledCenter.x, 0, scaledMin.z - scaledCenter.z),
        new THREE.Vector3(scaledMax.x - scaledCenter.x, scaledMax.y - scaledMin.y, scaledMax.z - scaledCenter.z)
      );

      carGroup.add(model);

      const headL = new THREE.Box3();
      const headR = new THREE.Box3();
      const tailL = new THREE.Box3();
      const tailR = new THREE.Box3();
      const steerBox = new THREE.Box3();
      const seatFLBox = new THREE.Box3();
      const seatFRBox = new THREE.Box3();
      const seatRearBox = new THREE.Box3();
      const matCache = new Map();
      const rawWheelObjs = [];
      const doorNodeMap = {};
      const orphanDoorMeshes = [];
      const rawBoneDoors = [];
      const rawAeroFlaps = [];
      const rigWheelFront = [];
      const rigWheelRear = [];
      const paganiLightMeshes = [];

      function getStyledMat(origMat, category, configure) {
        const key = `${category}:${origMat.uuid}`;
        if (matCache.has(key)) return matCache.get(key);
        const cloned = origMat.clone();
        configure(cloned);
        matCache.set(key, cloned);
        return cloned;
      }

      model.traverse((obj) => {
        const objName = obj.name || '';
        const n = objName.toLowerCase();

        const doorMatch = !obj.isMesh && objName.match(/^(?:pan|w206)_door_(FL|FR|RL|RR)(?:_sedan)?$/i);
        if (doorMatch) {
          doorNodeMap[doorMatch[1].toUpperCase()] = obj;
        }

        if (!obj.isMesh && /^animate_door_front(left|right)_\d+$/i.test(objName)) {
          rawBoneDoors.push({ bone: obj, side: /left/i.test(objName) ? 'L' : 'R' });
        }
        if (!obj.isMesh && /^animate_wing_(front|rear)(left|right)_\d+$/i.test(objName)) {
          rawAeroFlaps.push({ bone: obj, side: /left/i.test(objName) ? 'L' : 'R' });
        }
        if (!obj.isMesh && /^animate_steeringwheel/i.test(objName)) {
          const sp = new THREE.Vector3();
          obj.getWorldPosition(sp);
          steerBox.expandByPoint(sp);
        }
        if (!obj.isMesh && /^calliper[\s_]+(front|rear)[\s_]+[lr]/i.test(objName)) {
          const cp = new THREE.Vector3();
          obj.getWorldPosition(cp);
          if (/front/i.test(objName)) rigWheelFront.push(cp);
          else rigWheelRear.push(cp);
        }
        if (!obj.isMesh && /^wheel[\s_]+(front|rear)[\s_]+[lr]/i.test(objName)) {
          rawWheelObjs.push(obj);
          tireRadius = 0.35;
        }

        if (!obj.isMesh && /^(tire_01a_19x9_40|pan_wheel192|w206_tire18|w206_wheel_18x9)(\.?\d+)?$/i.test(objName)) {
          rawWheelObjs.push(obj);
          if (/^(tire_01a_19x9_40|w206_tire18)/i.test(objName)) {
            const tb = new THREE.Box3().setFromObject(obj);
            const measured = (tb.max.y - tb.min.y) / 2;
            if (measured > 0.15) tireRadius = measured;
          }
        }

        if (!obj.isMesh && (n === 'pan_needle_tacho' || n === 'w206_needle_tacho')) {
          tachoNeedle = { obj, baseQuat: obj.quaternion.clone() };
        }
        if (!obj.isMesh && (n === 'pan_needle_speedo' || n === 'w206_needle_speedo')) {
          speedoNeedle = { obj, baseQuat: obj.quaternion.clone() };
        }

        if (!obj.isMesh) return;
        if (obj.isSkinnedMesh) obj.frustumCulled = false;
        const pn = (obj.parent?.name || '').toLowerCase();
        const fullName = `${pn} ${n}`;

        const panOrphan = fullName.match(/pan_door_(fl|fr|rl|rr)\.?0*([1-9]\d*)/i);
        if (panOrphan) {
          orphanDoorMeshes.push({ side: panOrphan[1].toUpperCase(), mesh: obj });
        }
        const w206Orphan = fullName.match(/w206_door(?:panel|glass)_(fl|fr|rl|rr)/i);
        if (w206Orphan) {
          orphanDoorMeshes.push({ side: w206Orphan[1].toUpperCase(), mesh: obj });
        }

        if (fullName.includes('pan_headlight_l') || fullName.includes('w206_headlight_l')) headL.expandByObject(obj);
        if (fullName.includes('pan_headlight_r') || fullName.includes('w206_headlight_r')) headR.expandByObject(obj);
        if (
          fullName.includes('pan_taillight_l') ||
          fullName.includes('w206_taillight_euro_l') ||
          fullName.includes('w206_tailgatelight_l')
        ) tailL.expandByObject(obj);
        if (
          fullName.includes('pan_taillight_r') ||
          fullName.includes('w206_taillight_euro_r') ||
          fullName.includes('w206_tailgatelight_r')
        ) tailR.expandByObject(obj);

        if (fullName.includes('pan_steer') || (fullName.includes('w206_steer') && !fullName.includes('steeringbox'))) {
          steerBox.expandByObject(obj);
        }
        if (fullName.includes('pan_seat_fl') || fullName.includes('w206_seat_fl')) seatFLBox.expandByObject(obj);
        if (fullName.includes('pan_seat_fr') || fullName.includes('w206_seat_fr')) seatFRBox.expandByObject(obj);
        if (fullName.includes('pan_seats_r') || fullName.includes('w206_seats_r')) seatRearBox.expandByObject(obj);

        if (!obj.material) return;
        const isArr = Array.isArray(obj.material);
        const mats = isArr ? obj.material : [obj.material];

        const maxTexAniso = IS_MOBILE ? 2 : 4;
        mats.forEach((origMat, idx) => {
          if (origMat.map && origMat.map.anisotropy > maxTexAniso) origMat.map.anisotropy = maxTexAniso;
          if (origMat.normalMap && origMat.normalMap.anisotropy > maxTexAniso) origMat.normalMap.anisotropy = maxTexAniso;
          if (origMat.roughnessMap && origMat.roughnessMap.anisotropy > maxTexAniso) origMat.roughnessMap.anisotropy = maxTexAniso;
          const matName = (origMat.name || '').toLowerCase();
          let nextMat = null;

          const isBodyPaint =
            matName.includes('pan_paint') ||
            matName === 'w206_paint' ||
            matName.startsWith('w206_paint.') ||
            matName === 'paint';

          const isLightLens =
            matName.includes('w206_glass_head') ||
            (matName.includes('sunburst_glass') && fullName.includes('headlightglass')) ||
            (fullName.includes('lightglass') && (matName.includes('glass') || matName.includes('w206_lightglass')));

          const isCabinGlass =
            !isLightLens && (
              matName.includes('sunburst_glass') ||
              matName === 'w206_glass' ||
              matName === 'w206_glass_f' ||
              matName === 'w206_glass_int' ||
              matName === 'glass_base' ||
              matName === 'glassmtl'
            );

          const isHeadlightGlow =
            matName.includes('pan_linz') ||
            matName.includes('pan_hod') ||
            matName.includes('w206_headlight') ||
            matName.includes('w206_drl_') ||
            (fullName.includes('w206_headlight') && matName.includes('w206_lights'));

          const isTaillightGlow =
            matName.includes('pan_tail') ||
            matName.includes('pan_break') ||
            matName.includes('pan_red') ||
            matName.includes('w206_shader_brake') ||
            matName === 'glassred' ||
            ((fullName.includes('w206_taillight') || fullName.includes('w206_tailgatelight')) && matName.includes('w206_lights'));

          if (matName === 'lighta' || matName === 'glassred') {
            paganiLightMeshes.push(obj);
          }

          const isGaugeScreen =
            matName.includes('etk800_gauges') ||
            matName.includes('w206_headup') ||
            fullName.includes('w206_gauges_screen') ||
            fullName.includes('w206_screen');

          if (isBodyPaint) {
            nextMat = getStyledMat(origMat, 'paint', (m) => {
              m.color = new THREE.Color(activePaint.hex);
              m.roughness = activePaint.roughness;
              m.metalness = activePaint.metalness;
              m.envMapIntensity = activePaint.env;
              paintMats.push(m);
            });
          } else if (fullName.includes('pan_wheel') && matName.includes('etk800')) {
            nextMat = getStyledMat(origMat, 'wheel', (m) => {
              m.color = new THREE.Color('#272930');
              m.roughness = 0.30;
              m.metalness = 0.88;
              m.envMapIntensity = 1.3;
            });
          } else if (fullName.includes('w206_wheel') && !matName.includes('tyr')) {
            nextMat = getStyledMat(origMat, 'w206_wheel', (m) => {
              if (!m.map) m.color = new THREE.Color('#9ca3af');
              m.roughness = 0.26;
              m.metalness = 0.88;
              m.envMapIntensity = 1.35;
            });
          } else if (fullName.includes('pan_caliper')) {
            nextMat = getStyledMat(origMat, 'caliper', (m) => {
              m.color = new THREE.Color('#b91c1c');
              m.roughness = 0.32;
              m.metalness = 0.35;
            });
          } else if (fullName.includes('pan_brakedisc')) {
            nextMat = getStyledMat(origMat, 'disc', (m) => {
              m.color = new THREE.Color('#8e939c');
              m.roughness = 0.32;
              m.metalness = 0.9;
            });
          } else if (matName.includes('tire') || matName.includes('w206_tyr')) {
            nextMat = getStyledMat(origMat, 'tire', (m) => {
              m.color = new THREE.Color('#111215');
              m.roughness = 0.92;
              m.metalness = 0.0;
            });
          } else if (matName.includes('wheel_42a')) {
            nextMat = getStyledMat(origMat, 'trim', (m) => {
              m.color = new THREE.Color('#737780');
              m.roughness = 0.28;
              m.metalness = 0.85;
            });
          } else if (isGaugeScreen) {
            nextMat = getStyledMat(origMat, 'gauge', (m) => {
              m.emissive = new THREE.Color('#f8fafc');
              m.emissiveIntensity = 0;
              gaugeMats.push(m);
            });
          } else if (isLightLens) {
            nextMat = getStyledMat(origMat, 'hglass', (m) => {
              m.color = new THREE.Color('#ffffff');
              m.transparent = true;
              m.opacity = 0.14;
              m.roughness = 0.04;
              m.metalness = 0.15;
              m.depthWrite = false;
            });
          } else if (isCabinGlass) {
            nextMat = getStyledMat(origMat, 'glass', (m) => {
              m.color = new THREE.Color('#0e1015');
              m.transparent = true;
              m.opacity = 0.46;
              m.roughness = 0.06;
              m.metalness = 0.25;
              m.depthWrite = false;
              if ('transmission' in m) m.transmission = 0;
              if ('thickness' in m) m.thickness = 0;
            });
          } else if (matName === 'lighta') {
            nextMat = getStyledMat(origMat, 'pagani_light', (m) => {
              m.emissive = new THREE.Color('#fff7ea');
              if (m.map) m.emissiveMap = m.map;
              m.emissiveIntensity = 0;
              m.toneMapped = false;
              headlightMats.push(m);
            });
          } else if (isHeadlightGlow) {
            nextMat = getStyledMat(origMat, 'head', (m) => {
              m.emissive = new THREE.Color('#eef5ff');
              m.emissiveIntensity = 0;
              m.toneMapped = false;
              headlightMats.push(m);
            });
          } else if (isTaillightGlow) {
            nextMat = getStyledMat(origMat, 'tail', (m) => {
              m.emissive = new THREE.Color('#ff1e16');
              m.emissiveIntensity = 0;
              m.toneMapped = false;
              taillightMats.push(m);
            });
          }

          if (!nextMat && origMat.transmission > 0) {
            nextMat = getStyledMat(origMat, 'notrans', (m) => {
              m.transmission = 0;
              m.thickness = 0;
              m.transparent = true;
              if (m.opacity > 0.75) m.opacity = 0.35;
              m.depthWrite = false;
            });
          }

          if (nextMat) {
            if (isArr) obj.material[idx] = nextMat;
            else obj.material = nextMat;
          }
        });
      });

      // Resolve animated nodes first so we never double-transform already-animated door panels
      const animatedNodes = new Set();
      if (rawBoneDoors.length === 0 && gltf.animations && gltf.animations.length > 0) {
        doorClip = gltf.animations.find((c) => c.name.toLowerCase().includes('door')) || gltf.animations[0];
        doorClip.tracks.forEach((track) => {
          const parsed = THREE.PropertyBinding.parseTrackName(track.name);
          const node = THREE.PropertyBinding.findNode(model, parsed.nodeName);
          if (node) animatedNodes.add(node);
        });
      }

      model.updateMatrixWorld(true);
      orphanDoorMeshes.forEach(({ side, mesh }) => {
        const doorNode = doorNodeMap[side];
        if (!doorNode) return;
        let p = mesh;
        let alreadyHandled = false;
        while (p) {
          if (p === doorNode || animatedNodes.has(p)) {
            alreadyHandled = true;
            break;
          }
          p = p.parent;
        }
        if (!alreadyHandled) {
          doorNode.attach(mesh);
        }
      });

      if (!headL.isEmpty() && !tailL.isEmpty()) {
        const hC = !headR.isEmpty()
          ? headL.getCenter(new THREE.Vector3()).add(headR.getCenter(new THREE.Vector3())).multiplyScalar(0.5)
          : headL.getCenter(new THREE.Vector3());
        const tC = !tailR.isEmpty()
          ? tailL.getCenter(new THREE.Vector3()).add(tailR.getCenter(new THREE.Vector3())).multiplyScalar(0.5)
          : tailL.getCenter(new THREE.Vector3());
        const dir = new THREE.Vector3().subVectors(hC, tC);
        dir.y = 0;
        if (dir.lengthSq() > 0.1) {
          dir.normalize();
          if (Math.abs(dir.x) > 0.98) dir.set(Math.sign(dir.x), 0, 0);
          else if (Math.abs(dir.z) > 0.98) dir.set(0, 0, Math.sign(dir.z));
          forwardDir.copy(dir);
          rightDir.set(-forwardDir.z, 0, forwardDir.x).normalize();
        }
      }

      if ((headL.isEmpty() || tailL.isEmpty()) && rigWheelFront.length >= 2 && rigWheelRear.length >= 2) {
        const fMid = rigWheelFront.reduce((a, b) => a.add(b), new THREE.Vector3()).multiplyScalar(1 / rigWheelFront.length);
        const rMid = rigWheelRear.reduce((a, b) => a.add(b), new THREE.Vector3()).multiplyScalar(1 / rigWheelRear.length);
        const dir = fMid.sub(rMid);
        dir.y = 0;
        if (dir.lengthSq() > 0.1) {
          dir.normalize();
          if (Math.abs(dir.x) > 0.98) dir.set(Math.sign(dir.x), 0, 0);
          else if (Math.abs(dir.z) > 0.98) dir.set(0, 0, Math.sign(dir.z));
          forwardDir.copy(dir);
          rightDir.set(-forwardDir.z, 0, forwardDir.x).normalize();
        }
      }

      if ((headL.isEmpty() || tailL.isEmpty()) && paganiLightMeshes.length > 0) {
        const vTmp = new THREE.Vector3();
        paganiLightMeshes.forEach((mesh) => {
          const posAttr = mesh.geometry?.attributes?.position;
          if (!posAttr) return;
          if (mesh.isSkinnedMesh && mesh.skeleton) mesh.skeleton.update();
          const step = Math.max(1, Math.floor(posAttr.count / 180));
          for (let i = 0; i < posAttr.count; i += step) {
            if (typeof mesh.getVertexPosition === 'function') {
              mesh.getVertexPosition(i, vTmp);
              vTmp.applyMatrix4(mesh.matrixWorld);
            } else {
              vTmp.fromBufferAttribute(posAttr, i).applyMatrix4(mesh.matrixWorld);
            }
            const fwd = vTmp.dot(forwardDir);
            const lat = vTmp.dot(rightDir);
            if (fwd > 1.25 && vTmp.y > 0.35 && vTmp.y < 0.95) {
              if (lat < -0.22) headL.expandByPoint(vTmp);
              else if (lat > 0.22) headR.expandByPoint(vTmp);
            } else if (fwd < -1.25 && vTmp.y > 0.45 && vTmp.y < 1.05) {
              if (lat < -0.22) tailL.expandByPoint(vTmp);
              else if (lat > 0.22) tailR.expandByPoint(vTmp);
            }
          }
        });
      }

      // Compute exact world-aligned local axes for bone-driven dihedral doors & active aero flaps
      const rigWorldQ = new THREE.Quaternion();
      rawBoneDoors.forEach(({ bone, side }) => {
        bone.updateWorldMatrix(true, false);
        bone.getWorldQuaternion(rigWorldQ);
        const inwardSign = side === 'L' ? 1 : -1;
        const axisWorld = new THREE.Vector3(0, 0.86, 0)
          .addScaledVector(rightDir, 0.38 * inwardSign)
          .addScaledVector(forwardDir, -0.28)
          .normalize();
        const localAxis = axisWorld.clone().applyQuaternion(rigWorldQ.clone().invert()).normalize();
        if (bone.matrixWorld.determinant() < 0) localAxis.negate();
        boneDoors.push({
          bone,
          baseQuat: bone.quaternion.clone(),
          localAxis,
          openAngle: side === 'L' ? -1.08 : 1.08
        });
      });

      rawAeroFlaps.forEach(({ bone }) => {
        bone.updateWorldMatrix(true, false);
        bone.getWorldQuaternion(rigWorldQ);
        const localXWorld = new THREE.Vector3(1, 0, 0).applyQuaternion(rigWorldQ);
        const openSign = localXWorld.dot(rightDir) < 0 ? 1 : -1;
        boneAeroFlaps.push({
          bone,
          baseQuat: bone.quaternion.clone(),
          localAxis: new THREE.Vector3(1, 0, 0),
          openAngle: openSign * 0.64
        });
      });

      // Align garage, mount twin exhaust emitters, and mount front & rear 3D Nigerian plates
      garage.group.rotation.y = Math.atan2(forwardDir.x, forwardDir.z);
      exhaustSmoke.attachToCar(carGroup, model, forwardDir, rightDir, tailL, tailR, carBox, car.exhaustLayout || null);
      plateSystem.attachToCar(carGroup, model, forwardDir, car.plateHeights || null, car.id, carBox);
      shadowFrames = 90;
      if (garage.loadProps) garage.loadProps(() => { shadowFrames = Math.max(shadowFrames, 20); });
      prefetchOtherCars(car.id);
      model.traverse((obj) => {
        if (!obj.isMesh) return;
        const m = Array.isArray(obj.material) ? obj.material[0] : obj.material;
        const isGlass = Boolean(m && (m.transparent || (m.transmission && m.transmission > 0.2)));
        obj.castShadow = !isGlass;
        obj.receiveShadow = true;
      });
      console.info(`[Perf] ${car.name} scene setup: ${Math.round(performance.now() - loadT0)}ms`);

      const steerCenter = !steerBox.isEmpty()
        ? steerBox.getCenter(new THREE.Vector3())
        : new THREE.Vector3().addScaledVector(forwardDir, 0.36).addScaledVector(rightDir, -0.36).add(new THREE.Vector3(0, 0.85, 0));

      const driverLat = steerCenter.dot(rightDir);
      const gaugeTarget = new THREE.Vector3();
      if (tachoNeedle) {
        tachoNeedle.obj.getWorldPosition(gaugeTarget);
      } else {
        gaugeTarget.copy(steerCenter).addScaledVector(forwardDir, 0.35).add(new THREE.Vector3(0, 0.06, 0));
      }

      const eyeY = Math.min(1.18, steerCenter.y + 0.21);
      const driverPos = steerCenter.clone().addScaledVector(forwardDir, -0.50);
      driverPos.y = eyeY;

      const consolePos = new THREE.Vector3()
        .addScaledVector(forwardDir, steerCenter.dot(forwardDir) - 0.68)
        .add(new THREE.Vector3(0, eyeY + 0.04, 0));
      const consoleLook = new THREE.Vector3()
        .addScaledVector(forwardDir, steerCenter.dot(forwardDir) + 0.25)
        .add(new THREE.Vector3(0, steerCenter.y - 0.08, 0));

      const passLat = !seatFRBox.isEmpty() ? seatFRBox.getCenter(new THREE.Vector3()).dot(rightDir) : -driverLat;
      const passPos = new THREE.Vector3()
        .addScaledVector(forwardDir, steerCenter.dot(forwardDir) - 0.50)
        .addScaledVector(rightDir, passLat)
        .add(new THREE.Vector3(0, eyeY, 0));
      const passLook = gaugeTarget.clone().addScaledVector(rightDir, -driverLat * 0.45);

      const rearBaseFwd = !seatRearBox.isEmpty()
        ? seatRearBox.getCenter(new THREE.Vector3()).dot(forwardDir) + 0.14
        : steerCenter.dot(forwardDir) - 1.12;
      const rearPos = new THREE.Vector3()
        .addScaledVector(forwardDir, rearBaseFwd)
        .addScaledVector(rightDir, -driverLat * 0.25)
        .add(new THREE.Vector3(0, eyeY + 0.04, 0));
      const rearLook = new THREE.Vector3()
        .addScaledVector(forwardDir, steerCenter.dot(forwardDir) + 0.65)
        .add(new THREE.Vector3(0, steerCenter.y + 0.04, 0));

      interiorSeats.driver = { pos: driverPos, lookAt: gaugeTarget };
      interiorSeats.console = { pos: consolePos, lookAt: consoleLook };
      interiorSeats.passenger = { pos: passPos, lookAt: passLook };
      interiorSeats.rear = { pos: rearPos, lookAt: rearLook };

      cabinDomeLight.position
        .copy(forwardDir).multiplyScalar(steerCenter.dot(forwardDir) - 0.45)
        .add(new THREE.Vector3(0, Math.min(1.24, eyeY + 0.12), 0));

      // Deduplicate nested wheel nodes so child rims don't spin at 2x speed
      const rawWheelSet = new Set(rawWheelObjs);
      const worldUp = new THREE.Vector3(0, 1, 0);
      const spinAxisWorld = new THREE.Vector3().crossVectors(worldUp, forwardDir).normalize();
      const worldQ = new THREE.Quaternion();

      rawWheelObjs.forEach((obj) => {
        let p = obj.parent;
        while (p) {
          if (rawWheelSet.has(p)) return;
          p = p.parent;
        }
        obj.updateWorldMatrix(true, false);
        obj.getWorldQuaternion(worldQ);
        const localAxis = spinAxisWorld.clone().applyQuaternion(worldQ.clone().invert()).normalize();
        if (obj.matrixWorld.determinant() < 0) localAxis.negate();

        // Snap to the wheel node's own local axle axis so baked camber/toe spins true with zero wobble
        const ax = Math.abs(localAxis.x);
        const ay = Math.abs(localAxis.y);
        const az = Math.abs(localAxis.z);
        if (ax >= ay && ax >= az && ax > 0.90) {
          localAxis.set(Math.sign(localAxis.x), 0, 0);
        } else if (ay >= ax && ay >= az && ay > 0.90) {
          localAxis.set(0, Math.sign(localAxis.y), 0);
        } else if (az >= ax && az >= ay && az > 0.90) {
          localAxis.set(0, 0, Math.sign(localAxis.z));
        }

        // For non-rigged wheels, auto-center radial pivot eccentricity perpendicular to the axle
        let isRigged = Boolean(obj.isBone) || /^wheel[\s_]+(front|rear)/i.test(obj.name || '');
        if (!isRigged) {
          obj.traverse((child) => {
            if (child.isSkinnedMesh || child.isBone) isRigged = true;
          });
        }

        let spinTarget = obj;
        if (!isRigged && obj.parent) {
          const wBox = new THREE.Box3().setFromObject(obj);
          if (!wBox.isEmpty()) {
            const geomCenter = wBox.getCenter(new THREE.Vector3());
            const nodePos = obj.getWorldPosition(new THREE.Vector3());
            const radialDiff = geomCenter.sub(nodePos);
            const trueAxisWorld = localAxis.clone().applyQuaternion(worldQ).normalize();
            radialDiff.addScaledVector(trueAxisWorld, -radialDiff.dot(trueAxisWorld));
            if (radialDiff.length() > 0.003) {
              const pivot = new THREE.Group();
              pivot.name = `${obj.name || 'wheel'}_pivot`;
              const pivotLocalPos = nodePos.add(radialDiff);
              obj.parent.worldToLocal(pivotLocalPos);
              pivot.position.copy(pivotLocalPos);
              pivot.quaternion.copy(obj.quaternion);
              pivot.scale.copy(obj.scale);
              obj.parent.add(pivot);
              pivot.updateWorldMatrix(true, false);
              pivot.attach(obj);
              spinTarget = pivot;
            }
          }
        }

        wheelNodes.push({
          obj: spinTarget,
          baseQuat: spinTarget.quaternion.clone(),
          localAxis,
          angle: 0
        });
      });
      console.info(`[Wheels] ${car.name}: ${wheelNodes.length} wheel nodes bound`);

      [headL, headR].forEach((b) => {
        if (b.isEmpty()) return;
        const pos = b.getCenter(new THREE.Vector3()).addScaledVector(forwardDir, 0.08);

        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
          map: whiteGlowTex,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          opacity: 0
        }));
        sprite.position.copy(pos);
        sprite.scale.set(0.5, 0.34, 1);
        carGroup.add(sprite);
        carAuxObjects.push(sprite);
        headlightSprites.push(sprite);

        const spot = new THREE.SpotLight('#eef5ff', 0, 16, Math.PI / 5.8, 0.65, 1.45);
        spot.position.copy(pos);
        const tgt = new THREE.Object3D();
        tgt.position.copy(pos).addScaledVector(forwardDir, 8.5);
        tgt.position.y = 0.45;
        carGroup.add(tgt);
        carAuxObjects.push(tgt);
        spot.target = tgt;
        carGroup.add(spot);
        carAuxObjects.push(spot);
        headSpotLights.push(spot);
      });

      [tailL, tailR].forEach((b) => {
        if (b.isEmpty()) return;
        const pos = b.getCenter(new THREE.Vector3()).addScaledVector(forwardDir, -0.08);

        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
          map: redGlowTex,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          opacity: 0
        }));
        sprite.position.copy(pos);
        sprite.scale.set(0.52, 0.22, 1);
        carGroup.add(sprite);
        carAuxObjects.push(sprite);
        taillightSprites.push(sprite);

        const pl = new THREE.PointLight('#ff1a1a', 0, 2.8, 2);
        pl.position.copy(pos).addScaledVector(forwardDir, -0.18);
        carGroup.add(pl);
        carAuxObjects.push(pl);
        tailPointLights.push(pl);
      });

      if (doorClip) {
        doorMixer = new THREE.AnimationMixer(model);
        doorAction = doorMixer.clipAction(doorClip);
        doorAction.loop = THREE.LoopRepeat;
        doorAction.play();

        doorOpenTime = Math.max(0.01, doorClip.duration - 0.01);

        const nodeList = Array.from(animatedNodes);
        if (nodeList.length > 0 && doorClip.duration > 0.05) {
          doorMixer.setTime(0);
          const restQuats = nodeList.map((n) => n.quaternion.clone());
          const restPos = nodeList.map((n) => n.position.clone());
          const maxT = doorClip.duration - 0.01;
          const samples = 120;
          const scores = [];
          let maxScore = 0;

          for (let i = 0; i <= samples; i++) {
            const t = (i / samples) * maxT;
            doorMixer.setTime(t);
            let score = 0;
            for (let j = 0; j < nodeList.length; j++) {
              const dot = Math.min(1, Math.abs(nodeList[j].quaternion.dot(restQuats[j])));
              score += (1 - dot) * 10 + nodeList[j].position.distanceTo(restPos[j]);
            }
            scores.push({ t, score });
            if (score > maxScore) maxScore = score;
          }

          if (maxScore > 0.001) {
            const peak = scores.find((s) => s.score >= maxScore * 0.98);
            if (peak) doorOpenTime = peak.t;
          }
          doorMixer.setTime(0);
        }
      }

      setCameraPreset('hero', true);
      if (!isSwitch) {
        camera.position.copy(targetCamPos);
        controls.target.copy(targetLookAt);
      }

      loaderFill.style.width = '100%';
      loaderText.textContent = 'Showroom Ready';
      if (isSwitch) {
        showToast(`${car.name} Ready`);
      }
    },
    (xhr) => {
      if (reqId !== loadToken) return;
      if (xhr.total > 0) {
        const pct = Math.min(99, Math.round((xhr.loaded / xhr.total) * 100));
        loaderFill.style.width = `${pct}%`;
        loaderText.textContent = `Loading ${pct}%`;
      } else {
        const mb = (xhr.loaded / 1048576).toFixed(1);
        loaderText.textContent = `Loading MB...`;
      }
    },
    (err) => {
      if (reqId !== loadToken) return;
      console.error('GLB Load Error:', err);
      loaderText.textContent = `Failed to load ${car.model}`;
      showToast(`Failed to load ${car.name}`);
    }
  );
}

loadCar(activeCarId);

// ---------- Seamless Crossfade Engine Audio ----------
const engineAudio = new EngineAudio(activeCarId);
const soundBtn = document.getElementById('sound-btn');

function updateSoundBtn() {
  if (!engineAudio.enabled && state.engineOn) {
    soundBtn.textContent = 'Tap for Sound';
    soundBtn.classList.add('attention');
  } else if (engineAudio.enabled) {
    soundBtn.textContent = 'Sound On';
    soundBtn.classList.remove('attention');
  } else {
    soundBtn.textContent = 'Sound Off';
    soundBtn.classList.remove('attention');
  }
}

async function enableAudio() {
  try {
    await engineAudio.enable();
    updateSoundBtn();
    updateHudText();
  } catch (err) {
    console.warn('Audio init warning:', err);
    soundBtn.textContent = 'Audio Err';
  }
}

soundBtn.addEventListener('click', () => {
  if (!engineAudio.enabled) {
    userMuted = false;
    enableAudio();
  } else {
    userMuted = true;
    engineAudio.disable();
    updateSoundBtn();
    updateHudText();
  }
});

// ---------- HUD Updates ----------
const statusTitleEl = document.getElementById('status-title');
const statusSubEl = document.getElementById('status-sub');
const speedValueEl = document.getElementById('speed-value');
const rpmValueEl = document.getElementById('rpm-value');
const rpmFillEl = document.getElementById('rpm-fill');
const connDot = document.getElementById('conn-dot');
const connLabel = document.getElementById('conn-label');

function updateConnPill() {
  connDot.classList.remove('live', 'offline');
  if (dbError) {
    connDot.classList.add('offline');
    connLabel.textContent = 'DB Denied';
  } else if (!fbOnline) {
    connDot.classList.add('offline');
    connLabel.textContent = 'Offline';
  } else if (controllerLive) {
    connDot.classList.add('live');
    connLabel.textContent = 'Phone Live';
  } else {
    connLabel.textContent = 'Waiting';
  }
}

function updateHudText() {
  if (state.locked) {
    statusTitleEl.textContent = 'Locked.';
    statusSubEl.textContent = controllerLive
      ? 'Unlock from the dock above or your phone key.'
      : 'Unlock using the controls above or scan the QR code with your phone.';
  } else if (state.launching || launchTimer >= 0) {
    statusTitleEl.textContent = 'Launching.';
    statusSubEl.textContent = !engineAudio.enabled
      ? 'Click "Tap for Sound" above to hear the engine.'
      : 'Hold tight.';
  } else if (state.engineOn) {
    statusTitleEl.textContent = 'Running.';
    statusSubEl.textContent = !engineAudio.enabled
      ? 'Click "Tap for Sound" above to hear the engine.'
      : `Hold Rev (or Spacebar) to rev the ${getCarById(activeCarId).engineLabel || 'engine'}, then hit Launch.`;
  } else {
    statusTitleEl.textContent = 'Unlocked.';
    statusSubEl.textContent = 'Customize paint & plate, open doors, or press Save Photo (P).';
  }
}

// Unified state transition handler
function applyRoomState(next) {
  const prevDoors = state.doorsOpen;
  state = { ...DEFAULT_STATE, ...next };

  applyPaint(state.color);
  renderPlateUI();

  if (state.engineOn && !prevEngineOn) {
    engineAudio.playIgnition();
  } else if (!state.engineOn && prevEngineOn) {
    engineAudio.stop();
    launchTimer = -1;
    desktopRevving = false;
  }
  prevEngineOn = state.engineOn;

  const autoCamAllowed = activeCamPreset === 'hero' && !userOrbited;

  if (state.launching && !prevLaunching && state.engineOn) {
    launchTimer = 0;
    if (autoCamAllowed) setCameraPreset('rev');
  }
  prevLaunching = state.launching;

  const throttleActive = state.engineOn && (state.throttle || 0) > 0.25;
  if (throttleActive && !prevThrottleActive && autoCamAllowed) {
    setCameraPreset('rev');
  } else if (!throttleActive && prevThrottleActive && launchTimer < 0 && autoCamAllowed) {
    setCameraPreset(state.doorsOpen ? 'doors' : 'hero');
  }
  prevThrottleActive = throttleActive;

  if (state.doorsOpen !== prevDoors && autoCamAllowed) {
    setCameraPreset(state.doorsOpen ? 'doors' : 'hero');
  }

  updateSoundBtn();
  updateHudText();
  renderQuickDock();
}

// ---------- Firebase Presence & Realtime Listener ----------
const showroomPresenceRef = getShowroomPresenceRef(roomId);
window.addEventListener('beforeunload', () => {
  set(showroomPresenceRef, false).catch(() => {});
});

onValue(getConnectedRef(), (snap) => {
  fbOnline = snap.val() === true;
  if (fbOnline) {
    onDisconnect(showroomPresenceRef).set(false).catch(() => {});
    set(showroomPresenceRef, true).catch((err) => {
      dbError = err?.code || 'ERROR';
      updateConnPill();
    });
  }
  updateConnPill();
});

ensureRoomState(roomId)
  .then(() => {
    roomReady = true;
    onValue(
      getRoomRef(roomId),
      (snap) => {
        const next = snap.val();
        if (!next) return;
        applyRoomState(next);
      },
      (err) => {
        dbError = err?.code || 'PERMISSION_DENIED';
        updateConnPill();
      }
    );

    onValue(getPresenceRef(roomId), (snap) => {
      controllerLive = snap.val() === true;
      if (controllerLive && !wasControllerLive) {
        qrCard.classList.add('hidden');
      } else if (!controllerLive && wasControllerLive && window.innerWidth > 760) {
        qrCard.classList.remove('hidden');
      }
      wasControllerLive = controllerLive;
      updateConnPill();
      updateHudText();
    });
  })
  .catch((err) => {
    dbError = err?.code || 'DB_ERROR';
    updateConnPill();
  });

// ---------- Render Loop ----------
const clock = new THREE.Clock();
const localZAxis = new THREE.Vector3(0, 0, 1);
const needleDeltaQ = new THREE.Quaternion();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, clock.getDelta());

  if (paintMats.length > 0) {
    const blend = Math.min(1, dt * 8);
    paintMats.forEach((m) => {
      m.color.lerp(targetPaintColor, blend);
      m.roughness = THREE.MathUtils.lerp(m.roughness, activePaint.roughness, blend);
      m.metalness = THREE.MathUtils.lerp(m.metalness, activePaint.metalness, blend);
      m.envMapIntensity = THREE.MathUtils.lerp(m.envMapIntensity, activePaint.env, blend);
    });
  }

  let targetRpm = 0;
  let targetSpeed = 0;

  if (state.engineOn) {
    if (launchTimer >= 0) {
      launchTimer += dt;
      if (launchTimer < 0.6) {
        targetRpm = 4900 + Math.sin(launchTimer * 48) * 320;
        targetSpeed = 0;
      } else if (launchTimer < 1.85) {
        const t = (launchTimer - 0.6) / 1.25;
        targetRpm = THREE.MathUtils.lerp(4900, 8250, t);
        targetSpeed = THREE.MathUtils.lerp(0, 108, t);
      } else if (launchTimer < 2.05) {
        const t = (launchTimer - 1.85) / 0.2;
        targetRpm = 5700;
        targetSpeed = THREE.MathUtils.lerp(108, 114, t);
      } else if (launchTimer < 3.25) {
        const t = (launchTimer - 2.05) / 1.2;
        targetRpm = THREE.MathUtils.lerp(5700, 7900, t);
        targetSpeed = THREE.MathUtils.lerp(114, 178, t);
      } else {
        launchTimer = -1;
        if (activeCamPreset === 'hero' && !userOrbited) {
          setCameraPreset(state.doorsOpen ? 'doors' : 'hero');
        }
        updateHudText();
        renderQuickDock();
      }
    } else {
      const idleJitter = Math.sin(clock.elapsedTime * 14) * 35;
      targetRpm = 1850 + (state.throttle || 0) * 6350 + idleJitter;
      targetSpeed = 0;
    }
  } else {
    launchTimer = -1;
    targetSpeed = 0;
  }

  displayRpm = THREE.MathUtils.lerp(
    displayRpm,
    targetRpm,
    Math.min(1, dt * (targetRpm > displayRpm ? 8 : 4.5))
  );
  virtualSpeedKmh = THREE.MathUtils.lerp(
    virtualSpeedKmh,
    targetSpeed,
    Math.min(1, dt * (targetSpeed > virtualSpeedKmh ? 6 : 1.4))
  );

  const cleanRpm = Math.max(0, Math.round(displayRpm));
  const cleanSpeed = Math.max(0, Math.round(virtualSpeedKmh));
  const rpmNorm = Math.min(1, Math.max(0, (cleanRpm - 1800) / 6400));

  rpmValueEl.textContent = cleanRpm.toLocaleString();
  speedValueEl.textContent = cleanSpeed.toLocaleString();

  const rpmPct = Math.min(100, (cleanRpm / 8500) * 100);
  rpmFillEl.style.width = `${rpmPct}%`;
  rpmFillEl.classList.toggle('redline', cleanRpm > 6800);

  engineAudio.update(cleanRpm, state.engineOn);
  exhaustSmoke.update(dt, {
    engineOn: state.engineOn,
    rpmNorm,
    throttle: state.throttle || 0,
    launching: launchTimer >= 0
  });
  const titleVisible = Boolean(titleScreen && !titleScreen.classList.contains('hidden'));
  if (garage.update) garage.update(dt, titleVisible);
  if (state.doorsOpen !== lastShadowDoorState) {
    lastShadowDoorState = state.doorsOpen;
    shadowFrames = Math.max(shadowFrames, 180);
  }
  if (virtualSpeedKmh > 0.1 || state.launching || (state.throttle || 0) > 0.05) {
    shadowFrames = Math.max(shadowFrames, 12);
  }
  if (!IS_MOBILE && !titleVisible && shadowFrames > 0) {
    renderer.shadowMap.needsUpdate = true;
    shadowFrames--;
  }

  wheelOmega = (virtualSpeedKmh / 3.6) / tireRadius;
  if (wheelOmega > 0.05) {
    const spinStep = Math.min(wheelOmega, 18) * dt;
    wheelNodes.forEach((w) => {
      w.angle = (w.angle + spinStep) % (Math.PI * 2);
      boneDeltaQ.setFromAxisAngle(w.localAxis, w.angle);
      w.obj.quaternion.copy(w.baseQuat).multiply(boneDeltaQ);
    });
  }

  if (tachoNeedle) {
    const tNorm = Math.min(1, Math.max(0, cleanRpm / 8500));
    needleDeltaQ.setFromAxisAngle(localZAxis, THREE.MathUtils.lerp(-2.0, 2.0, tNorm));
    tachoNeedle.obj.quaternion.copy(tachoNeedle.baseQuat).multiply(needleDeltaQ);
  }
  if (speedoNeedle) {
    const sNorm = Math.min(1, Math.max(0, virtualSpeedKmh / 280));
    needleDeltaQ.setFromAxisAngle(localZAxis, THREE.MathUtils.lerp(-2.0, 2.0, sNorm));
    speedoNeedle.obj.quaternion.copy(speedoNeedle.baseQuat).multiply(needleDeltaQ);
  }

  if (boneDoors.length > 0) {
    doorProgress = THREE.MathUtils.lerp(doorProgress, state.doorsOpen ? 1 : 0, Math.min(1, dt * 3.8));
    boneDoors.forEach((d) => {
      boneDeltaQ.setFromAxisAngle(d.localAxis, d.openAngle * doorProgress);
      d.bone.quaternion.copy(d.baseQuat).multiply(boneDeltaQ);
    });
  } else if (doorMixer && doorClip && doorOpenTime > 0) {
    doorProgress = THREE.MathUtils.lerp(doorProgress, state.doorsOpen ? 1 : 0, Math.min(1, dt * 3.8));
    doorMixer.setTime(Math.min(doorOpenTime, Math.max(0, doorProgress * doorOpenTime)));
  }

  if (boneAeroFlaps.length > 0) {
    const aeroTarget = launchTimer >= 0 ? 1 : Math.min(1, (state.throttle || 0) * 1.15 + (state.doorsOpen ? 0.35 : 0));
    aeroProgress = THREE.MathUtils.lerp(aeroProgress, aeroTarget, Math.min(1, dt * 6.5));
    boneAeroFlaps.forEach((f) => {
      boneDeltaQ.setFromAxisAngle(f.localAxis, f.openAngle * aeroProgress);
      f.bone.quaternion.copy(f.baseQuat).multiply(boneDeltaQ);
    });
  }

  exteriorLightProgress = THREE.MathUtils.lerp(exteriorLightProgress, state.lightsOn ? 1 : 0, Math.min(1, dt * 6));
  dashLightProgress = THREE.MathUtils.lerp(dashLightProgress, state.lightsOn || state.engineOn ? 1 : 0, Math.min(1, dt * 6));
  plateSystem.setLightsLevel(exteriorLightProgress);

  const cabinTarget = activeCamPreset === 'interior' ? 2.6 : state.doorsOpen ? 1.85 : state.lightsOn ? 0.9 : 0;
  cabinLightProgress = THREE.MathUtils.lerp(cabinLightProgress, cabinTarget, Math.min(1, dt * 5));
  cabinDomeLight.intensity = cabinLightProgress;

  const boost = launchTimer >= 0 ? 1.35 : 1;

  headlightMats.forEach((m) => (m.emissiveIntensity = exteriorLightProgress * 3.8 * boost));
  taillightMats.forEach((m) => (m.emissiveIntensity = exteriorLightProgress * ((state.throttle || 0) > 0.1 ? 4.2 : 2.8)));
  gaugeMats.forEach((m) => (m.emissiveIntensity = dashLightProgress * 1.15));
  headlightSprites.forEach((s) => (s.material.opacity = exteriorLightProgress * 0.62));
  taillightSprites.forEach((s) => (s.material.opacity = exteriorLightProgress * 0.55));
  headSpotLights.forEach((l) => (l.intensity = exteriorLightProgress * 26 * boost));
  tailPointLights.forEach((l) => (l.intensity = exteriorLightProgress * 1.6));

  if (state.engineOn) {
    const vibe = (0.0012 + (cleanRpm / 8500) * 0.004) * (launchTimer >= 0 ? 2.2 : 1);
    carGroup.position.y = Math.sin(clock.elapsedTime * 55) * vibe;
    const squatTarget = launchTimer >= 0.6 ? -0.028 : -(state.throttle || 0) * 0.015;
    carGroup.rotation.x = THREE.MathUtils.lerp(carGroup.rotation.x, squatTarget, dt * 7);
  } else {
    carGroup.position.y = THREE.MathUtils.lerp(carGroup.position.y, 0, dt * 5);
    carGroup.rotation.x = THREE.MathUtils.lerp(carGroup.rotation.x, 0, dt * 5);
  }

  if (hasAutoCam && !userInteracting && !userOrbited) {
    const camSpeed = activeCamPreset === 'interior' ? 6.2 : 3.8;
    camera.position.lerp(targetCamPos, Math.min(1, dt * camSpeed));
    controls.target.lerp(targetLookAt, Math.min(1, dt * (camSpeed + 0.4)));

    if (activeCamPreset === 'interior' && !interiorLocked && camera.position.distanceTo(targetCamPos) < 0.06) {
      camera.position.copy(targetCamPos);
      controls.target.copy(targetLookAt);
      hasAutoCam = false;
      lockInteriorLookBounds();
    }
  }

  const baseFov = activeCamPreset === 'interior' ? 62 : 42;
  const targetFov = launchTimer >= 0 ? baseFov + 5 : baseFov + (state.throttle || 0) * 3.5;
  camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, dt * 4);
  camera.updateProjectionMatrix();

  controls.update();
  if (activeCamPreset !== 'interior') {
    camera.position.y = Math.min(camera.position.y, 5.05);
  }
  renderer.render(scene, camera);
}
animate();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
