/**
 * storage.js — إدارة IndexedDB و LocalStorage والمزامنة السحابية وتسجيل الدخول (Firebase Auth + Firestore)
 * مقرأة ارتقِ
 */

import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  setDoc,
  deleteDoc,
  collection,
  query,
  where,
  onSnapshot,
  serverTimestamp
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json' with { type: 'json' };
import { TASMEE3_TARGET } from './data.js';

const firebaseApp = initializeApp(firebaseConfig);
export const db = getFirestore(firebaseApp, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(firebaseApp);
export const googleAuthProvider = new GoogleAuthProvider();
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });

export const OperationType = Object.freeze({
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write'
});

export function handleFirestoreError(error, operationType, path) {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid || null,
      email: auth.currentUser?.email || null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId || null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email
        })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('يرجى التحقق من اتصال الإنترنت وإعدادات السحابة.');
    }
  }
}
testConnection();

const DB_NAME = 'MaqraaArtaqiDB';
const DB_VERSION = 1;

const LS_KEYS = {
  SETTINGS: 'artaqi_settings',
  LAST_READ: 'artaqi_last_read',
  LAST_AUDIO: 'artaqi_last_audio',
  CURRENT_FACE: 'artaqi_current_face',
  ONBOARDING_DONE: 'artaqi_onboarding_done',
  AUDIO_HIDDEN: 'artaqi_audio_hidden'
};

export const DEFAULT_SETTINGS = {
  theme: 'dark',
  fontSize: 28,
  fontFamily: 'Amiri',
  ornaments: true,
  animations: true,
  audioVolume: 0.9,
  audioSpeed: 1,
  repeatMode: 'none', // none | single | face | range
  audioProvider: 'islamic_network',
  customAudioUrl: '',
  notifyTasmee3Days: true,
  notifyGoal: true,
  notifyAdhkar: true,
  notificationsEnabled: false
};

export const DEFAULT_DAILY_ROUTINE = {
  fajrPrayer: false,
  tilawahDone: false,
  tasmee3Done: false,
  morningAdhkar: false,
  eveningAdhkar: false,
  tadabburDone: false
};

let dbPromise = null;
let cloudUnsubscribes = [];
let activeSyncUid = null;
let syncPromise = null;

function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('المتصفح لا يدعم IndexedDB'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (event) => {
      const idb = event.target.result;
      if (!idb.objectStoreNames.contains('faces')) {
        idb.createObjectStore('faces', { keyPath: 'id' });
      }
      if (!idb.objectStoreNames.contains('adhkar')) {
        idb.createObjectStore('adhkar', { keyPath: 'categoryId' });
      }
      if (!idb.objectStoreNames.contains('favorites')) {
        idb.createObjectStore('favorites', { keyPath: 'id' });
      }
      if (!idb.objectStoreNames.contains('bookmarks')) {
        idb.createObjectStore('bookmarks', { keyPath: 'id' });
      }
      if (!idb.objectStoreNames.contains('notes')) {
        idb.createObjectStore('notes', { keyPath: 'id' });
      }
      if (!idb.objectStoreNames.contains('activity')) {
        idb.createObjectStore('activity', { keyPath: 'date' });
      }
      if (!idb.objectStoreNames.contains('meta')) {
        idb.createObjectStore('meta', { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('فشل فتح قاعدة البيانات المحلية'));
  });
  return dbPromise;
}

async function idbGet(storeName, key) {
  const idb = await openDB();
  return new Promise((resolve, reject) => {
    const tx = idb.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.get(key);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

async function idbGetAll(storeName) {
  const idb = await openDB();
  return new Promise((resolve, reject) => {
    const tx = idb.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

async function idbPut(storeName, value) {
  const idb = await openDB();
  return new Promise((resolve, reject) => {
    const tx = idb.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.put(value);
    req.onsuccess = () => resolve(value);
    req.onerror = () => reject(req.error);
  });
}

async function idbDelete(storeName, key) {
  const idb = await openDB();
  return new Promise((resolve, reject) => {
    const tx = idb.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.delete(key);
    req.onsuccess = () => resolve(true);
    req.onerror = () => reject(req.error);
  });
}

async function idbClear(storeName) {
  const idb = await openDB();
  return new Promise((resolve, reject) => {
    const tx = idb.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.clear();
    req.onsuccess = () => resolve(true);
    req.onerror = () => reject(req.error);
  });
}

/* ---------------- Auth & Cloud Sync Helpers ---------------- */

function getVerifiedUid() {
  const user = auth.currentUser;
  if (!user || !user.uid || user.emailVerified === false) return null;
  return user.uid;
}

function sanitizeId(raw) {
  return String(raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 64);
}

function emitCloudSyncEvent(detail = {}) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('artaqi:cloud-sync', { detail }));
  }
}

function emitCloudWriteError(err) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('artaqi:cloud-write-error', {
        detail: { message: err instanceof Error ? err.message : String(err || '') }
      })
    );
  }
}

function bgCloudSync(promise) {
  return Promise.resolve(promise).catch((err) => {
    emitCloudWriteError(err);
    return null;
  });
}

async function pushProfileToCloud(partial = {}) {
  const uid = getVerifiedUid();
  if (!uid) return;
  const path = `users/${uid}`;
  const user = auth.currentUser;
  const userRef = doc(db, 'users', uid);
  try {
    const snap = await getDoc(userRef);
    const basePayload = {
      uid,
      displayName: String(user?.displayName || 'مستخدم مقرأة ارتقِ').slice(0, 120),
      email: String(user?.email || '').slice(0, 160),
      photoUrl: String(user?.photoURL || '').slice(0, 500),
      currentFaceId: sanitizeId(getCurrentFaceId()) || 'face-1',
      onboardingDone: getOnboardingDone(),
      settings: getSettings(),
      lastRead: getLastRead(),
      lastAudio: getLastAudio(),
      ...partial,
      updatedAt: serverTimestamp()
    };
    if (!snap.exists()) {
      await setDoc(userRef, {
        ...basePayload,
        createdAt: serverTimestamp()
      });
    } else {
      await setDoc(userRef, basePayload, { merge: true });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

async function pushDocToCloud(subcollection, docId, payload) {
  const uid = getVerifiedUid();
  if (!uid) return;
  const safeId = sanitizeId(docId);
  if (!safeId) return;
  const path = `users/${uid}/${subcollection}/${safeId}`;
  try {
    await setDoc(
      doc(db, 'users', uid, subcollection, safeId),
      {
        ...payload,
        userId: uid,
        updatedAt: serverTimestamp()
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

async function deleteDocFromCloud(subcollection, docId) {
  const uid = getVerifiedUid();
  if (!uid) return;
  const safeId = sanitizeId(docId);
  if (!safeId) return;
  const path = `users/${uid}/${subcollection}/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, subcollection, safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function buildFaceCloudPayload(face) {
  return {
    userId: getVerifiedUid(),
    id: sanitizeId(face.id),
    faceNumber: Number(face.faceNumber) || 0,
    title: String(face.title || `الوجه ${face.faceNumber || 1}`).slice(0, 120),
    mushafPage: Number(face.mushafPage) || 2,
    startAyah: Number(face.startAyah) || 1,
    endAyah: Number(face.endAyah) || 1,
    ayahCount: Number(face.ayahCount) || 1,
    target: Number(face.target) || TASMEE3_TARGET,
    count: Math.max(0, Number(face.count) || 0),
    isCustom: Boolean(face.isCustom),
    history: Array.isArray(face.history) ? face.history.slice(-500) : [],
    logs: Array.isArray(face.logs) ? face.logs.slice(0, 200) : []
  };
}

function buildAdhkarCloudPayload(prog) {
  return {
    userId: getVerifiedUid(),
    categoryId: sanitizeId(prog.categoryId),
    counts: prog.counts && typeof prog.counts === 'object' ? prog.counts : {},
    history: Array.isArray(prog.history) ? prog.history.slice(-300) : [],
    completedAt: prog.completedAt ? String(prog.completedAt).slice(0, 64) : null
  };
}

function buildRoutineCloudPayload(act) {
  return {
    userId: getVerifiedUid(),
    date: String(act.date || getTodayDateKey()).slice(0, 10),
    fajrPrayer: Boolean(act.fajrPrayer),
    tilawahDone: Boolean(act.tilawahDone),
    tasmee3Done: Boolean(act.tasmee3Done),
    morningAdhkar: Boolean(act.morningAdhkar),
    eveningAdhkar: Boolean(act.eveningAdhkar),
    tadabburDone: Boolean(act.tadabburDone),
    tasmee3Count: Math.max(0, Number(act.tasmee3Count) || 0),
    adhkarTaps: Math.max(0, Number(act.adhkarTaps) || 0),
    quranActions: Math.max(0, Number(act.quranActions) || 0),
    lastActionLabel: String(act.lastActionLabel || '').slice(0, 200)
  };
}

function detachCloudListeners() {
  cloudUnsubscribes.forEach((unsub) => {
    try {
      unsub();
    } catch {
      // ignore
    }
  });
  cloudUnsubscribes = [];
}

function stripServerTimestamp(data) {
  const copy = { ...data };
  if (copy.updatedAt && typeof copy.updatedAt?.toDate === 'function') {
    copy.updatedAt = copy.updatedAt.toDate().toISOString();
  }
  if (copy.createdAt && typeof copy.createdAt?.toDate === 'function') {
    copy.createdAt = copy.createdAt.toDate().toISOString();
  }
  delete copy.userId;
  return copy;
}

function attachRealtimeCloudListeners(uid) {
  detachCloudListeners();

  const collections = [
    { name: 'faces', store: 'faces', idField: 'id' },
    { name: 'adhkar', store: 'adhkar', idField: 'categoryId' },
    { name: 'favorites', store: 'favorites', idField: 'id' },
    { name: 'bookmarks', store: 'bookmarks', idField: 'id' },
    { name: 'notes', store: 'notes', idField: 'id' },
    { name: 'routine', store: 'activity', idField: 'date' }
  ];

  for (const colCfg of collections) {
    const colPath = `users/${uid}/${colCfg.name}`;
    const q = query(collection(db, 'users', uid, colCfg.name), where('userId', '==', uid));
    const unsub = onSnapshot(
      q,
      async (snapshot) => {
        if (snapshot.metadata.hasPendingWrites) return;
        let changed = false;
        for (const change of snapshot.docChanges()) {
          const raw = change.doc.data();
          const clean = stripServerTimestamp(raw);
          if (change.type === 'removed') {
            await idbDelete(colCfg.store, change.doc.id);
            changed = true;
          } else {
            await idbPut(colCfg.store, clean);
            changed = true;
          }
        }
        if (changed) {
          emitCloudSyncEvent({ source: colCfg.name });
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, colPath);
      }
    );
    cloudUnsubscribes.push(unsub);
  }
}

export async function syncWithCloudOnLogin({ preferLocal = false } = {}) {
  const uid = getVerifiedUid();
  if (!uid) return false;
  if (syncPromise && activeSyncUid === uid && !preferLocal) return syncPromise;

  activeSyncUid = uid;
  syncPromise = (async () => {
    // 1. Profile
    const userRef = doc(db, 'users', uid);
    const userPath = `users/${uid}`;
    let userSnap;
    try {
      userSnap = await getDoc(userRef);
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, userPath);
    }

    if (preferLocal || !userSnap || !userSnap.exists()) {
      await pushProfileToCloud();
    } else {
      const data = userSnap.data();
      if (data.settings && typeof data.settings === 'object') {
        const merged = { ...DEFAULT_SETTINGS, ...data.settings };
        localStorage.setItem(LS_KEYS.SETTINGS, JSON.stringify(merged));
      }
      if (data.lastRead && typeof data.lastRead === 'object') {
        localStorage.setItem(LS_KEYS.LAST_READ, JSON.stringify(data.lastRead));
      }
      if (data.lastAudio && typeof data.lastAudio === 'object') {
        localStorage.setItem(LS_KEYS.LAST_AUDIO, JSON.stringify(data.lastAudio));
      }
      if (data.currentFaceId) {
        localStorage.setItem(LS_KEYS.CURRENT_FACE, String(data.currentFaceId));
      }
      if (typeof data.onboardingDone === 'boolean') {
        localStorage.setItem(LS_KEYS.ONBOARDING_DONE, data.onboardingDone ? '1' : '0');
      }
    }

    // 2. Subcollections smart two-way merge (or preferLocal when importing backup)
    async function mergeSubcollection(subName, storeName, keyField, buildPayload) {
      const colPath = `users/${uid}/${subName}`;
      const q = query(collection(db, 'users', uid, subName), where('userId', '==', uid));
      let snap;
      try {
        snap = await getDocs(q);
      } catch (error) {
        handleFirestoreError(error, OperationType.LIST, colPath);
      }

      const cloudMap = new Map();
      snap.forEach((docSnap) => {
        cloudMap.set(docSnap.id, stripServerTimestamp(docSnap.data()));
      });

      const localItems = await idbGetAll(storeName);
      const localMap = new Map(localItems.map((item) => [item[keyField], item]));

      if (preferLocal) {
        for (const [id] of cloudMap.entries()) {
          if (!localMap.has(id)) {
            await deleteDocFromCloud(subName, id);
          }
        }
        for (const [id, localObj] of localMap.entries()) {
          if (subName === 'faces' && !localObj.isCustom && (localObj.count || 0) === 0 && !cloudMap.has(id)) {
            continue;
          }
          await pushDocToCloud(subName, id, buildPayload(localObj));
        }
        return;
      }

      for (const [id, cloudObj] of cloudMap.entries()) {
        const localObj = localMap.get(id);
        if (!localObj) {
          await idbPut(storeName, cloudObj);
        } else if (subName === 'faces') {
          if ((cloudObj.count || 0) >= (localObj.count || 0)) {
            await idbPut(storeName, cloudObj);
          } else {
            await pushDocToCloud(subName, id, buildPayload(localObj));
          }
        } else {
          const cloudTs = Date.parse(cloudObj.updatedAt || cloudObj.createdAt || '') || 0;
          const localTs = Date.parse(localObj.updatedAt || localObj.createdAt || '') || 0;
          if (cloudTs >= localTs) {
            await idbPut(storeName, cloudObj);
          } else {
            await pushDocToCloud(subName, id, buildPayload(localObj));
          }
        }
      }

      for (const [id, localObj] of localMap.entries()) {
        if (!cloudMap.has(id)) {
          if (subName === 'faces' && !localObj.isCustom && (localObj.count || 0) === 0) {
            continue;
          }
          await pushDocToCloud(subName, id, buildPayload(localObj));
        }
      }
    }

    await mergeSubcollection('faces', 'faces', 'id', buildFaceCloudPayload);
    await mergeSubcollection('adhkar', 'adhkar', 'categoryId', buildAdhkarCloudPayload);
    await mergeSubcollection('routine', 'activity', 'date', buildRoutineCloudPayload);
    await mergeSubcollection('favorites', 'favorites', 'id', (item) => ({
      id: sanitizeId(item.id),
      type: item.type,
      refId: String(item.refId || '').slice(0, 64),
      title: String(item.title || '').slice(0, 160),
      subtitle: String(item.subtitle || '').slice(0, 300),
      extra: item.extra && typeof item.extra === 'object' ? item.extra : {},
      createdAt: String(item.createdAt || new Date().toISOString()).slice(0, 64)
    }));
    await mergeSubcollection('bookmarks', 'bookmarks', 'id', (item) => ({
      id: sanitizeId(item.id),
      ayah: Number(item.ayah) || 1,
      face: Number(item.face) || 1,
      page: Number(item.page) || 2,
      createdAt: String(item.createdAt || new Date().toISOString()).slice(0, 64)
    }));
    await mergeSubcollection('notes', 'notes', 'id', (item) => ({
      id: sanitizeId(item.id),
      title: String(item.title || 'ملاحظة قرآنية').slice(0, 160),
      content: String(item.content || '').slice(0, 4000),
      ayahNumber: item.ayahNumber ? Number(item.ayahNumber) : null,
      faceNumber: item.faceNumber !== null && item.faceNumber !== undefined ? Number(item.faceNumber) : null,
      createdAt: String(item.createdAt || new Date().toISOString()).slice(0, 64)
    }));

    attachRealtimeCloudListeners(uid);
    emitCloudSyncEvent({ source: preferLocal ? 'import-complete' : 'login-complete', uid });
    return true;
  })();

  try {
    return await syncPromise;
  } finally {
    syncPromise = null;
  }
}

export async function signInWithGoogle() {
  const result = await signInWithPopup(auth, googleAuthProvider);
  await syncWithCloudOnLogin();
  return result.user;
}

export async function signOutUser() {
  detachCloudListeners();
  activeSyncUid = null;
  await signOut(auth);
  emitCloudSyncEvent({ source: 'logout' });
}

export function getCurrentAuthUser() {
  return auth.currentUser;
}

export function subscribeAuthState(callback) {
  return onAuthStateChanged(auth, async (user) => {
    if (user && user.emailVerified !== false) {
      try {
        await syncWithCloudOnLogin();
      } catch (err) {
        console.error('Cloud sync failed:', err);
      }
    } else {
      detachCloudListeners();
      activeSyncUid = null;
    }
    callback(user);
  });
}

/* ---------------- LocalStorage Settings & Quick State ---------------- */

export function getSettings() {
  try {
    const raw = localStorage.getItem(LS_KEYS.SETTINGS);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(partial) {
  const merged = { ...getSettings(), ...partial };
  try {
    localStorage.setItem(LS_KEYS.SETTINGS, JSON.stringify(merged));
  } catch {
    // ignore quota error
  }
  bgCloudSync(pushProfileToCloud({ settings: merged }));
  return merged;
}

export function getLastRead() {
  try {
    const raw = localStorage.getItem(LS_KEYS.LAST_READ);
    return raw ? JSON.parse(raw) : { ayah: 1, face: 1, page: 2, updatedAt: null };
  } catch {
    return { ayah: 1, face: 1, page: 2, updatedAt: null };
  }
}

export function saveLastRead({ ayah, face, page }) {
  const payload = {
    ayah: Number(ayah) || 1,
    face: Number(face) || 1,
    page: Number(page) || 2,
    updatedAt: new Date().toISOString()
  };
  try {
    localStorage.setItem(LS_KEYS.LAST_READ, JSON.stringify(payload));
  } catch {
    // ignore
  }
  bgCloudSync(pushProfileToCloud({ lastRead: payload }));
  return payload;
}

export function getLastAudio() {
  try {
    const raw = localStorage.getItem(LS_KEYS.LAST_AUDIO);
    return raw ? JSON.parse(raw) : { ayah: 1, position: 0, updatedAt: null };
  } catch {
    return { ayah: 1, position: 0, updatedAt: null };
  }
}

export function saveLastAudio({ ayah, position }) {
  const payload = {
    ayah: Number(ayah) || 1,
    position: Number(position) || 0,
    updatedAt: new Date().toISOString()
  };
  try {
    localStorage.setItem(LS_KEYS.LAST_AUDIO, JSON.stringify(payload));
  } catch {
    // ignore
  }
  bgCloudSync(pushProfileToCloud({ lastAudio: payload }));
  return payload;
}

export function getCurrentFaceId() {
  try {
    return localStorage.getItem(LS_KEYS.CURRENT_FACE) || 'face-1';
  } catch {
    return 'face-1';
  }
}

export function setCurrentFaceId(faceId) {
  try {
    localStorage.setItem(LS_KEYS.CURRENT_FACE, String(faceId));
  } catch {
    // ignore
  }
  bgCloudSync(pushProfileToCloud({ currentFaceId: sanitizeId(faceId) || 'face-1' }));
}

export function getOnboardingDone() {
  try {
    return localStorage.getItem(LS_KEYS.ONBOARDING_DONE) === '1';
  } catch {
    return false;
  }
}

export function setOnboardingDone(done = true) {
  try {
    localStorage.setItem(LS_KEYS.ONBOARDING_DONE, done ? '1' : '0');
  } catch {
    // ignore
  }
  bgCloudSync(pushProfileToCloud({ onboardingDone: Boolean(done) }));
}

export function getAudioDockHidden() {
  try {
    return localStorage.getItem(LS_KEYS.AUDIO_HIDDEN) === '1';
  } catch {
    return false;
  }
}

export function setAudioDockHidden(hidden) {
  try {
    localStorage.setItem(LS_KEYS.AUDIO_HIDDEN, hidden ? '1' : '0');
  } catch {
    // ignore
  }
}

/* ---------------- Activity Log & Daily Routine ---------------- */

export function getTodayDateKey(d = new Date()) {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export async function getDailyRoutine(dateKey = getTodayDateKey()) {
  const existing = await idbGet('activity', dateKey);
  return {
    date: dateKey,
    ...DEFAULT_DAILY_ROUTINE,
    tasmee3Count: 0,
    adhkarTaps: 0,
    quranActions: 0,
    lastActionLabel: '',
    ...(existing || {})
  };
}

export async function toggleRoutineItem(itemKey, dateKey = getTodayDateKey()) {
  if (!(itemKey in DEFAULT_DAILY_ROUTINE)) {
    throw new Error('عنصر الروتين غير صالح');
  }
  const current = await getDailyRoutine(dateKey);
  current[itemKey] = !Boolean(current[itemKey]);
  current.quranActions = (current.quranActions || 0) + 1;
  current.updatedAt = new Date().toISOString();
  await idbPut('activity', current);
  bgCloudSync(pushDocToCloud('routine', dateKey, buildRoutineCloudPayload(current)));
  return current;
}

export async function logActivity({
  tasmee3Delta = 0,
  adhkarDelta = 0,
  quranDelta = 0,
  label = '',
  autoRoutineFlags = {}
}) {
  const date = getTodayDateKey();
  const existing = await getDailyRoutine(date);

  existing.tasmee3Count = Math.max(0, (existing.tasmee3Count || 0) + tasmee3Delta);
  existing.adhkarTaps = Math.max(0, (existing.adhkarTaps || 0) + adhkarDelta);
  existing.quranActions = Math.max(0, (existing.quranActions || 0) + quranDelta);
  if (tasmee3Delta > 0) existing.tasmee3Done = true;
  if (quranDelta > 0) existing.tilawahDone = true;
  Object.entries(autoRoutineFlags).forEach(([k, v]) => {
    if (k in DEFAULT_DAILY_ROUTINE && v) existing[k] = true;
  });

  if (label) existing.lastActionLabel = label;
  existing.updatedAt = new Date().toISOString();

  await idbPut('activity', existing);
  if (label) {
    await idbPut('meta', {
      key: 'last_activity',
      label,
      timestamp: existing.updatedAt
    });
  }
  bgCloudSync(pushDocToCloud('routine', date, buildRoutineCloudPayload(existing)));
  return existing;
}

export async function getAllActivity() {
  const list = await idbGetAll('activity');
  return list.sort((a, b) => a.date.localeCompare(b.date));
}

export async function getLastActivityMeta() {
  return idbGet('meta', 'last_activity');
}

/* ---------------- Faces & Tasmee3 Counter ---------------- */

export async function ensureFacesInitialized(quranFaces) {
  const existing = await idbGetAll('faces');
  const map = new Map(existing.map((f) => [f.id, f]));
  const promises = [];

  for (const qf of quranFaces) {
    const id = `face-${qf.faceNumber}`;
    if (!map.has(id)) {
      const record = {
        id,
        faceNumber: qf.faceNumber,
        title: `الوجه ${qf.faceNumber}`,
        mushafPage: qf.mushafPage,
        startAyah: qf.startAyah,
        endAyah: qf.endAyah,
        ayahCount: qf.ayahCount,
        target: TASMEE3_TARGET,
        count: 0,
        history: [],
        logs: [],
        isCustom: false,
        updatedAt: null
      };
      promises.push(idbPut('faces', record));
      map.set(id, record);
    }
  }
  if (promises.length > 0) await Promise.all(promises);
  return Array.from(map.values()).sort((a, b) => {
    if (a.isCustom !== b.isCustom) return a.isCustom ? 1 : -1;
    return (a.faceNumber || 0) - (b.faceNumber || 0);
  });
}

export async function getFaceProgress(faceId) {
  return idbGet('faces', faceId);
}

export async function getAllFacesProgress() {
  const list = await idbGetAll('faces');
  return list.sort((a, b) => {
    if (a.isCustom !== b.isCustom) return a.isCustom ? 1 : -1;
    return (a.faceNumber || 0) - (b.faceNumber || 0);
  });
}

export async function recordTasmee3(faceId) {
  const face = await idbGet('faces', faceId);
  if (!face) throw new Error('الوجه غير موجود');

  const now = new Date().toISOString();
  const prevCount = Number(face.count) || 0;
  face.count = prevCount + 1;
  face.history = Array.isArray(face.history) ? face.history : [];
  face.logs = Array.isArray(face.logs) ? face.logs : [];
  face.history.push(prevCount);
  if (face.history.length > 500) face.history.shift();
  face.logs.unshift({
    timestamp: now,
    countAfter: face.count
  });
  if (face.logs.length > 200) face.logs.length = 200;
  face.updatedAt = now;

  await idbPut('faces', face);
  bgCloudSync(pushDocToCloud('faces', face.id, buildFaceCloudPayload(face)));
  await logActivity({
    tasmee3Delta: 1,
    label: `تسميع ${face.title} (${face.count}/${face.target || TASMEE3_TARGET})`
  });

  return face;
}

export async function undoTasmee3(faceId) {
  const face = await idbGet('faces', faceId);
  if (!face) throw new Error('الوجه غير موجود');
  if ((face.count || 0) <= 0) return face;

  face.history = Array.isArray(face.history) ? face.history : [];
  face.logs = Array.isArray(face.logs) ? face.logs : [];

  if (face.history.length > 0) {
    face.count = face.history.pop();
  } else {
    face.count = Math.max(0, face.count - 1);
  }
  if (face.logs.length > 0) face.logs.shift();
  face.updatedAt = new Date().toISOString();

  await idbPut('faces', face);
  bgCloudSync(pushDocToCloud('faces', face.id, buildFaceCloudPayload(face)));
  await logActivity({
    tasmee3Delta: -1,
    label: `تراجع عن تسميع ${face.title}`
  });
  return face;
}

export async function resetFaceTasmee3(faceId) {
  const face = await idbGet('faces', faceId);
  if (!face) throw new Error('الوجه غير موجود');

  face.count = 0;
  face.history = [];
  face.logs = [];
  face.updatedAt = new Date().toISOString();
  await idbPut('faces', face);
  bgCloudSync(pushDocToCloud('faces', face.id, buildFaceCloudPayload(face)));
  return face;
}

export async function createCustomFace({ title, mushafPage, startAyah, endAyah }) {
  const id = `custom-${Date.now()}`;
  const start = Math.max(1, Math.min(286, Number(startAyah) || 1));
  const end = Math.max(start, Math.min(286, Number(endAyah) || start));
  const record = {
    id,
    faceNumber: Number(mushafPage) ? Math.max(0, Math.min(48, Number(mushafPage) - 1)) : 0,
    title: (title || '').trim().slice(0, 120) || `مقطع من الآية ${start} إلى ${end}`,
    mushafPage: Number(mushafPage) || 2,
    startAyah: start,
    endAyah: end,
    ayahCount: end - start + 1,
    target: TASMEE3_TARGET,
    count: 0,
    history: [],
    logs: [],
    isCustom: true,
    updatedAt: new Date().toISOString()
  };
  await idbPut('faces', record);
  bgCloudSync(pushDocToCloud('faces', record.id, buildFaceCloudPayload(record)));
  return record;
}

export async function updateFaceDetails(faceId, { title, startAyah, endAyah, mushafPage }) {
  const face = await idbGet('faces', faceId);
  if (!face) throw new Error('الوجه غير موجود');
  const start = Math.max(1, Math.min(286, Number(startAyah) || face.startAyah));
  const end = Math.max(start, Math.min(286, Number(endAyah) || face.endAyah));
  if (title && title.trim()) face.title = title.trim().slice(0, 120);
  face.startAyah = start;
  face.endAyah = end;
  face.ayahCount = end - start + 1;
  if (mushafPage) face.mushafPage = Number(mushafPage);
  face.updatedAt = new Date().toISOString();
  await idbPut('faces', face);
  bgCloudSync(pushDocToCloud('faces', face.id, buildFaceCloudPayload(face)));
  return face;
}

/* ---------------- Adhkar Progress ---------------- */

export async function getAdhkarCategoryProgress(category) {
  const stored = await idbGet('adhkar', category.id);
  if (stored && stored.counts) {
    for (const item of category.items) {
      if (typeof stored.counts[item.id] !== 'number') {
        stored.counts[item.id] = item.count;
      }
    }
    return stored;
  }

  const counts = {};
  for (const item of category.items) {
    counts[item.id] = item.count;
  }
  return {
    categoryId: category.id,
    counts,
    history: [],
    completedAt: null,
    updatedAt: null
  };
}

export async function getAllAdhkarProgress(categories) {
  const result = {};
  for (const cat of categories) {
    result[cat.id] = await getAdhkarCategoryProgress(cat);
  }
  return result;
}

export async function tapDhikrItem(category, dhikrId) {
  const progress = await getAdhkarCategoryProgress(category);
  const current = progress.counts[dhikrId] ?? 0;
  if (current <= 0) return { progress, justCompletedCategory: false };

  progress.history = Array.isArray(progress.history) ? progress.history : [];
  progress.history.push({ dhikrId, prevRemaining: current });
  if (progress.history.length > 300) progress.history.shift();

  progress.counts[dhikrId] = current - 1;
  progress.updatedAt = new Date().toISOString();

  const allDone = category.items.every((item) => (progress.counts[item.id] ?? item.count) === 0);
  let justCompletedCategory = false;
  if (allDone && !progress.completedAt) {
    progress.completedAt = progress.updatedAt;
    justCompletedCategory = true;
  }

  const autoRoutineFlags = {};
  if (allDone && category.id === 'sabah') autoRoutineFlags.morningAdhkar = true;
  if (allDone && category.id === 'masaa') autoRoutineFlags.eveningAdhkar = true;

  await idbPut('adhkar', progress);
  bgCloudSync(pushDocToCloud('adhkar', category.id, buildAdhkarCloudPayload(progress)));
  await logActivity({
    adhkarDelta: 1,
    label: allDone ? `إتمام ${category.title}` : `ذكر في ${category.title}`,
    autoRoutineFlags
  });

  return { progress, justCompletedCategory };
}

export async function undoDhikrTap(category) {
  const progress = await getAdhkarCategoryProgress(category);
  if (!progress.history || progress.history.length === 0) return progress;

  const last = progress.history.pop();
  progress.counts[last.dhikrId] = last.prevRemaining;
  progress.completedAt = null;
  progress.updatedAt = new Date().toISOString();

  await idbPut('adhkar', progress);
  bgCloudSync(pushDocToCloud('adhkar', category.id, buildAdhkarCloudPayload(progress)));
  await logActivity({ adhkarDelta: -1 });
  return progress;
}

export async function resetAdhkarCategory(category) {
  const counts = {};
  for (const item of category.items) {
    counts[item.id] = item.count;
  }
  const fresh = {
    categoryId: category.id,
    counts,
    history: [],
    completedAt: null,
    updatedAt: new Date().toISOString()
  };
  await idbPut('adhkar', fresh);
  bgCloudSync(pushDocToCloud('adhkar', category.id, buildAdhkarCloudPayload(fresh)));
  return fresh;
}

/* ---------------- Favorites & Bookmarks ---------------- */

export async function getAllFavorites() {
  const list = await idbGetAll('favorites');
  return list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

export async function isFavorite(id) {
  const found = await idbGet('favorites', id);
  return !!found;
}

export async function toggleFavorite(item) {
  const existing = await idbGet('favorites', item.id);
  if (existing) {
    await idbDelete('favorites', item.id);
    bgCloudSync(deleteDocFromCloud('favorites', item.id));
    return false;
  }
  const record = {
    ...item,
    createdAt: new Date().toISOString()
  };
  await idbPut('favorites', record);
  bgCloudSync(
    pushDocToCloud('favorites', record.id, {
      id: sanitizeId(record.id),
      type: record.type,
      refId: String(record.refId || '').slice(0, 64),
      title: String(record.title || '').slice(0, 160),
      subtitle: String(record.subtitle || '').slice(0, 300),
      extra: record.extra && typeof record.extra === 'object' ? record.extra : {},
      createdAt: String(record.createdAt).slice(0, 64)
    })
  );
  return true;
}

export async function removeFavorite(id) {
  await idbDelete('favorites', id);
  bgCloudSync(deleteDocFromCloud('favorites', id));
}

export async function getAllBookmarks() {
  const list = await idbGetAll('bookmarks');
  return list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

export async function toggleBookmark({ ayah, face, page }) {
  const id = `ayah-${ayah}`;
  const existing = await idbGet('bookmarks', id);
  if (existing) {
    await idbDelete('bookmarks', id);
    bgCloudSync(deleteDocFromCloud('bookmarks', id));
    return false;
  }
  const record = {
    id,
    ayah: Number(ayah),
    face: Number(face),
    page: Number(page),
    createdAt: new Date().toISOString()
  };
  await idbPut('bookmarks', record);
  bgCloudSync(pushDocToCloud('bookmarks', record.id, record));
  await logActivity({ quranDelta: 1, label: `علامة مرجعية عند الآية ${ayah}` });
  return true;
}

/* ---------------- Notes ---------------- */

export async function getAllNotes() {
  const list = await idbGetAll('notes');
  return list.sort((a, b) => (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || ''));
}

export async function saveNote({ id, title, content, ayahNumber, faceNumber }) {
  const now = new Date().toISOString();
  const noteId = id || `note-${Date.now()}`;
  const existing = id ? await idbGet('notes', id) : null;
  const note = {
    id: noteId,
    title: (title || '').trim().slice(0, 160) || 'ملاحظة قرآنية',
    content: (content || '').trim().slice(0, 4000),
    ayahNumber: ayahNumber ? Number(ayahNumber) : null,
    faceNumber: faceNumber ? Number(faceNumber) : null,
    createdAt: existing?.createdAt || now,
    updatedAt: now
  };
  await idbPut('notes', note);
  bgCloudSync(
    pushDocToCloud('notes', note.id, {
      id: sanitizeId(note.id),
      title: note.title,
      content: note.content,
      ayahNumber: note.ayahNumber,
      faceNumber: note.faceNumber,
      createdAt: note.createdAt
    })
  );
  await logActivity({
    quranDelta: 1,
    label: `حفظ ملاحظة: ${note.title}`,
    autoRoutineFlags: { tadabburDone: true }
  });
  return note;
}

export async function deleteNote(id) {
  await idbDelete('notes', id);
  bgCloudSync(deleteDocFromCloud('notes', id));
}

/* ---------------- Aggregated Real User Stats ---------------- */

export async function computeUserStats(quranData, adhkarData) {
  const faces = await ensureFacesInitialized(quranData.faces);
  const adhkarProgressMap = await getAllAdhkarProgress(adhkarData.categories);
  const activities = await getAllActivity();
  const lastActivity = await getLastActivityMeta();
  const todayRoutine = await getDailyRoutine(getTodayDateKey());

  const standardFaces = faces.filter((f) => !f.isCustom);
  const facesWorkedOn = faces.filter((f) => (f.count || 0) > 0).length;
  const facesCompleted = standardFaces.filter((f) => (f.count || 0) >= (f.target || TASMEE3_TARGET)).length;
  const totalTasmee3 = faces.reduce((sum, f) => sum + (f.count || 0), 0);
  const totalExtraTasmee3 = faces.reduce(
    (sum, f) => sum + Math.max(0, (f.count || 0) - (f.target || TASMEE3_TARGET)),
    0
  );
  const maxFaceCount = faces.reduce((max, f) => Math.max(max, f.count || 0), 0);
  const maxFacePercent = Math.round((maxFaceCount / TASMEE3_TARGET) * 100);

  const surahMemorizationPercent = Math.round((facesCompleted / quranData.faces.length) * 100);

  let totalAdhkarTarget = 0;
  let totalAdhkarCompletedCount = 0;
  const completedAdhkarCategories = [];

  for (const cat of adhkarData.categories) {
    const prog = adhkarProgressMap[cat.id];
    let catTarget = 0;
    let catDone = 0;
    for (const item of cat.items) {
      const target = item.count;
      const rem = prog ? (prog.counts[item.id] ?? target) : target;
      catTarget += target;
      catDone += Math.max(0, target - rem);
    }
    totalAdhkarTarget += catTarget;
    totalAdhkarCompletedCount += catDone;
    if (catTarget > 0 && catDone >= catTarget) {
      completedAdhkarCategories.push(cat.id);
    }
  }

  const adhkarOverallPercent =
    totalAdhkarTarget > 0 ? Math.round((totalAdhkarCompletedCount / totalAdhkarTarget) * 100) : 0;

  const activeDays = activities.filter(
    (a) =>
      (a.tasmee3Count || 0) > 0 ||
      (a.adhkarTaps || 0) > 0 ||
      (a.quranActions || 0) > 0 ||
      a.fajrPrayer ||
      a.tilawahDone ||
      a.tasmee3Done ||
      a.morningAdhkar ||
      a.eveningAdhkar ||
      a.tadabburDone
  );

  let streakDays = 0;
  if (activeDays.length > 0) {
    const activeSet = new Set(activeDays.map((a) => a.date));
    const cursor = new Date();
    const todayKey = getTodayDateKey(cursor);
    if (!activeSet.has(todayKey)) {
      cursor.setDate(cursor.getDate() - 1);
    }
    while (activeSet.has(getTodayDateKey(cursor))) {
      streakDays += 1;
      cursor.setDate(cursor.getDate() - 1);
    }
  }

  return {
    faces,
    standardFaces,
    facesWorkedOn,
    facesCompleted,
    totalStandardFaces: quranData.faces.length,
    surahMemorizationPercent,
    totalTasmee3,
    totalExtraTasmee3,
    maxFaceCount,
    maxFacePercent,
    adhkarProgressMap,
    totalAdhkarCompletedCount,
    totalAdhkarTarget,
    adhkarOverallPercent,
    completedAdhkarCategories,
    activities,
    todayRoutine,
    activeDaysCount: activeDays.length,
    streakDays,
    lastActivity
  };
}

/* ---------------- Backup, Export, Import & Reset ---------------- */

export async function exportAllData() {
  const payload = {
    app: 'مقرأة ارتقِ',
    version: 3,
    exportedAt: new Date().toISOString(),
    localStorage: {
      settings: getSettings(),
      lastRead: getLastRead(),
      lastAudio: getLastAudio(),
      currentFaceId: getCurrentFaceId(),
      onboardingDone: getOnboardingDone(),
      audioHidden: getAudioDockHidden()
    },
    indexedDB: {
      faces: await idbGetAll('faces'),
      adhkar: await idbGetAll('adhkar'),
      favorites: await idbGetAll('favorites'),
      bookmarks: await idbGetAll('bookmarks'),
      notes: await idbGetAll('notes'),
      activity: await idbGetAll('activity')
    }
  };
  return payload;
}

export async function importAllData(data) {
  if (!data || typeof data !== 'object' || !data.indexedDB) {
    throw new Error('ملف النسخة الاحتياطية غير صالح');
  }

  if (data.localStorage) {
    if (data.localStorage.settings) {
      localStorage.setItem(LS_KEYS.SETTINGS, JSON.stringify({ ...DEFAULT_SETTINGS, ...data.localStorage.settings }));
    }
    if (data.localStorage.lastRead) {
      localStorage.setItem(LS_KEYS.LAST_READ, JSON.stringify(data.localStorage.lastRead));
    }
    if (data.localStorage.lastAudio) {
      localStorage.setItem(LS_KEYS.LAST_AUDIO, JSON.stringify(data.localStorage.lastAudio));
    }
    if (data.localStorage.currentFaceId) {
      localStorage.setItem(LS_KEYS.CURRENT_FACE, String(data.localStorage.currentFaceId));
    }
    if (typeof data.localStorage.onboardingDone === 'boolean') {
      localStorage.setItem(LS_KEYS.ONBOARDING_DONE, data.localStorage.onboardingDone ? '1' : '0');
    }
    if (typeof data.localStorage.audioHidden === 'boolean') {
      localStorage.setItem(LS_KEYS.AUDIO_HIDDEN, data.localStorage.audioHidden ? '1' : '0');
    }
  }

  const stores = ['faces', 'adhkar', 'favorites', 'bookmarks', 'notes', 'activity'];
  for (const storeName of stores) {
    const items = data.indexedDB[storeName];
    if (Array.isArray(items)) {
      await idbClear(storeName);
      for (const item of items) {
        await idbPut(storeName, item);
      }
    }
  }

  if (getVerifiedUid()) {
    await syncWithCloudOnLogin({ preferLocal: true });
  }
  return true;
}

export async function createLocalBackupSnapshot() {
  const snapshot = await exportAllData();
  await idbPut('meta', {
    key: 'backup_snapshot',
    snapshot,
    savedAt: snapshot.exportedAt
  });
  return snapshot.exportedAt;
}

export async function getLocalBackupInfo() {
  return idbGet('meta', 'backup_snapshot');
}

export async function restoreLocalBackupSnapshot() {
  const record = await idbGet('meta', 'backup_snapshot');
  if (!record || !record.snapshot) {
    throw new Error('لا توجد نسخة احتياطية محفوظة محليًا');
  }
  await importAllData(record.snapshot);
  return record.savedAt;
}

export async function resetAllAppData() {
  const uid = getVerifiedUid();
  if (uid) {
    detachCloudListeners();
    const subcollections = ['faces', 'adhkar', 'favorites', 'bookmarks', 'notes', 'routine'];
    for (const subName of subcollections) {
      const colPath = `users/${uid}/${subName}`;
      try {
        const snap = await getDocs(query(collection(db, 'users', uid, subName), where('userId', '==', uid)));
        await Promise.all(snap.docs.map((d) => deleteDocFromCloud(subName, d.id)));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, colPath);
      }
    }
    await pushProfileToCloud({
      currentFaceId: 'face-1',
      onboardingDone: false,
      settings: { ...DEFAULT_SETTINGS },
      lastRead: { ayah: 1, face: 1, page: 2, updatedAt: null },
      lastAudio: { ayah: 1, position: 0, updatedAt: null }
    });
  }

  const stores = ['faces', 'adhkar', 'favorites', 'bookmarks', 'notes', 'activity', 'meta'];
  for (const storeName of stores) {
    await idbClear(storeName);
  }
  localStorage.removeItem(LS_KEYS.SETTINGS);
  localStorage.removeItem(LS_KEYS.LAST_READ);
  localStorage.removeItem(LS_KEYS.LAST_AUDIO);
  localStorage.removeItem(LS_KEYS.CURRENT_FACE);
  localStorage.removeItem(LS_KEYS.ONBOARDING_DONE);
  localStorage.removeItem(LS_KEYS.AUDIO_HIDDEN);
  localStorage.removeItem('artaqi_sidebar_collapsed');

  if (uid) {
    attachRealtimeCloudListeners(uid);
  }
  return true;
}
