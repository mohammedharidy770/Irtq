/**
 * storage.js — إدارة IndexedDB و LocalStorage والمزامنة السحابية وتسجيل الدخول (Firebase Auth + Firestore)
 * مقرأة ارتقِ — يدعم المصحف الشريف كاملًا (١١٤ سورة · ٦٠٤ صفحات) مع التوافق الكامل مع بيانات سورة البقرة السابقة
 */

import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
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
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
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

// Avoid eager server ping on every page load to keep navigation instantaneous.

const DB_NAME = 'MaqraaArtaqiDB';
const DB_VERSION = 1;

const LS_KEYS = {
  SETTINGS: 'artaqi_settings',
  LAST_READ: 'artaqi_last_read',
  LAST_AUDIO: 'artaqi_last_audio',
  CURRENT_FACE: 'artaqi_current_face',
  CURRENT_SURAH: 'artaqi_current_surah',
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
  notificationsEnabled: false,
  prayerLocation: null,
  khatmaDailyPages: 2,
  khatmaCompletedPages: 0,
  khatmaTodayDate: '',
  khatmaTodayPages: 0,
  khatmaNumber: 1
};

export const DEFAULT_DAILY_ROUTINE = {
  fajrPrayer: false,
  dhuhrPrayer: false,
  asrPrayer: false,
  maghribPrayer: false,
  ishaPrayer: false,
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

export function inferSurahFromFaceId(faceId) {
  const s = String(faceId || '');
  const m = s.match(/^s(\d+)-f\d+$/);
  if (m) return Math.max(1, Math.min(114, Number(m[1])));
  if (/^face-\d+$/.test(s)) return 2;
  return null;
}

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

const idbAllCache = new Map();

function invalidateStoreCache(storeName) {
  idbAllCache.delete(storeName);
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
  if (idbAllCache.has(storeName)) {
    return idbAllCache.get(storeName);
  }
  const p = openDB().then(
    (idb) =>
      new Promise((resolve, reject) => {
        const tx = idb.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const req = store.getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      })
  ).catch((err) => {
    idbAllCache.delete(storeName);
    throw err;
  });
  idbAllCache.set(storeName, p);
  return p;
}

async function idbPut(storeName, value) {
  invalidateStoreCache(storeName);
  const idb = await openDB();
  return new Promise((resolve, reject) => {
    const tx = idb.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.put(value);
    req.onsuccess = () => resolve(value);
    req.onerror = () => reject(req.error);
  });
}

async function idbPutMany(storeName, values) {
  if (!values || !values.length) return [];
  invalidateStoreCache(storeName);
  const idb = await openDB();
  return new Promise((resolve, reject) => {
    const tx = idb.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    for (const val of values) {
      store.put(val);
    }
    tx.oncomplete = () => resolve(values);
    tx.onerror = () => reject(tx.error);
  });
}

async function idbDelete(storeName, key) {
  invalidateStoreCache(storeName);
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
  invalidateStoreCache(storeName);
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
      currentSurah: getCurrentSurahNumber(),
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
  const inferredSurah = Number(face.surahNumber) || inferSurahFromFaceId(face.id) || 2;
  const payload = {
    userId: getVerifiedUid(),
    id: sanitizeId(face.id),
    surahNumber: Math.max(0, Math.min(114, inferredSurah)),
    faceNumber: Math.max(0, Math.min(604, Number(face.faceNumber) || 0)),
    title: String(face.title || `الوجه ${face.faceNumber || 1}`).slice(0, 120),
    mushafPage: Math.max(1, Math.min(604, Number(face.mushafPage) || 2)),
    startAyah: Math.max(1, Math.min(286, Number(face.startAyah) || 1)),
    endAyah: Math.max(1, Math.min(286, Number(face.endAyah) || 1)),
    ayahCount: Math.max(1, Math.min(286, Number(face.ayahCount) || 1)),
    target: Math.max(1, Math.min(500, Number(face.target) || TASMEE3_TARGET)),
    count: Math.min(100000, Math.max(0, Number(face.count) || 0)),
    isCustom: Boolean(face.isCustom),
    history: Array.isArray(face.history) ? face.history.slice(-500) : [],
    logs: Array.isArray(face.logs) ? face.logs.slice(0, 200) : []
  };
  if (face.globalStart >= 1 && face.globalStart <= 6236) {
    payload.globalStart = Number(face.globalStart);
  }
  if (face.globalEnd >= 1 && face.globalEnd <= 6236) {
    payload.globalEnd = Number(face.globalEnd);
  }
  return payload;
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
    dhuhrPrayer: Boolean(act.dhuhrPrayer),
    asrPrayer: Boolean(act.asrPrayer),
    maghribPrayer: Boolean(act.maghribPrayer),
    ishaPrayer: Boolean(act.ishaPrayer),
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
          if (colCfg.idField && !clean[colCfg.idField]) {
            clean[colCfg.idField] = change.doc.id;
          }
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
        const localCurrent = getSettings();
        const localTs = Date.parse(localCurrent.settingsUpdatedAt || '') || 0;
        const cloudTs = Date.parse(data.settings.settingsUpdatedAt || '') || 0;
        if (!localTs || cloudTs >= localTs) {
          const merged = { ...DEFAULT_SETTINGS, ...data.settings };
          localStorage.setItem(LS_KEYS.SETTINGS, JSON.stringify(merged));
        } else {
          bgCloudSync(pushProfileToCloud({ settings: localCurrent }));
        }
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
      if (data.currentSurah >= 1 && data.currentSurah <= 114) {
        localStorage.setItem(LS_KEYS.CURRENT_SURAH, String(data.currentSurah));
      }
      if (typeof data.onboardingDone === 'boolean') {
        localStorage.setItem(LS_KEYS.ONBOARDING_DONE, data.onboardingDone ? '1' : '0');
      }
    }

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
        const clean = stripServerTimestamp(docSnap.data());
        if (keyField && !clean[keyField]) clean[keyField] = docSnap.id;
        cloudMap.set(docSnap.id, clean);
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
      type: ['ayah', 'face', 'dhikr'].includes(item.type) ? item.type : 'ayah',
      refId: String(item.refId || '').slice(0, 64),
      title: String(item.title || 'عنصر مفضل').slice(0, 160),
      subtitle: String(item.subtitle || '').slice(0, 300),
      extra: item.extra && typeof item.extra === 'object' ? item.extra : {},
      createdAt: String(item.createdAt || new Date().toISOString()).slice(0, 64)
    }));
    await mergeSubcollection('bookmarks', 'bookmarks', 'id', (item) => {
      const payload = {
        id: sanitizeId(item.id),
        surahNumber: Math.max(1, Math.min(114, Number(item.surahNumber) || 2)),
        ayah: Math.max(1, Math.min(286, Number(item.ayah) || 1)),
        face: Math.max(1, Math.min(604, Number(item.face) || 1)),
        page: Math.max(1, Math.min(604, Number(item.page) || 2)),
        createdAt: String(item.createdAt || new Date().toISOString()).slice(0, 64)
      };
      if (item.globalAyah >= 1 && item.globalAyah <= 6236) {
        payload.globalAyah = Number(item.globalAyah);
      }
      return payload;
    });
    await mergeSubcollection('notes', 'notes', 'id', (item) => ({
      id: sanitizeId(item.id),
      title: String(item.title || 'ملاحظة قرآنية').slice(0, 160),
      content: String(item.content || '—').slice(0, 4000),
      surahNumber: item.surahNumber ? Math.max(1, Math.min(114, Number(item.surahNumber))) : null,
      ayahNumber: item.ayahNumber ? Math.max(1, Math.min(286, Number(item.ayahNumber))) : null,
      faceNumber:
        item.faceNumber !== null && item.faceNumber !== undefined
          ? Math.max(0, Math.min(604, Number(item.faceNumber)))
          : null,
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
  const merged = {
    ...getSettings(),
    ...partial,
    settingsUpdatedAt: new Date().toISOString()
  };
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
    if (!raw) return { surahNumber: 2, ayah: 1, face: 1, page: 2, updatedAt: null };
    const parsed = JSON.parse(raw);
    return {
      surahNumber: Math.max(1, Math.min(114, Number(parsed.surahNumber) || 2)),
      ayah: Math.max(1, Number(parsed.ayah) || 1),
      face: Math.max(1, Number(parsed.face) || 1),
      page: Math.max(1, Math.min(604, Number(parsed.page) || 2)),
      globalNumber: parsed.globalNumber ? Number(parsed.globalNumber) : null,
      updatedAt: parsed.updatedAt || null
    };
  } catch {
    return { surahNumber: 2, ayah: 1, face: 1, page: 2, updatedAt: null };
  }
}

export function saveLastRead({ surahNumber = 2, ayah, globalNumber = null, face, page }) {
  const payload = {
    surahNumber: Math.max(1, Math.min(114, Number(surahNumber) || 2)),
    ayah: Math.max(1, Number(ayah) || 1),
    face: Math.max(1, Number(face) || 1),
    page: Math.max(1, Math.min(604, Number(page) || 1)),
    globalNumber: globalNumber ? Number(globalNumber) : null,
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
    if (!raw) return { surahNumber: 2, ayah: 1, position: 0, providerId: null, updatedAt: null };
    const parsed = JSON.parse(raw);
    return {
      surahNumber: Math.max(1, Math.min(114, Number(parsed.surahNumber) || 2)),
      ayah: Math.max(1, Number(parsed.ayah) || 1),
      globalNumber: parsed.globalNumber ? Number(parsed.globalNumber) : null,
      providerId: parsed.providerId || null,
      position: Number(parsed.position) || 0,
      updatedAt: parsed.updatedAt || null
    };
  } catch {
    return { surahNumber: 2, ayah: 1, position: 0, providerId: null, updatedAt: null };
  }
}

export function saveLastAudio({ surahNumber = 2, ayah, globalNumber = null, providerId = null, position }) {
  const payload = {
    surahNumber: Math.max(1, Math.min(114, Number(surahNumber) || 2)),
    ayah: Math.max(1, Number(ayah) || 1),
    globalNumber: globalNumber ? Number(globalNumber) : null,
    providerId: providerId || null,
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
  const val = String(faceId || 'face-1');
  const inferredSurah = inferSurahFromFaceId(val);
  try {
    localStorage.setItem(LS_KEYS.CURRENT_FACE, val);
    if (inferredSurah) localStorage.setItem(LS_KEYS.CURRENT_SURAH, String(inferredSurah));
  } catch {
    // ignore
  }
  const patch = { currentFaceId: sanitizeId(val) || 'face-1' };
  if (inferredSurah) patch.currentSurah = inferredSurah;
  bgCloudSync(pushProfileToCloud(patch));
}

export function getCurrentSurahNumber() {
  try {
    const raw = localStorage.getItem(LS_KEYS.CURRENT_SURAH);
    if (raw) {
      const n = Number(raw);
      if (n >= 1 && n <= 114) return n;
    }
    const inferred = inferSurahFromFaceId(getCurrentFaceId());
    return inferred || 2;
  } catch {
    return 2;
  }
}

export function setCurrentSurahNumber(surahNumber) {
  const num = Math.max(1, Math.min(114, Number(surahNumber) || 2));
  try {
    localStorage.setItem(LS_KEYS.CURRENT_SURAH, String(num));
  } catch {
    // ignore
  }
  bgCloudSync(pushProfileToCloud({ currentSurah: num }));
  return num;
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

const ROUTINE_ACTION_LABELS = {
  fajrPrayer: 'أداء صلاة الفجر',
  dhuhrPrayer: 'أداء صلاة الظهر',
  asrPrayer: 'أداء صلاة العصر',
  maghribPrayer: 'أداء صلاة المغرب',
  ishaPrayer: 'أداء صلاة العشاء',
  tilawahDone: 'إتمام ورد التلاوة',
  tasmee3Done: 'إتمام ورد التسميع',
  morningAdhkar: 'إتمام أذكار الصباح',
  eveningAdhkar: 'إتمام أذكار المساء',
  tadabburDone: 'تدوين تدبر آية'
};

export async function toggleRoutineItem(itemKey, dateKey = getTodayDateKey()) {
  if (!(itemKey in DEFAULT_DAILY_ROUTINE)) {
    throw new Error('عنصر الروتين غير صالح');
  }
  const current = await getDailyRoutine(dateKey);
  const nextVal = !Boolean(current[itemKey]);
  current[itemKey] = nextVal;
  current.quranActions = (current.quranActions || 0) + 1;
  current.updatedAt = new Date().toISOString();
  if (nextVal && ROUTINE_ACTION_LABELS[itemKey]) {
    current.lastActionLabel = ROUTINE_ACTION_LABELS[itemKey];
  }
  await idbPut('activity', current);
  if (nextVal && dateKey === getTodayDateKey() && ROUTINE_ACTION_LABELS[itemKey]) {
    await idbPut('meta', {
      key: 'last_activity',
      label: ROUTINE_ACTION_LABELS[itemKey],
      timestamp: current.updatedAt
    });
  }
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
  return [...list].sort((a, b) => String(a?.date || '').localeCompare(String(b?.date || '')));
}

export async function getLastActivityMeta() {
  return idbGet('meta', 'last_activity');
}

/* ---------------- Faces & Tasmee3 Counter ---------------- */

export function buildStandardFaceId(surahNumber, faceNumber) {
  const s = Number(surahNumber) || 2;
  const f = Number(faceNumber) || 1;
  return s === 2 ? `face-${f}` : `s${s}-f${f}`;
}

export async function ensureFacesInitialized(quranFaces, surahNumber = 2, surahShortName = '') {
  const sNum = Math.max(1, Math.min(114, Number(surahNumber) || 2));
  const existing = await idbGetAll('faces');
  const map = new Map(existing.map((f) => [f.id, f]));
  const toWrite = [];

  for (const qf of quranFaces) {
    const fSurah = Number(qf.surahNumber) || sNum;
    const id = buildStandardFaceId(fSurah, qf.faceNumber);
    const existingRec = map.get(id);
    if (!existingRec) {
      const title =
        fSurah === 2
          ? `الوجه ${qf.faceNumber}`
          : surahShortName
          ? `${surahShortName} · الوجه ${qf.faceNumber}`
          : `سورة ${fSurah} · الوجه ${qf.faceNumber}`;
      const record = {
        id,
        surahNumber: fSurah,
        faceNumber: qf.faceNumber,
        title: title.slice(0, 120),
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
      toWrite.push(record);
      map.set(id, record);
    } else if (!existingRec.surahNumber) {
      existingRec.surahNumber = fSurah;
      toWrite.push(existingRec);
    }
  }
  if (toWrite.length > 0) await idbPutMany('faces', toWrite);

  return Array.from(map.values())
    .filter((f) => {
      const fSurah = Number(f.surahNumber) || inferSurahFromFaceId(f.id) || 2;
      return fSurah === sNum || (f.isCustom && fSurah === sNum);
    })
    .sort((a, b) => {
      if (a.isCustom !== b.isCustom) return a.isCustom ? 1 : -1;
      return (a.faceNumber || 0) - (b.faceNumber || 0);
    });
}

export async function getFaceProgress(faceId) {
  return idbGet('faces', faceId);
}

export async function getAllFacesProgress(surahNumber = null) {
  const list = await idbGetAll('faces');
  const filtered =
    surahNumber === null
      ? list
      : list.filter((f) => (Number(f.surahNumber) || inferSurahFromFaceId(f.id) || 2) === Number(surahNumber));
  return filtered.sort((a, b) => {
    if (a.isCustom !== b.isCustom) return a.isCustom ? 1 : -1;
    const sa = Number(a.surahNumber) || inferSurahFromFaceId(a.id) || 2;
    const sb = Number(b.surahNumber) || inferSurahFromFaceId(b.id) || 2;
    if (sa !== sb) return sa - sb;
    return (a.faceNumber || 0) - (b.faceNumber || 0);
  });
}

export async function recordTasmee3(faceId) {
  const face = await idbGet('faces', faceId);
  if (!face) throw new Error('الوجه غير موجود');

  const now = new Date().toISOString();
  const prevCount = Number(face.count) || 0;
  face.surahNumber = Number(face.surahNumber) || inferSurahFromFaceId(face.id) || 2;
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

export async function createCustomFace({ title, surahNumber = 2, mushafPage, startAyah, endAyah, maxAyah = 286 }) {
  const id = `custom-${Date.now()}`;
  const sNum = Math.max(1, Math.min(114, Number(surahNumber) || 2));
  const upperAyah = Math.max(1, Math.min(286, Number(maxAyah) || 286));
  const start = Math.max(1, Math.min(upperAyah, Number(startAyah) || 1));
  const end = Math.max(start, Math.min(upperAyah, Number(endAyah) || start));
  const page = Math.max(1, Math.min(604, Number(mushafPage) || 1));
  const record = {
    id,
    surahNumber: sNum,
    faceNumber: page,
    title: (title || '').trim().slice(0, 120) || `مقطع من الآية ${start} إلى ${end}`,
    mushafPage: page,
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

export async function updateFaceDetails(faceId, { title, surahNumber, startAyah, endAyah, mushafPage, maxAyah = 286 }) {
  const face = await idbGet('faces', faceId);
  if (!face) throw new Error('الوجه غير موجود');
  const upperAyah = Math.max(1, Math.min(286, Number(maxAyah) || 286));
  const start = Math.max(1, Math.min(upperAyah, Number(startAyah) || face.startAyah));
  const end = Math.max(start, Math.min(upperAyah, Number(endAyah) || face.endAyah));
  if (title && title.trim()) face.title = title.trim().slice(0, 120);
  if (surahNumber) face.surahNumber = Math.max(1, Math.min(114, Number(surahNumber)));
  face.startAyah = start;
  face.endAyah = end;
  face.ayahCount = end - start + 1;
  if (mushafPage) face.mushafPage = Math.max(1, Math.min(604, Number(mushafPage)));
  face.updatedAt = new Date().toISOString();
  await idbPut('faces', face);
  bgCloudSync(pushDocToCloud('faces', face.id, buildFaceCloudPayload(face)));
  return face;
}

export async function markFaceReviewed(faceId) {
  const face = await idbGet('faces', faceId);
  if (!face) throw new Error('الوجه غير موجود');

  const now = new Date().toISOString();
  face.logs = Array.isArray(face.logs) ? face.logs : [];
  face.logs.unshift({
    timestamp: now,
    countAfter: face.count || 0,
    reviewed: true
  });
  if (face.logs.length > 200) face.logs.length = 200;
  face.updatedAt = now;

  await idbPut('faces', face);
  bgCloudSync(pushDocToCloud('faces', face.id, buildFaceCloudPayload(face)));
  await logActivity({
    quranDelta: 1,
    label: `مراجعة: ${face.title}`
  });
  return face;
}

/* ---------------- Khatma Plan & Offline Audio Cache ---------------- */

export function getNormalizedKhatmaSettings(settingsInput = null) {
  const s = settingsInput || getSettings();
  const todayKey = getTodayDateKey();
  const isToday = s.khatmaTodayDate === todayKey;
  return {
    dailyTargetPages: Math.max(1, Math.min(40, Number(s.khatmaDailyPages) || 2)),
    pagesDone: Math.max(0, Math.min(604, Number(s.khatmaCompletedPages) || 0)),
    todayPagesDone: isToday ? Math.max(0, Number(s.khatmaTodayPages) || 0) : 0,
    khatmaNumber: Math.max(1, Number(s.khatmaNumber) || 1)
  };
}

export async function logKhatmaPagesDelta(deltaPages = 1) {
  const s = getSettings();
  const todayKey = getTodayDateKey();
  const prev = getNormalizedKhatmaSettings(s);
  const delta = Number(deltaPages) || 0;
  const nextDone = Math.max(0, Math.min(604, prev.pagesDone + delta));
  const nextToday = Math.max(0, prev.todayPagesDone + delta);

  const updated = saveSettings({
    khatmaCompletedPages: nextDone,
    khatmaTodayDate: todayKey,
    khatmaTodayPages: nextToday
  });
  await logActivity({
    quranDelta: delta > 0 ? 1 : 0,
    label: delta > 0 ? `ورد الختمة: صفحة ${nextDone} من ٦٠٤` : `تعديل ورد الختمة (${nextDone}/٦٠٤)`,
    autoRoutineFlags: delta > 0 ? { tilawahDone: true } : {}
  });
  return updated;
}

export function startNextKhatmaCycle() {
  const s = getSettings();
  const prevNum = Math.max(1, Number(s.khatmaNumber) || 1);
  return saveSettings({
    khatmaCompletedPages: 0,
    khatmaTodayDate: getTodayDateKey(),
    khatmaTodayPages: 0,
    khatmaNumber: prevNum + 1
  });
}

export const OFFLINE_AUDIO_CACHE_NAME = 'maqraa-audio-offline-v1';
const OFFLINE_AUDIO_LS_KEY = 'artaqi_offline_audio_packs';

function readOfflineAudioIndex() {
  try {
    const raw = localStorage.getItem(OFFLINE_AUDIO_LS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeOfflineAudioIndex(mapObj) {
  try {
    localStorage.setItem(OFFLINE_AUDIO_LS_KEY, JSON.stringify(mapObj));
  } catch {
    // ignore storage quota warning
  }
}

export function getOfflinePackKey(surahNumber, providerId) {
  return `${String(providerId || 'islamic_network')}:s${Number(surahNumber) || 1}`;
}

export function listOfflineAudioPacks() {
  const idx = readOfflineAudioIndex();
  return Object.values(idx).sort((a, b) => (b.savedAt || '').localeCompare(a.savedAt || ''));
}

export async function isSurahAudioOffline(surahNumber, providerId) {
  const key = getOfflinePackKey(surahNumber, providerId);
  const idx = readOfflineAudioIndex();
  const rec = idx[key];
  if (!rec || !Array.isArray(rec.urls) || !rec.urls.length) return false;
  if (typeof caches === 'undefined') return false;
  try {
    const cache = await caches.open(OFFLINE_AUDIO_CACHE_NAME);
    const firstMatch = await cache.match(rec.urls[0]);
    if (!firstMatch) {
      delete idx[key];
      writeOfflineAudioIndex(idx);
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export async function downloadSurahAudioOffline({
  surahNumber,
  surahName,
  providerId,
  reciterName,
  urls = [],
  onProgress = null,
  signal = null
}) {
  if (typeof caches === 'undefined') {
    throw new Error('المتصفح الحالي لا يدعم التخزين الصوتي بدون إنترنت');
  }
  const cleanUrls = Array.from(new Set(urls.filter(Boolean)));
  if (!cleanUrls.length) {
    throw new Error('لا توجد ملفات صوتية متاحة للتنزيل');
  }

  try {
    await navigator.storage?.persist?.();
  } catch {
    // non-fatal
  }

  const cache = await caches.open(OFFLINE_AUDIO_CACHE_NAME);
  let totalBytes = 0;
  let completed = 0;

  for (const url of cleanUrls) {
    if (signal?.aborted) {
      throw new DOMException('تم إلغاء التنزيل', 'AbortError');
    }
    const existing = await cache.match(url);
    if (existing) {
      const lenHeader = Number(existing.headers.get('Content-Length'));
      totalBytes += Number.isFinite(lenHeader) && lenHeader > 0 ? lenHeader : (await existing.clone().blob()).size;
      completed += 1;
      onProgress?.({ completed, total: cleanUrls.length, bytes: totalBytes });
      continue;
    }

    const res = await fetch(url, { mode: 'cors', signal });
    if (!res.ok) {
      throw new Error(`تعذر تنزيل المقطع (${res.status})`);
    }
    const blob = await res.blob();
    totalBytes += blob.size;
    const headers = new Headers({
      'Content-Type': res.headers.get('Content-Type') || 'audio/mpeg',
      'Content-Length': String(blob.size),
      'Accept-Ranges': 'bytes'
    });
    await cache.put(url, new Response(blob, { status: 200, statusText: 'OK', headers }));
    completed += 1;
    onProgress?.({ completed, total: cleanUrls.length, bytes: totalBytes });
  }

  const idx = readOfflineAudioIndex();
  const key = getOfflinePackKey(surahNumber, providerId);
  idx[key] = {
    key,
    surahNumber: Number(surahNumber),
    surahName: String(surahName || `سورة ${surahNumber}`),
    providerId: String(providerId),
    reciterName: String(reciterName || providerId),
    urls: cleanUrls,
    fileCount: cleanUrls.length,
    totalBytes,
    savedAt: new Date().toISOString()
  };
  writeOfflineAudioIndex(idx);
  return idx[key];
}

export async function removeOfflineAudioPack(surahNumber, providerId) {
  const key = getOfflinePackKey(surahNumber, providerId);
  const idx = readOfflineAudioIndex();
  const rec = idx[key];
  if (rec && Array.isArray(rec.urls) && typeof caches !== 'undefined') {
    const cache = await caches.open(OFFLINE_AUDIO_CACHE_NAME);
    // Only delete URLs not referenced by any other pack
    const otherUrls = new Set();
    for (const [k, v] of Object.entries(idx)) {
      if (k !== key && Array.isArray(v?.urls)) {
        v.urls.forEach((u) => otherUrls.add(u));
      }
    }
    await Promise.all(
      rec.urls
        .filter((u) => !otherUrls.has(u))
        .map((u) => cache.delete(u).catch(() => false))
    );
  }
  delete idx[key];
  writeOfflineAudioIndex(idx);
  return true;
}

export async function clearAllOfflineAudio() {
  if (typeof caches !== 'undefined') {
    await caches.delete(OFFLINE_AUDIO_CACHE_NAME).catch(() => false);
  }
  writeOfflineAudioIndex({});
  return true;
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
      type: ['ayah', 'face', 'dhikr'].includes(record.type) ? record.type : 'ayah',
      refId: String(record.refId || '').slice(0, 64),
      title: String(record.title || 'عنصر مفضل').slice(0, 160),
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

export function buildBookmarkId(surahNumber, ayah) {
  const s = Number(surahNumber) || 2;
  const a = Number(ayah) || 1;
  return s === 2 ? `ayah-${a}` : `s${s}-a${a}`;
}

export async function toggleBookmark({ surahNumber = 2, ayah, globalNumber = null, face, page }) {
  const sNum = Math.max(1, Math.min(114, Number(surahNumber) || 2));
  const id = buildBookmarkId(sNum, ayah);
  const existing = await idbGet('bookmarks', id);
  if (existing) {
    await idbDelete('bookmarks', id);
    bgCloudSync(deleteDocFromCloud('bookmarks', id));
    return false;
  }
  const record = {
    id,
    surahNumber: sNum,
    ayah: Math.max(1, Math.min(286, Number(ayah) || 1)),
    face: Math.max(1, Math.min(604, Number(face) || 1)),
    page: Math.max(1, Math.min(604, Number(page) || 1)),
    createdAt: new Date().toISOString()
  };
  if (globalNumber >= 1 && globalNumber <= 6236) {
    record.globalAyah = Number(globalNumber);
  }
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

export async function saveNote({ id, title, content, surahNumber = null, ayahNumber, faceNumber }) {
  const now = new Date().toISOString();
  const noteId = id || `note-${Date.now()}`;
  const existing = id ? await idbGet('notes', id) : null;
  const parsedSurah = surahNumber ? Math.max(1, Math.min(114, Number(surahNumber))) : null;
  const note = {
    id: noteId,
    title: (title || '').trim().slice(0, 160) || 'ملاحظة قرآنية',
    content: (content || '').trim().slice(0, 4000) || '—',
    surahNumber: parsedSurah,
    ayahNumber: ayahNumber ? Math.max(1, Math.min(286, Number(ayahNumber))) : null,
    faceNumber:
      faceNumber !== '' && faceNumber !== null && faceNumber !== undefined
        ? Math.max(0, Math.min(604, Number(faceNumber)))
        : null,
    createdAt: existing?.createdAt || now,
    updatedAt: now
  };
  await idbPut('notes', note);
  bgCloudSync(
    pushDocToCloud('notes', note.id, {
      id: sanitizeId(note.id),
      title: note.title,
      content: note.content,
      surahNumber: note.surahNumber,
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

export async function computeUserStats(quranOrMeta, adhkarData, activeSurahBundle = null) {
  const activeBundle = activeSurahBundle || (quranOrMeta?.faces ? quranOrMeta : null);
  const activeSurahNum = activeBundle?.surah?.number || 2;
  const activeSurahShort = activeBundle?.surah?.shortName || '';
  const activeFacesInput = activeBundle?.faces || [];

  const activeSurahFaces = activeFacesInput.length
    ? await ensureFacesInitialized(activeFacesInput, activeSurahNum, activeSurahShort)
    : [];

  const allFaces = await getAllFacesProgress();
  const adhkarProgressMap = await getAllAdhkarProgress(adhkarData.categories);
  const activities = await getAllActivity();
  const lastActivity = await getLastActivityMeta();
  const todayRoutine = await getDailyRoutine(getTodayDateKey());

  // Active Surah progress
  const standardFaces = activeSurahFaces.filter((f) => !f.isCustom);
  const facesWorkedOn = activeSurahFaces.filter((f) => (f.count || 0) > 0).length;
  const facesCompleted = standardFaces.filter((f) => (f.count || 0) >= (f.target || TASMEE3_TARGET)).length;
  const totalSurahFaces = Math.max(1, activeFacesInput.length || standardFaces.length || 1);
  const surahMemorizationPercent = Math.round((facesCompleted / totalSurahFaces) * 100);

  // Quran-wide totals across all stored faces & pages
  const allStandardFaces = allFaces.filter((f) => !f.isCustom);
  const allWorkedFaces = allFaces.filter((f) => (f.count || 0) > 0);
  const completedPagesSet = new Set();
  const completedBySurah = new Map();

  for (const f of allStandardFaces) {
    if ((f.count || 0) >= (f.target || TASMEE3_TARGET)) {
      if (f.mushafPage) completedPagesSet.add(Number(f.mushafPage));
      const s = Number(f.surahNumber) || inferSurahFromFaceId(f.id) || 2;
      completedBySurah.set(s, (completedBySurah.get(s) || 0) + 1);
    }
  }

  let completedSurahsCount = 0;
  if (quranOrMeta?.surahs && Array.isArray(quranOrMeta.surahs)) {
    for (const sMeta of quranOrMeta.surahs) {
      const doneFaces = completedBySurah.get(sMeta.number) || 0;
      if (sMeta.pageCount > 0 && doneFaces >= sMeta.pageCount) {
        completedSurahsCount += 1;
      }
    }
  } else if (facesCompleted >= totalSurahFaces) {
    completedSurahsCount = 1;
  }

  const totalTasmee3 = allFaces.reduce((sum, f) => sum + (f.count || 0), 0);
  const totalExtraTasmee3 = allFaces.reduce(
    (sum, f) => sum + Math.max(0, (f.count || 0) - (f.target || TASMEE3_TARGET)),
    0
  );
  const maxFaceCount = allFaces.reduce((max, f) => Math.max(max, f.count || 0), 0);
  const maxFacePercent = Math.round((maxFaceCount / TASMEE3_TARGET) * 100);
  const quranTotalPages = Number(quranOrMeta?.totalPages) || 604;
  const quranPagesCompleted = completedPagesSet.size;
  const quranMemorizationPercent = Math.round((quranPagesCompleted / quranTotalPages) * 100);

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
      a.dhuhrPrayer ||
      a.asrPrayer ||
      a.maghribPrayer ||
      a.ishaPrayer ||
      a.tilawahDone ||
      a.tasmee3Done ||
      a.morningAdhkar ||
      a.eveningAdhkar ||
      a.tadabburDone
  );

  const PRAYER_KEYS = ['fajrPrayer', 'dhuhrPrayer', 'asrPrayer', 'maghribPrayer', 'ishaPrayer'];
  const todayPrayersCompleted = PRAYER_KEYS.filter((k) => Boolean(todayRoutine?.[k])).length;
  const totalPrayerChecks = activities.reduce(
    (sum, a) => sum + PRAYER_KEYS.filter((k) => Boolean(a?.[k])).length,
    0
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
    faces: activeSurahFaces,
    allFaces,
    standardFaces,
    allWorkedFaces,
    facesWorkedOn,
    facesCompleted,
    totalStandardFaces: totalSurahFaces,
    surahMemorizationPercent,
    quranPagesCompleted,
    quranTotalPages,
    quranMemorizationPercent,
    completedSurahsCount,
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
    todayPrayersCompleted,
    totalPrayerChecks,
    activeDaysCount: activeDays.length,
    streakDays,
    lastActivity
  };
}

/* ---------------- Backup, Export, Import & Reset ---------------- */

export async function exportAllData() {
  const payload = {
    app: 'مقرأة ارتقِ',
    version: 4,
    exportedAt: new Date().toISOString(),
    localStorage: {
      settings: getSettings(),
      lastRead: getLastRead(),
      lastAudio: getLastAudio(),
      currentFaceId: getCurrentFaceId(),
      currentSurah: getCurrentSurahNumber(),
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
    if (data.localStorage.currentSurah) {
      localStorage.setItem(LS_KEYS.CURRENT_SURAH, String(data.localStorage.currentSurah));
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
      currentSurah: 2,
      onboardingDone: false,
      settings: { ...DEFAULT_SETTINGS },
      lastRead: { surahNumber: 2, ayah: 1, face: 1, page: 2, updatedAt: null },
      lastAudio: { surahNumber: 2, ayah: 1, position: 0, updatedAt: null }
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
  localStorage.removeItem(LS_KEYS.CURRENT_SURAH);
  localStorage.removeItem(LS_KEYS.ONBOARDING_DONE);
  localStorage.removeItem(LS_KEYS.AUDIO_HIDDEN);
  localStorage.removeItem('artaqi_sidebar_collapsed');

  if (uid) {
    attachRealtimeCloudListeners(uid);
  }
  return true;
}
