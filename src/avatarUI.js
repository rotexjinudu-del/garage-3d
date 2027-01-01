import {
  auth,
  onAuthStateChanged,
  signUpWithEmail,
  signInWithEmail,
  signInWithGoogle,
  signOutUser,
  saveUserCharacter,
  loadUserCharacter
} from './firebase.js';
import { DEFAULT_AVATAR, AVATAR_OPTIONS, FEATURE_PRESETS } from './character.js';

function friendlyAuthError(err) {
  const code = err?.code || '';
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'Invalid email or password.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'That email already has an account. Switch to Sign In.';
  }
  if (code === 'auth/weak-password') {
    return 'Password must be at least 6 characters.';
  }
  if (code === 'auth/invalid-email') {
    return 'Enter a valid email address.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Enable Email/Password (or Google) in Firebase Console → Authentication.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'Add this pages.dev domain in Firebase Console → Auth → Settings → Authorized domains.';
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Sign-in window closed.';
  }
  if (code === 'PERMISSION_DENIED' || /permission_denied/i.test(err?.message || '')) {
    return 'Database rule blocked save. Add the /users/$uid rule in Firebase Realtime Database.';
  }
  return err?.message || 'Authentication failed.';
}

const FACE_SLIDERS = [
  { key: 'noseWidth', label: 'Nose Width', min: -1, max: 1, step: 0.05 },
  { key: 'noseBridge', label: 'Nose Bridge', min: -1, max: 1, step: 0.05 },
  { key: 'lipFullness', label: 'Lip Fullness', min: -1, max: 1, step: 0.05 },
  { key: 'cheekbones', label: 'Cheekbones', min: -1, max: 1, step: 0.05 },
  { key: 'jawWidth', label: 'Jaw & Chin', min: -1, max: 1, step: 0.05 },
  { key: 'faceWidth', label: 'Face Width', min: -1, max: 1, step: 0.05 }
];

const BODY_SLIDERS = [
  { key: 'height', label: 'Height', min: 0.88, max: 1.10, step: 0.01 },
  { key: 'shoulders', label: 'Shoulders', min: 0.84, max: 1.20, step: 0.01 },
  { key: 'chest', label: 'Chest / Upper', min: 0.84, max: 1.22, step: 0.01 },
  { key: 'waist', label: 'Waist', min: 0.84, max: 1.18, step: 0.01 },
  { key: 'hips', label: 'Hips / Lower', min: 0.86, max: 1.26, step: 0.01 },
  { key: 'muscle', label: 'Limb Muscle', min: 0.84, max: 1.22, step: 0.01 }
];

export function initAvatarAndAuth({ character }) {
  const avatarToggle = document.getElementById('avatar-toggle');
  const avatarCard = document.getElementById('avatar-card');
  const avatarClose = document.getElementById('avatar-close');
  const avatarVisibleToggle = document.getElementById('avatar-visible-toggle');
  const avatarNameInput = document.getElementById('avatar-name-input');
  const avatarRandomBtn = document.getElementById('avatar-random-btn');
  const avatarSaveBtn = document.getElementById('avatar-save-btn');
  const avatarStatusEl = document.getElementById('avatar-save-status');

  const authToggle = document.getElementById('auth-toggle');
  const authModal = document.getElementById('auth-modal');
  const authClose = document.getElementById('auth-close');
  const authTabsEl = document.getElementById('auth-tabs');
  const authForm = document.getElementById('auth-form');
  const authNameRow = document.getElementById('auth-name-row');
  const authNameInput = document.getElementById('auth-name');
  const authEmailInput = document.getElementById('auth-email');
  const authPassInput = document.getElementById('auth-password');
  const authSubmitBtn = document.getElementById('auth-submit');
  const authGoogleBtn = document.getElementById('auth-google');
  const authErrorEl = document.getElementById('auth-error');
  const authSignedOutView = document.getElementById('auth-signed-out');
  const authSignedInView = document.getElementById('auth-signed-in');
  const authUserNameEl = document.getElementById('auth-user-name');
  const authUserEmailEl = document.getElementById('auth-user-email');
  const authOpenBuilderBtn = document.getElementById('auth-open-builder');
  const authSignOutBtn = document.getElementById('auth-signout');

  if (!avatarToggle || !avatarCard || !authToggle || !authModal) return;

  let currentUser = null;
  let authMode = 'signin';
  let hasUnsavedChanges = false;
  let pendingSaveAfterAuth = false;

  const setStatus = (text, tone = '') => {
    if (!avatarStatusEl) return;
    avatarStatusEl.textContent = text;
    avatarStatusEl.dataset.tone = tone;
  };

  const closeOtherDrawers = () => {
    ['paint-card', 'plate-card', 'cars-card'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.classList.remove('open', 'visible', 'active');
    });
  };

  const closeAvatarCard = () => {
    avatarCard.classList.remove('open');
    avatarToggle.classList.remove('active');
  };

  ['paint-toggle', 'plate-toggle', 'cars-toggle'].forEach((id) => {
    document.getElementById(id)?.addEventListener('click', closeAvatarCard);
  });

  avatarToggle.addEventListener('click', () => {
    const opening = !avatarCard.classList.contains('open');
    if (opening) closeOtherDrawers();
    avatarCard.classList.toggle('open', opening);
    avatarToggle.classList.toggle('active', opening);
  });

  avatarClose?.addEventListener('click', closeAvatarCard);

  function markDirty() {
    hasUnsavedChanges = true;
    if (currentUser) {
      setStatus('Unsaved edits — tap Save Build to sync to your account', 'warn');
    } else {
      setStatus('Guest preview (unsaved) — create an account to save', 'guest');
    }
  }

  const mountPills = (elId, items, key) => {
    const wrap = document.getElementById(elId);
    if (!wrap) return;
    wrap.innerHTML = '';
    items.forEach((item) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'style-btn';
      btn.textContent = item.label;
      btn.dataset.val = item.id;
      btn.addEventListener('click', () => {
        character.setConfig({ [key]: item.id, visible: true });
        markDirty();
        syncBuilderUI();
      });
      wrap.appendChild(btn);
    });
  };

  const mountSwatches = (elId, colors, key) => {
    const wrap = document.getElementById(elId);
    if (!wrap) return;
    wrap.innerHTML = '';
    colors.forEach((entry) => {
      const hex = typeof entry === 'string' ? entry : entry.id;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'av-swatch';
      if (hex === 'original') {
        btn.style.background = 'linear-gradient(135deg, #d4d4d8 0%, #52525b 100%)';
        btn.textContent = '×';
        btn.style.fontSize = '11px';
        btn.style.color = '#fff';
        btn.style.lineHeight = '1';
      } else {
        btn.style.background = hex;
      }
      btn.dataset.val = hex;
      btn.title = typeof entry === 'string' ? (hex === 'original' ? 'Original Texture' : hex) : entry.label;
      btn.addEventListener('click', () => {
        character.setConfig({ [key]: hex, visible: true });
        markDirty();
        syncBuilderUI();
      });
      wrap.appendChild(btn);
    });
  };

  const sliderMap = new Map();
  const mountSliders = (elId, defs) => {
    const wrap = document.getElementById(elId);
    if (!wrap) return;
    wrap.innerHTML = '';
    defs.forEach((d) => {
      const row = document.createElement('div');
      row.className = 'av-slider-row';
      const head = document.createElement('div');
      head.className = 'av-slider-head';
      const lbl = document.createElement('span');
      lbl.textContent = d.label;
      const valEl = document.createElement('span');
      valEl.className = 'av-slider-val';
      head.appendChild(lbl);
      head.appendChild(valEl);

      const input = document.createElement('input');
      input.type = 'range';
      input.className = 'av-range';
      input.min = String(d.min);
      input.max = String(d.max);
      input.step = String(d.step);
      input.addEventListener('input', () => {
        const num = parseFloat(input.value);
        valEl.textContent = formatSliderVal(d, num);
        character.setConfig({ [d.key]: num, visible: true });
        markDirty();
      });

      row.appendChild(head);
      row.appendChild(input);
      wrap.appendChild(row);
      sliderMap.set(d.key, { input, valEl, def: d });
    });
  };

  function formatSliderVal(def, num) {
    if (def.min < 0) {
      const pct = Math.round(num * 100);
      return pct > 0 ? `+${pct}%` : `${pct}%`;
    }
    return `${Math.round(num * 100)}%`;
  }

  // Mount Presets (Afro-Centric, Balanced, Sculpted, Original)
  const presetsWrap = document.getElementById('av-presets');
  if (presetsWrap) {
    presetsWrap.innerHTML = '';
    Object.entries(FEATURE_PRESETS).forEach(([id, preset]) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'style-btn';
      btn.textContent = preset.label;
      btn.dataset.val = id;
      btn.addEventListener('click', () => {
        character.setConfig({
          preset: id,
          skin: preset.skin,
          noseWidth: preset.noseWidth,
          noseBridge: preset.noseBridge,
          lipFullness: preset.lipFullness,
          cheekbones: preset.cheekbones,
          jawWidth: preset.jawWidth,
          faceWidth: preset.faceWidth,
          headgear: preset.headgear,
          hairColor: preset.hairColor,
          visible: true
        });
        markDirty();
        syncBuilderUI();
      });
      presetsWrap.appendChild(btn);
    });
  }

  mountPills('av-genders', AVATAR_OPTIONS.genders, 'gender');
  mountSwatches('av-skins', AVATAR_OPTIONS.skins, 'skin');
  mountSliders('av-face-sliders', FACE_SLIDERS);
  mountSliders('av-body-sliders', BODY_SLIDERS);
  mountPills('av-headgears', AVATAR_OPTIONS.headgears, 'headgear');
  mountSwatches('av-hair-colors', AVATAR_OPTIONS.hairColors, 'hairColor');
  mountSwatches('av-top-colors', AVATAR_OPTIONS.outfitColors, 'topColor');
  mountSwatches('av-bottom-colors', AVATAR_OPTIONS.outfitColors, 'bottomColor');
  mountSwatches('av-shoe-colors', AVATAR_OPTIONS.outfitColors, 'shoeColor');
  mountSwatches('av-accent-colors', AVATAR_OPTIONS.accentColors, 'accentColor');
  mountPills('av-eyewear', AVATAR_OPTIONS.eyewear, 'eyewear');
  mountPills('av-poses', AVATAR_OPTIONS.poses, 'pose');

  // Builder section tabs (Face / Body / Style) to keep the panel compact on phones
  const sectionTabs = document.querySelectorAll('[data-av-sec]');
  const sectionPanes = document.querySelectorAll('[data-av-pane]');
  const setActiveSection = (sec) => {
    sectionTabs.forEach((b) => b.classList.toggle('active', b.dataset.avSec === sec));
    sectionPanes.forEach((p) => {
      p.style.display = p.dataset.avPane === sec ? 'flex' : 'none';
    });
  };
  sectionTabs.forEach((b) => b.addEventListener('click', () => setActiveSection(b.dataset.avSec)));
  setActiveSection('face');

  function syncBuilderUI() {
    const cfg = character.getConfig();
    if (avatarVisibleToggle) {
      avatarVisibleToggle.textContent = cfg.visible ? 'Visible' : 'Hidden';
      avatarVisibleToggle.classList.toggle('active', Boolean(cfg.visible));
    }
    if (avatarNameInput && document.activeElement !== avatarNameInput) {
      avatarNameInput.value = cfg.name || 'Driver';
    }

    const syncGroup = (elId, val) => {
      const wrap = document.getElementById(elId);
      if (!wrap) return;
      wrap.querySelectorAll('button').forEach((b) => {
        b.classList.toggle('active', b.dataset.val === val);
      });
    };

    syncGroup('av-genders', cfg.gender);
    syncGroup('av-presets', cfg.preset);
    syncGroup('av-skins', cfg.skin);
    syncGroup('av-headgears', cfg.headgear);
    syncGroup('av-hair-colors', cfg.hairColor);
    syncGroup('av-top-colors', cfg.topColor);
    syncGroup('av-bottom-colors', cfg.bottomColor);
    syncGroup('av-shoe-colors', cfg.shoeColor);
    syncGroup('av-accent-colors', cfg.accentColor);
    syncGroup('av-eyewear', cfg.eyewear);
    syncGroup('av-poses', cfg.pose);

    sliderMap.forEach(({ input, valEl, def }, key) => {
      const v = typeof cfg[key] === 'number' ? cfg[key] : (def.min < 0 ? 0 : 1);
      input.value = String(v);
      valEl.textContent = formatSliderVal(def, v);
    });

    if (avatarSaveBtn) {
      avatarSaveBtn.textContent = currentUser ? 'Save Build' : 'Sign Up to Save';
    }
  }

  avatarVisibleToggle?.addEventListener('click', () => {
    const cfg = character.getConfig();
    character.setConfig({ visible: !cfg.visible });
    markDirty();
    syncBuilderUI();
  });

  avatarNameInput?.addEventListener('input', () => {
    const clean = avatarNameInput.value.slice(0, 20);
    character.config.name = clean || 'Driver';
    markDirty();
  });

  avatarRandomBtn?.addEventListener('click', () => {
    character.randomize();
    markDirty();
    syncBuilderUI();
  });

  async function persistCharacterNow() {
    if (!currentUser) return;
    if (avatarSaveBtn) {
      avatarSaveBtn.disabled = true;
      avatarSaveBtn.textContent = 'Saving...';
    }
    try {
      await saveUserCharacter(currentUser.uid, character.getConfig());
      hasUnsavedChanges = false;
      setStatus('Saved to your account ✓', 'ok');
    } catch (err) {
      console.error('Character save error:', err);
      setStatus(friendlyAuthError(err), 'err');
    } finally {
      if (avatarSaveBtn) {
        avatarSaveBtn.disabled = false;
        avatarSaveBtn.textContent = currentUser ? 'Save Build' : 'Sign Up to Save';
      }
    }
  }

  avatarSaveBtn?.addEventListener('click', () => {
    if (!currentUser) {
      pendingSaveAfterAuth = true;
      openAuthModal('signup');
      return;
    }
    persistCharacterNow();
  });

  // ---------- Auth Modal ----------
  function setAuthMode(mode) {
    authMode = mode === 'signup' ? 'signup' : 'signin';
    authTabsEl?.querySelectorAll('button').forEach((b) => {
      b.classList.toggle('active', b.dataset.authTab === authMode);
    });
    if (authNameRow) authNameRow.style.display = authMode === 'signup' ? 'flex' : 'none';
    if (authSubmitBtn) authSubmitBtn.textContent = authMode === 'signup' ? 'Create Account' : 'Sign In';
    if (authErrorEl) authErrorEl.textContent = '';
  }

  function openAuthModal(defaultTab = 'signin') {
    setAuthMode(defaultTab);
    authModal.classList.add('open');
  }

  function closeAuthModal() {
    authModal.classList.remove('open');
    if (authErrorEl) authErrorEl.textContent = '';
  }

  authToggle.addEventListener('click', () => openAuthModal('signin'));
  authClose?.addEventListener('click', closeAuthModal);
  authModal.addEventListener('click', (e) => {
    if (e.target === authModal) closeAuthModal();
  });

  authTabsEl?.querySelectorAll('button').forEach((btn) => {
    btn.addEventListener('click', () => setAuthMode(btn.dataset.authTab));
  });

  authForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (authErrorEl) authErrorEl.textContent = '';
    const email = authEmailInput?.value || '';
    const pass = authPassInput?.value || '';
    const name = authNameInput?.value || '';

    if (authSubmitBtn) authSubmitBtn.disabled = true;
    try {
      if (authMode === 'signup') {
        await signUpWithEmail(email, pass, name);
      } else {
        await signInWithEmail(email, pass);
      }
      if (authPassInput) authPassInput.value = '';
      closeAuthModal();
    } catch (err) {
      if (authErrorEl) authErrorEl.textContent = friendlyAuthError(err);
    } finally {
      if (authSubmitBtn) authSubmitBtn.disabled = false;
    }
  });

  authGoogleBtn?.addEventListener('click', async () => {
    if (authErrorEl) authErrorEl.textContent = '';
    authGoogleBtn.disabled = true;
    try {
      await signInWithGoogle();
      closeAuthModal();
    } catch (err) {
      if (authErrorEl) authErrorEl.textContent = friendlyAuthError(err);
    } finally {
      authGoogleBtn.disabled = false;
    }
  });

  authOpenBuilderBtn?.addEventListener('click', () => {
    closeAuthModal();
    closeOtherDrawers();
    avatarCard.classList.add('open');
    avatarToggle.classList.add('active');
  });

  authSignOutBtn?.addEventListener('click', async () => {
    await signOutUser();
    closeAuthModal();
  });

  onAuthStateChanged(auth, async (user) => {
    currentUser = user || null;

    if (currentUser) {
      const label = currentUser.displayName || (currentUser.email ? currentUser.email.split('@')[0] : 'Account');
      authToggle.textContent = label.slice(0, 12);
      authToggle.classList.add('signed-in');
      if (authSignedOutView) authSignedOutView.style.display = 'none';
      if (authSignedInView) authSignedInView.style.display = 'flex';
      if (authUserNameEl) authUserNameEl.textContent = label;
      if (authUserEmailEl) authUserEmailEl.textContent = currentUser.email || '';

      if (pendingSaveAfterAuth) {
        pendingSaveAfterAuth = false;
        if (!character.config.name || character.config.name === 'Driver') {
          character.config.name = label.slice(0, 20);
        }
        syncBuilderUI();
        await persistCharacterNow();
        return;
      }

      try {
        const saved = await loadUserCharacter(currentUser.uid);
        if (saved) {
          character.setConfig({ ...DEFAULT_AVATAR, ...saved });
          hasUnsavedChanges = false;
          setStatus('Loaded your saved character ✓', 'ok');
        } else if (hasUnsavedChanges) {
          setStatus('Signed in — tap Save Build to store this character', 'warn');
        } else {
          character.setConfig({ ...character.getConfig(), name: label.slice(0, 20) });
          setStatus('Customize face, body & style, then tap Save Build', 'guest');
        }
      } catch (err) {
        console.error('Character load error:', err);
        setStatus(friendlyAuthError(err), 'err');
      }
    } else {
      authToggle.textContent = 'Account';
      authToggle.classList.remove('signed-in');
      if (authSignedOutView) authSignedOutView.style.display = 'flex';
      if (authSignedInView) authSignedInView.style.display = 'none';
      setStatus('Guest preview (unsaved) — create an account to save', 'guest');
    }

    syncBuilderUI();
  });

  syncBuilderUI();
}
