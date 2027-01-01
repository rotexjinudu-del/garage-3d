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
import { DEFAULT_AVATAR, AVATAR_OPTIONS } from './character.js';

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

  // Close Avatar drawer if user opens Paint, Plate, or Cars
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

  // Build option rows & color swatches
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
      btn.style.background = hex;
      btn.dataset.val = hex;
      btn.title = typeof entry === 'string' ? hex : entry.label;
      btn.addEventListener('click', () => {
        character.setConfig({ [key]: hex, visible: true });
        markDirty();
        syncBuilderUI();
      });
      wrap.appendChild(btn);
    });
  };

  mountPills('av-builds', AVATAR_OPTIONS.builds, 'build');
  mountSwatches('av-skins', AVATAR_OPTIONS.skins, 'skin');
  mountPills('av-headgears', AVATAR_OPTIONS.headgears, 'headgear');
  mountPills('av-tops', AVATAR_OPTIONS.tops, 'top');
  mountSwatches('av-top-colors', AVATAR_OPTIONS.topColors, 'topColor');
  mountSwatches('av-accent-colors', AVATAR_OPTIONS.accentColors, 'accentColor');
  mountPills('av-bottoms', AVATAR_OPTIONS.bottoms, 'bottom');
  mountSwatches('av-bottom-colors', AVATAR_OPTIONS.bottomColors, 'bottomColor');
  mountSwatches('av-shoe-colors', AVATAR_OPTIONS.shoeColors, 'shoeColor');
  mountPills('av-eyewear', AVATAR_OPTIONS.eyewear, 'eyewear');
  mountPills('av-poses', AVATAR_OPTIONS.poses, 'pose');

  function markDirty() {
    hasUnsavedChanges = true;
    if (currentUser) {
      setStatus('Unsaved edits — tap Save Build to sync to your account', 'warn');
    } else {
      setStatus('Guest preview (unsaved) — create an account to save', 'guest');
    }
  }

  function syncBuilderUI() {
    const cfg = character.getConfig();
    if (avatarVisibleToggle) {
      avatarVisibleToggle.textContent = cfg.visible ? 'Visible in Garage' : 'Hidden';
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

    syncGroup('av-builds', cfg.build);
    syncGroup('av-skins', cfg.skin);
    syncGroup('av-headgears', cfg.headgear);
    syncGroup('av-tops', cfg.top);
    syncGroup('av-top-colors', cfg.topColor);
    syncGroup('av-accent-colors', cfg.accentColor);
    syncGroup('av-bottoms', cfg.bottom);
    syncGroup('av-bottom-colors', cfg.bottomColor);
    syncGroup('av-shoe-colors', cfg.shoeColor);
    syncGroup('av-eyewear', cfg.eyewear);
    syncGroup('av-poses', cfg.pose);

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

  // Sync UI & saved character whenever Firebase Auth state changes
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
          setStatus('Customize your foundation and tap Save Build', 'guest');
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
