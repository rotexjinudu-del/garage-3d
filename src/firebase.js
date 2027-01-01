import { initializeApp } from 'firebase/app';
import { getDatabase, ref, set, update, onValue, onDisconnect, get } from 'firebase/database';
import {
  getAuth,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  GoogleAuthProvider,
  signInWithPopup
} from 'firebase/auth';

const firebaseConfig = {
  apiKey: "AIzaSyCvzlfYhEmB3eUMSaHJqd_72jQDSES7DaY",
  authDomain: "garage-3d.firebaseapp.com",
  databaseURL: "https://garage-3d-default-rtdb.firebaseio.com",
  projectId: "garage-3d",
  storageBucket: "garage-3d.firebasestorage.app",
  messagingSenderId: "266788198279",
  appId: "1:266788198279:web:02689085813b09cf472522"
};

const app = initializeApp(firebaseConfig);
export const db = getDatabase(app);
export const auth = getAuth(app);

export const DEFAULT_STATE = {
  locked: true,
  doorsOpen: false,
  lightsOn: false,
  engineOn: false,
  throttle: 0,
  launching: false,
  color: 'matte-black',
  plateText: 'MAHD-01',
  plateState: 'LAGOS',
  plateStyle: 'private',
  frontPlate: true,
  plateMode: 'both',
  updatedAt: Date.now()
};

export function sanitizeRoomId(raw) {
  const cleaned = (raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return cleaned.length === 6 ? cleaned : null;
}

export function generateRoomId() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function getRoomRef(roomId) {
  return ref(db, `rooms/${roomId}/state`);
}

export function getPresenceRef(roomId) {
  return ref(db, `rooms/${roomId}/controllerConnected`);
}

export function getShowroomPresenceRef(roomId) {
  return ref(db, `rooms/${roomId}/showroomConnected`);
}

export function getConnectedRef() {
  return ref(db, '.info/connected');
}

export async function ensureRoomState(roomId) {
  const r = getRoomRef(roomId);
  const snap = await get(r);
  if (!snap.exists()) {
    await set(r, { ...DEFAULT_STATE, updatedAt: Date.now() });
  }
  return r;
}

// ---------- User Account & Saved Character Profile ----------
export function getUserCharacterRef(uid) {
  return ref(db, `users/${uid}/character`);
}

export async function signUpWithEmail(email, password, displayName = '') {
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  const cleanName = displayName.trim().slice(0, 24);
  if (cleanName) {
    await updateProfile(cred.user, { displayName: cleanName });
  }
  return cred.user;
}

export async function signInWithEmail(email, password) {
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  return cred.user;
}

export async function signInWithGoogle() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(auth, provider);
  return cred.user;
}

export async function signOutUser() {
  await signOut(auth);
}

export async function saveUserCharacter(uid, characterConfig) {
  if (!uid) throw new Error('Account required to save character');
  const payload = {
    ...characterConfig,
    updatedAt: Date.now()
  };
  await set(getUserCharacterRef(uid), payload);
  return payload;
}

export async function loadUserCharacter(uid) {
  if (!uid) return null;
  const snap = await get(getUserCharacterRef(uid));
  return snap.exists() ? snap.val() : null;
}

export { update, set, onValue, onDisconnect, onAuthStateChanged };
