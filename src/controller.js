import {
  DEFAULT_STATE,
  sanitizeRoomId,
  getRoomRef,
  getPresenceRef,
  getShowroomPresenceRef,
  getConnectedRef,
  onValue,
  update,
  set,
  onDisconnect
} from './firebase.js';

const params = new URLSearchParams(window.location.search);
const roomId = sanitizeRoomId(params.get('room')) || 'DEMO01';
const stateRef = getRoomRef(roomId);
const presenceRef = getPresenceRef(roomId);
const showroomPresenceRef = getShowroomPresenceRef(roomId);

const connDot = document.getElementById('conn-dot');
const connLabel = document.getElementById('conn-label');
const heroMain = document.getElementById('hero-main');
const btnUnlock = document.getElementById('btn-unlock');
const btnLock = document.getElementById('btn-lock');
const btnDoors = document.getElementById('btn-doors');
const btnLights = document.getElementById('btn-lights');
const btnEngine = document.getElementById('btn-engine');
const throttlePad = document.getElementById('throttle-pad');
const throttleFill = document.getElementById('throttle-fill');
const btnLaunch = document.getElementById('btn-launch');
const hint = document.getElementById('hint');

let state = { ...DEFAULT_STATE };
let fbOnline = false;
let showroomLive = false;
let syncError = null;
let localThrottle = 0;
let dragging = false;
let lastSentAt = 0;

function buzz() {
  if (navigator.vibrate) navigator.vibrate(15);
}

function patch(data) {
  if (!fbOnline) return;
  update(stateRef, { ...data, updatedAt: Date.now() }).catch((err) => {
    syncError = err?.code || 'Sync failed';
    renderUI();
  });
}

function resetThrottleVisual() {
  dragging = false;
  localThrottle = 0;
  throttleFill.style.height = '0%';
}

function renderUI() {
  connDot.classList.remove('live', 'warn', 'offline');
  if (syncError) {
    connDot.classList.add('offline');
    connLabel.textContent = 'Sync Error';
  } else if (!fbOnline) {
    connDot.classList.add('offline');
    connLabel.textContent = 'Offline';
  } else if (!showroomLive) {
    connDot.classList.add('warn');
    connLabel.textContent = 'No Screen';
  } else {
    connDot.classList.add('live');
    connLabel.textContent = 'Live';
  }

  btnUnlock.classList.toggle('active', !state.locked);
  btnLock.classList.toggle('active', state.locked);
  btnDoors.classList.toggle('active', state.doorsOpen);
  btnLights.classList.toggle('active', state.lightsOn);

  const controlsDisabled = !fbOnline;
  btnUnlock.disabled = controlsDisabled;
  btnLock.disabled = controlsDisabled;
  btnDoors.disabled = controlsDisabled || state.locked;
  btnLights.disabled = controlsDisabled || state.locked;
  btnEngine.disabled = controlsDisabled || state.locked;
  btnEngine.classList.toggle('running', state.engineOn);

  const driveDisabled = controlsDisabled || !state.engineOn;
  throttlePad.classList.toggle('disabled', driveDisabled);
  btnLaunch.disabled = driveDisabled;
  btnLaunch.classList.toggle('ready', !driveDisabled);

  if (!state.engineOn && (dragging || localThrottle > 0)) {
    resetThrottleVisual();
  }

  if (state.engineOn) {
    const t = dragging ? localThrottle : (state.throttle || 0);
    const rpm = state.launching ? 7800 : Math.round(1850 + t * 6350);
    heroMain.innerHTML = `${rpm.toLocaleString()}<span class="hero-unit">rpm</span>`;
  } else {
    heroMain.textContent = state.locked ? 'Locked' : 'Unlocked';
  }

  if (syncError) {
    hint.textContent = `Blocked (${syncError}) — check Firebase Rules.`;
  } else if (!fbOnline) {
    hint.textContent = 'Connection lost — waiting to reconnect...';
  } else if (!showroomLive) {
    hint.textContent = 'Laptop showroom is offline. Open it to see changes live.';
  } else if (state.engineOn) {
    hint.textContent = state.launching ? 'Launching!' : 'Hold the throttle. Then launch.';
  } else {
    hint.textContent = state.locked ? 'Unlock the car to begin.' : 'Press the engine button to start.';
  }
}

window.addEventListener('beforeunload', () => {
  set(presenceRef, false).catch(() => {});
});

// Re-arm onDisconnect every time Firebase reconnects
onValue(getConnectedRef(), (snap) => {
  fbOnline = snap.val() === true;
  if (fbOnline) {
    syncError = null;
    onDisconnect(presenceRef).set(false).catch(() => {});
    set(presenceRef, true).catch((err) => {
      syncError = err?.code || 'Sync failed';
    });
  } else {
    resetThrottleVisual();
  }
  renderUI();
});

onValue(
  stateRef,
  (snap) => {
    const val = snap.val();
    if (!val) return;
    state = { ...DEFAULT_STATE, ...val };
    renderUI();
  },
  (err) => {
    syncError = err?.code || 'PERMISSION_DENIED';
    renderUI();
  }
);

onValue(showroomPresenceRef, (snap) => {
  showroomLive = snap.val() === true;
  renderUI();
});

btnUnlock.addEventListener('click', () => { buzz(); patch({ locked: false }); });
btnLock.addEventListener('click', () => {
  buzz();
  resetThrottleVisual();
  patch({ locked: true, doorsOpen: false, lightsOn: false, engineOn: false, throttle: 0, launching: false });
});
btnDoors.addEventListener('click', () => { buzz(); patch({ doorsOpen: !state.doorsOpen }); });
btnLights.addEventListener('click', () => { buzz(); patch({ lightsOn: !state.lightsOn }); });
btnEngine.addEventListener('click', () => {
  buzz();
  if (state.engineOn) {
    resetThrottleVisual();
    patch({ engineOn: false, throttle: 0, launching: false });
  } else {
    patch({ engineOn: true });
  }
});

btnLaunch.addEventListener('click', () => {
  if (!state.engineOn || !fbOnline) return;
  buzz();
  patch({ launching: true });
  setTimeout(() => patch({ launching: false }), 3300);
});

function updateThrottleFromEvent(e) {
  const rect = throttlePad.getBoundingClientRect();
  const raw = 1 - (e.clientY - rect.top) / rect.height;
  localThrottle = Math.min(1, Math.max(0, raw));
  throttleFill.style.height = `${localThrottle * 100}%`;
  const now = performance.now();
  if (now - lastSentAt > 45) {
    lastSentAt = now;
    patch({ throttle: Number(localThrottle.toFixed(2)) });
  }
  renderUI();
}

throttlePad.addEventListener('pointerdown', (e) => {
  if (!state.engineOn || !fbOnline) return;
  dragging = true;
  throttlePad.setPointerCapture(e.pointerId);
  updateThrottleFromEvent(e);
});

throttlePad.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  updateThrottleFromEvent(e);
});

function releaseThrottle() {
  if (!dragging) return;
  resetThrottleVisual();
  patch({ throttle: 0 });
  renderUI();
}

throttlePad.addEventListener('pointerup', releaseThrottle);
throttlePad.addEventListener('pointercancel', releaseThrottle);

renderUI();
