/**
 * app.js — المنطق الرئيسي للواجهة والتنقل والمشغل الصوتي ومشاهد Three.js ثلاثية الأبعاد
 * مقرأة ارتقِ
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

import {
  OFFICIAL_TASMEE3_DAYS,
  TASMEE3_TARGET,
  evaluateBadges,
  getAyahAudioUrl,
  getNextOfficialTasmee3Session,
  getSurahMutashabihat,
  getTasmee3Rank,
  getVocabularyForAyah,
  loadAdhkarData,
  loadMushafPageData,
  loadQuranMeta,
  loadQuranSearchIndex,
  loadSurahBundle,
  normalizeArabic,
  prefetchMushafNeighbors,
  toArabicDigits
} from './data.js';

import {
  buildBookmarkId,
  buildStandardFaceId,
  computeUserStats,
  createCustomFace,
  createLocalBackupSnapshot,
  deleteNote,
  ensureFacesInitialized,
  exportAllData,
  getAdhkarCategoryProgress,
  getAllActivity,
  getAllAdhkarProgress,
  getAllBookmarks,
  getAllFacesProgress,
  getAllFavorites,
  getAllNotes,
  getAudioDockHidden,
  getCurrentAuthUser,
  getCurrentFaceId,
  getCurrentSurahNumber,
  getDailyRoutine,
  getFaceProgress,
  getLastAudio,
  getLastRead,
  getLocalBackupInfo,
  getOnboardingDone,
  getSettings,
  importAllData,
  inferSurahFromFaceId,
  isFavorite,
  logActivity,
  recordTasmee3,
  removeFavorite,
  resetAdhkarCategory,
  resetAllAppData,
  resetFaceTasmee3,
  restoreLocalBackupSnapshot,
  saveLastAudio,
  saveLastRead,
  saveNote,
  saveSettings,
  setAudioDockHidden,
  setCurrentFaceId,
  setCurrentSurahNumber,
  setOnboardingDone,
  signInWithGoogle,
  signOutUser,
  subscribeAuthState,
  syncWithCloudOnLogin,
  tapDhikrItem,
  toggleBookmark,
  toggleFavorite,
  toggleRoutineItem,
  undoDhikrTap,
  undoTasmee3,
  updateFaceDetails
} from './storage.js';

import {
  DAILY_PRAYERS_META,
  PRAYER_METHODS,
  PRESET_CITIES,
  computePrayerTimes,
  computeQiblaBearing,
  detectUserLocationGPS,
  formatCountdownAr,
  getDefaultLocation,
  getSmartSpiritualContext
} from './prayers.js';

/* ---------------- Shared State & Helpers ---------------- */

const state = {
  settings: getSettings(),
  quran: null,
  quranMeta: null,
  tafsir: null,
  adhkar: null,
  deferredInstallPrompt: null,
  confirmCallback: null,
  authUser: null,
  isSyncing: false,
  aiHistory: [],
  refreshPageFn: null
};

const _vec3 = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _euler = new THREE.Euler();
const _color = new THREE.Color();

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDateAr(isoString) {
  if (!isoString) return 'غير مسجل بعد';
  try {
    return new Intl.DateTimeFormat('ar-SA', {
      dateStyle: 'medium',
      timeStyle: 'short'
    }).format(new Date(isoString));
  } catch {
    return isoString;
  }
}

export function showToast(message, type = 'info') {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    container.className = 'toast-container';
    document.body.appendChild(container);
  }
  const toast = document.createElement('div');
  toast.className = 'toast-item';
  toast.setAttribute('role', 'status');
  const icon = type === 'success' ? '✓' : type === 'error' ? '!' : '✦';
  toast.innerHTML = `<span>${icon} ${esc(message)}</span>`;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(-6px)';
    setTimeout(() => toast.remove(), 220);
  }, 3400);
}

function openModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.add('is-open');
  el.setAttribute('aria-hidden', 'false');
}

function closeModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.remove('is-open');
  el.setAttribute('aria-hidden', 'true');
  const sheet = el.querySelector('.modal-sheet');
  if (sheet) {
    sheet.classList.remove('is-dragging');
    sheet.style.transform = '';
  }
}

let activePrayerCountdownTimer = null;

function clearActivePrayerCountdown() {
  if (activePrayerCountdownTimer) {
    clearInterval(activePrayerCountdownTimer);
    activePrayerCountdownTimer = null;
  }
}

function triggerGoldenCelebration(anchorEl = null) {
  if (state.settings.animations === false) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  let originX = window.innerWidth / 2;
  let originY = window.innerHeight / 2;
  if (anchorEl && typeof anchorEl.getBoundingClientRect === 'function' && document.body.contains(anchorEl)) {
    const r = anchorEl.getBoundingClientRect();
    if (r.width > 0 || r.height > 0) {
      originX = r.left + r.width / 2;
      originY = r.top + r.height / 2;
    }
  }

  const layer = document.createElement('div');
  layer.className = 'celebration-layer';
  layer.setAttribute('aria-hidden', 'true');

  const total = 16;
  for (let i = 0; i < total; i++) {
    const spark = document.createElement('span');
    spark.className = i % 3 === 0 ? 'celebration-spark is-emerald' : 'celebration-spark';
    const angle = (Math.PI * 2 * i) / total + (i % 2 ? 0.14 : -0.14);
    const dist = 54 + (i % 4) * 24;
    const dx = Math.round(Math.cos(angle) * dist);
    const dy = Math.round(Math.sin(angle) * dist - 14);
    spark.style.left = `${Math.round(originX)}px`;
    spark.style.top = `${Math.round(originY)}px`;
    spark.style.setProperty('--dx', `${dx}px`);
    spark.style.setProperty('--dy', `${dy}px`);
    spark.style.animationDelay = `${(i % 4) * 28}ms`;
    layer.appendChild(spark);
  }

  document.body.appendChild(layer);
  setTimeout(() => layer.remove(), 920);
}

let modalDragBound = false;
function initModalDragToClose() {
  if (modalDragBound) return;
  modalDragBound = true;

  let activeSheet = null;
  let activeBackdrop = null;
  let startY = 0;
  let startX = 0;
  let currentDy = 0;
  let dragging = false;

  document.addEventListener(
    'touchstart',
    (e) => {
      if (window.innerWidth > 640 || e.touches.length !== 1) return;
      const sheet = e.target.closest('.modal-backdrop.is-open .modal-sheet');
      if (!sheet) return;
      const inHeader = Boolean(e.target.closest('.modal-header'));
      const body = sheet.querySelector('.modal-body');
      const atTop = !body || body.scrollTop <= 2;
      if (!inHeader && !atTop) return;

      activeSheet = sheet;
      activeBackdrop = sheet.closest('.modal-backdrop');
      startY = e.touches[0].clientY;
      startX = e.touches[0].clientX;
      currentDy = 0;
      dragging = false;
    },
    { passive: true }
  );

  document.addEventListener(
    'touchmove',
    (e) => {
      if (!activeSheet || e.touches.length !== 1) return;
      const dy = e.touches[0].clientY - startY;
      const dx = e.touches[0].clientX - startX;

      if (!dragging) {
        if (Math.abs(dx) > Math.abs(dy) || dy < 8) {
          if (dy < -8 || Math.abs(dx) > 18) activeSheet = null;
          return;
        }
        dragging = true;
        activeSheet.classList.add('is-dragging');
      }

      if (dy > 0) {
        e.preventDefault();
        currentDy = Math.min(dy, 380);
        activeSheet.style.transform = `translateY(${currentDy}px)`;
      }
    },
    { passive: false }
  );

  const finishDrag = () => {
    if (!activeSheet) return;
    const sheet = activeSheet;
    const backdropId = activeBackdrop?.id;
    const shouldClose = dragging && currentDy > 95 && backdropId;

    sheet.classList.remove('is-dragging');
    sheet.style.transform = '';
    activeSheet = null;
    activeBackdrop = null;
    dragging = false;
    currentDy = 0;

    if (shouldClose) {
      closeModal(backdropId);
    }
  };

  document.addEventListener('touchend', finishDrag, { passive: true });
  document.addEventListener('touchcancel', finishDrag, { passive: true });
}

function askConfirm(title, message, onConfirm) {
  let modal = document.getElementById('global-confirm-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'global-confirm-modal';
    modal.className = 'modal-backdrop';
    modal.innerHTML = `
      <div class="modal-sheet" role="dialog" aria-modal="true">
        <div class="modal-header">
          <h3 class="modal-title" id="confirm-modal-title">تأكيد الإجراء</h3>
          <button type="button" class="icon-btn" data-close-modal="global-confirm-modal" aria-label="إغلاق">✕</button>
        </div>
        <div class="modal-body">
          <p id="confirm-modal-msg" style="margin-bottom:20px;line-height:1.8;"></p>
          <div style="display:flex;gap:10px;justify-content:flex-end;">
            <button type="button" class="btn btn-outline" data-close-modal="global-confirm-modal">إلغاء</button>
            <button type="button" class="btn btn-danger" id="confirm-modal-ok">تأكيد</button>
          </div>
        </div>
      </div>`;
    document.body.appendChild(modal);
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeModal('global-confirm-modal');
    });
    modal.querySelectorAll('[data-close-modal]').forEach((btn) =>
      btn.addEventListener('click', () => closeModal('global-confirm-modal'))
    );
    document.getElementById('confirm-modal-ok').addEventListener('click', async () => {
      const cb = state.confirmCallback;
      state.confirmCallback = null;
      closeModal('global-confirm-modal');
      if (typeof cb === 'function') await cb();
    });
  }
  document.getElementById('confirm-modal-title').textContent = title;
  document.getElementById('confirm-modal-msg').textContent = message;
  state.confirmCallback = onConfirm;
  openModal('global-confirm-modal');
}

function createProgressRingSVG({ percent, size = 128, strokeWidth = 10, label = '', sublabel = '' }) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.min(100, Math.max(0, Number(percent) || 0));
  const offset = circumference - (clamped / 100) * circumference;
  const isComplete = (Number(percent) || 0) >= 100;

  return `
    <div class="progress-ring-wrap" style="width:${size}px;height:${size}px;">
      <svg class="progress-ring-svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
        <circle class="progress-ring-bg" cx="${size / 2}" cy="${size / 2}" r="${radius}" stroke-width="${strokeWidth}"></circle>
        <circle class="progress-ring-fill ${isComplete ? 'is-complete' : ''}"
          cx="${size / 2}" cy="${size / 2}" r="${radius}"
          stroke-width="${strokeWidth}"
          stroke-dasharray="${circumference.toFixed(2)}"
          stroke-dashoffset="${offset.toFixed(2)}"></circle>
      </svg>
      <div class="progress-ring-center">
        <span class="progress-ring-percent tabular-nums" style="font-size:${Math.round(size * 0.21)}px;">${label || `${toArabicDigits(Math.round(percent || 0))}٪`}</span>
        ${sublabel ? `<span class="progress-ring-caption">${esc(sublabel)}</span>` : ''}
      </div>
    </div>`;
}

/* ==========================================================================
   Modern Custom Dropdown Enhancer (Replaces Native OS Select Popups)
   ========================================================================== */

let customSelectGlobalBound = false;

function closeAllCustomSelects(except = null) {
  document.querySelectorAll('.custom-select.is-open').forEach((wrap) => {
    if (wrap !== except) {
      wrap.classList.remove('is-open', 'is-up');
      wrap.querySelector('.custom-select-trigger')?.setAttribute('aria-expanded', 'false');
    }
  });
}

function enhanceCustomSelect(selectEl) {
  if (!selectEl) return;
  if (selectEl.dataset.customized === '1') {
    selectEl._syncCustomUI?.();
    return;
  }

  if (!customSelectGlobalBound) {
    customSelectGlobalBound = true;
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.custom-select')) closeAllCustomSelects();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeAllCustomSelects();
    });
  }

  selectEl.dataset.customized = '1';
  const wrap = document.createElement('div');
  const isCompact = selectEl.style.minHeight === '36px' || selectEl.closest('.audio-player-dock');
  wrap.className = `custom-select ${isCompact ? 'is-compact' : ''}`;
  if (selectEl.style.maxWidth) wrap.style.maxWidth = selectEl.style.maxWidth;

  selectEl.parentNode.insertBefore(wrap, selectEl);
  wrap.appendChild(selectEl);
  selectEl.classList.add('custom-select-native');
  selectEl.tabIndex = -1;

  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'custom-select-trigger';
  trigger.setAttribute('aria-haspopup', 'listbox');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.innerHTML = `
    <span class="custom-select-trigger-label"></span>
    <svg class="custom-select-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
      <path d="m6 9 6 6 6-6"/>
    </svg>`;

  const menu = document.createElement('div');
  menu.className = 'custom-select-menu';
  menu.setAttribute('role', 'listbox');

  wrap.appendChild(trigger);
  wrap.appendChild(menu);

  const labelEl = trigger.querySelector('.custom-select-trigger-label');
  let menuDirty = true;
  let moRaf = 0;

  function renderMenu() {
    if (!menuDirty) return;
    menuDirty = false;
    const options = selectEl.options;
    const currentVal = selectEl.value;
    const frag = document.createDocumentFragment();
    for (let i = 0; i < options.length; i++) {
      const opt = options[i];
      const optBtn = document.createElement('button');
      optBtn.type = 'button';
      const isSelected = opt.value === currentVal;
      optBtn.className = `custom-select-option ${isSelected ? 'is-selected' : ''}`;
      optBtn.dataset.optValue = opt.value;
      optBtn.setAttribute('role', 'option');
      optBtn.setAttribute('aria-selected', isSelected ? 'true' : 'false');
      optBtn.innerHTML = `<span>${esc(opt.textContent)}</span>${isSelected ? '<span>✓</span>' : ''}`;
      frag.appendChild(optBtn);
    }
    menu.replaceChildren(frag);
  }

  function syncUI() {
    const options = selectEl.options;
    const activeOpt = (selectEl.selectedIndex >= 0 ? options[selectEl.selectedIndex] : null) || options[0];
    labelEl.textContent = activeOpt ? activeOpt.textContent : 'اختر...';
    menuDirty = true;
    if (wrap.classList.contains('is-open')) {
      renderMenu();
    }
  }

  menu.addEventListener('click', (e) => {
    const optBtn = e.target.closest('.custom-select-option');
    if (!optBtn) return;
    e.stopPropagation();
    const val = optBtn.dataset.optValue ?? '';
    if (selectEl.value !== val) {
      selectEl.value = val;
      selectEl.dispatchEvent(new Event('change', { bubbles: true }));
    }
    syncUI();
    closeAllCustomSelects();
  });

  // Intercept programmatic `selectEl.value = ...` assignments so UI always stays synced
  const protoDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
  if (protoDesc && protoDesc.get && protoDesc.set) {
    Object.defineProperty(selectEl, 'value', {
      configurable: true,
      get() {
        return protoDesc.get.call(this);
      },
      set(v) {
        protoDesc.set.call(this, v);
        syncUI();
      }
    });
  }

  const mo = new MutationObserver(() => {
    if (moRaf) return;
    moRaf = requestAnimationFrame(() => {
      moRaf = 0;
      syncUI();
    });
  });
  mo.observe(selectEl, { childList: true });

  selectEl._syncCustomUI = syncUI;
  selectEl.addEventListener('change', syncUI);
  selectEl.form?.addEventListener('reset', () => setTimeout(syncUI, 0));

  trigger.addEventListener('click', (e) => {
    e.stopPropagation();
    const willOpen = !wrap.classList.contains('is-open');
    closeAllCustomSelects(wrap);
    if (willOpen) {
      renderMenu();
      const rect = trigger.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      wrap.classList.toggle('is-up', spaceBelow < 240 && rect.top > 240);
      wrap.classList.add('is-open');
      trigger.setAttribute('aria-expanded', 'true');
      const selectedBtn = menu.querySelector('.is-selected');
      selectedBtn?.scrollIntoView({ block: 'nearest' });
    } else {
      wrap.classList.remove('is-open', 'is-up');
      trigger.setAttribute('aria-expanded', 'false');
    }
  });

  syncUI();
}

function enhanceAllSelects(root = document) {
  root.querySelectorAll('select.select-control').forEach((sel) => enhanceCustomSelect(sel));
}

/* ==========================================================================
   Shareable Islamic Card Canvas Generator (Ayah & Achievement Cards)
   ========================================================================== */

function wrapRtlCanvasText(ctx, text, maxWidth) {
  const words = String(text || '').split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function openShareCardModal({ title, mainText, badgeLabel, footerLeft, footerRight, filename }) {
  const titleEl = document.getElementById('share-card-modal-title');
  const bodyEl = document.getElementById('share-card-modal-body');
  if (!bodyEl) return;
  if (titleEl) titleEl.textContent = title || 'بطاقة مشاركة';

  bodyEl.innerHTML = `
    <div class="share-card-preview-wrap">
      <canvas id="share-card-canvas" class="share-card-canvas" width="960" height="600"></canvas>
      <div style="display:flex;flex-wrap:wrap;gap:10px;justify-content:center;">
        <button type="button" class="btn btn-primary" id="share-card-download-btn">تحميل البطاقة (PNG)</button>
        <button type="button" class="btn btn-outline" id="share-card-native-btn">مشاركة الصورة</button>
      </div>
    </div>`;

  const canvas = document.getElementById('share-card-canvas');
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;

  // Saturated Emerald Background Gradient
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#061A12');
  bg.addColorStop(0.55, '#0F3828');
  bg.addColorStop(1, '#082218');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Radial Glow
  const glow = ctx.createRadialGradient(W * 0.5, H * 0.42, 30, W * 0.5, H * 0.42, 420);
  glow.addColorStop(0, 'rgba(43, 224, 146, 0.16)');
  glow.addColorStop(1, 'rgba(6, 26, 18, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Double Gold Frame
  ctx.strokeStyle = '#F5C443';
  ctx.lineWidth = 4;
  ctx.strokeRect(26, 26, W - 52, H - 52);
  ctx.strokeStyle = 'rgba(43, 224, 146, 0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(40, 40, W - 80, H - 80);

  // Top Pill Badge
  ctx.fillStyle = 'rgba(245, 196, 67, 0.18)';
  ctx.fillRect(W / 2 - 150, 62, 300, 44);
  ctx.strokeStyle = '#F5C443';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(W / 2 - 150, 62, 300, 44);

  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#F5C443';
  ctx.font = 'bold 22px "IBM Plex Sans Arabic", sans-serif';
  ctx.fillText(badgeLabel || 'القرآن الكريم', W / 2, 84);

  // Main Calligraphic Text (auto-sized to fit)
  let fontSize = mainText.length > 180 ? 30 : mainText.length > 90 ? 36 : 42;
  ctx.font = `bold ${fontSize}px "Amiri", "Noto Naskh Arabic", serif`;
  let lines = wrapRtlCanvasText(ctx, mainText, W - 150);
  while (lines.length > 6 && fontSize > 22) {
    fontSize -= 3;
    ctx.font = `bold ${fontSize}px "Amiri", "Noto Naskh Arabic", serif`;
    lines = wrapRtlCanvasText(ctx, mainText, W - 150);
  }

  const lineHeight = fontSize * 1.55;
  const totalHeight = lines.length * lineHeight;
  let startY = H / 2 - totalHeight / 2 + 12;
  ctx.fillStyle = '#FBF8EE';
  for (const l of lines) {
    ctx.fillText(l, W / 2, startY);
    startY += lineHeight;
  }

  // Footer Divider & Metadata
  ctx.strokeStyle = 'rgba(245, 196, 67, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(80, H - 96);
  ctx.lineTo(W - 80, H - 96);
  ctx.stroke();

  ctx.font = 'bold 22px "IBM Plex Sans Arabic", sans-serif';
  ctx.fillStyle = '#2BE092';
  ctx.textAlign = 'right';
  ctx.fillText(footerRight || 'مَقْرَأَةُ ارْتَقِ', W - 80, H - 64);

  ctx.fillStyle = '#F5C443';
  ctx.textAlign = 'left';
  ctx.fillText(footerLeft || '', 80, H - 64);

  document.getElementById('share-card-download-btn')?.addEventListener('click', () => {
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = filename || 'maqraa-artaqi-card.png';
    a.click();
    showToast('تم حفظ البطاقة كصورة PNG', 'success');
  });

  document.getElementById('share-card-native-btn')?.addEventListener('click', () => {
    canvas.toBlob(async (blob) => {
      if (!blob) return;
      const file = new File([blob], filename || 'maqraa-artaqi-card.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ title: 'مقرأة ارتقِ', files: [file] });
        } catch {
          // cancelled
        }
      } else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = filename || 'maqraa-artaqi-card.png';
        a.click();
        URL.revokeObjectURL(a.href);
        showToast('تم تنزيل البطاقة للمشاركة', 'success');
      }
    });
  });

  openModal('share-card-modal');
}

/* ==========================================================================
   Three.js 3D Engine (Procedural Islamic Mushaf, Rub-el-Hizb & Ascension Ring)
   ========================================================================== */

function detectSoftwareWebGL() {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createContactShadowTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 122);
  grad.addColorStop(0, 'rgba(10, 28, 18, 0.45)');
  grad.addColorStop(0.55, 'rgba(10, 28, 18, 0.16)');
  grad.addColorStop(1, 'rgba(10, 28, 18, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMushafPageTexture(isRightPage, maxAniso, surahTitle = 'سُورَةُ البَقَرَةِ') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 680;
  const ctx = c.getContext('2d');

  // Warm illuminated parchment
  const bg = ctx.createLinearGradient(0, 0, 512, 680);
  bg.addColorStop(0, '#FDF9EE');
  bg.addColorStop(1, '#F3EBD3');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 680);

  // Outer golden border & inner frame
  ctx.strokeStyle = '#C9962B';
  ctx.lineWidth = 10;
  ctx.strokeRect(26, 26, 460, 628);

  ctx.strokeStyle = '#147E54';
  ctx.lineWidth = 3;
  ctx.strokeRect(42, 42, 428, 600);

  // Corner floral gold diamonds
  const corners = [
    [42, 42],
    [470, 42],
    [42, 642],
    [470, 642]
  ];
  ctx.fillStyle = '#D49E32';
  for (const [cx, cy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx, cy - 10);
    ctx.lineTo(cx + 10, cy);
    ctx.lineTo(cx, cy + 10);
    ctx.lineTo(cx - 10, cy);
    ctx.closePath();
    ctx.fill();
  }

  // Surah Illumination Header on Right Page
  if (isRightPage) {
    ctx.fillStyle = '#147E54';
    ctx.fillRect(66, 68, 380, 64);
    ctx.strokeStyle = '#E8C15A';
    ctx.lineWidth = 3;
    ctx.strokeRect(70, 72, 372, 56);
    ctx.fillStyle = '#FDF9EE';
    const titleStr = String(surahTitle || 'القرآن الكريم');
    const titleSize = titleStr.length > 18 ? 26 : 33;
    ctx.font = `bold ${titleSize}px "Amiri", serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(titleStr, 256, 100);
  }

  // Stylized calligraphic verse lines with golden ayah rosettes
  const startY = isRightPage ? 168 : 96;
  ctx.strokeStyle = 'rgba(20, 126, 84, 0.25)';
  ctx.lineWidth = 2;
  for (let y = startY; y < 595; y += 44) {
    ctx.beginPath();
    ctx.moveTo(76, y + 18);
    ctx.lineTo(436, y + 18);
    ctx.stroke();

    ctx.fillStyle = '#1C3527';
    ctx.fillRect(92, y - 4, 326, 7);
    ctx.fillStyle = '#D49E32';
    ctx.beginPath();
    ctx.arc(82, y, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso || 1);
  return tex;
}

function createOctagonalStarGeometry(outerR, innerR, depth) {
  const shape = new THREE.Shape();
  const hole = new THREE.Path();
  const points = 16;

  for (let i = 0; i <= points; i++) {
    const a = (i / points) * Math.PI * 2;
    const r = i % 2 === 0 ? outerR : outerR * 0.84;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }

  for (let i = 0; i <= points; i++) {
    const a = (i / points) * Math.PI * 2;
    const r = i % 2 === 0 ? innerR : innerR * 0.84;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) hole.moveTo(x, y);
    else hole.lineTo(x, y);
  }
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 2
  });
  geo.center();
  return geo;
}

function createArchedPageGeometry(width, height, isRight) {
  const geo = new THREE.PlaneGeometry(width, height, 14, 4);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const norm = isRight ? (x + width / 2) / width : (width / 2 - x) / width;
    const arch = Math.sin(norm * Math.PI) * 0.14;
    pos.setZ(i, arch);
  }
  geo.computeVertexNormals();
  return geo;
}

function createThreeRendererAndStudio(mountEl) {
  const isSoftwareGl = detectSoftwareWebGL();
  const isMobileViewport = window.innerWidth < 768;
  const width = Math.max(260, mountEl.clientWidth || 420);
  const height = Math.max(240, mountEl.clientHeight || 340);

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance'
    });
  } catch {
    return null;
  }

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(width, height);
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  mountEl.classList.remove('is-ready');
  mountEl.innerHTML = '';
  mountEl.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  if (!isSoftwareGl && !isMobileViewport) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
  }

  const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 60);
  camera.position.set(0, 2.35, 5.25);

  const hemi = new THREE.HemisphereLight(0xfef9eb, 0x164a33, isMobileViewport ? 1.45 : 1.05);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xfff1d6, isMobileViewport ? 2.3 : 2.1);
  keyLight.position.set(3.8, 5.5, 4.2);
  keyLight.castShadow = !isSoftwareGl;
  keyLight.shadow.mapSize.set(512, 512);
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.02;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x4ad094, 1.0);
  rimLight.position.set(-4.2, 3.0, -3.5);
  scene.add(rimLight);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = !isSoftwareGl;
  controls.dampingFactor = 0.06;
  controls.enableZoom = false;
  controls.enablePan = false;
  controls.minPolarAngle = 0.45;
  controls.maxPolarAngle = Math.PI / 2 - 0.05;
  controls.target.set(0, 0.72, 0);
  controls.update();

  if (window.matchMedia('(pointer: coarse)').matches) {
    renderer.domElement.style.touchAction = 'pan-y';
  }

  function scheduleLoop(drawFn) {
    let frameId = 0;
    let disposed = false;
    let isInViewport = true;
    let firstFrameDrawn = false;

    function afterDraw(cb) {
      const gl = renderer.getContext();
      if (!gl || !gl.fenceSync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 6);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 6);
    }

    function scheduleNext() {
      if (disposed || !isInViewport || document.hidden) return;
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    function tick() {
      if (disposed || !isInViewport || document.hidden) return;
      drawFn();
      renderer.render(scene, camera);
      if (!firstFrameDrawn) {
        firstFrameDrawn = true;
        requestAnimationFrame(() => mountEl.classList.add('is-ready'));
      }
      scheduleNext();
    }

    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              const visible = entries.some((e) => e.isIntersecting);
              if (visible !== isInViewport) {
                isInViewport = visible;
                if (isInViewport && !document.hidden) {
                  cancelAnimationFrame(frameId);
                  clearTimeout(frameId);
                  tick();
                }
              }
            },
            { threshold: 0.05 }
          )
        : null;
    io?.observe(mountEl);

    const onVisibility = () => {
      if (!document.hidden && isInViewport && !disposed) {
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        tick();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    tick();

    return () => {
      disposed = true;
      io?.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
    };
  }

  return { renderer, scene, camera, controls, isSoftwareGl, scheduleLoop };
}

function mountHomeThreeScene(mountEl, faces, options = {}) {
  if (!mountEl) return null;
  const ctx = createThreeRendererAndStudio(mountEl);
  if (!ctx) {
    mountEl.innerHTML = '<div class="empty-state" style="margin:24px;">عرض ثلاثي الأبعاد غير متاح على هذا المتصفح</div>';
    return null;
  }

  const surahTitle = options.surahTitle || 'سُورَةُ البَقَرَةِ';
  const { renderer, scene, camera, controls, isSoftwareGl, scheduleLoop } = ctx;
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const rootGroup = new THREE.Group();
  scene.add(rootGroup);

  // Materials with distinct roughness/metalness contrast
  const marbleMat = new THREE.MeshStandardMaterial({ color: 0xf4efe2, roughness: 0.32, metalness: 0.05 });
  const emeraldMat = new THREE.MeshPhysicalMaterial({
    color: 0x168055,
    roughness: 0.14,
    metalness: 0.1,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08
  });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xe3b448, roughness: 0.18, metalness: 0.92 });
  const walnutMat = new THREE.MeshStandardMaterial({ color: 0x56351e, roughness: 0.62, metalness: 0.08 });
  const coverMat = new THREE.MeshStandardMaterial({ color: 0x0f4d35, roughness: 0.45, metalness: 0.15 });
  const ribbonMat = new THREE.MeshStandardMaterial({ color: 0xc93b3b, roughness: 0.55, metalness: 0.05 });

  // 1. Contact Shadow Ground Disc
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(4.4, 4.4),
    new THREE.MeshBasicMaterial({ map: createContactShadowTexture(), transparent: true, depthWrite: false, opacity: 0.55 })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.01;
  rootGroup.add(shadowPlane);

  // 2. Lathe Pedestal Base
  const lathePts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(1.45, 0),
    new THREE.Vector2(1.45, 0.08),
    new THREE.Vector2(1.22, 0.16),
    new THREE.Vector2(1.12, 0.24),
    new THREE.Vector2(0, 0.24)
  ];
  const pedestal = new THREE.Mesh(new THREE.LatheGeometry(lathePts, 48), marbleMat);
  pedestal.receiveShadow = true;
  rootGroup.add(pedestal);

  const pedestalRing = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.032, 16, 64), goldMat);
  pedestalRing.rotation.x = Math.PI / 2;
  pedestalRing.position.y = 0.24;
  rootGroup.add(pedestalRing);

  // 3. Rehal (Wooden X-Frame Quran Stand)
  const rehalGroup = new THREE.Group();
  rehalGroup.position.y = 0.24;
  const wingGeo = new THREE.BoxGeometry(1.15, 0.055, 1.32);
  const wingL = new THREE.Mesh(wingGeo, walnutMat);
  wingL.position.set(-0.44, 0.42, 0);
  wingL.rotation.z = -0.46;
  wingL.castShadow = !isSoftwareGl;
  rehalGroup.add(wingL);

  const wingR = new THREE.Mesh(wingGeo, walnutMat);
  wingR.position.set(0.44, 0.42, 0);
  wingR.rotation.z = 0.46;
  wingR.castShadow = !isSoftwareGl;
  rehalGroup.add(wingR);

  const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.36, 16), goldMat);
  hinge.rotation.x = Math.PI / 2;
  hinge.position.y = 0.34;
  rehalGroup.add(hinge);
  rootGroup.add(rehalGroup);

  // 4. Open 3D Mushaf
  const mushafGroup = new THREE.Group();
  mushafGroup.position.set(0, 0.72, 0);

  const coverGeo = new THREE.BoxGeometry(0.95, 0.04, 1.24);
  const covL = new THREE.Mesh(coverGeo, coverMat);
  covL.position.set(-0.46, 0.05, 0);
  covL.rotation.z = 0.24;
  covL.castShadow = !isSoftwareGl;
  mushafGroup.add(covL);

  const covR = new THREE.Mesh(coverGeo, coverMat);
  covR.position.set(0.46, 0.05, 0);
  covR.rotation.z = -0.24;
  covR.castShadow = !isSoftwareGl;
  mushafGroup.add(covR);

  const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.25, 16), goldMat);
  spine.rotation.x = Math.PI / 2;
  spine.position.y = -0.02;
  mushafGroup.add(spine);

  const pageMatL = new THREE.MeshStandardMaterial({
    map: createMushafPageTexture(false, maxAniso, surahTitle),
    roughness: 0.75,
    metalness: 0.02,
    side: THREE.DoubleSide
  });
  const pageMatR = new THREE.MeshStandardMaterial({
    map: createMushafPageTexture(true, maxAniso, surahTitle),
    roughness: 0.75,
    metalness: 0.02,
    side: THREE.DoubleSide
  });

  const pageL = new THREE.Mesh(createArchedPageGeometry(0.86, 1.14, false), pageMatL);
  pageL.rotation.set(-Math.PI / 2, 0.22, 0);
  pageL.position.set(-0.44, 0.11, 0);
  mushafGroup.add(pageL);

  const pageR = new THREE.Mesh(createArchedPageGeometry(0.86, 1.14, true), pageMatR);
  pageR.rotation.set(-Math.PI / 2, -0.22, 0);
  pageR.position.set(0.44, 0.11, 0);
  mushafGroup.add(pageR);

  const bookmarkRibbon = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.015, 0.78), ribbonMat);
  bookmarkRibbon.position.set(0.06, 0.14, 0.36);
  bookmarkRibbon.rotation.y = 0.08;
  mushafGroup.add(bookmarkRibbon);

  // 4b. Interactive 3D Turning Page Leaf (hinged at center spine x = 0)
  const turningGeo = createArchedPageGeometry(0.84, 1.12, true);
  turningGeo.translate(0.42, 0, 0);
  const turningPivot = new THREE.Group();
  turningPivot.position.set(0, 0.13, 0);
  const turningLeaf = new THREE.Mesh(turningGeo, pageMatR);
  turningLeaf.rotation.x = -Math.PI / 2;
  turningPivot.add(turningLeaf);
  turningPivot.visible = false;
  mushafGroup.add(turningPivot);

  rootGroup.add(mushafGroup);

  // 5. Dual Rotating Islamic Rub-el-Hizb Halo Rings
  const starGeo = createOctagonalStarGeometry(1.75, 1.63, 0.05);
  const starRingOuter = new THREE.Mesh(starGeo, goldMat);
  starRingOuter.position.set(0, 1.05, 0);
  starRingOuter.rotation.x = Math.PI / 2 - 0.18;
  rootGroup.add(starRingOuter);

  const emeraldOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), emeraldMat);
  emeraldOrb.position.set(0, 1.88, 0);
  rootGroup.add(emeraldOrb);

  // 6. Face Progress Motes (InstancedMesh representing faces of active Surah)
  const moteGeo = new THREE.OctahedronGeometry(0.052, 0);
  const moteMat = new THREE.MeshStandardMaterial({ roughness: 0.2, metalness: 0.75 });
  const faceCount = Math.max(1, Math.min(48, faces.length || 1));
  const motes = new THREE.InstancedMesh(moteGeo, moteMat, faceCount);
  motes.frustumCulled = false;

  const activeFaceMatch = faces.findIndex((f) => f.id === getCurrentFaceId());
  let highlightedFaceIdx = activeFaceMatch >= 0 ? Math.min(faceCount - 1, activeFaceMatch) : 0;

  function refreshMoteColors() {
    for (let i = 0; i < faceCount; i++) {
      const f = faces[i];
      const cnt = f?.count || 0;
      if (i === highlightedFaceIdx) _color.setHex(0xffffff);
      else if (cnt >= TASMEE3_TARGET) _color.setHex(0xf5c443); // Rich gold: completed
      else if (cnt > 0) _color.setHex(0x2be092); // Vibrant emerald: in progress
      else _color.setHex(0x7aa38e); // Clean sage: ready
      motes.setColorAt(i, _color);
    }
    if (motes.instanceColor) motes.instanceColor.needsUpdate = true;
  }
  refreshMoteColors();
  rootGroup.add(motes);

  // Beacon ring around currently selected face mote
  const focusRing = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.018, 12, 28), goldMat);
  rootGroup.add(focusRing);

  // Camera Presets & Animation State
  let autoSpin = state.settings.animations !== false;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    autoSpin = false;
  }

  let pageFlipProgress = -1; // -1 idle, 0..1 active page flip
  let camTargetPos = null;
  let camTargetLook = null;
  controls.addEventListener('start', () => {
    camTargetPos = null;
    camTargetLook = null;
  });

  const presets = {
    mushaf: { pos: new THREE.Vector3(0, 2.25, 4.4), look: new THREE.Vector3(0, 0.76, 0) },
    orbit: { pos: new THREE.Vector3(2.9, 2.4, 4.3), look: new THREE.Vector3(0, 0.85, 0) },
    top: { pos: new THREE.Vector3(0, 4.4, 1.6), look: new THREE.Vector3(0, 0.72, 0) }
  };

  function setPreset(name) {
    const p = presets[name] || presets.mushaf;
    camTargetPos = p.pos.clone();
    camTargetLook = p.look.clone();
  }

  function triggerPageFlip() {
    pageFlipProgress = 0;
    turningPivot.visible = true;
  }

  function focusFace(faceNumber) {
    highlightedFaceIdx = Math.max(0, Math.min(faceCount - 1, (Number(faceNumber) || 1) - 1));
    refreshMoteColors();
    triggerPageFlip();
  }

  const clock = new THREE.Clock();
  const stopLoop = scheduleLoop(() => {
    const dt = Math.min(0.05, clock.getDelta());
    const t = clock.getElapsedTime();

    if (autoSpin) {
      rootGroup.rotation.y += dt * 0.2;
      starRingOuter.rotation.z += dt * 0.28;
      emeraldOrb.rotation.y -= dt * 0.6;
      emeraldOrb.position.y = 1.88 + Math.sin(t * 2.0) * 0.04;
    }

    if (pageFlipProgress >= 0) {
      pageFlipProgress = Math.min(1, pageFlipProgress + dt * 1.45);
      const ease = 0.5 - 0.5 * Math.cos(pageFlipProgress * Math.PI);
      turningPivot.rotation.z = THREE.MathUtils.lerp(0.22, Math.PI - 0.22, ease);
      turningPivot.position.y = 0.13 + Math.sin(ease * Math.PI) * 0.08;
      if (pageFlipProgress >= 1) {
        pageFlipProgress = -1;
        turningPivot.visible = false;
      }
    }

    for (let i = 0; i < faceCount; i++) {
      const angle = (i / faceCount) * Math.PI * 2 + (autoSpin ? t * 0.14 : 0);
      const radius = 1.88 + Math.sin(i * 1.3) * 0.08;
      const y = 0.82 + Math.sin(t * 1.4 + i * 0.5) * 0.18 + (i % 3) * 0.14;
      _vec3.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      _euler.set(t * 0.4 + i, angle, 0);
      _quat.setFromEuler(_euler);
      const f = faces[i];
      const isSelected = i === highlightedFaceIdx;
      const s = isSelected ? 1.85 : (f?.count || 0) >= TASMEE3_TARGET ? 1.28 : 0.92;
      _scale.set(s, s, s);
      _mat4.compose(_vec3, _quat, _scale);
      motes.setMatrixAt(i, _mat4);

      if (isSelected) {
        focusRing.position.copy(_vec3);
        focusRing.rotation.x = t * 1.5;
        focusRing.rotation.y = t * 1.1;
      }
    }
    motes.instanceMatrix.needsUpdate = true;

    if (camTargetPos && camTargetLook) {
      camera.position.x = THREE.MathUtils.damp(camera.position.x, camTargetPos.x, 5, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, camTargetPos.y, 5, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, camTargetPos.z, 5, dt);
      controls.target.x = THREE.MathUtils.damp(controls.target.x, camTargetLook.x, 5, dt);
      controls.target.y = THREE.MathUtils.damp(controls.target.y, camTargetLook.y, 5, dt);
      controls.target.z = THREE.MathUtils.damp(controls.target.z, camTargetLook.z, 5, dt);
      if (camera.position.distanceTo(camTargetPos) < 0.03) {
        camTargetPos = null;
        camTargetLook = null;
      }
    }
    controls.update();
  });

  const ro = new ResizeObserver(() => {
    const w = mountEl.clientWidth;
    const h = mountEl.clientHeight;
    if (w > 0 && h > 0) {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    }
  });
  ro.observe(mountEl);

  renderer.domElement.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    stopLoop();
  });

  return {
    setPreset,
    triggerPageFlip,
    focusFace,
    toggleSpin: () => {
      autoSpin = !autoSpin;
      return autoSpin;
    },
    destroy: () => {
      stopLoop();
      ro.disconnect();
      controls.dispose();
      renderer.dispose();
    }
  };
}

function mountTasmee3ThreeScene(mountEl, initialCount) {
  if (!mountEl) return null;
  const ctx = createThreeRendererAndStudio(mountEl);
  if (!ctx) return null;

  const { renderer, scene, camera, controls, scheduleLoop } = ctx;
  camera.position.set(0, 2.2, 4.7);
  controls.target.set(0, 0.65, 0);
  controls.update();

  const group = new THREE.Group();
  scene.add(group);

  const goldMat = new THREE.MeshStandardMaterial({ color: 0xe8b948, roughness: 0.16, metalness: 0.92 });
  const emeraldCoreMat = new THREE.MeshPhysicalMaterial({
    color: 0x199c68,
    roughness: 0.12,
    metalness: 0.1,
    clearcoat: 1.0
  });
  const baseMat = new THREE.MeshStandardMaterial({ color: 0xf4efe2, roughness: 0.3, metalness: 0.05 });

  // Ground shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.8, 3.8),
    new THREE.MeshBasicMaterial({ map: createContactShadowTexture(), transparent: true, depthWrite: false, opacity: 0.48 })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.01;
  group.add(shadow);

  // Marble Base
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.32, 0.2, 40), baseMat);
  base.position.y = 0.1;
  group.add(base);

  const baseTrim = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.03, 14, 48), goldMat);
  baseTrim.rotation.x = Math.PI / 2;
  baseTrim.position.y = 0.2;
  group.add(baseTrim);

  // Central Faceted Emerald Jewel
  const jewel = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), emeraldCoreMat);
  jewel.position.y = 0.85;
  group.add(jewel);

  // Outer Crown Halo (lights up visibly when count > 33)
  const crownHalo = new THREE.Mesh(createOctagonalStarGeometry(1.52, 1.4, 0.05), goldMat);
  crownHalo.position.y = 0.85;
  crownHalo.rotation.x = Math.PI / 2;
  crownHalo.visible = initialCount > TASMEE3_TARGET;
  group.add(crownHalo);

  // 33 Orbital Tasmee3 Beads (InstancedMesh)
  const beadCount = TASMEE3_TARGET;
  const beadGeo = new THREE.SphereGeometry(0.088, 18, 18);
  const beadMat = new THREE.MeshStandardMaterial({ roughness: 0.22, metalness: 0.65 });
  const beads = new THREE.InstancedMesh(beadGeo, beadMat, beadCount);
  beads.frustumCulled = false;
  group.add(beads);

  let currentCount = Number(initialCount) || 0;
  let pulseBoost = 0;

  function applyColors() {
    const litCount = Math.min(beadCount, currentCount);
    for (let i = 0; i < beadCount; i++) {
      if (i < litCount) {
        _color.setHex(currentCount > TASMEE3_TARGET ? 0xffd15c : 0xe8b948);
      } else {
        _color.setHex(0xcbd6cf);
      }
      beads.setColorAt(i, _color);
    }
    if (beads.instanceColor) beads.instanceColor.needsUpdate = true;
    crownHalo.visible = currentCount >= TASMEE3_TARGET;
  }
  applyColors();

  const clock = new THREE.Clock();
  const stopLoop = scheduleLoop(() => {
    const dt = Math.min(0.05, clock.getDelta());
    const t = clock.getElapsedTime();
    pulseBoost = THREE.MathUtils.damp(pulseBoost, 0, 5, dt);

    jewel.rotation.y += dt * (0.45 + pulseBoost * 2.5);
    jewel.position.y = 0.85 + Math.sin(t * 2.2) * 0.04 + pulseBoost * 0.14;
    if (crownHalo.visible) {
      crownHalo.rotation.z -= dt * 0.55;
      const haloScale = currentCount > TASMEE3_TARGET ? 1.08 + Math.sin(t * 3) * 0.03 : 1.0;
      crownHalo.scale.set(haloScale, haloScale, 1);
    }

    const litCount = Math.min(beadCount, currentCount);
    for (let i = 0; i < beadCount; i++) {
      const a = (i / beadCount) * Math.PI * 2 + t * 0.22;
      const isLit = i < litCount;
      const r = isLit ? 1.24 : 1.34;
      const y = (isLit ? 0.92 : 0.64) + Math.sin(t * 2 + i * 0.35) * 0.04;
      const s = isLit ? 1.15 + pulseBoost * 0.25 : 0.78;
      _vec3.set(Math.cos(a) * r, y, Math.sin(a) * r);
      _quat.identity();
      _scale.set(s, s, s);
      _mat4.compose(_vec3, _quat, _scale);
      beads.setMatrixAt(i, _mat4);
    }
    beads.instanceMatrix.needsUpdate = true;
    controls.update();
  });

  const ro = new ResizeObserver(() => {
    const w = mountEl.clientWidth;
    const h = mountEl.clientHeight;
    if (w > 0 && h > 0) {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    }
  });
  ro.observe(mountEl);

  return {
    updateCount: (newCount) => {
      currentCount = Number(newCount) || 0;
      pulseBoost = 1;
      applyColors();
    },
    destroy: () => {
      stopLoop();
      ro.disconnect();
      controls.dispose();
      renderer.dispose();
    }
  };
}

/* ---------------- Theme, Typography & PWA Setup ---------------- */

const THEME_ORDER = ['dark', 'light', 'sepia'];
const THEME_SHORT_LABELS = {
  dark: 'الليلي',
  light: 'النهاري',
  sepia: 'العثماني'
};

function applySettingsToDOM(settings) {
  const root = document.documentElement;
  root.classList.toggle('dark', settings.theme === 'dark');
  root.classList.toggle('sepia', settings.theme === 'sepia');

  root.classList.toggle('no-ornaments', settings.ornaments === false);
  root.classList.toggle('reduced-motion', settings.animations === false);

  const fontMap = {
    Amiri: "'Amiri', 'Noto Naskh Arabic', Georgia, serif",
    'IBM Plex Sans Arabic': "'IBM Plex Sans Arabic', 'Noto Naskh Arabic', sans-serif",
    'Noto Naskh Arabic': "'Noto Naskh Arabic', 'Amiri', serif"
  };
  root.style.setProperty('--font-quran', fontMap[settings.fontFamily] || fontMap.Amiri);
  root.style.setProperty('--quran-font-size', `${Number(settings.fontSize) || 28}px`);

  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (themeMeta) {
    const metaColor =
      settings.theme === 'dark' ? '#061A12' : settings.theme === 'sepia' ? '#F5ECD8' : '#FAF9F4';
    themeMeta.setAttribute('content', metaColor);
  }

  const surahThemeBtn = document.getElementById('surah-theme-cycle-btn');
  if (surahThemeBtn) {
    surahThemeBtn.textContent = `المظهر: ${THEME_SHORT_LABELS[settings.theme] || 'الليلي'}`;
  }

  const themeBtnIcon = document.getElementById('theme-toggle-icon');
  if (themeBtnIcon) {
    if (settings.theme === 'light') {
      themeBtnIcon.innerHTML =
        '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 12.79A9 9 0 1111.21 3a7 7 0 009.79 9.79z"/>';
    } else if (settings.theme === 'sepia') {
      themeBtnIcon.innerHTML =
        '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"/>';
    } else {
      themeBtnIcon.innerHTML =
        '<circle cx="12" cy="12" r="4" stroke-width="2"/><path stroke-linecap="round" stroke-width="2" d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32l1.41-1.41"/>';
    }
  }
}

function cycleAppTheme() {
  const idx = THEME_ORDER.indexOf(state.settings.theme);
  const nextTheme = THEME_ORDER[(idx + 1) % THEME_ORDER.length];
  state.settings = saveSettings({ theme: nextTheme });
  applySettingsToDOM(state.settings);

  const setSel = document.getElementById('set-theme-select');
  if (setSel) {
    setSel.value = nextTheme;
    enhanceCustomSelect(setSel);
  }

  const msgMap = {
    dark: 'تم التبديل إلى الوضع الليلي',
    light: 'تم التبديل إلى الوضع النهاري',
    sepia: 'تم التبديل إلى مظهر الورق العثماني الدافئ'
  };
  showToast(msgMap[nextTheme] || 'تم تغيير المظهر');
}

function updateOfflineBanner() {
  let banner = document.getElementById('offline-indicator');
  if (!banner) {
    banner = document.createElement('div');
    banner.id = 'offline-indicator';
    banner.className = 'offline-indicator';
    banner.setAttribute('role', 'status');
    banner.innerHTML = '<span>⚡ أنت الآن دون اتصال — تقدمك محفوظ محليًا وسيتزامن تلقائيًا</span>';
    document.body.appendChild(banner);
  }
  banner.classList.toggle('is-visible', !navigator.onLine);
}

function isRunningStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
}

function registerPWA() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/service-worker.js').catch(() => {});
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    state.deferredInstallPrompt = e;
    const btn = document.getElementById('pwa-install-btn');
    if (btn && !isRunningStandalone()) btn.style.display = 'inline-flex';
  });

  window.addEventListener('appinstalled', () => {
    state.deferredInstallPrompt = null;
    const btn = document.getElementById('pwa-install-btn');
    if (btn) btn.style.display = 'none';
    closeModal('pwa-install-modal');
    showToast('تم تثبيت مقرأة ارتقِ على هاتفك بنجاح', 'success');
  });

  window.addEventListener('online', () => {
    updateOfflineBanner();
    showToast('عاد الاتصال بالإنترنت', 'success');
    if (getCurrentAuthUser()) syncWithCloudOnLogin().catch(() => null);
  });
  window.addEventListener('offline', updateOfflineBanner);
  updateOfflineBanner();
}

function openPWAInstallModal() {
  let modal = document.getElementById('pwa-install-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'pwa-install-modal';
    modal.className = 'modal-backdrop';
    modal.innerHTML = `
      <div class="modal-sheet" role="dialog" aria-modal="true">
        <div class="modal-header">
          <h3 class="modal-title">تثبيت تطبيق مَقْرَأَةُ ارْتَقِ على الهاتف</h3>
          <button type="button" class="icon-btn" data-close-modal="pwa-install-modal" aria-label="إغلاق">✕</button>
        </div>
        <div class="modal-body" id="pwa-install-modal-body"></div>
      </div>`;
    document.body.appendChild(modal);
  }

  const body = document.getElementById('pwa-install-modal-body');
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const hasNativePrompt = Boolean(state.deferredInstallPrompt);

  if (body) {
    body.innerHTML = `
      <p style="color:var(--text-secondary);line-height:1.8;margin-bottom:10px;">
        يمكنك تثبيت <strong>مقرأة ارتقِ</strong> كتطبيق مستقل على شاشة هاتفك ليعمل بسرعة وسلاسة وحتى مع ضعف الإنترنت.
      </p>
      ${
        hasNativePrompt
          ? `<button type="button" class="btn btn-primary" id="pwa-modal-native-btn" style="width:100%;margin-bottom:14px;">تثبيت التطبيق الآن بضغطة واحدة</button>`
          : ''
      }
      <div class="pwa-install-steps">
        <div class="pwa-install-step" style="${!isIOS ? 'border-color:var(--green-light);' : ''}">
          <strong style="color:var(--gold);display:block;margin-bottom:4px;">على هواتف أندرويد (Chrome):</strong>
          ١. اضغط على قائمة المتصفح (النقاط الثلاث بالأعلى).<br/>
          ٢. اختر <strong>«تثبيت التطبيق»</strong> أو <strong>«الإضافة إلى الشاشة الرئيسية»</strong>.<br/>
          ٣. اضغط <strong>تثبيت</strong> ليظهر ضمن تطبيقاتك.
        </div>
        <div class="pwa-install-step" style="${isIOS ? 'border-color:var(--green-light);' : ''}">
          <strong style="color:var(--gold);display:block;margin-bottom:4px;">على هواتف آيفون وآيباد (Safari):</strong>
          ١. افتح الموقع عبر متصفح <strong>Safari</strong>.<br/>
          ٢. اضغط زر <strong>المشاركة</strong> (المربع الذي يخرج منه سهم للأسفل/الأعلى).<br/>
          ٣. اختر <strong>«إضافة إلى الصفحة الرئيسية» (Add to Home Screen)</strong> ثم <strong>إضافة</strong>.
        </div>
      </div>`;

    document.getElementById('pwa-modal-native-btn')?.addEventListener('click', async () => {
      if (!state.deferredInstallPrompt) return;
      await state.deferredInstallPrompt.prompt();
      await state.deferredInstallPrompt.userChoice;
      state.deferredInstallPrompt = null;
      closeModal('pwa-install-modal');
    });
  }
  openModal('pwa-install-modal');
}

async function triggerPWAInstall() {
  if (isRunningStandalone()) {
    showToast('التطبيق مثبّت بالفعل ويعمل الآن في وضع التطبيق', 'success');
    return;
  }
  if (state.deferredInstallPrompt) {
    try {
      await state.deferredInstallPrompt.prompt();
      const choice = await state.deferredInstallPrompt.userChoice;
      state.deferredInstallPrompt = null;
      if (choice?.outcome === 'accepted') {
        const btn = document.getElementById('pwa-install-btn');
        if (btn) btn.style.display = 'none';
      }
      return;
    } catch {
      // fallback to guided modal
    }
  }
  openPWAInstallModal();
}

function renderHeaderAuthButton() {
  const btn = document.getElementById('header-auth-btn');
  if (!btn) return;
  const user = state.authUser;
  if (user) {
    const firstName = String(user.displayName || user.email || 'حسابي').split(' ')[0];
    btn.classList.add('is-signed-in');
    btn.title = `متصل بحساب: ${user.email || firstName}`;
    btn.innerHTML = `
      ${user.photoURL ? `<img class="header-auth-avatar" src="${esc(user.photoURL)}" alt="" referrerpolicy="no-referrer" />` : `<span class="header-sync-dot"></span>`}
      <span class="header-auth-label">${esc(firstName)}</span>
      <span class="header-sync-dot" aria-hidden="true"></span>`;
  } else {
    btn.classList.remove('is-signed-in');
    btn.title = 'تسجيل الدخول للمزامنة بين الهاتف والكمبيوتر';
    btn.innerHTML = `<span class="header-auth-label">دخول</span>`;
  }
}

async function handleGoogleLoginFlow() {
  try {
    state.isSyncing = true;
    await signInWithGoogle();
    showToast('تم تسجيل الدخول ومزامنة تقدمك بنجاح', 'success');
    closeModal('auth-modal');
  } catch (err) {
    if (err?.code === 'auth/popup-closed-by-user') return;
    showToast('تعذر إتمام تسجيل الدخول؛ يرجى المحاولة مرة أخرى', 'error');
  } finally {
    state.isSyncing = false;
  }
}

function openAuthModal() {
  let modal = document.getElementById('auth-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'auth-modal';
    modal.className = 'modal-backdrop';
    modal.innerHTML = `
      <div class="modal-sheet" role="dialog" aria-modal="true">
        <div class="modal-header">
          <h3 class="modal-title">الحساب والمزامنة السحابية</h3>
          <button type="button" class="icon-btn" data-close-modal="auth-modal" aria-label="إغلاق">✕</button>
        </div>
        <div class="modal-body" id="auth-modal-body"></div>
      </div>`;
    document.body.appendChild(modal);
  }

  const body = document.getElementById('auth-modal-body');
  const user = state.authUser;
  if (body) {
    if (user) {
      body.innerHTML = `
        <div style="display:flex;align-items:center;gap:12px;padding:14px;background:var(--bg-secondary);border-radius:14px;border:1px solid var(--border-color);margin-bottom:16px;">
          ${user.photoURL ? `<img src="${esc(user.photoURL)}" alt="" referrerpolicy="no-referrer" style="width:48px;height:48px;border-radius:50%;border:2px solid var(--gold);" />` : ''}
          <div>
            <div style="font-weight:700;font-size:1.02rem;">${esc(user.displayName || 'مستخدم مقرأة ارتقِ')}</div>
            <div style="font-size:0.84rem;color:var(--text-secondary);">${esc(user.email || '')}</div>
            <div style="font-size:0.8rem;color:var(--green-light);margin-top:3px;">● المزامنة السحابية مفعلة تلقائيًا</div>
          </div>
        </div>
        <p style="font-size:0.9rem;color:var(--text-secondary);line-height:1.8;margin-bottom:16px;">
          يتم حفظ تسميعاتك الـ٣٣، وموضع القراءة، والأذكار، والملاحظات، والروتين اليومي ومزامنتها تلقائيًا على جميع أجهزتك.
        </p>
        <div style="display:flex;flex-wrap:wrap;gap:10px;">
          <button type="button" class="btn btn-primary" id="auth-modal-sync-btn" style="flex:1;">مزامنة الآن</button>
          <button type="button" class="btn btn-danger" id="auth-modal-logout-btn">تسجيل الخروج</button>
        </div>`;

      document.getElementById('auth-modal-sync-btn')?.addEventListener('click', async () => {
        try {
          await syncWithCloudOnLogin();
          showToast('تمت المزامنة السحابية بنجاح', 'success');
        } catch {
          showToast('تعذر الاتصال بالسحابة حاليًا', 'error');
        }
      });

      document.getElementById('auth-modal-logout-btn')?.addEventListener('click', async () => {
        await signOutUser();
        closeModal('auth-modal');
        showToast('تم تسجيل الخروج؛ بياناتك لا تزال محفوظة محليًا');
      });
    } else {
      body.innerHTML = `
        <p style="font-size:0.95rem;line-height:1.85;margin-bottom:14px;">
          سجّل دخولك لحفظ تقدمك في الحفظ والتسميع والأذكار والروتين اليومي في السحابة، ومتابعة وردك من الهاتف أو الكمبيوتر دون فقدان أي بيانات.
        </p>
        <div style="padding:12px 14px;background:var(--bg-secondary);border-radius:12px;border:1px solid var(--border-color);font-size:0.86rem;color:var(--text-secondary);margin-bottom:16px;line-height:1.75;">
          ✓ دمج ذكي للتقدم الحالي المسجل على جهازك<br/>
          ✓ تحديث فوري بين الجوال والحاسوب<br/>
          ✓ يعمل حتى عند انقطاع الإنترنت ثم يزامن لاحقًا
        </div>
        <button type="button" class="btn btn-primary btn-lg" id="auth-modal-google-btn" style="width:100%;">
          تسجيل الدخول بحساب Google
        </button>`;
      document.getElementById('auth-modal-google-btn')?.addEventListener('click', handleGoogleLoginFlow);
    }
  }
  openModal('auth-modal');
}

/* ---------------- Lightweight AI Guide Widget (مرشد ارتقِ) ---------------- */

const AI_PAGE_WELCOME = {
  home: 'أهلاً بك في الصفحة الرئيسية! هنا تتابع سورتك ووجهك الحاليين، وتتابع الصلوات الخمس والمواقيت، والروتين الذكي للحفظ والعبادة.',
  surah: 'أهلاً بك في المصحف الشريف كاملًا! يمكنك اختيار أي سورة من السور الـ ١١٤ أو جزء أو صفحة (٦٠٤ صفحات)، والتنقل بالسحب على الهاتف، وتجربة مظهر الورق العثماني الدافئ.',
  prayers: 'أهلاً بك في صفحة مواقيت وتتبّع الصلاة! هنا تسجّل الصلوات الخمس يوميًا، وتحدد موقعك بالـ GPS أو المدينة لحساب المواقيت بدقة، وتعرف اتجاه القبلة والذكر المناسب للوقت الحالي.',
  tasmee3: 'أهلاً بك في صفحة التسميع! اختر أي سورة ثم اضغط لتسجيل كل مرة حتى تصل لـ ٣٣ مرة وتواصل بعدها بلا سقف لترسيخ الحفظ.',
  adhkar: 'أهلاً بك في قسم الأذكار اليومية! اختر أذكار الصباح أو المساء أو النوم وتابع إنجازك اليومي.',
  'adhkar-details': 'اضغط على زر الذكر لتقليل العداد تلقائيًا، وعند الإتمام يكتمل في روتينك اليومي.',
  achievements: 'هنا ترى إحصائياتك الحقيقية في حفظ المصحف الشريف (٦٠٤ صفحات) والسورة النشطة، وأيام المداومة والصلوات والشارات.',
  favorites: 'هنا تجمع آياتك من أي سورة وأوجهك وأذكارك المفضلة للوصول السريع.',
  notes: 'هنا تدون خواطر التدبر وتنبيهات التجويد وتربطها بأي سورة وآية ووجه.',
  settings: 'من هنا تسجّل دخولك للمزامنة السحابية، وتخصص الخط والمظهر (الليلي، النهاري، الورق العثماني)، وتثبت التطبيق على هاتفك.'
};

function initAIGuideWidget() {
  const pageKey = document.body.dataset.page || 'home';
  const inlineSurahBtn = document.getElementById('surah-ai-guide-btn');
  if (inlineSurahBtn) {
    inlineSurahBtn.addEventListener('click', () => openAIGuideModal());
  }

  if (pageKey === 'surah') {
    return;
  }

  if (!document.getElementById('ai-guide-fab')) {
    const fab = document.createElement('button');
    fab.type = 'button';
    fab.id = 'ai-guide-fab';
    fab.className = 'ai-guide-fab';
    fab.setAttribute('aria-label', 'مرشد ارتقِ الذكي للمساعدة');
    fab.innerHTML = '<span>✦</span><span>مرشد ارتقِ</span>';
    document.body.appendChild(fab);
    fab.addEventListener('click', () => openAIGuideModal());
  }

  if (!document.getElementById('ai-welcome-bubble') && !getOnboardingDone()) {
    const bubble = document.createElement('div');
    bubble.id = 'ai-welcome-bubble';
    bubble.className = 'ai-welcome-bubble';
    bubble.innerHTML = `
      <div style="font-weight:700;color:var(--gold);font-size:0.95rem;">أول مرة في مَقْرَأَةُ ارْتَقِ؟</div>
      <div style="font-size:0.84rem;color:var(--text-secondary);line-height:1.7;">
        أنا <strong>مرشد ارتقِ الذكي</strong>، أستطيع شرح الموقع وروتين الحفظ لك في ثوانٍ!
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button type="button" class="btn btn-primary btn-sm" id="ai-welcome-open-btn" style="flex:1;">اشرح لي الموقع</button>
        <button type="button" class="btn btn-outline btn-sm" id="ai-welcome-dismiss-btn">فهمت ✓</button>
      </div>`;
    document.body.appendChild(bubble);

    setTimeout(() => {
      if (!getOnboardingDone()) bubble.classList.add('is-open');
    }, 650);

    document.getElementById('ai-welcome-open-btn')?.addEventListener('click', () => {
      setOnboardingDone(true);
      bubble.classList.remove('is-open');
      openAIGuideModal('اشرح لي فكرة الموقع وكيف أبدأ في أول يوم لي باختصار');
    });

    document.getElementById('ai-welcome-dismiss-btn')?.addEventListener('click', () => {
      setOnboardingDone(true);
      bubble.classList.remove('is-open');
    });
  }
}

function buildLocalAIGuideFallback(questionText, pageKey) {
  const q = normalizeArabic(questionText);
  if (q.includes('صلا') || q.includes('مواقيت') || q.includes('قبل') || q.includes('موقع') || q.includes('فجر') || q.includes('ظهر') || q.includes('عصر') || q.includes('مغرب') || q.includes('عشاء')) {
    return 'في صفحة «مواقيت وتتبع الصلاة» يمكنك تسجيل الصلوات الخمس يوميًا، وتحديد موقعك تلقائيًا عبر الـ GPS أو اختيار مدينتك وطريقة الحساب لمعرفة المواقيت الدقيقة واتجاه القبلة، كما يقترح النظام الذكي عليك أذكار الصباح بعد الفجر وأذكار المساء بعد العصر تلقائيًا.';
  }
  if (q.includes('33') || q.includes('٣٣') || q.includes('تسميع') || q.includes('عداد')) {
    return 'في صفحة التسميع، اختر أي سورة من القرآن الكريم وكرر قراءة الوجه غيبًا واضغط «+ تسجيل تسميع مكتمل» حتى تصل إلى ٣٣ مرة (١٠٠٪)، ويمكنك المواصلة بعدها بلا حد لترسيخ الحفظ. أيام التسميع الرسمية للمجموعة هي: السبت والاثنين والأربعاء.';
  }
  if (q.includes('روتين') || q.includes('مزامن') || q.includes('دخول') || q.includes('سحاب')) {
    return 'يرتبط الروتين اليومي تلقائيًا بمواقيت الصلاة ليعرض لك الورد المناسب لكل وقت. وعند تسجيل الدخول بحساب Google من الأعلى أو من صفحة الإعدادات، تُحفظ إنجازاتك وتتزامن تلقائيًا بين الهاتف والكمبيوتر.';
  }
  if (q.includes('بد') || q.includes('حفظ') || q.includes('قران') || q.includes('سوره') || q.includes('مصحف')) {
    return 'لبدء حفظ القرآن الكريم في مقرأة ارتقِ: ١) افتح صفحة «المصحف الشريف» واضغط «فهرس السور والأجزاء» لاختيار السورة أو الجزء أو الصفحة، ثم اقرأ واستمع لتلاوة الشيخ الحصري. ٢) راجع التفسير وفعل اختبار الحفظ من الأدوات. ٣) انتقل لصفحة «التسميع» لتكرار الوجه ٣٣ مرة.';
  }
  if (q.includes('مظهر') || q.includes('عثمان') || q.includes('بيج') || q.includes('لون')) {
    return 'يدعم الموقع ٣ مظاهر للقراءة: الوضع الليلي، الوضع النهاري، ومظهر الورق العثماني الدافئ (بيج). يمكنك التبديل بينها من زر المظهر أعلى الشاشة أو من أدوات المصحف أو صفحة الإعدادات.';
  }
  if (q.includes('تثبيت') || q.includes('هاتف') || q.includes('تطبيق')) {
    return 'لتثبيت مقرأة ارتقِ على هاتفك كتطبيق مستقل: افتح صفحة الإعدادات واختر «تثبيت على الهاتف» في أندرويد (Chrome)، أو استخدم زر المشاركة ← «إضافة إلى الصفحة الرئيسية» في آيفون (Safari).';
  }
  return AI_PAGE_WELCOME[pageKey] || AI_PAGE_WELCOME.home;
}

function openAIGuideModal(autoPrompt = '') {
  let modal = document.getElementById('ai-guide-modal');
  const pageKey = document.body.dataset.page || 'home';

  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'ai-guide-modal';
    modal.className = 'modal-backdrop';
    modal.innerHTML = `
      <div class="modal-sheet" role="dialog" aria-modal="true">
        <div class="modal-header">
          <h3 class="modal-title">✦ مرشد ارتقِ الذكي</h3>
          <button type="button" class="icon-btn" data-close-modal="ai-guide-modal" aria-label="إغلاق">✕</button>
        </div>
        <div class="modal-body">
          <div class="ai-starter-chips" id="ai-starter-chips">
            <button type="button" class="ai-starter-chip" data-ai-prompt="اشرح لي فكرة الموقع باختصار">فكرة الموقع باختصار</button>
            <button type="button" class="ai-starter-chip" data-ai-prompt="كيف أبدأ حفظ القرآن الكريم هنا؟">كيف أبدأ الحفظ؟</button>
            <button type="button" class="ai-starter-chip" data-ai-prompt="ما معنى عداد ٣٣ مرة وأيام التسميع؟">عداد ٣٣ مرة</button>
            <button type="button" class="ai-starter-chip" data-ai-prompt="كيف يعمل الروتين اليومي والمزامنة السحابية؟">الروتين والمزامنة</button>
          </div>
          <div class="ai-chat-messages" id="ai-chat-messages">
            <div class="ai-msg-bubble is-ai">${esc(AI_PAGE_WELCOME[pageKey] || AI_PAGE_WELCOME.home)}</div>
          </div>
          <form id="ai-guide-form" style="display:flex;gap:8px;align-items:center;">
            <input type="text" id="ai-guide-input" class="input-control" style="flex:1;" maxlength="800" placeholder="اسألني أي سؤال عن الموقع..." required />
            <button type="submit" class="btn btn-primary" id="ai-guide-send-btn">إرسال</button>
          </form>
        </div>
      </div>`;
    document.body.appendChild(modal);

    const msgsEl = document.getElementById('ai-chat-messages');
    const inputEl = document.getElementById('ai-guide-input');
    const sendBtn = document.getElementById('ai-guide-send-btn');

    async function sendAIQuestion(questionText) {
      const q = String(questionText || '').trim();
      if (!q) return;

      setOnboardingDone(true);
      document.getElementById('ai-welcome-bubble')?.classList.remove('is-open');

      const userBubble = document.createElement('div');
      userBubble.className = 'ai-msg-bubble is-user';
      userBubble.textContent = q;
      msgsEl.appendChild(userBubble);

      const loadingBubble = document.createElement('div');
      loadingBubble.className = 'ai-msg-bubble is-ai';
      loadingBubble.textContent = 'جاري إعداد الإجابة...';
      msgsEl.appendChild(loadingBubble);
      msgsEl.scrollTop = msgsEl.scrollHeight;

      if (sendBtn) sendBtn.disabled = true;
      const activePageKey = document.body.dataset.page || 'home';
      try {
        const res = await fetch('/api/ai-guide', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: q,
            page: activePageKey,
            history: state.aiHistory.slice(-6)
          })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.reply) {
          loadingBubble.textContent = buildLocalAIGuideFallback(q, activePageKey);
        } else {
          loadingBubble.textContent = data.reply;
          state.aiHistory.push({ role: 'user', text: q }, { role: 'model', text: data.reply });
          if (state.aiHistory.length > 8) state.aiHistory = state.aiHistory.slice(-8);
        }
      } catch {
        loadingBubble.textContent = buildLocalAIGuideFallback(q, activePageKey);
      } finally {
        if (sendBtn) sendBtn.disabled = false;
        msgsEl.scrollTop = msgsEl.scrollHeight;
      }
    }

    modal._sendAIQuestion = sendAIQuestion;

    document.getElementById('ai-guide-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const val = inputEl?.value || '';
      if (inputEl) inputEl.value = '';
      await sendAIQuestion(val);
    });

    document.getElementById('ai-starter-chips')?.querySelectorAll('[data-ai-prompt]').forEach((chip) => {
      chip.addEventListener('click', () => sendAIQuestion(chip.dataset.aiPrompt));
    });
  }

  openModal('ai-guide-modal');
  if (autoPrompt && modal._sendAIQuestion) {
    modal._sendAIQuestion(autoPrompt);
  }
}

function initGlobalHeaderAndModals() {
  const themeBtn = document.getElementById('header-theme-btn');
  if (themeBtn) {
    themeBtn.addEventListener('click', cycleAppTheme);
  }

  const headerActions = document.querySelector('.header-actions');
  if (headerActions && !document.getElementById('header-auth-btn')) {
    const authBtn = document.createElement('button');
    authBtn.type = 'button';
    authBtn.id = 'header-auth-btn';
    authBtn.className = 'header-auth-btn';
    authBtn.innerHTML = '<span class="header-auth-label">دخول</span>';
    authBtn.addEventListener('click', openAuthModal);
    headerActions.insertBefore(authBtn, headerActions.firstChild);
  }

  subscribeAuthState((user) => {
    state.authUser = user || null;
    renderHeaderAuthButton();
    if (typeof renderSettingsAccountCard === 'function') {
      renderSettingsAccountCard();
    }
  });

  window.addEventListener('artaqi:cloud-sync', async () => {
    state.settings = getSettings();
    applySettingsToDOM(state.settings);
    updateNotificationsBadge();
    await renderPageRoutineStrip();
    if (typeof state.refreshPageFn === 'function') {
      await state.refreshPageFn();
    }
  });

  let lastCloudWarnAt = 0;
  window.addEventListener('artaqi:cloud-write-error', () => {
    if (!navigator.onLine) return;
    const now = Date.now();
    if (now - lastCloudWarnAt < 15000) return;
    lastCloudWarnAt = now;
    showToast('تم حفظ التغييرات محليًا، وتعذر الرفع السحابي مؤقتًا.', 'error');
  });

  const installBtn = document.getElementById('pwa-install-btn');
  if (installBtn) {
    if (isRunningStandalone()) {
      installBtn.style.display = 'none';
    } else {
      installBtn.style.display = 'inline-flex';
    }
    installBtn.addEventListener('click', triggerPWAInstall);
  }

  document.addEventListener('click', (e) => {
    const closeTarget = e.target.closest('[data-close-modal]');
    if (closeTarget) {
      closeModal(closeTarget.getAttribute('data-close-modal'));
    } else if (e.target.classList.contains('modal-backdrop')) {
      closeModal(e.target.id);
    }
  });

  document.getElementById('header-notifications-btn')?.addEventListener('click', openNotificationsModal);
  document.getElementById('header-search-btn')?.addEventListener('click', openGlobalSearchModal);

  initModalDragToClose();
  updateNotificationsBadge();
  initDesktopSidebarToggle();
  initAIGuideWidget();
  initNavigationPrefetchAndProgress();
}

function initNavigationPrefetchAndProgress() {
  if (!document.getElementById('top-nav-progress')) {
    const bar = document.createElement('div');
    bar.id = 'top-nav-progress';
    bar.className = 'top-nav-progress';
    bar.setAttribute('aria-hidden', 'true');
    document.body.appendChild(bar);
  }

  const prefetchedHrefs = new Set();
  const prefetchLink = (a) => {
    if (!a) return;
    const href = a.getAttribute('href');
    if (!href || !href.startsWith('/') || href.startsWith('/api/') || href.includes('#')) return;
    const path = href.split('?')[0];
    if (path === window.location.pathname || prefetchedHrefs.has(path)) return;
    prefetchedHrefs.add(path);
    const link = document.createElement('link');
    link.rel = 'prefetch';
    link.as = 'document';
    link.href = path;
    document.head.appendChild(link);
  };

  document.addEventListener(
    'pointerenter',
    (e) => {
      const a = e.target.closest?.('a[href^="/"]');
      if (a) prefetchLink(a);
    },
    { capture: true, passive: true }
  );

  document.addEventListener(
    'touchstart',
    (e) => {
      const a = e.target.closest?.('a[href^="/"]');
      if (a) prefetchLink(a);
    },
    { capture: true, passive: true }
  );

  document.addEventListener('click', (e) => {
    const a = e.target.closest?.('a[href^="/"]');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey || a.target === '_blank') return;
    const href = a.getAttribute('href') || '';
    if (href.startsWith('#') || (href.split('?')[0] === window.location.pathname && !href.includes('?'))) return;
    document.getElementById('top-nav-progress')?.classList.add('is-active');
  });
}

function initDesktopSidebarToggle() {
  const sidebar = document.querySelector('.desktop-sidebar');
  if (!sidebar) return;

  const LS_SIDEBAR_KEY = 'artaqi_sidebar_collapsed';
  function applyCollapsed(collapsed) {
    const isCollapsed = Boolean(collapsed);
    document.body.classList.toggle('sidebar-collapsed', isCollapsed);
    try {
      localStorage.setItem(LS_SIDEBAR_KEY, isCollapsed ? '1' : '0');
    } catch {
      // ignore
    }
    const headerBtn = document.getElementById('header-sidebar-toggle-btn');
    if (headerBtn) {
      headerBtn.setAttribute('aria-expanded', isCollapsed ? 'false' : 'true');
      headerBtn.title = isCollapsed ? 'إظهار القائمة الجانبية' : 'إخفاء القائمة الجانبية';
    }
    setTimeout(() => window.dispatchEvent(new Event('resize')), 250);
  }

  if (!sidebar.querySelector('.sidebar-top-bar')) {
    const topBar = document.createElement('div');
    topBar.className = 'sidebar-top-bar';
    topBar.innerHTML = `
      <span class="sidebar-top-label">التنقل السريع</span>
      <button type="button" class="sidebar-collapse-btn" id="sidebar-collapse-btn" aria-label="إخفاء القائمة الجانبية">
        <span>إخفاء</span>
        <span aria-hidden="true">›</span>
      </button>`;
    sidebar.insertBefore(topBar, sidebar.firstChild);
    topBar.querySelector('#sidebar-collapse-btn')?.addEventListener('click', () => applyCollapsed(true));
  }

  const header = document.querySelector('.top-header');
  if (header && !document.getElementById('header-sidebar-toggle-btn')) {
    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.id = 'header-sidebar-toggle-btn';
    toggleBtn.className = 'icon-btn header-sidebar-toggle-btn';
    toggleBtn.setAttribute('aria-label', 'إظهار أو إخفاء القائمة الجانبية');
    toggleBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/></svg>`;
    toggleBtn.addEventListener('click', () => {
      applyCollapsed(!document.body.classList.contains('sidebar-collapsed'));
    });
    const brandLink = header.querySelector('.brand-link');
    if (brandLink) {
      const rightStart = document.createElement('div');
      rightStart.style.cssText = 'display:flex;align-items:center;gap:8px;min-width:0;';
      header.insertBefore(rightStart, brandLink);
      rightStart.appendChild(toggleBtn);
      rightStart.appendChild(brandLink);
    }
  }

  if (!document.getElementById('sidebar-reopen-tab')) {
    const reopenTab = document.createElement('button');
    reopenTab.type = 'button';
    reopenTab.id = 'sidebar-reopen-tab';
    reopenTab.className = 'sidebar-reopen-tab';
    reopenTab.setAttribute('aria-label', 'إظهار القائمة الجانبية');
    reopenTab.innerHTML = '<span>☰</span><span>القائمة</span>';
    document.body.appendChild(reopenTab);
    reopenTab.addEventListener('click', () => applyCollapsed(false));
  }

  let initialCollapsed = false;
  try {
    initialCollapsed = localStorage.getItem(LS_SIDEBAR_KEY) === '1';
  } catch {
    initialCollapsed = false;
  }
  applyCollapsed(initialCollapsed);
}

async function updateNotificationsBadge() {
  const badge = document.getElementById('header-notif-badge');
  if (!badge) return;
  const session = getNextOfficialTasmee3Session();
  const routine = await getDailyRoutine().catch(() => ({}));
  const smartCtx = getSmartSpiritualContext({ settings: state.settings, routine });

  let count = session.isOfficialToday ? 1 : 0;
  if (state.settings.notifyAdhkar) {
    count += smartCtx.reminderAction ? 1 : 0;
  }
  if (smartCtx.prayersDoneCount < smartCtx.totalPrayers) {
    count += 1;
  }
  badge.dataset.count = String(count);
  badge.textContent = count > 0 ? toArabicDigits(count) : '';
}

async function openNotificationsModal() {
  let modal = document.getElementById('global-notifications-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'global-notifications-modal';
    modal.className = 'modal-backdrop';
    modal.innerHTML = `
      <div class="modal-sheet" role="dialog" aria-modal="true">
        <div class="modal-header">
          <h3 class="modal-title">التنبيهات والتذكير الذكي</h3>
          <button type="button" class="icon-btn" data-close-modal="global-notifications-modal" aria-label="إغلاق">✕</button>
        </div>
        <div class="modal-body" id="notifications-modal-body"></div>
      </div>`;
    document.body.appendChild(modal);
  }

  const body = document.getElementById('notifications-modal-body');
  const session = getNextOfficialTasmee3Session();
  const meta = state.quranMeta || (await loadQuranMeta());
  state.quranMeta = meta;
  const currentSurahNum = getCurrentSurahNumber();
  const activeBundle = await loadSurahBundle(currentSurahNum);
  const adhkar = state.adhkar || (await loadAdhkarData());
  const stats = await computeUserStats(meta, adhkar, activeBundle);
  const currentFace = (await getFaceProgress(getCurrentFaceId())) || stats.faces[0];
  const remaining = Math.max(0, (currentFace?.target || TASMEE3_TARGET) - (currentFace?.count || 0));
  const smartCtx = getSmartSpiritualContext({
    settings: state.settings,
    routine: stats.todayRoutine,
    adhkarProgressMap: stats.adhkarProgressMap
  });

  const items = [];
  if (state.settings.notifyAdhkar && smartCtx.reminderAction) {
    items.push({
      title: smartCtx.reminderAction.title,
      desc: smartCtx.reminderAction.desc,
      href: smartCtx.reminderAction.href,
      btnLabel: 'البدء الآن'
    });
  }
  items.push({
    title: `الصلاة القادمة: ${smartCtx.nextPrayer.label} (${smartCtx.nextPrayer.formatted})`,
    desc: `يتبقى ${smartCtx.nextPrayer.countdownText} · الصلوات المسجلة اليوم: ${toArabicDigits(smartCtx.prayersDoneCount)} من ٥`,
    href: '/prayers.html',
    btnLabel: 'مواقيت وتتبّع الصلاة'
  });
  if (state.settings.notifyTasmee3Days) {
    items.push({
      title: session.isOfficialToday ? 'اليوم موعد تسميع رسمي للمجموعة' : `موعد التسميع القادم: ${session.nextDayName}`,
      desc: `${session.relativeLabel} — ${session.formattedGregorian}`
    });
  }
  if (state.settings.notifyGoal && currentFace) {
    items.push({
      title: remaining === 0 ? `أتممت هدف ${currentFace.title}` : `المتبقي في ${currentFace.title}`,
      desc:
        remaining === 0
          ? `أحسنت! أتممت ${toArabicDigits(currentFace.count)} تسميعًا.`
          : `تبقّى لك ${toArabicDigits(remaining)} تسميعًا للوصول إلى ٣٣ مرة.`
    });
  }
  if (state.settings.notifyAdhkar) {
    items.push({
      title: 'ورد الأذكار اليومي',
      desc: `نسبة إنجاز الأذكار الحالية: ${toArabicDigits(stats.adhkarOverallPercent)}٪.`
    });
  }

  body.innerHTML = items.length
    ? items
        .map(
          (item) => `
      <div class="card" style="margin-bottom:12px;padding:16px;">
        <div style="font-weight:700;margin-bottom:4px;color:var(--green-primary);">${esc(item.title)}</div>
        <div style="font-size:0.9rem;color:var(--text-secondary);">${esc(item.desc)}</div>
        ${item.href ? `<a href="${esc(item.href)}" class="btn btn-gold btn-sm" style="margin-top:10px;">${esc(item.btnLabel || 'فتح')}</a>` : ''}
      </div>`
        )
        .join('')
    : '<div class="empty-state">تم إيقاف التنبيهات من الإعدادات.</div>';

  openModal('global-notifications-modal');
}

async function openGlobalSearchModal() {
  let modal = document.getElementById('global-search-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'global-search-modal';
    modal.className = 'modal-backdrop';
    modal.innerHTML = `
      <div class="modal-sheet" role="dialog" aria-modal="true">
        <div class="modal-header">
          <h3 class="modal-title">البحث في القرآن والمقرأة</h3>
          <button type="button" class="icon-btn" data-close-modal="global-search-modal" aria-label="إغلاق">✕</button>
        </div>
        <div class="modal-body">
          <input type="search" id="global-search-input" class="input-control" style="width:100%;margin-bottom:14px;" placeholder="ابحث عن آية أو اسم سورة أو رقم صفحة أو ذكر أو ملاحظة...">
          <div id="global-search-results"></div>
        </div>
      </div>`;
    document.body.appendChild(modal);

    document.getElementById('global-search-input').addEventListener('input', async (e) => {
      await runGlobalSearch(e.target.value);
    });
  }
  openModal('global-search-modal');
  setTimeout(() => document.getElementById('global-search-input')?.focus(), 80);
  await runGlobalSearch(document.getElementById('global-search-input')?.value || '');
}

async function runGlobalSearch(query) {
  const container = document.getElementById('global-search-results');
  if (!container) return;
  const rawTrim = query.trim();
  const q = normalizeArabic(rawTrim);
  if (!q) {
    container.innerHTML = '<div class="empty-state">اكتب كلمة من آية أو اسم سورة أو رقم صفحة (١–٦٠٤) أو ذكر أو ملاحظة للبحث الفوري في القرآن الكريم كاملًا.</div>';
    return;
  }

  const [meta, adhkar, notes, searchIndex] = await Promise.all([
    state.quranMeta || loadQuranMeta(),
    state.adhkar || loadAdhkarData(),
    getAllNotes(),
    loadQuranSearchIndex()
  ]);
  state.quranMeta = meta;

  let html = '';

  const pageMatch = rawTrim.match(/^(?:صفحة|صفحه|ص|page)?\s*(\d{1,3})$/i);
  if (pageMatch) {
    const pNum = Number(pageMatch[1]);
    if (pNum >= 1 && pNum <= 604) {
      const pInfo = meta.pages[pNum - 1];
      const sMeta = pInfo ? meta.surahs[(pInfo.startSurah || 1) - 1] : null;
      html += `<div style="font-weight:700;color:var(--green-primary);margin:8px 0;">انتقال مباشر لصفحة المصحف</div>`;
      html += `
        <a href="/surah.html?page=${pNum}" class="card" style="display:block;margin-bottom:8px;padding:12px;">
          <div style="font-weight:700;color:var(--gold);">صفحة ${toArabicDigits(pNum)} من المصحف الشريف</div>
          <div style="font-size:0.82rem;color:var(--text-secondary);">${esc(sMeta?.name || '')} · الجزء ${toArabicDigits(pInfo?.juz || 1)}</div>
        </a>`;
    }
  }

  const juzMatch = rawTrim.match(/^(?:الجزء|جزء|juz)\s*(\d{1,2})$/i);
  if (juzMatch) {
    const jNum = Number(juzMatch[1]);
    if (jNum >= 1 && jNum <= 30) {
      const jInfo = meta.juz[jNum - 1];
      html += `<div style="font-weight:700;color:var(--green-primary);margin:8px 0;">الانتقال للجزء</div>`;
      html += `
        <a href="/surah.html?juz=${jNum}" class="card" style="display:block;margin-bottom:8px;padding:12px;">
          <div style="font-weight:700;color:var(--gold);">${esc(jInfo?.name || `الجزء ${toArabicDigits(jNum)}`)}</div>
          <div style="font-size:0.82rem;color:var(--text-secondary);">يبدأ من صفحة ${toArabicDigits(jInfo?.startPage || 1)}</div>
        </a>`;
    }
  }

  const surahMatches = meta.surahs
    .filter(
      (s) =>
        String(s.number) === rawTrim ||
        normalizeArabic(s.name).includes(q) ||
        normalizeArabic(s.shortName).includes(q)
    )
    .slice(0, 6);

  if (surahMatches.length) {
    html += `<div style="font-weight:700;color:var(--green-primary);margin:10px 0 8px;">السور (${toArabicDigits(surahMatches.length)})</div>`;
    html += surahMatches
      .map(
        (s) => `
      <a href="/surah.html?surah=${s.number}&page=${s.startPage}" class="card" style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;padding:12px;">
        <div>
          <div style="font-family:var(--font-quran);font-size:1.18rem;font-weight:700;">${toArabicDigits(s.number)}. ${esc(s.name)}</div>
          <div style="font-size:0.8rem;color:var(--text-secondary);">${esc(s.revelationType)} · ${toArabicDigits(s.ayahCount)} آية · صفحة ${toArabicDigits(s.startPage)}</div>
        </div>
        <span style="font-size:0.82rem;color:var(--gold);font-weight:700;">فتح</span>
      </a>`
      )
      .join('');
  }

  const ayahMatches =
    q.length >= 2 && !/^\d+$/.test(rawTrim)
      ? searchIndex.filter((it) => it.n.includes(q)).slice(0, 10)
      : [];

  if (ayahMatches.length) {
    html += `<div style="font-weight:700;color:var(--green-primary);margin:12px 0 8px;">آيات من القرآن الكريم</div>`;
    html += ayahMatches
      .map((it) => {
        const sMeta = meta.surahs[it.s - 1];
        return `
      <a href="/surah.html?surah=${it.s}&page=${it.p}&ayah=${it.a}" class="card" style="display:block;margin-bottom:8px;padding:12px;">
        <div style="font-family:var(--font-quran);font-size:1.15rem;margin-bottom:4px;">${esc(it.t)}</div>
        <div style="font-size:0.8rem;color:var(--text-secondary);">${esc(sMeta?.name || `سورة ${it.s}`)} · الآية ${toArabicDigits(it.a)} · صفحة ${toArabicDigits(it.p)}</div>
      </a>`;
      })
      .join('');
  }

  const dhikrMatches = [];
  for (const cat of adhkar.categories) {
    for (const item of cat.items) {
      if (normalizeArabic(item.text).includes(q) || normalizeArabic(cat.title).includes(q)) {
        dhikrMatches.push({ cat, item });
      }
    }
  }

  if (dhikrMatches.length) {
    html += `<div style="font-weight:700;color:var(--green-primary);margin:12px 0 8px;">الأذكار</div>`;
    html += dhikrMatches
      .slice(0, 5)
      .map(
        ({ cat, item }) => `
      <a href="/adhkar-details.html?category=${encodeURIComponent(cat.id)}" class="card" style="display:block;margin-bottom:8px;padding:12px;">
        <div style="font-size:0.94rem;margin-bottom:4px;">${esc(item.text.slice(0, 120))}...</div>
        <div style="font-size:0.8rem;color:var(--text-secondary);">${esc(cat.title)}</div>
      </a>`
      )
      .join('');
  }

  const noteMatches = notes.filter(
    (n) => normalizeArabic(n.title).includes(q) || normalizeArabic(n.content).includes(q)
  );

  if (noteMatches.length) {
    html += `<div style="font-weight:700;color:var(--green-primary);margin:12px 0 8px;">الملاحظات</div>`;
    html += noteMatches
      .slice(0, 5)
      .map(
        (n) => `
      <a href="/notes.html" class="card" style="display:block;margin-bottom:8px;padding:12px;">
        <div style="font-weight:700;">${esc(n.title)}</div>
        <div style="font-size:0.85rem;color:var(--text-secondary);">${esc(n.content.slice(0, 100))}</div>
      </a>`
      )
      .join('');
  }

  container.innerHTML = html || '<div class="empty-state">لم يتم العثور على نتائج مطابقة.</div>';
}

/* ---------------- Daily Routine & Page-by-Page Smart Routine ---------------- */

const DAILY_ROUTINE_ITEMS = [
  { key: 'fajrPrayer', label: 'صلاة الفجر وبداية اليوم', href: '/prayers.html' },
  { key: 'tilawahDone', label: 'ورد التلاوة (المصحف الشريف)', href: '/surah.html' },
  { key: 'tasmee3Done', label: 'ورد التسميع (٣٣ مرة)', href: '/tasmee3.html' },
  { key: 'morningAdhkar', label: 'أذكار الصباح', href: '/adhkar-details.html?category=sabah' },
  { key: 'eveningAdhkar', label: 'أذكار المساء', href: '/adhkar-details.html?category=masaa' },
  { key: 'tadabburDone', label: 'تفسير وتدبر آية', href: '/notes.html' }
];

const PAGE_ROUTINES = {
  home: {
    title: 'روتين الصفحة الرئيسية',
    steps: [
      { label: 'تفقد السورة والوجه الحالي', href: '#home-hero-face', routineKey: 'tilawahDone', active: true },
      { label: 'تحقق من الصلوات والورد', href: '#home-prayer-tracker-card', routineKey: 'fajrPrayer' },
      { label: 'انتقل للتلاوة أو التسميع', href: '/tasmee3.html', routineKey: 'tasmee3Done' }
    ]
  },
  surah: {
    title: 'روتين صفحة المصحف',
    steps: [
      { label: 'تلاوة واستماع بالحصري', href: '#surah-audio-dock', routineKey: 'tilawahDone', active: true },
      { label: 'فهم التفسير والمتشابهات', href: '#mushaf-reader-content', routineKey: 'tadabburDone' },
      { label: 'اختبار الحفظ ثم التسميع', href: '/tasmee3.html', routineKey: 'tasmee3Done' }
    ]
  },
  prayers: {
    title: 'روتين الصلوات الخمس',
    steps: [
      { label: 'تحقق من المواقيت والموقع', href: '#prayers-location-card' },
      { label: 'سجّل صلواتك الخمس اليوم', href: '#prayers-checklist-card', routineKey: 'fajrPrayer', active: true },
      { label: 'أذكار الصباح والمساء والورد', href: '/adhkar.html', routineKey: 'morningAdhkar' }
    ]
  },
  tasmee3: {
    title: 'روتين صفحة التسميع',
    steps: [
      { label: 'اختيار السورة والوجه', href: '#tasmee3-side-summary' },
      { label: 'تسجيل التكرار حتى ٣٣ مرة', href: '#tasmee3-counter-container', routineKey: 'tasmee3Done', active: true },
      { label: 'مراجعة الأوجه وتوثيق الإنجاز', href: '/achievements.html' }
    ]
  },
  adhkar: {
    title: 'روتين الأذكار اليومية',
    steps: [
      { label: 'أذكار الصباح', href: '/adhkar-details.html?category=sabah', routineKey: 'morningAdhkar', active: true },
      { label: 'أذكار المساء', href: '/adhkar-details.html?category=masaa', routineKey: 'eveningAdhkar' },
      { label: 'أذكار ما بعد الصلاة والنوم', href: '/adhkar-details.html?category=nawm' }
    ]
  },
  'adhkar-details': {
    title: 'روتين ترديد الذكر',
    steps: [
      { label: 'قراءة الذكر بتركيز', href: '#adhkar-items-list', active: true },
      { label: 'الضغط حتى يكتمل العداد', href: '#adhkar-items-list' },
      { label: 'العودة لباقي الأذكار', href: '/adhkar.html' }
    ]
  },
  achievements: {
    title: 'روتين متابعة الإنجاز',
    steps: [
      { label: 'مراجعة نسبة حفظ القرآن', href: '#achievements-stats-grid', active: true },
      { label: 'مراقبة أيام المداومة والصلوات', href: '#achievements-charts-grid' },
      { label: 'استكمال الشارات المفتوحة', href: '#achievements-badges-grid' }
    ]
  },
  favorites: {
    title: 'روتين المفضلة',
    steps: [
      { label: 'مراجعة الآيات المحفوظة', href: '#favorites-list', active: true },
      { label: 'الاستماع السريع للآية', href: '#favorites-list' },
      { label: 'فتح الموضع في المصحف', href: '/surah.html' }
    ]
  },
  notes: {
    title: 'روتين التدبر والملاحظات',
    steps: [
      { label: 'تدوين فائدة أو تنبيه تجويد', href: '#note-editor-form', routineKey: 'tadabburDone', active: true },
      { label: 'ربط الفائدة بالسورة والآية', href: '#note-ayah-input' },
      { label: 'مراجعة التدوينات السابقة', href: '#notes-list' }
    ]
  },
  settings: {
    title: 'روتين الإعدادات والمزامنة',
    steps: [
      { label: 'تسجيل الدخول للمزامنة', href: '#settings-cloud-account-card', active: true },
      { label: 'تثبيت التطبيق على الهاتف', href: '#settings-cloud-account-card' },
      { label: 'حفظ نسخة احتياطية', href: '#btn-export-data' }
    ]
  }
};

async function renderPageRoutineStrip() {
  const main = document.querySelector('main.main-container');
  if (!main) return;
  const pageKey = document.body.dataset.page || 'home';
  if (pageKey === 'home') {
    document.getElementById('page-routine-strip')?.remove();
    return;
  }
  const cfg = PAGE_ROUTINES[pageKey] || PAGE_ROUTINES.home;
  const routine = await getDailyRoutine().catch(() => ({}));
  const smart = getSmartSpiritualContext({ settings: state.settings, routine });

  let strip = document.getElementById('page-routine-strip');
  if (!strip) {
    strip = document.createElement('section');
    strip.id = 'page-routine-strip';
    strip.className = 'page-routine-strip';
    strip.setAttribute('aria-label', cfg.title);
    main.insertBefore(strip, main.firstChild);
  }

  strip.innerHTML = `
    <div class="page-routine-head">
      <span>✦</span>
      <span>${esc(cfg.title)}</span>
      <span style="margin-inline-start:auto;font-size:0.76rem;color:var(--gold);font-weight:600;">${esc(smart.window.badge)}</span>
    </div>
    <div class="page-routine-steps">
      ${cfg.steps
        .map((step, idx) => {
          const isDone = Boolean(step.routineKey && routine[step.routineKey]);
          const cls = isDone ? 'is-done' : step.active ? 'is-active' : '';
          return `
            <a href="${esc(step.href)}" class="routine-step-chip ${cls}">
              <span class="routine-step-num">${isDone ? '✓' : toArabicDigits(idx + 1)}</span>
              <span>${esc(step.label)}</span>
            </a>`;
        })
        .join('')}
    </div>`;
}

let homePrayerSyncHook = null;

async function renderHomeDailyRoutineCard() {
  const card = document.getElementById('home-daily-routine-card');
  if (!card) return;
  const routine = await getDailyRoutine();
  const adhkarData = state.adhkar || (await loadAdhkarData().catch(() => null));
  if (adhkarData) state.adhkar = adhkarData;
  const adhkarProgressMap = adhkarData
    ? await getAllAdhkarProgress(adhkarData.categories).catch(() => null)
    : null;
  const smart = getSmartSpiritualContext({
    settings: state.settings,
    routine,
    adhkarProgressMap
  });
  const win = smart.window;
  const doneCount = DAILY_ROUTINE_ITEMS.filter((it) => Boolean(routine[it.key])).length;
  const pct = Math.round((doneCount / DAILY_ROUTINE_ITEMS.length) * 100);

  card.innerHTML = `
    <div class="daily-routine-header">
      <div>
        <div class="fajr-window-pill">✦ ${esc(win.badge)}</div>
        <h2 style="font-family:var(--font-quran);font-size:1.45rem;margin-top:8px;">الروتين اليومي للحفظ والعبادة</h2>
        <p style="font-size:0.88rem;color:var(--text-secondary);margin-top:2px;">${esc(win.subtitle)}</p>
      </div>
      <div style="display:flex;align-items:center;gap:12px;">
        ${createProgressRingSVG({
          percent: pct,
          size: 82,
          strokeWidth: 7,
          label: `${toArabicDigits(doneCount)}/${toArabicDigits(DAILY_ROUTINE_ITEMS.length)}`
        })}
        <a href="${esc(win.adhkarHref)}" class="btn btn-gold btn-sm">${esc(win.adhkarLabel)}</a>
      </div>
    </div>
    <div class="routine-steps-grid">
      ${DAILY_ROUTINE_ITEMS.map((item) => {
        const checked = Boolean(routine[item.key]);
        return `
          <button type="button" class="routine-check-btn ${checked ? 'is-checked' : ''}" data-routine-toggle="${item.key}">
            <span class="routine-check-box">${checked ? '✓' : ''}</span>
            <span style="font-size:0.88rem;font-weight:600;">${esc(item.label)}</span>
          </button>`;
      }).join('')}
    </div>`;

  card.querySelectorAll('[data-routine-toggle]').forEach((btn) =>
    btn.addEventListener('click', async () => {
      const key = btn.dataset.routineToggle;
      await toggleRoutineItem(key);
      await renderHomeDailyRoutineCard();
      await homePrayerSyncHook?.();
      await renderPageRoutineStrip();
      updateNotificationsBadge();
    })
  );
}

/* ---------------- 1. Home Page (index.html) ---------------- */

async function initHomePage() {
  const [meta, adhkar] = await Promise.all([loadQuranMeta(), loadAdhkarData()]);
  state.quranMeta = meta;
  state.adhkar = adhkar;

  let activeSurahNum = getCurrentSurahNumber();
  let threeCtrl = null;
  let currentMapTab = 'surah';

  async function renderHome(targetSurahNum = activeSurahNum) {
    activeSurahNum = setCurrentSurahNumber(targetSurahNum);
    const activeBundle = await loadSurahBundle(activeSurahNum);
    const stats = await computeUserStats(meta, adhkar, activeBundle);

    let currentFaceId = getCurrentFaceId();
    const inferredFaceSurah = inferSurahFromFaceId(currentFaceId);
    let currentFace =
      inferredFaceSurah === activeSurahNum
        ? stats.faces.find((f) => f.id === currentFaceId)
        : null;
    if (!currentFace) {
      currentFace = stats.faces[0];
      if (currentFace) setCurrentFaceId(currentFace.id);
    }

    const target = currentFace?.target || TASMEE3_TARGET;
    const count = currentFace?.count || 0;
    const remaining = Math.max(0, target - count);
    const readinessPercent = Math.round((count / target) * 100);
    const rank = getTasmee3Rank(count);
    const session = getNextOfficialTasmee3Session();
    const lastRead = getLastRead();
    const lastReadSurahMeta = meta.surahs[(lastRead.surahNumber || 2) - 1] || meta.surahs[1];

    // Destroy previous WebGL scene cleanly before remounting
    if (threeCtrl?.destroy) {
      threeCtrl.destroy();
      threeCtrl = null;
    }

    const heroEl = document.getElementById('home-hero-face');
    if (heroEl && currentFace) {
      heroEl.innerHTML = `
        <div class="hero-grid">
          <div>
            <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-bottom:8px;">
              <div class="hero-kicker" style="margin-bottom:0;">
                <span>الوجه الحالي</span>
                <span>·</span>
                <span>${esc(rank.title)}</span>
              </div>
              <select id="home-quick-surah-select" class="select-control" aria-label="اختر السورة النشطة" style="min-height:36px;font-size:0.84rem;padding:4px 10px;">
                ${meta.surahs
                  .map(
                    (s) =>
                      `<option value="${s.number}" ${s.number === activeSurahNum ? 'selected' : ''}>${toArabicDigits(s.number)}. ${esc(s.name)}</option>`
                  )
                  .join('')}
              </select>
            </div>
            <h1 class="hero-face-title">${esc(currentFace.title)} — ${esc(activeBundle.surah.name)}</h1>
            <div class="hero-meta-row">
              <span>الآيات <strong class="tabular-nums">${toArabicDigits(currentFace.startAyah)}–${toArabicDigits(currentFace.endAyah)}</strong></span>
              <span>·</span>
              <span>صفحة <strong class="tabular-nums">${toArabicDigits(currentFace.mushafPage)}</strong></span>
              <span>·</span>
              <span><strong class="tabular-nums">${toArabicDigits(currentFace.ayahCount || currentFace.endAyah - currentFace.startAyah + 1)}</strong> آيات</span>
            </div>

            <div class="hero-progress-strip">
              ${createProgressRingSVG({
                percent: readinessPercent,
                size: 92,
                strokeWidth: 8,
                label: `${toArabicDigits(readinessPercent)}٪`
              })}
              <div>
                <div style="font-weight:700;font-size:1.05rem;">
                  تم التسميع: <span class="tabular-nums" style="color:var(--green-primary);">${toArabicDigits(count)}</span> من <span class="tabular-nums">${toArabicDigits(target)}</span>
                </div>
                <div style="font-size:0.88rem;color:var(--text-secondary);margin-top:3px;">
                  ${remaining === 0 ? 'مبارك! الوجه جاهز للتسميع ويمكنك المواصلة لتجاوز ١٠٠٪' : `المتبقي للهدف الأساسي: ${toArabicDigits(remaining)} مرة`}
                </div>
              </div>
            </div>

            <div class="hero-actions">
              <a href="/tasmee3.html?surah=${activeSurahNum}&face=${encodeURIComponent(currentFace.id)}" class="btn btn-primary btn-lg">الانتقال إلى التسميع</a>
              <a href="/surah.html?surah=${activeSurahNum}&page=${currentFace.mushafPage}" class="btn btn-outline btn-lg">تلاوة الوجه</a>
            </div>
          </div>

          <div class="three-stage-card" aria-label="عرض ثلاثي الأبعاد للمصحف الشريف">
            <div class="three-hud-top">مجسم المصحف · ${toArabicDigits(stats.totalStandardFaces)} وجهًا</div>
            <div id="home-three-mount" class="three-canvas-mount"></div>
            <div class="three-hud-bar">
              <button type="button" class="three-hud-btn active" data-three-preset="mushaf">المصحف</button>
              <button type="button" class="three-hud-btn" data-three-preset="orbit">المدار</button>
              <button type="button" class="three-hud-btn" id="home-three-flip-btn">تقليب</button>
              <button type="button" class="three-hud-btn" id="home-three-spin-btn">تدوير</button>
            </div>
          </div>
        </div>`;

      document.getElementById('home-quick-surah-select')?.addEventListener('change', async (e) => {
        const nextSurah = Number(e.target.value) || 2;
        setCurrentFaceId(buildStandardFaceId(nextSurah, 1));
        await renderHome(nextSurah);
      });

      const threeMount = document.getElementById('home-three-mount');
      const mountToken = Symbol('threeMount');
      heroEl._threeMountToken = mountToken;
      requestAnimationFrame(() => {
        setTimeout(() => {
          if (heroEl._threeMountToken !== mountToken || !document.body.contains(threeMount)) return;
          threeCtrl = mountHomeThreeScene(threeMount, stats.standardFaces, {
            surahTitle: activeBundle.surah.name
          });
          if (threeCtrl) {
            heroEl.querySelectorAll('[data-three-preset]').forEach((btn) =>
              btn.addEventListener('click', () => {
                heroEl.querySelectorAll('[data-three-preset]').forEach((b) => b.classList.remove('active'));
                btn.classList.add('active');
                threeCtrl.setPreset(btn.dataset.threePreset);
              })
            );
            document.getElementById('home-three-flip-btn')?.addEventListener('click', () => {
              threeCtrl.triggerPageFlip();
            });
            document.getElementById('home-three-spin-btn')?.addEventListener('click', (e) => {
              const spinning = threeCtrl.toggleSpin();
              e.currentTarget.textContent = spinning ? 'تدوير' : 'متوقف';
            });
          }
        }, 16);
      });
    }

    // 4-Card Primary Metrics Row (Full Quran + Active Surah)
    const statsGrid = document.getElementById('home-secondary-stats');
    if (statsGrid) {
      statsGrid.innerHTML = `
        <div class="stat-card stagger-reveal" style="--stagger-i:0;">
          <div class="stat-label">حفظ القرآن الكريم</div>
          <div class="stat-value stat-value-gold">${toArabicDigits(stats.quranMemorizationPercent)}٪</div>
          <div class="stat-sub">${toArabicDigits(stats.quranPagesCompleted)} من ${toArabicDigits(stats.quranTotalPages)} صفحة · ${esc(activeBundle.surah.shortName)}: ${toArabicDigits(stats.surahMemorizationPercent)}٪</div>
        </div>
        <div class="stat-card stagger-reveal" style="--stagger-i:1;">
          <div class="stat-label">إجمالي التسميعات</div>
          <div class="stat-value">${toArabicDigits(stats.totalTasmee3)}</div>
          <div class="stat-sub">أوجه قيد العمل (${esc(activeBundle.surah.shortName)}): ${toArabicDigits(stats.facesWorkedOn)}</div>
        </div>
        <div class="stat-card stagger-reveal" style="--stagger-i:2;">
          <div class="stat-label">إنجاز الأذكار اليومي</div>
          <div class="stat-value stat-value-gold">${toArabicDigits(stats.adhkarOverallPercent)}٪</div>
          <div class="stat-sub">${toArabicDigits(stats.totalAdhkarCompletedCount)} / ${toArabicDigits(stats.totalAdhkarTarget)} ذكرًا</div>
        </div>
        <a href="/surah.html?surah=${lastRead.surahNumber}&page=${lastRead.page}&ayah=${lastRead.ayah}" class="stat-card card-interactive stagger-reveal" style="--stagger-i:3;">
          <div class="stat-label">آخر موضع قراءة</div>
          <div class="stat-value" style="font-size:1.22rem;">${esc(lastReadSurahMeta?.name || 'سورة البقرة')}</div>
          <div class="stat-sub">الآية ${toArabicDigits(lastRead.ayah)} · صفحة ${toArabicDigits(lastRead.page)}</div>
        </a>`;
    }

    // Schedule Card
    const scheduleEl = document.getElementById('home-schedule-card');
    if (scheduleEl) {
      scheduleEl.innerHTML = `
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;">
          <div>
            <h2 style="font-family:var(--font-quran);font-size:1.4rem;">موعد التسميع القادم: ${esc(session.nextDayName)}</h2>
            <p style="color:var(--text-secondary);font-size:0.9rem;">
              ${esc(session.relativeLabel)} · أيام التسميع الرسمية: السبت والاثنين والأربعاء فقط
            </p>
          </div>
          <span style="font-size:0.86rem;color:var(--text-secondary);">${esc(stats.lastActivity?.label ? `آخر نشاط: ${stats.lastActivity.label}` : 'ابدأ وردك اليوم')}</span>
        </div>
        <div class="schedule-days-row">
          ${OFFICIAL_TASMEE3_DAYS.map((d) => {
            const isNext = d.dayIndex === session.nextDayIndex;
            return `
              <div class="schedule-day-box ${isNext ? 'is-next' : ''}">
                <div class="schedule-day-name">${esc(d.name)}</div>
                <div class="schedule-day-note">${isNext ? (session.isOfficialToday ? 'اليوم' : 'الموعد القادم') : 'يوم رسمي'}</div>
              </div>`;
          }).join('')}
        </div>`;
    }

    // Interactive Faces & Full 114-Surah Map
    const mapSection = document.getElementById('home-faces-map-section');
    if (mapSection) {
      let selectedMapFace = currentFace?.faceNumber || 1;
      const completedBySurah = new Map();
      const workedBySurah = new Map();
      for (const f of stats.allFaces) {
        if (f.isCustom) continue;
        const s = Number(f.surahNumber) || inferSurahFromFaceId(f.id) || 2;
        if ((f.count || 0) > 0) workedBySurah.set(s, (workedBySurah.get(s) || 0) + 1);
        if ((f.count || 0) >= (f.target || TASMEE3_TARGET)) {
          completedBySurah.set(s, (completedBySurah.get(s) || 0) + 1);
        }
      }

      function renderFacesMap() {
        const fObj = stats.standardFaces.find((x) => x.faceNumber === selectedMapFace) || stats.standardFaces[0];
        const fCnt = fObj?.count || 0;
        const fPct = Math.round((fCnt / TASMEE3_TARGET) * 100);
        const fRank = getTasmee3Rank(fCnt);

        mapSection.innerHTML = `
          <div class="home-map-toolbar">
            <div>
              <h2 style="font-family:var(--font-quran);font-size:1.45rem;">
                ${currentMapTab === 'surah' ? `خريطة أوجه ${esc(activeBundle.surah.name)} (${toArabicDigits(stats.standardFaces.length)} وجهًا)` : 'خريطة سور القرآن الكريم (١١٤ سورة)'}
              </h2>
              <p style="font-size:0.86rem;color:var(--text-secondary);">
                ${currentMapTab === 'surah' ? 'اضغط على أي وجه لإضاءة موضعه في المجسم ثلاثي الأبعاد والانتقال المباشر' : 'اضغط على أي سورة لاختيارها وتصفح أوجهها ومواضع التسميع'}
              </p>
            </div>
            <div class="home-map-tabs">
              <button type="button" class="tab-btn ${currentMapTab === 'surah' ? 'active' : ''}" data-home-map-tab="surah">أوجه ${esc(activeBundle.surah.shortName)}</button>
              <button type="button" class="tab-btn ${currentMapTab === 'all-surahs' ? 'active' : ''}" data-home-map-tab="all-surahs">جميع السور (١١٤)</button>
            </div>
          </div>

          ${
            currentMapTab === 'surah'
              ? `
            <div class="faces-map-legend" style="margin-bottom:12px;">
              <span><i class="legend-dot" style="background:var(--bg-secondary);border:1px solid var(--border-color);"></i>لم يبدأ</span>
              <span><i class="legend-dot" style="background:var(--green-primary);"></i>قيد التسميع</span>
              <span><i class="legend-dot" style="background:var(--gold);"></i>أتم ٣٣</span>
            </div>
            <div class="faces-map-grid">
              ${stats.standardFaces
                .map((f) => {
                  const cnt = f.count || 0;
                  const cls =
                    cnt > TASMEE3_TARGET ? 'is-beyond' : cnt >= TASMEE3_TARGET ? 'is-done' : cnt > 0 ? 'is-working' : '';
                  const sel = f.faceNumber === selectedMapFace ? 'is-selected' : '';
                  return `
                    <button type="button" class="face-map-tile ${cls} ${sel}" data-map-face="${f.faceNumber}" title="${esc(f.title)}">
                      <strong class="tabular-nums" style="font-size:0.88rem;">${toArabicDigits(f.faceNumber)}</strong>
                      <span class="tabular-nums" style="font-size:0.7rem;color:var(--text-secondary);">${toArabicDigits(cnt)}/٣٣</span>
                    </button>`;
                })
                .join('')}
            </div>
            ${
              fObj
                ? `<div class="face-map-inspector">
                    <div>
                      <div style="font-weight:700;font-size:1.05rem;">${esc(fObj.title)} · <span style="color:var(--gold);">${esc(fRank.title)}</span></div>
                      <div style="font-size:0.86rem;color:var(--text-secondary);">
                        الآيات ${toArabicDigits(fObj.startAyah)}–${toArabicDigits(fObj.endAyah)} · صفحة ${toArabicDigits(fObj.mushafPage)} · المنجز ${toArabicDigits(fCnt)} (${toArabicDigits(fPct)}٪)
                      </div>
                    </div>
                    <div style="display:flex;gap:8px;flex-wrap:wrap;">
                      <a href="/surah.html?surah=${activeSurahNum}&page=${fObj.mushafPage}" class="btn btn-outline btn-sm">تلاوة الوجه</a>
                      <a href="/tasmee3.html?surah=${activeSurahNum}&face=${encodeURIComponent(fObj.id)}" class="btn btn-primary btn-sm">تسميع الوجه</a>
                    </div>
                  </div>`
                : ''
            }`
              : `
            <div class="surah-index-grid" style="max-height:420px;">
              ${meta.surahs
                .map((s) => {
                  const doneCount = completedBySurah.get(s.number) || 0;
                  const workCount = workedBySurah.get(s.number) || 0;
                  const isActive = s.number === activeSurahNum;
                  return `
                    <button type="button" class="surah-index-card ${isActive ? 'is-active' : ''}" data-home-select-surah="${s.number}">
                      <div style="display:flex;align-items:center;gap:10px;min-width:0;">
                        <span class="surah-index-num">${toArabicDigits(s.number)}</span>
                        <div style="min-width:0;">
                          <div style="font-family:var(--font-quran);font-size:1.08rem;font-weight:700;">${esc(s.shortName)}</div>
                          <div style="font-size:0.74rem;color:var(--text-secondary);">${esc(s.revelationType)} · ${toArabicDigits(s.ayahCount)} آية</div>
                        </div>
                      </div>
                      <div style="text-align:left;font-size:0.74rem;color:${doneCount > 0 ? 'var(--gold)' : workCount > 0 ? 'var(--green-light)' : 'var(--text-secondary)'};">
                        ${toArabicDigits(doneCount)}/${toArabicDigits(s.pageCount)}
                      </div>
                    </button>`;
                })
                .join('')}
            </div>`
          }`;

        mapSection.querySelectorAll('[data-home-map-tab]').forEach((tab) =>
          tab.addEventListener('click', () => {
            currentMapTab = tab.dataset.homeMapTab;
            renderFacesMap();
          })
        );

        mapSection.querySelectorAll('[data-map-face]').forEach((btn) =>
          btn.addEventListener('click', () => {
            selectedMapFace = Number(btn.dataset.mapFace);
            renderFacesMap();
            if (threeCtrl) {
              threeCtrl.focusFace(selectedMapFace);
            }
          })
        );

        mapSection.querySelectorAll('[data-home-select-surah]').forEach((btn) =>
          btn.addEventListener('click', async () => {
            const nextSurah = Number(btn.dataset.homeSelectSurah) || 2;
            setCurrentFaceId(buildStandardFaceId(nextSurah, 1));
            currentMapTab = 'surah';
            await renderHome(nextSurah);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          })
        );
      }

      renderFacesMap();
    }

    enhanceAllSelects();
  }

  async function renderHomePrayerTrackerCard() {
    const card = document.getElementById('home-prayer-tracker-card');
    if (!card) return;
    clearActivePrayerCountdown();

    const routine = await getDailyRoutine();
    const adhkarProgressMap = await getAllAdhkarProgress(adhkar.categories).catch(() => null);
    const ctx = getSmartSpiritualContext({
      settings: state.settings,
      routine,
      adhkarProgressMap
    });

    card.innerHTML = `
      <div class="prayer-hero-top">
        <div>
          <div class="fajr-window-pill">✦ ${esc(ctx.window.badge)}</div>
          <h2 style="font-family:var(--font-quran);font-size:1.42rem;margin-top:8px;">
            مواقيت وتتبّع الصلوات الخمس (${toArabicDigits(ctx.prayersDoneCount)}/٥)
          </h2>
          <p style="font-size:0.86rem;color:var(--text-secondary);margin-top:2px;">
            ${esc(ctx.location.city)} · ${esc(ctx.method.name)}
          </p>
        </div>
        <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
          <div class="prayer-countdown-box">
            <span style="font-size:0.78rem;color:var(--text-secondary);">الصلاة القادمة: <strong style="color:var(--text-primary);">${esc(ctx.nextPrayer.label)}</strong> (${esc(ctx.nextPrayer.formatted)})</span>
            <span class="prayer-countdown-clock" id="home-next-prayer-clock">${esc(ctx.nextPrayer.countdownText)}</span>
          </div>
          <a href="/prayers.html" class="btn btn-outline btn-sm">المواقيت والقبلة</a>
        </div>
      </div>

      <div class="home-prayer-pills">
        ${DAILY_PRAYERS_META.map((p) => {
          const isDone = Boolean(routine[p.key]);
          const isNext = ctx.nextPrayer.id === p.id;
          const tEntry = ctx.times[p.id];
          return `
            <button type="button" class="home-prayer-pill ${isDone ? 'is-done' : ''} ${isNext ? 'is-next' : ''}" data-home-prayer-key="${p.key}">
              <span style="font-family:var(--font-quran);font-size:1.12rem;font-weight:700;">${esc(p.name)}</span>
              <span class="tabular-nums" style="font-size:0.8rem;color:var(--text-secondary);">${esc(tEntry?.formatted || '')}</span>
              <span class="home-prayer-pill-check">${isDone ? '✓ مُصلّاة' : isNext ? 'القادمة' : 'تسجيل'}</span>
            </button>`;
        }).join('')}
      </div>`;

    card.querySelectorAll('[data-home-prayer-key]').forEach((btn) =>
      btn.addEventListener('click', async () => {
        const key = btn.dataset.homePrayerKey;
        const updated = await toggleRoutineItem(key);
        const allDone = DAILY_PRAYERS_META.every((p) => Boolean(updated[p.key]));
        if (allDone && updated[key]) {
          triggerGoldenCelebration(btn);
          showToast('ما شاء الله! أتممت الصلوات الخمس اليوم', 'success');
        }
        await renderHomePrayerTrackerCard();
        await renderHomeDailyRoutineCard();
        updateNotificationsBadge();
      })
    );

    const nextTargetMs = ctx.nextPrayer.date.getTime();
    activePrayerCountdownTimer = setInterval(() => {
      const clockEl = document.getElementById('home-next-prayer-clock');
      if (!clockEl) {
        clearActivePrayerCountdown();
        return;
      }
      const rem = nextTargetMs - Date.now();
      if (rem <= 0) {
        clearActivePrayerCountdown();
        renderHomePrayerTrackerCard();
        return;
      }
      clockEl.textContent = formatCountdownAr(rem);
    }, 1000);
  }

  homePrayerSyncHook = renderHomePrayerTrackerCard;

  await renderHome(activeSurahNum);
  await renderHomePrayerTrackerCard();
  await renderHomeDailyRoutineCard();
  state.refreshPageFn = async () => {
    await renderHome(activeSurahNum);
    await renderHomePrayerTrackerCard();
    await renderHomeDailyRoutineCard();
  };
}

/* ---------------- 2. Full Quran Mushaf Reader & Audio Player (surah.html) ---------------- */

function initSurahAudioController({ meta, getContext, onStepToAyah }) {
  const audio = new Audio();
  const lastAudio = getLastAudio();
  const initialCtx = getContext();
  const fallbackAyah = initialCtx.selectedAyah || initialCtx.ayahs[0] || {
    surahNumber: initialCtx.surahNumber || 2,
    number: 1,
    globalNumber: 8,
    face: 1,
    page: initialCtx.pageNumber || 2
  };

  const audioState = {
    surahNumber: Number(fallbackAyah.surahNumber) || lastAudio.surahNumber || 2,
    currentAyah: Number(fallbackAyah.number) || lastAudio.ayah || 1,
    globalNumber: Number(fallbackAyah.globalNumber) || lastAudio.globalNumber || null,
    isPlaying: false,
    repeatMode: state.settings.repeatMode || 'none',
    rangeRepeatDone: 0,
    faceRepeatDone: 0
  };

  const els = {
    dock: document.getElementById('surah-audio-dock'),
    hideBtn: document.getElementById('audio-hide-btn'),
    reopenFab: document.getElementById('audio-reopen-fab'),
    toolbarToggleBtn: document.getElementById('surah-audio-toggle-btn'),
    playBtn: document.getElementById('audio-play-btn'),
    stopBtn: document.getElementById('audio-stop-btn'),
    prevBtn: document.getElementById('audio-prev-btn'),
    nextBtn: document.getElementById('audio-next-btn'),
    seekBackBtn: document.getElementById('audio-seek-back-btn'),
    seekFwdBtn: document.getElementById('audio-seek-fwd-btn'),
    progress: document.getElementById('audio-progress-slider'),
    timeLabel: document.getElementById('audio-time-label'),
    currentLabel: document.getElementById('audio-current-ayah-label'),
    volume: document.getElementById('audio-volume-slider'),
    speed: document.getElementById('audio-speed-select'),
    repeatMode: document.getElementById('audio-repeat-mode'),
    faceLoopBox: document.getElementById('audio-face-loop-controls'),
    faceLoopCount: document.getElementById('audio-face-loop-count'),
    rangeBox: document.getElementById('audio-range-controls'),
    rangeStartInput: document.getElementById('audio-range-start'),
    rangeEndInput: document.getElementById('audio-range-end'),
    rangeCountInput: document.getElementById('audio-range-count')
  };

  function setAudioDockHiddenState(hidden) {
    const isHidden = Boolean(hidden);
    els.dock?.classList.toggle('is-hidden', isHidden);
    els.reopenFab?.classList.toggle('is-visible', isHidden);
    if (els.toolbarToggleBtn) {
      els.toolbarToggleBtn.textContent = isHidden ? 'إظهار المشغل' : 'إخفاء المشغل';
    }
    setAudioDockHidden(isHidden);
  }

  setAudioDockHiddenState(getAudioDockHidden());
  els.hideBtn?.addEventListener('click', () => setAudioDockHiddenState(true));
  els.reopenFab?.addEventListener('click', () => setAudioDockHiddenState(false));
  els.toolbarToggleBtn?.addEventListener('click', () => {
    const currentlyHidden = els.dock?.classList.contains('is-hidden');
    setAudioDockHiddenState(!currentlyHidden);
  });

  audio.volume = Number(state.settings.audioVolume ?? 0.9);
  audio.playbackRate = Number(state.settings.audioSpeed ?? 1);
  if (els.volume) els.volume.value = String(audio.volume);
  if (els.speed) els.speed.value = String(audio.playbackRate);
  if (els.repeatMode) els.repeatMode.value = audioState.repeatMode;

  function formatTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '00:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function highlightAyah(surahNum, ayahNum, shouldScroll = true) {
    document.querySelectorAll('.ayah-span.is-playing').forEach((el) => el.classList.remove('is-playing'));
    const target = document.getElementById(`ayah-node-${surahNum}-${ayahNum}`);
    if (target) {
      target.classList.add('is-playing');
      if (shouldScroll) {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
    if (els.currentLabel) {
      const sMeta = meta.surahs[(surahNum || 2) - 1];
      els.currentLabel.textContent = `الشيخ الحصري · ${sMeta?.shortName || ''} · الآية ${toArabicDigits(ayahNum)}`;
    }
  }

  async function resolveAyahObj(surahNum, ayahNum) {
    const bundle = await loadSurahBundle(surahNum);
    const clamped = Math.max(1, Math.min(bundle.ayahs.length, Number(ayahNum) || 1));
    return bundle.ayahs[clamped - 1] || bundle.ayahs[0];
  }

  async function playAyah(ayahNum, resumeTime = 0, surahNum = null) {
    const targetSurah = Number(surahNum) || getContext().surahNumber || audioState.surahNumber || 2;
    const ayahObj = await resolveAyahObj(targetSurah, ayahNum);
    if (!ayahObj) return;

    audioState.surahNumber = ayahObj.surahNumber || targetSurah;
    audioState.currentAyah = ayahObj.number;
    audioState.globalNumber = ayahObj.globalNumber || null;

    if (onStepToAyah) {
      await onStepToAyah(ayahObj);
    }

    const url = getAyahAudioUrl(ayahObj, state.settings.audioProvider, state.settings.customAudioUrl);
    if (audio.src !== url) audio.src = url;
    audio.playbackRate = Number(state.settings.audioSpeed ?? 1);
    audio.volume = Number(state.settings.audioVolume ?? 0.9);
    if (resumeTime > 0) audio.currentTime = resumeTime;

    highlightAyah(audioState.surahNumber, audioState.currentAyah);
    try {
      await audio.play();
      audioState.isPlaying = true;
      if (els.playBtn) els.playBtn.textContent = 'إيقاف مؤقت';
      saveLastAudio({
        surahNumber: audioState.surahNumber,
        ayah: audioState.currentAyah,
        globalNumber: audioState.globalNumber,
        position: audio.currentTime || 0
      });
    } catch {
      showToast('تعذر تشغيل الملف الصوتي. تحقق من الاتصال أو مصدر التلاوة في الإعدادات.', 'error');
    }
  }

  function togglePlayPause() {
    if (audioState.isPlaying && !audio.paused) {
      audio.pause();
      audioState.isPlaying = false;
      if (els.playBtn) els.playBtn.textContent = 'تشغيل';
    } else if (audio.src && audio.paused) {
      audio.play().then(() => {
        audioState.isPlaying = true;
        if (els.playBtn) els.playBtn.textContent = 'إيقاف مؤقت';
      }).catch(() => playAyah(audioState.currentAyah, 0, audioState.surahNumber));
    } else {
      playAyah(audioState.currentAyah, 0, audioState.surahNumber);
    }
  }

  function stopAudio() {
    audio.pause();
    audio.currentTime = 0;
    audioState.isPlaying = false;
    if (els.playBtn) els.playBtn.textContent = 'تشغيل';
    if (els.progress) els.progress.value = '0';
  }

  async function stepAyah(delta) {
    const bundle = await loadSurahBundle(audioState.surahNumber);
    const nextNum = audioState.currentAyah + delta;
    if (nextNum >= 1 && nextNum <= bundle.ayahs.length) {
      await playAyah(nextNum, 0, audioState.surahNumber);
      return;
    }
    if (delta > 0 && audioState.surahNumber < 114) {
      await playAyah(1, 0, audioState.surahNumber + 1);
      return;
    }
    if (delta < 0 && audioState.surahNumber > 1) {
      const prevBundle = await loadSurahBundle(audioState.surahNumber - 1);
      await playAyah(prevBundle.ayahs.length, 0, audioState.surahNumber - 1);
      return;
    }
    stopAudio();
  }

  audio.addEventListener('timeupdate', () => {
    if (audio.duration && els.progress) {
      els.progress.value = String((audio.currentTime / audio.duration) * 100);
    }
    if (els.timeLabel) {
      els.timeLabel.textContent = `${formatTime(audio.currentTime)} / ${formatTime(audio.duration)}`;
    }
    if (Math.floor(audio.currentTime) % 3 === 0) {
      saveLastAudio({
        surahNumber: audioState.surahNumber,
        ayah: audioState.currentAyah,
        globalNumber: audioState.globalNumber,
        position: audio.currentTime
      });
    }
  });

  audio.addEventListener('ended', async () => {
    const ctx = getContext();
    if (audioState.repeatMode === 'single') {
      await playAyah(audioState.currentAyah, 0, audioState.surahNumber);
      return;
    }
    if (audioState.repeatMode === 'face') {
      const pageAyahs = ctx.ayahs || [];
      const targetLoops = Math.max(1, Number(els.faceLoopCount?.value) || 3);
      const curIdx = pageAyahs.findIndex(
        (a) => a.surahNumber === audioState.surahNumber && a.number === audioState.currentAyah
      );
      if (curIdx >= 0 && curIdx + 1 < pageAyahs.length) {
        const nextA = pageAyahs[curIdx + 1];
        await playAyah(nextA.number, 0, nextA.surahNumber);
      } else if (audioState.faceRepeatDone + 1 < targetLoops && pageAyahs.length) {
        audioState.faceRepeatDone += 1;
        await playAyah(pageAyahs[0].number, 0, pageAyahs[0].surahNumber);
      } else {
        audioState.faceRepeatDone = 0;
        stopAudio();
        showToast(`تم إتمام تكرار الصفحة ${toArabicDigits(ctx.pageNumber)} (${toArabicDigits(targetLoops)} مرات)`, 'success');
      }
      return;
    }
    if (audioState.repeatMode === 'range') {
      const bundle = await loadSurahBundle(audioState.surahNumber);
      const maxA = bundle.ayahs.length;
      const start = Math.max(1, Math.min(maxA, Number(els.rangeStartInput?.value) || 1));
      const end = Math.max(start, Math.min(maxA, Number(els.rangeEndInput?.value) || start));
      const targetRepeats = Math.max(1, Number(els.rangeCountInput?.value) || 1);
      if (audioState.currentAyah < end) {
        await playAyah(audioState.currentAyah + 1, 0, audioState.surahNumber);
      } else if (audioState.rangeRepeatDone + 1 < targetRepeats) {
        audioState.rangeRepeatDone += 1;
        await playAyah(start, 0, audioState.surahNumber);
      } else {
        audioState.rangeRepeatDone = 0;
        stopAudio();
        showToast('تم إنهاء تكرار مجموعة الآيات المحددة', 'success');
      }
      return;
    }
    await stepAyah(1);
  });

  els.playBtn?.addEventListener('click', togglePlayPause);
  els.stopBtn?.addEventListener('click', stopAudio);
  els.prevBtn?.addEventListener('click', () => stepAyah(-1));
  els.nextBtn?.addEventListener('click', () => stepAyah(1));
  els.seekBackBtn?.addEventListener('click', () => {
    audio.currentTime = Math.max(0, audio.currentTime - 5);
  });
  els.seekFwdBtn?.addEventListener('click', () => {
    if (audio.duration) audio.currentTime = Math.min(audio.duration, audio.currentTime + 5);
  });
  els.progress?.addEventListener('input', (e) => {
    if (audio.duration) audio.currentTime = (Number(e.target.value) / 100) * audio.duration;
  });
  els.volume?.addEventListener('input', (e) => {
    const val = Number(e.target.value);
    audio.volume = val;
    state.settings = saveSettings({ audioVolume: val });
  });
  els.speed?.addEventListener('change', (e) => {
    const val = Number(e.target.value);
    audio.playbackRate = val;
    state.settings = saveSettings({ audioSpeed: val });
  });
  els.repeatMode?.addEventListener('change', (e) => {
    audioState.repeatMode = e.target.value;
    audioState.rangeRepeatDone = 0;
    audioState.faceRepeatDone = 0;
    state.settings = saveSettings({ repeatMode: audioState.repeatMode });
    if (els.rangeBox) els.rangeBox.style.display = audioState.repeatMode === 'range' ? 'flex' : 'none';
    if (els.faceLoopBox) els.faceLoopBox.style.display = audioState.repeatMode === 'face' ? 'flex' : 'none';
  });

  if (els.rangeBox) els.rangeBox.style.display = audioState.repeatMode === 'range' ? 'flex' : 'none';
  if (els.faceLoopBox) els.faceLoopBox.style.display = audioState.repeatMode === 'face' ? 'flex' : 'none';
  highlightAyah(audioState.surahNumber, audioState.currentAyah, false);

  return {
    playAyah,
    togglePlayPause,
    stopAudio,
    setAudioDockHiddenState,
    isDockHidden: () => Boolean(els.dock?.classList.contains('is-hidden')),
    reapplyHighlight: () => highlightAyah(audioState.surahNumber, audioState.currentAyah, false),
    getState: () => ({ ...audioState, paused: audio.paused }),
    setRange: (s, e, maxA = 286) => {
      if (els.rangeStartInput) {
        els.rangeStartInput.max = String(maxA);
        els.rangeStartInput.value = String(s);
      }
      if (els.rangeEndInput) {
        els.rangeEndInput.max = String(maxA);
        els.rangeEndInput.value = String(e);
      }
    }
  };
}

async function initSurahPage() {
  const meta = await loadQuranMeta();
  state.quranMeta = meta;

  const params = new URLSearchParams(window.location.search);
  const lastRead = getLastRead();
  const paramSurah = Number(params.get('surah'));
  const paramPage = Number(params.get('page'));
  const paramJuz = Number(params.get('juz'));
  const paramFace = Number(params.get('face'));
  const paramAyah = Number(params.get('ayah'));

  let viewMode = params.get('view') === 'all' ? 'all' : 'page';
  let activeSurahNum =
    paramSurah >= 1 && paramSurah <= 114
      ? paramSurah
      : lastRead.surahNumber || getCurrentSurahNumber() || 2;
  let activePageNum = 2;

  if (paramPage >= 1 && paramPage <= 604) {
    activePageNum = paramPage;
    if (!(paramSurah >= 1 && paramSurah <= 114)) {
      activeSurahNum = meta.pages[paramPage - 1]?.startSurah || activeSurahNum;
    }
  } else if (paramJuz >= 1 && paramJuz <= 30) {
    const jInfo = meta.juz[paramJuz - 1];
    activePageNum = jInfo?.startPage || 1;
    activeSurahNum = jInfo?.startSurah || 1;
  } else if (paramAyah >= 1) {
    const b = await loadSurahBundle(activeSurahNum);
    const foundAyah = b.ayahs[Math.min(b.ayahs.length - 1, paramAyah - 1)];
    activePageNum = foundAyah?.page || b.surah.startPage;
  } else if (paramFace >= 1) {
    const b = await loadSurahBundle(activeSurahNum);
    const fObj = b.faces.find((x) => x.faceNumber === paramFace) || b.faces[0];
    activePageNum = fObj?.mushafPage || b.surah.startPage;
  } else if (paramSurah >= 1 && paramSurah <= 114) {
    activePageNum = meta.surahs[activeSurahNum - 1]?.startPage || 1;
  } else {
    activePageNum = lastRead.page || meta.surahs[activeSurahNum - 1]?.startPage || 2;
  }

  let pageData = await loadMushafPageData(activePageNum);
  let activeBundle = await loadSurahBundle(activeSurahNum);
  setCurrentSurahNumber(activeSurahNum);

  const bookmarks = await getAllBookmarks();
  const bookmarkedIdSet = new Set(bookmarks.map((b) => buildBookmarkId(b.surahNumber || 2, b.ayah)));
  let selectedAyah = {
    surahNumber: activeSurahNum,
    ayah: paramAyah || pageData.ayahs[0]?.number || 1
  };
  let hifzMode = 'off'; // off | first-word | hidden
  let lastTurnDirection = ''; // '' | 'next' | 'prev'
  const revealedAyahKeys = new Set();

  const readerContainer = document.getElementById('mushaf-reader-content');
  const surahSelect = document.getElementById('surah-select');
  const faceSelect = document.getElementById('surah-face-select');
  const juzSelect = document.getElementById('surah-juz-select');
  const pageSelect = document.getElementById('surah-page-select');
  const viewModeBtn = document.getElementById('surah-view-mode-btn');
  const faceTafsirBtn = document.getElementById('surah-face-tafsir-btn');
  const hifzBar = document.getElementById('surah-hifz-bar');
  const timerBar = document.getElementById('surah-timer-bar');
  const drawerTitle = document.getElementById('surah-drawer-title');
  const drawerStats = document.getElementById('surah-drawer-stats');
  const jumpAyahInput = document.getElementById('surah-jump-ayah-input');

  const toolsDrawer = document.getElementById('surah-tools-drawer');
  const drawerToggleBtn = document.getElementById('surah-drawer-toggle-btn');

  function toggleSurahToolsDrawer(forceOpen = null) {
    if (!toolsDrawer) return;
    const nextOpen = forceOpen === null ? !toolsDrawer.classList.contains('is-open') : Boolean(forceOpen);
    toolsDrawer.classList.toggle('is-open', nextOpen);
    if (drawerToggleBtn) {
      drawerToggleBtn.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
    }
    if (nextOpen) {
      enhanceAllSelects();
    }
  }
  drawerToggleBtn?.addEventListener('click', () => toggleSurahToolsDrawer());

  if (surahSelect) {
    surahSelect.innerHTML = meta.surahs
      .map(
        (s) =>
          `<option value="${s.number}">${toArabicDigits(s.number)}. ${esc(s.shortName)} (${toArabicDigits(s.ayahCount)})</option>`
      )
      .join('');
  }
  if (juzSelect) {
    juzSelect.innerHTML = meta.juz
      .map((j) => `<option value="${j.juz}">${esc(j.name)} (ص ${toArabicDigits(j.startPage)})</option>`)
      .join('');
  }
  if (pageSelect) {
    pageSelect.innerHTML = meta.pages
      .map((p) => {
        const sName = meta.surahs[(p.startSurah || 1) - 1]?.shortName || '';
        return `<option value="${p.page}">صفحة ${toArabicDigits(p.page)} · ${esc(sName)}</option>`;
      })
      .join('');
  }

  function syncToolbarSelects() {
    if (surahSelect) surahSelect.value = String(activeSurahNum);
    if (juzSelect) juzSelect.value = String(pageData.juz || activeBundle.surah.startJuz || 1);
    if (pageSelect) pageSelect.value = String(activePageNum);
    if (jumpAyahInput) {
      jumpAyahInput.max = String(activeBundle.surah.ayahCount || 286);
      jumpAyahInput.placeholder = `آية (١–${toArabicDigits(activeBundle.surah.ayahCount)})`;
    }
    if (faceSelect) {
      faceSelect.innerHTML = activeBundle.faces
        .map(
          (f) =>
            `<option value="${f.mushafPage}">الوجه ${toArabicDigits(f.faceNumber)} (آيات ${toArabicDigits(f.startAyah)}–${toArabicDigits(f.endAyah)})</option>`
        )
        .join('');
      const matchedFace =
        activeBundle.faces.find((f) => f.mushafPage === activePageNum) || activeBundle.faces[0];
      if (matchedFace) faceSelect.value = String(matchedFace.mushafPage);
    }
    if (drawerTitle) {
      drawerTitle.textContent = `${activeBundle.surah.name} — صفحة ${toArabicDigits(activePageNum)}`;
    }
    if (drawerStats) {
      drawerStats.textContent = `${activeBundle.surah.revelationType} · ${toArabicDigits(activeBundle.surah.ayahCount)} آية · ${pageData.juzName}`;
    }
    if (viewModeBtn) {
      viewModeBtn.textContent = viewMode === 'page' ? 'عرض السورة كاملة' : 'عرض صفحة المصحف';
    }
  }

  async function navigateToPage(nextPageNum, preferredSurahNum = null, highlightAyahObj = null) {
    const clampedPage = Math.max(1, Math.min(604, Number(nextPageNum) || 1));
    lastTurnDirection =
      clampedPage > activePageNum ? 'next' : clampedPage < activePageNum ? 'prev' : '';
    activePageNum = clampedPage;
    pageData = await loadMushafPageData(clampedPage);
    const surahsOnPage = pageData.pageInfo?.surahs || [pageData.pageInfo?.startSurah || 1];
    const targetSurah =
      preferredSurahNum && surahsOnPage.includes(preferredSurahNum)
        ? preferredSurahNum
        : surahsOnPage[0];
    activeSurahNum = setCurrentSurahNumber(targetSurah);
    activeBundle = await loadSurahBundle(activeSurahNum);
    if (highlightAyahObj) {
      selectedAyah = {
        surahNumber: highlightAyahObj.surahNumber,
        ayah: highlightAyahObj.number
      };
    } else if (pageData.ayahs[0]) {
      selectedAyah = {
        surahNumber: pageData.ayahs[0].surahNumber,
        ayah: pageData.ayahs[0].number
      };
    }
    syncToolbarSelects();
    enhanceAllSelects();
    await renderMushaf(document.getElementById('surah-search-input')?.value || '');
    lastTurnDirection = '';
  }

  const audioCtrl = initSurahAudioController({
    meta,
    getContext: () => ({
      surahNumber: activeSurahNum,
      pageNumber: activePageNum,
      ayahs: viewMode === 'all' ? activeBundle.ayahs : pageData.ayahs,
      surahBundle: activeBundle,
      selectedAyah:
        pageData.ayahs.find(
          (a) => a.surahNumber === selectedAyah.surahNumber && a.number === selectedAyah.ayah
        ) || pageData.ayahs[0]
    }),
    onStepToAyah: async (ayahObj) => {
      if (viewMode === 'page' && ayahObj.page !== activePageNum) {
        await navigateToPage(ayahObj.page, ayahObj.surahNumber, ayahObj);
      } else if (viewMode === 'all' && ayahObj.surahNumber !== activeSurahNum) {
        activeSurahNum = setCurrentSurahNumber(ayahObj.surahNumber);
        activeBundle = await loadSurahBundle(activeSurahNum);
        activePageNum = ayahObj.page;
        pageData = await loadMushafPageData(activePageNum);
        syncToolbarSelects();
        await renderMushaf();
      }
    }
  });

  // Memorization Test Mode Controls
  document.getElementById('surah-hifz-mode-btn')?.addEventListener('click', () => {
    const nextOpen = !hifzBar?.classList.contains('is-open');
    hifzBar?.classList.toggle('is-open', nextOpen);
    hifzMode = nextOpen ? 'first-word' : 'off';
    revealedAyahKeys.clear();
    renderMushaf(document.getElementById('surah-search-input')?.value || '');
  });

  hifzBar?.querySelectorAll('[data-hifz-level]').forEach((btn) =>
    btn.addEventListener('click', () => {
      const level = btn.dataset.hifzLevel;
      hifzMode = level;
      revealedAyahKeys.clear();
      if (level === 'off') hifzBar.classList.remove('is-open');
      renderMushaf(document.getElementById('surah-search-input')?.value || '');
    })
  );

  document.getElementById('hifz-reveal-all-btn')?.addEventListener('click', () => {
    const list = viewMode === 'all' ? activeBundle.ayahs : pageData.ayahs;
    list.forEach((a) => revealedAyahKeys.add(`${a.surahNumber}-${a.number}`));
    renderMushaf(document.getElementById('surah-search-input')?.value || '');
  });

  // Session Timer Controls
  let timerSeconds = 15 * 60;
  let timerInterval = null;
  const timerClockEl = document.getElementById('session-timer-clock');
  const timerToggleBtn = document.getElementById('session-timer-toggle');
  const timerPresetSel = document.getElementById('session-timer-preset');

  function formatTimerClock() {
    const m = Math.floor(timerSeconds / 60);
    const s = timerSeconds % 60;
    if (timerClockEl) {
      timerClockEl.textContent = `${toArabicDigits(String(m).padStart(2, '0'))}:${toArabicDigits(String(s).padStart(2, '0'))}`;
    }
  }

  document.getElementById('surah-timer-btn')?.addEventListener('click', () => {
    timerBar?.classList.toggle('is-open');
  });
  document.getElementById('session-timer-close')?.addEventListener('click', () => {
    timerBar?.classList.remove('is-open');
  });
  timerPresetSel?.addEventListener('change', (e) => {
    clearInterval(timerInterval);
    timerInterval = null;
    if (timerToggleBtn) timerToggleBtn.textContent = 'بدء';
    timerSeconds = Number(e.target.value) * 60;
    formatTimerClock();
  });
  timerToggleBtn?.addEventListener('click', () => {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
      timerToggleBtn.textContent = 'استئناف';
    } else {
      timerToggleBtn.textContent = 'إيقاف مؤقت';
      timerInterval = setInterval(async () => {
        timerSeconds -= 1;
        formatTimerClock();
        if (timerSeconds <= 0) {
          clearInterval(timerInterval);
          timerInterval = null;
          timerToggleBtn.textContent = 'بدء';
          await logActivity({ quranDelta: 1, label: 'إتمام جلسة مراجعة وحفظ' });
          showToast('بارك الله في وقتك! انتهت جلسة الحفظ المحددة.', 'success');
        }
      }, 1000);
    }
  });
  document.getElementById('session-timer-reset')?.addEventListener('click', () => {
    clearInterval(timerInterval);
    timerInterval = null;
    if (timerToggleBtn) timerToggleBtn.textContent = 'بدء';
    timerSeconds = (Number(timerPresetSel?.value) || 15) * 60;
    formatTimerClock();
  });
  formatTimerClock();

  function formatHizbMarkerLabel(hizbQuarter) {
    const q = Number(hizbQuarter);
    if (!q || q < 1) return '';
    const hizbNum = Math.ceil(q / 4);
    const part = (q - 1) % 4;
    if (part === 0) return `الحزب ${toArabicDigits(hizbNum)} · بداية الحزب`;
    if (part === 1) return `الحزب ${toArabicDigits(hizbNum)} · ربع الحزب`;
    if (part === 2) return `الحزب ${toArabicDigits(hizbNum)} · نصف الحزب`;
    return `الحزب ${toArabicDigits(hizbNum)} · ثلاثة أرباع الحزب`;
  }

  function formatAyahInnerHTML(a) {
    const words = a.text.split(' ');
    const firstWord = words[0] || '';
    const restWords = words.slice(1).join(' ');
    const key = `${a.surahNumber}-${a.number}`;
    const isRevealed = revealedAyahKeys.has(key);
    const isBookmarked = bookmarkedIdSet.has(buildBookmarkId(a.surahNumber, a.number));
    const modeClass =
      hifzMode === 'hidden'
        ? isRevealed
          ? 'is-revealed'
          : 'is-masked'
        : hifzMode === 'first-word'
        ? isRevealed
          ? 'is-revealed'
          : 'is-first-word'
        : '';

    const inner =
      hifzMode === 'first-word'
        ? `<span class="ayah-body-text"><span>${esc(firstWord)}</span> <span class="ayah-rest-words">${esc(restWords)}</span></span>`
        : `<span class="ayah-body-text">${esc(a.text)}</span>`;

    return `<span class="ayah-span ${isBookmarked ? 'is-bookmarked' : ''} ${modeClass}" id="ayah-node-${a.surahNumber}-${a.number}" data-surah="${a.surahNumber}" data-ayah="${a.number}">${inner} <span class="ayah-end-ornament" aria-label="الآية ${toArabicDigits(a.number)}">${toArabicDigits(a.number)}</span></span> `;
  }

  function renderAyahFlowWithHizbMarkers(ayahsList, initialPrevQuarter = null) {
    let prevQ = initialPrevQuarter;
    let out = '';
    for (const a of ayahsList) {
      const q = Number(a.hizbQuarter) || null;
      if (q && ((prevQ !== null && q !== prevQ) || (a.surahNumber === 1 && a.number === 1))) {
        const label = formatHizbMarkerLabel(q);
        if (label) {
          out += `<span class="mushaf-hizb-badge" title="${esc(label)}">۞ ${esc(label)}</span> `;
        }
      }
      out += formatAyahInnerHTML(a);
      if (q) prevQ = q;
    }
    return out;
  }

  async function renderMushaf(searchFilter = '') {
    if (!readerContainer) return;
    const rawTrim = searchFilter.trim();
    const normQuery = normalizeArabic(rawTrim);

    if (normQuery) {
      const index = await loadQuranSearchIndex();
      const matches = index
        .filter((it) => {
          if (/^\d+$/.test(rawTrim)) {
            return it.s === activeSurahNum && String(it.a) === rawTrim;
          }
          return it.n.includes(normQuery);
        })
        .slice(0, 30);

      if (!matches.length) {
        readerContainer.innerHTML = '<div class="empty-state">لم يتم العثور على آيات مطابقة لبحثك في القرآن الكريم.</div>';
        return;
      }

      readerContainer.innerHTML = `
        <section class="mushaf-face-section">
          <div class="mushaf-page-topbar">
            <div class="mushaf-ornate-plate">نتائج البحث القرآني</div>
            <div class="mushaf-topbar-meta">${toArabicDigits(matches.length)} نتيجة مطابقة</div>
            <button type="button" class="btn btn-outline btn-sm" id="clear-surah-search-btn">العودة للمصحف</button>
          </div>
          <div style="display:grid;gap:12px;">
            ${matches
              .map((m) => {
                const sMeta = meta.surahs[m.s - 1];
                return `
                  <div class="card" style="padding:14px 16px;">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
                      <strong style="color:var(--gold);font-size:0.9rem;">${esc(sMeta?.name || `سورة ${m.s}`)} · الآية ${toArabicDigits(m.a)} · صفحة ${toArabicDigits(m.p)}</strong>
                      <button type="button" class="btn btn-primary btn-sm" data-jump-search-ayah data-surah="${m.s}" data-page="${m.p}" data-ayah="${m.a}">فتح في المصحف</button>
                    </div>
                    <div style="font-family:var(--font-quran);font-size:1.38rem;line-height:2;">${esc(m.t)}</div>
                  </div>`;
              })
              .join('')}
          </div>
        </section>`;

      document.getElementById('clear-surah-search-btn')?.addEventListener('click', () => {
        const inp = document.getElementById('surah-search-input');
        if (inp) inp.value = '';
        renderMushaf('');
      });

      readerContainer.querySelectorAll('[data-jump-search-ayah]').forEach((btn) =>
        btn.addEventListener('click', async () => {
          const inp = document.getElementById('surah-search-input');
          if (inp) inp.value = '';
          viewMode = 'page';
          const s = Number(btn.dataset.surah);
          const p = Number(btn.dataset.page);
          const a = Number(btn.dataset.ayah);
          await navigateToPage(p, s, { surahNumber: s, number: a });
          setTimeout(() => {
            document.getElementById(`ayah-node-${s}-${a}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }, 80);
        })
      );
      return;
    }

    if (viewMode === 'all') {
      readerContainer.innerHTML = activeBundle.faces
        .map((face) => {
          const ayahs = activeBundle.ayahs.filter((a) => a.face === face.faceNumber);
          const jInfo = meta.juz[(face.juz || 1) - 1];
          return `
            <section class="mushaf-face-section" id="mushaf-face-${face.faceNumber}">
              <div class="mushaf-page-topbar">
                <div class="mushaf-ornate-plate">${esc(activeBundle.surah.name)}</div>
                <div class="mushaf-topbar-meta">الوجه ${toArabicDigits(face.faceNumber)} · الآيات ${toArabicDigits(face.startAyah)}–${toArabicDigits(face.endAyah)}</div>
                <div class="mushaf-topbar-left">
                  <div class="mushaf-ornate-plate">${esc(jInfo?.name || `الجزء ${toArabicDigits(face.juz || 1)}`)}</div>
                  <a href="/index.html" class="mushaf-page-backbtn" title="العودة للرئيسية" aria-label="العودة للرئيسية">
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
                  </a>
                </div>
              </div>
              ${
                face.faceNumber === 1
                  ? `<div class="mushaf-surah-banner">
                      <span class="mushaf-surah-banner-title">${esc(activeBundle.surah.name)}</span>
                      <span class="mushaf-surah-banner-meta">${esc(activeBundle.surah.revelationType)} · ${toArabicDigits(activeBundle.surah.ayahCount)} آية</span>
                    </div>
                    ${activeBundle.surah.hasBismillah ? `<div class="mushaf-bismillah">${esc(meta.bismillah)}</div>` : ''}`
                  : ''
              }
              <div class="mushaf-ayahs-flow">
                ${renderAyahFlowWithHizbMarkers(ayahs, face.faceNumber > 1 ? activeBundle.ayahs[Math.max(0, (ayahs[0]?.number || 1) - 2)]?.hizbQuarter || null : null)}
              </div>
              <div class="mushaf-page-bottombar">
                <div class="mushaf-page-num-box" title="صفحة ${toArabicDigits(face.mushafPage)}">${toArabicDigits(face.mushafPage)}</div>
                <div class="mushaf-bottom-dock">
                  <button type="button" class="mushaf-dock-btn" data-toggle-surah-tools title="أدوات القراءة والبحث">▲ الأدوات</button>
                  <button type="button" class="mushaf-dock-btn" data-page-tafsir="${face.mushafPage}" title="تفسير الصفحة">التفسير</button>
                  <button type="button" class="mushaf-dock-btn is-accent" data-save-page-read="${face.mushafPage}" title="حفظ موضع القراءة">★ حفظ</button>
                  <button type="button" class="mushaf-dock-btn" data-face-play="${face.startAyah}" data-face-end="${face.endAyah}" data-play-surah="${activeSurahNum}" title="استماع بالحصري">🎧 تلاوة</button>
                </div>
                <span style="font-size:0.8rem;color:var(--text-secondary);">الوجه ${toArabicDigits(face.faceNumber)}</span>
              </div>
            </section>`;
        })
        .join('');
      audioCtrl.reapplyHighlight();
      return;
    }

    // Standard Mushaf Page Mode (1..604)
    const headerSurahsLabel = pageData.surahsOnPage.map((s) => s.shortName).join(' · ');
    const firstAyah = pageData.ayahs[0];
    const lastAyah = pageData.ayahs[pageData.ayahs.length - 1];
    const turnCls =
      lastTurnDirection === 'next'
        ? 'is-turn-next'
        : lastTurnDirection === 'prev'
          ? 'is-turn-prev'
          : '';

    const sStartPage = Number(activeBundle.surah.startPage) || 1;
    const sTotalPages = Math.max(1, Number(activeBundle.surah.pageCount) || 1);
    const currentSurahPageOffset = Math.max(1, Math.min(sTotalPages, pageData.page - sStartPage + 1));
    const surahReadPercent = Math.min(100, Math.round((currentSurahPageOffset / sTotalPages) * 100));

    readerContainer.innerHTML = `
      <section class="mushaf-face-section ${turnCls}" id="mushaf-page-${pageData.page}">
        <div class="mushaf-page-topbar">
          <div class="mushaf-ornate-plate">${esc(headerSurahsLabel || activeBundle.surah.name)}</div>
          <div class="mushaf-topbar-meta">صفحة ${toArabicDigits(pageData.page)} · من ${toArabicDigits(firstAyah?.number || 1)} إلى ${toArabicDigits(lastAyah?.number || 1)}</div>
          <div class="mushaf-topbar-left">
            <div class="mushaf-ornate-plate">${esc(pageData.juzName)}</div>
            <a href="/index.html" class="mushaf-page-backbtn" title="العودة للرئيسية" aria-label="العودة للرئيسية">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
            </a>
          </div>
        </div>
        <div class="mushaf-surah-progress-wrap" aria-label="التقدم في السورة الحالية">
          <div class="mushaf-surah-progress-header">
            <span>تقدمك في ${esc(activeBundle.surah.shortName)}: صفحة ${toArabicDigits(currentSurahPageOffset)} من ${toArabicDigits(sTotalPages)}</span>
            <strong class="tabular-nums">${toArabicDigits(surahReadPercent)}٪</strong>
          </div>
          <div class="mushaf-surah-progress-bar">
            <div class="mushaf-surah-progress-fill" style="width:${surahReadPercent}%;"></div>
          </div>
        </div>
        ${pageData.sections
          .map((sec) => {
            const firstSecAyah = sec.ayahs[0];
            const prevSecQuarter =
              firstSecAyah &&
              firstSecAyah.surahNumber === activeSurahNum &&
              firstSecAyah.number > 1
                ? activeBundle.ayahs[firstSecAyah.number - 2]?.hizbQuarter || null
                : null;
            return `
          ${
            sec.startsOnPage
              ? `<div class="mushaf-surah-banner">
                  <span class="mushaf-surah-banner-title">${esc(sec.surah.name)}</span>
                  <span class="mushaf-surah-banner-meta">${esc(sec.surah.revelationType)} · ${toArabicDigits(sec.surah.ayahCount)} آية</span>
                </div>`
              : ''
          }
          ${sec.showBismillah ? `<div class="mushaf-bismillah">${esc(meta.bismillah)}</div>` : ''}
          <div class="mushaf-ayahs-flow">
            ${renderAyahFlowWithHizbMarkers(sec.ayahs, prevSecQuarter)}
          </div>`;
          })
          .join('')}
        <div class="mushaf-page-bottombar">
          <div class="mushaf-page-num-box" title="صفحة ${toArabicDigits(pageData.page)}">${toArabicDigits(pageData.page)}</div>
          <div class="mushaf-bottom-dock">
            <button type="button" class="mushaf-dock-btn" data-toggle-surah-tools title="أدوات القراءة والبحث">▲ الأدوات</button>
            <button type="button" class="mushaf-dock-btn" data-page-tafsir="${pageData.page}" title="تفسير الصفحة">التفسير</button>
            <button type="button" class="mushaf-dock-btn is-accent" data-save-page-read="${pageData.page}" title="حفظ موضع القراءة">★ حفظ</button>
            <button type="button" class="mushaf-dock-btn" data-face-play="${firstAyah?.number || 1}" data-face-end="${lastAyah?.number || 1}" data-play-surah="${firstAyah?.surahNumber || activeSurahNum}" title="استماع للصفحة بالحصري">🎧 تلاوة</button>
          </div>
          <div class="mushaf-face-nav-pair">
            <button type="button" class="btn btn-outline btn-sm" ${pageData.page <= 1 ? 'disabled' : ''} data-goto-page="${pageData.page - 1}">السابقة</button>
            <button type="button" class="btn btn-primary btn-sm" ${pageData.page >= 604 ? 'disabled' : ''} data-goto-page="${pageData.page + 1}">التالية</button>
          </div>
        </div>
        <div class="mushaf-swipe-hint">اسحب أفقيًا يمينًا أو يسارًا للتنقل بين صفحات المصحف</div>
      </section>`;

    audioCtrl.reapplyHighlight();
    prefetchMushafNeighbors(pageData.page);
  }

  function showMutashabihatModal(surahNum = activeSurahNum, filterAyah = null) {
    const titleEl = document.getElementById('mutashabihat-modal-title');
    const bodyEl = document.getElementById('mutashabihat-modal-body');
    if (!bodyEl) return;

    const list = getSurahMutashabihat(surahNum, filterAyah);
    const sMeta = meta.surahs[(surahNum || 2) - 1];

    if (titleEl) {
      titleEl.textContent =
        filterAyah && list.length
          ? `متشابهات الآية ${toArabicDigits(filterAyah)} — ${sMeta?.shortName || ''}`
          : `متشابهات ${sMeta?.name || 'القرآن الكريم'}`;
    }

    if (!list.length) {
      bodyEl.innerHTML = `
        <div class="empty-state">
          <p style="margin-bottom:12px;">فهرس المتشابهات المفصلة متاح حاليًا لسورة البقرة، ويمكنك عرضها أو تصفح التفسير لكل آية في ${esc(sMeta?.name || 'هذه السورة')}.</p>
          <button type="button" class="btn btn-primary btn-sm" id="view-baqarah-mutashabihat-btn">استعراض متشابهات سورة البقرة</button>
        </div>`;
      document.getElementById('view-baqarah-mutashabihat-btn')?.addEventListener('click', () => {
        showMutashabihatModal(2, null);
      });
      openModal('mutashabihat-modal');
      return;
    }

    bodyEl.innerHTML = list
      .map(
        (m) => `
      <div class="mutashabih-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
          <strong style="color:var(--gold);font-size:0.96rem;">${esc(m.title)}</strong>
          <button type="button" class="btn btn-outline btn-sm" data-jump-mutashabih="${m.ayahNumbers[0]}" data-mutashabih-surah="${m.surahNumber || 2}">الانتقال للآية</button>
        </div>
        <div class="mutashabih-verse-box">
          <div style="font-size:0.78rem;color:var(--green-light);margin-bottom:4px;">${esc(m.firstRef)}</div>
          <div style="font-family:var(--font-quran);font-size:1.28rem;line-height:1.95;">${esc(m.firstText)}</div>
        </div>
        <div class="mutashabih-verse-box">
          <div style="font-size:0.78rem;color:var(--gold);margin-bottom:4px;">${esc(m.secondRef)}</div>
          <div style="font-family:var(--font-quran);font-size:1.28rem;line-height:1.95;">${esc(m.secondText)}</div>
        </div>
        <div class="mutashabih-diff"><strong>تنبيه الفرق:</strong> ${esc(m.difference)}</div>
      </div>`
      )
      .join('');

    bodyEl.querySelectorAll('[data-jump-mutashabih]').forEach((btn) =>
      btn.addEventListener('click', async () => {
        const ayahNum = Number(btn.dataset.jumpMutashabih);
        const targetS = Number(btn.dataset.mutashabihSurah) || 2;
        const bundle = await loadSurahBundle(targetS);
        const ayahObj = bundle.ayahs[ayahNum - 1];
        if (!ayahObj) return;
        closeModal('mutashabihat-modal');
        viewMode = 'page';
        await navigateToPage(ayahObj.page, targetS, ayahObj);
        setTimeout(() => document.getElementById(`ayah-node-${targetS}-${ayahNum}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 80);
      })
    );

    openModal('mutashabihat-modal');
  }

  document.getElementById('surah-mutashabihat-btn')?.addEventListener('click', () => showMutashabihatModal(activeSurahNum, null));

  async function showPageTafsirModal(pageNum) {
    const pData = pageNum === activePageNum ? pageData : await loadMushafPageData(pageNum);
    document.getElementById('tafsir-modal-title').textContent = `تفسير صفحة ${toArabicDigits(pData.page)} كاملًا`;
    document.getElementById('tafsir-modal-body').innerHTML = `
      <div style="font-size:0.84rem;color:var(--green-primary);margin-bottom:14px;">المصدر: ${esc(meta.tafsirSources?.primary || 'التفسير الميسر')}</div>
      ${pData.ayahs
        .map((a) => {
          const sMeta = meta.surahs[a.surahNumber - 1];
          return `
            <div class="card" style="margin-bottom:12px;padding:16px;">
              <div style="font-size:0.78rem;color:var(--gold);margin-bottom:4px;">${esc(sMeta?.shortName || '')} · الآية ${toArabicDigits(a.number)}</div>
              <div style="font-family:var(--font-quran);font-size:1.3rem;margin-bottom:8px;">${esc(a.text)} ﴿${toArabicDigits(a.number)}﴾</div>
              <p style="font-size:0.95rem;color:var(--text-secondary);line-height:1.8;">${esc(a.muyassar || '')}</p>
            </div>`;
        })
        .join('')}`;
    openModal('tafsir-modal');
  }

  async function showAyahTafsirModal(surahNum, ayahNum, mode = 'tafsir') {
    const bundle = await loadSurahBundle(surahNum);
    const a = bundle.ayahs[ayahNum - 1];
    if (!a) return;
    const vocab = getVocabularyForAyah(surahNum, ayahNum);

    document.getElementById('tafsir-modal-title').textContent =
      mode === 'tadabbur'
        ? `تدبر الآية ${toArabicDigits(ayahNum)} — ${bundle.surah.shortName}`
        : `تفسير الآية ${toArabicDigits(ayahNum)} — ${bundle.surah.shortName}`;

    document.getElementById('tafsir-modal-body').innerHTML = `
      <div class="card" style="background:var(--bg-secondary);margin-bottom:16px;">
        <div style="font-family:var(--font-quran);font-size:1.55rem;line-height:2.1;">${esc(a.text)} <span class="ayah-end-ornament">﴿${toArabicDigits(a.number)}﴾</span></div>
        <div style="font-size:0.82rem;color:var(--text-secondary);margin-top:8px;">${esc(bundle.surah.name)} · الوجه ${toArabicDigits(a.face)} · صفحة ${toArabicDigits(a.page)}</div>
      </div>
      <div style="margin-bottom:16px;">
        <h4 style="color:var(--green-primary);margin-bottom:6px;">التفسير الميسر</h4>
        <p style="line-height:1.9;">${esc(a.muyassar || '')}</p>
        <div style="font-size:0.78rem;color:var(--text-secondary);margin-top:6px;">المصدر: ${esc(meta.tafsirSources?.primary || 'التفسير الميسر')}</div>
      </div>
      <div style="margin-bottom:16px;">
        <h4 style="color:var(--green-primary);margin-bottom:6px;">تفسير الجلالين</h4>
        <p style="line-height:1.85;color:var(--text-secondary);">${esc(a.jalalayn || '')}</p>
        <div style="font-size:0.78rem;color:var(--text-secondary);margin-top:6px;">المصدر: ${esc(meta.tafsirSources?.secondary || 'تفسير الجلالين')}</div>
      </div>
      ${
        vocab.length
          ? `<div style="margin-bottom:16px;">
              <h4 style="color:var(--green-primary);margin-bottom:6px;">معاني المفردات</h4>
              ${vocab.map((v) => `<div style="margin-bottom:6px;"><strong>${esc(v.word)}:</strong> <span style="color:var(--text-secondary);">${esc(v.meaning)}</span></div>`).join('')}
            </div>`
          : ''
      }
      ${
        mode === 'tadabbur'
          ? `<div style="padding-top:14px;border-top:1px solid var(--border-color);">
              <h4 style="color:var(--green-primary);margin-bottom:8px;">تدوين خاطرة تدبرية للآية</h4>
              <textarea id="quick-tadabbur-text" class="textarea-control" placeholder="اكتب ما استوقفتك الآية عنده من معانٍ وعمل..."></textarea>
              <button type="button" class="btn btn-primary" id="save-quick-tadabbur-btn" style="margin-top:10px;">حفظ في الملاحظات</button>
            </div>`
          : ''
      }`;

    if (mode === 'tadabbur') {
      document.getElementById('save-quick-tadabbur-btn')?.addEventListener('click', async () => {
        const text = document.getElementById('quick-tadabbur-text')?.value?.trim();
        if (!text) {
          showToast('يرجى كتابة خاطرة التدبر أولًا', 'error');
          return;
        }
        await saveNote({
          title: `تدبر الآية ${a.number} — ${bundle.surah.name}`,
          content: text,
          surahNumber: bundle.surah.number,
          ayahNumber: a.number,
          faceNumber: a.face
        });
        showToast('تم حفظ خاطرتك التدبرية في الملاحظات', 'success');
        closeModal('tafsir-modal');
      });
    }
    openModal('tafsir-modal');
  }

  async function getSelectedAyahObj() {
    const bundle = await loadSurahBundle(selectedAyah.surahNumber);
    const a = bundle.ayahs[selectedAyah.ayah - 1] || bundle.ayahs[0];
    return { bundle, ayah: a };
  }

  async function openAyahActionMenu(surahNum, ayahNum) {
    selectedAyah = { surahNumber: surahNum, ayah: ayahNum };
    const { bundle, ayah: a } = await getSelectedAyahObj();
    if (!a) return;
    const bmId = buildBookmarkId(surahNum, ayahNum);
    const fav = await isFavorite(bmId);
    const isBm = bookmarkedIdSet.has(bmId);

    document.getElementById('ayah-menu-title').textContent = `${bundle.surah.name} · الآية ${toArabicDigits(ayahNum)} · صفحة ${toArabicDigits(a.page)}`;
    document.getElementById('ayah-menu-preview').textContent = a.text;
    const favBtn = document.getElementById('ayah-act-fav');
    if (favBtn) favBtn.textContent = fav ? 'إزالة من المفضلة' : 'إضافة للمفضلة';
    const bmBtn = document.getElementById('ayah-act-bookmark');
    if (bmBtn) bmBtn.textContent = isBm ? 'إزالة العلامة المرجعية' : 'علامة مرجعية';
    openModal('ayah-action-modal');
  }

  readerContainer?.addEventListener('click', async (e) => {
    const toggleToolsEl = e.target.closest('[data-toggle-surah-tools]');
    if (toggleToolsEl) {
      toggleSurahToolsDrawer();
      if (toolsDrawer?.classList.contains('is-open')) {
        toolsDrawer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
      return;
    }
    const savePageBtnEl = e.target.closest('[data-save-page-read]');
    if (savePageBtnEl) {
      const pNum = Number(savePageBtnEl.dataset.savePageRead) || activePageNum;
      const pData = pNum === activePageNum ? pageData : await loadMushafPageData(pNum);
      const firstA = pData.ayahs[0];
      const matchSel = pData.ayahs.find(
        (a) => a.surahNumber === selectedAyah.surahNumber && a.number === selectedAyah.ayah
      );
      const aToSave = matchSel || firstA;
      if (aToSave) {
        saveLastRead({
          surahNumber: aToSave.surahNumber,
          ayah: aToSave.number,
          globalNumber: aToSave.globalNumber,
          face: aToSave.face,
          page: pData.page
        });
        const sName = meta.surahs[aToSave.surahNumber - 1]?.shortName || '';
        await logActivity({ quranDelta: 1, label: `حفظ موضع القراءة: ${sName} ص ${pData.page}` });
        showToast(`تم حفظ موضع القراءة عند صفحة ${toArabicDigits(pData.page)} (${sName} · الآية ${toArabicDigits(aToSave.number)})`, 'success');
      }
      return;
    }
    const pageTafsirBtnEl = e.target.closest('[data-page-tafsir]');
    if (pageTafsirBtnEl) {
      await showPageTafsirModal(Number(pageTafsirBtnEl.dataset.pageTafsir));
      return;
    }
    const facePlayBtnEl = e.target.closest('[data-face-play]');
    if (facePlayBtnEl) {
      const start = Number(facePlayBtnEl.dataset.facePlay);
      const end = Number(facePlayBtnEl.dataset.faceEnd);
      const playSurah = Number(facePlayBtnEl.dataset.playSurah) || activeSurahNum;
      const st = audioCtrl.getState();
      audioCtrl.setAudioDockHiddenState(false);
      audioCtrl.setRange(start, end);
      if (st.surahNumber === playSurah && st.currentAyah >= start && st.currentAyah <= end && (st.isPlaying || !st.paused)) {
        audioCtrl.togglePlayPause();
      } else {
        await audioCtrl.playAyah(start, 0, playSurah);
      }
      return;
    }
    const gotoPageBtn = e.target.closest('[data-goto-page]');
    if (gotoPageBtn) {
      const nextP = Number(gotoPageBtn.dataset.gotoPage);
      await navigateToPage(nextP);
      const firstA = pageData.ayahs[0];
      if (firstA) {
        saveLastRead({
          surahNumber: firstA.surahNumber,
          ayah: firstA.number,
          globalNumber: firstA.globalNumber,
          face: firstA.face,
          page: pageData.page
        });
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const ayahEl = e.target.closest('[data-ayah]');
    if (ayahEl) {
      const surahNum = Number(ayahEl.dataset.surah) || activeSurahNum;
      const ayahNum = Number(ayahEl.dataset.ayah);
      const key = `${surahNum}-${ayahNum}`;
      if (hifzMode !== 'off') {
        if (revealedAyahKeys.has(key)) revealedAyahKeys.delete(key);
        else revealedAyahKeys.add(key);
        renderMushaf(document.getElementById('surah-search-input')?.value || '');
        return;
      }
      await openAyahActionMenu(surahNum, ayahNum);
    }
  });

  document.getElementById('ayah-act-play')?.addEventListener('click', () => {
    closeModal('ayah-action-modal');
    audioCtrl.playAyah(selectedAyah.ayah, 0, selectedAyah.surahNumber);
  });
  document.getElementById('ayah-act-tafsir')?.addEventListener('click', () => {
    closeModal('ayah-action-modal');
    showAyahTafsirModal(selectedAyah.surahNumber, selectedAyah.ayah, 'tafsir');
  });
  document.getElementById('ayah-act-tadabbur')?.addEventListener('click', () => {
    closeModal('ayah-action-modal');
    showAyahTafsirModal(selectedAyah.surahNumber, selectedAyah.ayah, 'tadabbur');
  });
  document.getElementById('ayah-act-mutashabih')?.addEventListener('click', () => {
    closeModal('ayah-action-modal');
    showMutashabihatModal(selectedAyah.surahNumber, selectedAyah.ayah);
  });
  document.getElementById('ayah-act-share-card')?.addEventListener('click', async () => {
    closeModal('ayah-action-modal');
    const { bundle, ayah: a } = await getSelectedAyahObj();
    if (!a) return;
    openShareCardModal({
      title: `بطاقة الآية ${toArabicDigits(a.number)} — ${bundle.surah.name}`,
      badgeLabel: `${bundle.surah.name} · الآية ${toArabicDigits(a.number)}`,
      mainText: a.text,
      footerRight: 'مَقْرَأَةُ ارْتَقِ',
      footerLeft: `الوجه ${toArabicDigits(a.face)} · صفحة ${toArabicDigits(a.page)}`,
      filename: `artaqi-s${bundle.surah.number}-a${a.number}.png`
    });
  });
  document.getElementById('ayah-act-fav')?.addEventListener('click', async () => {
    const { bundle, ayah: a } = await getSelectedAyahObj();
    const bmId = buildBookmarkId(bundle.surah.number, a.number);
    const added = await toggleFavorite({
      id: bmId,
      type: 'ayah',
      refId: String(a.number),
      title: `الآية ${toArabicDigits(a.number)} — ${bundle.surah.name}`,
      subtitle: a.text,
      extra: { surahNumber: bundle.surah.number, ayah: a.number, face: a.face, page: a.page }
    });
    showToast(added ? 'تمت إضافة الآية إلى المفضلة' : 'تمت إزالة الآية من المفضلة', 'success');
    closeModal('ayah-action-modal');
  });
  document.getElementById('ayah-act-bookmark')?.addEventListener('click', async () => {
    const { bundle, ayah: a } = await getSelectedAyahObj();
    const bmId = buildBookmarkId(bundle.surah.number, a.number);
    const added = await toggleBookmark({
      surahNumber: bundle.surah.number,
      ayah: a.number,
      globalNumber: a.globalNumber,
      face: a.face,
      page: a.page
    });
    if (added) bookmarkedIdSet.add(bmId);
    else bookmarkedIdSet.delete(bmId);
    renderMushaf(document.getElementById('surah-search-input')?.value || '');
    showToast(added ? 'تم حفظ العلامة المرجعية' : 'تمت إزالة العلامة المرجعية', 'success');
    closeModal('ayah-action-modal');
  });
  document.getElementById('ayah-act-note')?.addEventListener('click', async () => {
    closeModal('ayah-action-modal');
    const { bundle, ayah: a } = await getSelectedAyahObj();
    const surahNoteInput = document.getElementById('surah-note-surah');
    if (surahNoteInput) surahNoteInput.value = String(bundle.surah.number);
    document.getElementById('surah-note-ayah').value = String(a.number);
    document.getElementById('surah-note-face').value = String(a.face);
    document.getElementById('surah-note-title').value = `ملاحظة على الآية ${a.number} (${bundle.surah.shortName})`;
    document.getElementById('surah-note-content').value = '';
    openModal('surah-note-modal');
  });
  document.getElementById('ayah-act-copy')?.addEventListener('click', async () => {
    const { bundle, ayah: a } = await getSelectedAyahObj();
    try {
      await navigator.clipboard.writeText(`${a.text} ﴿${bundle.surah.shortName}: ${a.number}﴾`);
      showToast('تم نسخ الآية الكريمة', 'success');
    } catch {
      showToast('تعذر النسخ التلقائي', 'error');
    }
    closeModal('ayah-action-modal');
  });
  document.getElementById('ayah-act-share')?.addEventListener('click', async () => {
    const { bundle, ayah: a } = await getSelectedAyahObj();
    const shareText = `${a.text} ﴿${bundle.surah.name}: ${a.number}﴾ — مقرأة ارتقِ`;
    if (navigator.share) {
      try {
        await navigator.share({ title: `مقرأة ارتقِ — ${bundle.surah.name}`, text: shareText });
      } catch {
        // cancelled
      }
    } else {
      await navigator.clipboard?.writeText(shareText);
      showToast('تم نسخ نص المشاركة', 'success');
    }
    closeModal('ayah-action-modal');
  });

  document.getElementById('surah-note-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const content = document.getElementById('surah-note-content').value.trim();
    if (!content) {
      showToast('يرجى كتابة نص الملاحظة', 'error');
      return;
    }
    await saveNote({
      title: document.getElementById('surah-note-title').value,
      content,
      surahNumber: Number(document.getElementById('surah-note-surah')?.value) || selectedAyah.surahNumber,
      ayahNumber: document.getElementById('surah-note-ayah').value,
      faceNumber: document.getElementById('surah-note-face').value
    });
    closeModal('surah-note-modal');
    showToast('تم حفظ الملاحظة وربطها بالآية', 'success');
  });

  // Surah / Juz / Pages Index Modal
  let activeIndexTab = 'surahs';
  const indexBody = document.getElementById('surah-index-body');
  const indexSearch = document.getElementById('surah-index-search');

  function renderIndexModal() {
    if (!indexBody) return;
    const raw = (indexSearch?.value || '').trim();
    const q = normalizeArabic(raw);

    if (activeIndexTab === 'surahs') {
      const list = meta.surahs.filter(
        (s) => !q || String(s.number) === raw || normalizeArabic(s.name).includes(q) || normalizeArabic(s.shortName).includes(q)
      );
      indexBody.innerHTML = `<div class="surah-index-grid">
        ${list
          .map(
            (s) => `
          <button type="button" class="surah-index-card ${s.number === activeSurahNum ? 'is-active' : ''}" data-idx-surah="${s.number}" data-idx-page="${s.startPage}">
            <div style="display:flex;align-items:center;gap:10px;min-width:0;">
              <span class="surah-index-num">${toArabicDigits(s.number)}</span>
              <div style="min-width:0;">
                <div style="font-family:var(--font-quran);font-size:1.08rem;font-weight:700;">${esc(s.shortName)}</div>
                <div style="font-size:0.74rem;color:var(--text-secondary);">${esc(s.revelationType)} · ${toArabicDigits(s.ayahCount)} آية</div>
              </div>
            </div>
            <span style="font-size:0.74rem;color:var(--gold);">ص ${toArabicDigits(s.startPage)}</span>
          </button>`
          )
          .join('')}
      </div>`;
      indexBody.querySelectorAll('[data-idx-surah]').forEach((btn) =>
        btn.addEventListener('click', async () => {
          closeModal('surah-index-modal');
          viewMode = 'page';
          await navigateToPage(Number(btn.dataset.idxPage), Number(btn.dataset.idxSurah));
          window.scrollTo({ top: 0, behavior: 'smooth' });
        })
      );
      return;
    }

    if (activeIndexTab === 'juz') {
      const list = meta.juz.filter(
        (j) => !q || String(j.juz) === raw || normalizeArabic(j.name).includes(q)
      );
      indexBody.innerHTML = `<div class="juz-index-grid">
        ${list
          .map((j) => {
            const sMeta = meta.surahs[(j.startSurah || 1) - 1];
            return `
              <button type="button" class="juz-index-card" data-idx-page="${j.startPage}" data-idx-surah="${j.startSurah}">
                <strong style="font-family:var(--font-quran);font-size:1.12rem;color:var(--gold);">${esc(j.name)}</strong>
                <span style="font-size:0.78rem;color:var(--text-secondary);">من ${esc(sMeta?.shortName || '')} (الآية ${toArabicDigits(j.startAyah)})</span>
                <span style="font-size:0.75rem;color:var(--green-light);">صفحات ${toArabicDigits(j.startPage)}–${toArabicDigits(j.endPage)}</span>
              </button>`;
          })
          .join('')}
      </div>`;
      indexBody.querySelectorAll('[data-idx-page]').forEach((btn) =>
        btn.addEventListener('click', async () => {
          closeModal('surah-index-modal');
          viewMode = 'page';
          await navigateToPage(Number(btn.dataset.idxPage), Number(btn.dataset.idxSurah));
          window.scrollTo({ top: 0, behavior: 'smooth' });
        })
      );
      return;
    }

    const pagesList = meta.pages.filter((p) => {
      if (!q) return true;
      if (String(p.page) === raw) return true;
      const sMeta = meta.surahs[(p.startSurah || 1) - 1];
      return sMeta ? normalizeArabic(sMeta.shortName).includes(q) || normalizeArabic(sMeta.name).includes(q) : false;
    });
    indexBody.innerHTML = `<div class="juz-index-grid">
      ${pagesList
        .slice(0, 120)
        .map((p) => {
          const sMeta = meta.surahs[(p.startSurah || 1) - 1];
          return `
            <button type="button" class="juz-index-card" data-idx-page="${p.page}" data-idx-surah="${p.startSurah}">
              <strong style="color:var(--gold);font-size:0.98rem;">صفحة ${toArabicDigits(p.page)}</strong>
              <span style="font-size:0.8rem;color:var(--text-primary);">${esc(sMeta?.shortName || '')} · آية ${toArabicDigits(p.startAyah)}</span>
              <span style="font-size:0.74rem;color:var(--text-secondary);">الجزء ${toArabicDigits(p.juz)}</span>
            </button>`;
        })
        .join('')}
    </div>`;
    indexBody.querySelectorAll('[data-idx-page]').forEach((btn) =>
      btn.addEventListener('click', async () => {
        closeModal('surah-index-modal');
        viewMode = 'page';
        await navigateToPage(Number(btn.dataset.idxPage), Number(btn.dataset.idxSurah));
        window.scrollTo({ top: 0, behavior: 'smooth' });
      })
    );
  }

  document.getElementById('surah-index-open-btn')?.addEventListener('click', () => {
    renderIndexModal();
    openModal('surah-index-modal');
  });
  document.querySelectorAll('[data-index-tab]').forEach((tab) =>
    tab.addEventListener('click', () => {
      document.querySelectorAll('[data-index-tab]').forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      activeIndexTab = tab.dataset.indexTab;
      renderIndexModal();
    })
  );
  indexSearch?.addEventListener('input', renderIndexModal);

  document.getElementById('font-inc-btn')?.addEventListener('click', () => {
    const next = Math.min(46, (Number(state.settings.fontSize) || 28) + 2);
    state.settings = saveSettings({ fontSize: next });
    applySettingsToDOM(state.settings);
  });
  document.getElementById('font-dec-btn')?.addEventListener('click', () => {
    const next = Math.max(20, (Number(state.settings.fontSize) || 28) - 2);
    state.settings = saveSettings({ fontSize: next });
    applySettingsToDOM(state.settings);
  });
  document.getElementById('surah-calm-btn')?.addEventListener('click', () => {
    document.body.classList.toggle('calm-reading');
    showToast(document.body.classList.contains('calm-reading') ? 'تم تفعيل وضع القراءة المريح' : 'تم إيقاف وضع القراءة المريح');
  });
  const surahThemeBtn = document.getElementById('surah-theme-cycle-btn');
  if (surahThemeBtn) {
    surahThemeBtn.textContent = `المظهر: ${THEME_SHORT_LABELS[state.settings.theme] || 'الليلي'}`;
    surahThemeBtn.addEventListener('click', cycleAppTheme);
  }
  document.getElementById('surah-save-lastread-btn')?.addEventListener('click', async () => {
    const firstA = pageData.ayahs[0];
    const matchSel = pageData.ayahs.find(
      (a) => a.surahNumber === selectedAyah.surahNumber && a.number === selectedAyah.ayah
    );
    const aToSave = matchSel || firstA;
    if (!aToSave) return;
    saveLastRead({
      surahNumber: aToSave.surahNumber,
      ayah: aToSave.number,
      globalNumber: aToSave.globalNumber,
      face: aToSave.face,
      page: pageData.page
    });
    const sName = meta.surahs[aToSave.surahNumber - 1]?.shortName || '';
    await logActivity({ quranDelta: 1, label: `حفظ موضع القراءة: ${sName} الآية ${aToSave.number}` });
    showToast(`تم حفظ آخر موضع قراءة (${sName} · الآية ${toArabicDigits(aToSave.number)})`, 'success');
  });

  surahSelect?.addEventListener('change', async (e) => {
    const nextS = Number(e.target.value) || 2;
    const sMeta = meta.surahs[nextS - 1];
    viewMode = 'page';
    await navigateToPage(sMeta?.startPage || 1, nextS);
  });
  faceSelect?.addEventListener('change', async (e) => {
    viewMode = 'page';
    await navigateToPage(Number(e.target.value) || activePageNum, activeSurahNum);
  });
  juzSelect?.addEventListener('change', async (e) => {
    const jNum = Number(e.target.value) || 1;
    const jInfo = meta.juz[jNum - 1];
    viewMode = 'page';
    await navigateToPage(jInfo?.startPage || 1, jInfo?.startSurah || 1);
  });
  pageSelect?.addEventListener('change', async (e) => {
    viewMode = 'page';
    await navigateToPage(Number(e.target.value) || 1);
  });

  document.getElementById('surah-jump-ayah-btn')?.addEventListener('click', async () => {
    const maxA = activeBundle.surah.ayahCount || 286;
    const val = Number(jumpAyahInput?.value);
    if (!val || val < 1 || val > maxA) {
      showToast(`أدخل رقم آية صحيح بين ١ و ${toArabicDigits(maxA)} في ${activeBundle.surah.shortName}`, 'error');
      return;
    }
    const ayahObj = activeBundle.ayahs[val - 1];
    if (!ayahObj) return;
    viewMode = 'page';
    await navigateToPage(ayahObj.page, activeSurahNum, ayahObj);
    setTimeout(() => {
      const node = document.getElementById(`ayah-node-${activeSurahNum}-${val}`);
      if (node) {
        node.classList.add('is-playing');
        node.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 60);
  });

  document.getElementById('surah-search-input')?.addEventListener('input', (e) => {
    renderMushaf(e.target.value);
  });
  viewModeBtn?.addEventListener('click', async () => {
    viewMode = viewMode === 'page' ? 'all' : 'page';
    syncToolbarSelects();
    await renderMushaf(document.getElementById('surah-search-input')?.value || '');
  });
  faceTafsirBtn?.addEventListener('click', () => showPageTafsirModal(activePageNum));

  syncToolbarSelects();
  enhanceAllSelects();
  await renderMushaf();

  if (paramAyah) {
    setTimeout(() => document.getElementById(`ayah-node-${activeSurahNum}-${paramAyah}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 100);
  }

  // Touch swipe horizontal page turning in Mushaf page mode
  if (readerContainer) {
    let swipeStartX = 0;
    let swipeStartY = 0;
    let swipeStartTime = 0;

    readerContainer.addEventListener(
      'touchstart',
      (e) => {
        if (viewMode !== 'page' || e.touches.length !== 1) return;
        if ((document.getElementById('surah-search-input')?.value || '').trim()) return;
        if (document.querySelector('.modal-backdrop.is-open')) return;
        swipeStartX = e.touches[0].clientX;
        swipeStartY = e.touches[0].clientY;
        swipeStartTime = Date.now();
      },
      { passive: true }
    );

    readerContainer.addEventListener(
      'touchend',
      async (e) => {
        if (viewMode !== 'page' || !swipeStartTime || e.changedTouches.length !== 1) return;
        const dt = Date.now() - swipeStartTime;
        swipeStartTime = 0;
        if (dt > 700) return;
        if ((window.getSelection?.()?.toString() || '').trim().length > 0) return;

        const dx = e.changedTouches[0].clientX - swipeStartX;
        const dy = e.changedTouches[0].clientY - swipeStartY;
        if (Math.abs(dx) < 56 || Math.abs(dy) > Math.abs(dx) * 0.72) return;

        let nextP = activePageNum;
        if (dx < -56 && activePageNum < 604) nextP = activePageNum + 1;
        else if (dx > 56 && activePageNum > 1) nextP = activePageNum - 1;
        else return;

        await navigateToPage(nextP);
        const firstA = pageData.ayahs[0];
        if (firstA) {
          saveLastRead({
            surahNumber: firstA.surahNumber,
            ayah: firstA.number,
            globalNumber: firstA.globalNumber,
            face: firstA.face,
            page: pageData.page
          });
        }
        window.scrollTo({ top: 0, behavior: 'smooth' });
      },
      { passive: true }
    );
  }

  document.addEventListener('keydown', async (e) => {
    if (viewMode !== 'page') return;
    if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
    if (document.querySelector('.modal-backdrop.is-open')) return;

    let nextP = activePageNum;
    if (e.key === 'ArrowLeft' && activePageNum < 604) {
      e.preventDefault();
      nextP = activePageNum + 1;
    } else if (e.key === 'ArrowRight' && activePageNum > 1) {
      e.preventDefault();
      nextP = activePageNum - 1;
    } else {
      return;
    }
    await navigateToPage(nextP);
    const firstA = pageData.ayahs[0];
    if (firstA) {
      saveLastRead({
        surahNumber: firstA.surahNumber,
        ayah: firstA.number,
        globalNumber: firstA.globalNumber,
        face: firstA.face,
        page: pageData.page
      });
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
}

/* ---------------- 3. Tasmee3 Counter Page with 3D Ascension Ring (tasmee3.html) ---------------- */

async function initTasmee3Page() {
  const meta = await loadQuranMeta();
  state.quranMeta = meta;

  const params = new URLSearchParams(window.location.search);
  const paramFace = params.get('face');
  const paramSurah = Number(params.get('surah'));
  let activeSurahNum =
    (paramSurah >= 1 && paramSurah <= 114 ? paramSurah : null) ||
    inferSurahFromFaceId(paramFace) ||
    getCurrentSurahNumber() ||
    2;

  setCurrentSurahNumber(activeSurahNum);
  let activeBundle = await loadSurahBundle(activeSurahNum);
  let faces = await ensureFacesInitialized(activeBundle.faces, activeSurahNum, activeBundle.surah.shortName);

  let activeFaceId = paramFace || getCurrentFaceId();
  if (!faces.some((f) => f.id === activeFaceId)) activeFaceId = faces[0]?.id || buildStandardFaceId(activeSurahNum, 1);
  setCurrentFaceId(activeFaceId);

  const session = getNextOfficialTasmee3Session();
  const counterBox = document.getElementById('tasmee3-counter-container');
  let threeTasmee3Ctrl = null;

  // Populate Surah selects in New/Edit Modals
  const newFaceSurahSel = document.getElementById('new-face-surah');
  const editFaceSurahSel = document.getElementById('edit-face-surah');
  const surahOptionsHTML = meta.surahs
    .map((s) => `<option value="${s.number}">${toArabicDigits(s.number)}. ${esc(s.name)} (${toArabicDigits(s.ayahCount)})</option>`)
    .join('');

  if (newFaceSurahSel) newFaceSurahSel.innerHTML = surahOptionsHTML;
  if (editFaceSurahSel) editFaceSurahSel.innerHTML = surahOptionsHTML;

  function syncModalAyahBounds(surahNum, prefix) {
    const sMeta = meta.surahs[(Number(surahNum) || 2) - 1];
    const maxA = sMeta?.ayahCount || 286;
    const startEl = document.getElementById(`${prefix}-face-start`);
    const endEl = document.getElementById(`${prefix}-face-end`);
    const pageEl = document.getElementById(`${prefix}-face-page`);
    if (startEl) {
      startEl.max = String(maxA);
      if (Number(startEl.value) > maxA) startEl.value = '1';
    }
    if (endEl) {
      endEl.max = String(maxA);
      if (Number(endEl.value) > maxA) endEl.value = String(Math.min(5, maxA));
    }
    if (pageEl && sMeta && prefix === 'new') {
      pageEl.value = String(sMeta.startPage || 1);
    }
  }

  newFaceSurahSel?.addEventListener('change', (e) => syncModalAyahBounds(e.target.value, 'new'));
  editFaceSurahSel?.addEventListener('change', (e) => syncModalAyahBounds(e.target.value, 'edit'));

  // Initialize static Three.js mount container once so updates don't reset WebGL
  if (counterBox) {
    counterBox.innerHTML = `
      <div id="tasmee3-face-header"></div>
      <div class="three-stage-card" style="height:260px;margin:14px 0;">
        <div class="three-hud-top">مسبحة الارتقاء الثلاثية · ٣٣ خرزة</div>
        <div id="tasmee3-three-mount" class="three-canvas-mount"></div>
      </div>
      <div id="tasmee3-dynamic-body"></div>`;

    const initialFace = faces.find((f) => f.id === activeFaceId) || faces[0];
    const tasmee3MountEl = document.getElementById('tasmee3-three-mount');
    requestAnimationFrame(() => {
      setTimeout(() => {
        if (!document.body.contains(tasmee3MountEl)) return;
        threeTasmee3Ctrl = mountTasmee3ThreeScene(tasmee3MountEl, initialFace?.count || 0);
      }, 16);
    });
  }

  async function switchSurah(nextSurahNum) {
    activeSurahNum = setCurrentSurahNumber(nextSurahNum);
    activeBundle = await loadSurahBundle(activeSurahNum);
    faces = await ensureFacesInitialized(activeBundle.faces, activeSurahNum, activeBundle.surah.shortName);
    activeFaceId = faces[0]?.id || buildStandardFaceId(activeSurahNum, 1);
    setCurrentFaceId(activeFaceId);
    await renderTasmee3();
  }

  async function renderTasmee3() {
    faces = await getAllFacesProgress(activeSurahNum);
    if (!faces.length) {
      faces = await ensureFacesInitialized(activeBundle.faces, activeSurahNum, activeBundle.surah.shortName);
    }
    const face = faces.find((f) => f.id === activeFaceId) || faces[0];
    activeFaceId = face.id;
    setCurrentFaceId(activeFaceId);

    const allFacesAcrossQuran = await getAllFacesProgress();
    const sMeta = meta.surahs[activeSurahNum - 1] || activeBundle.surah;
    const target = face.target || TASMEE3_TARGET;
    const count = face.count || 0;
    const remaining = Math.max(0, target - count);
    const percent = Math.round((count / target) * 100);
    const extraCount = Math.max(0, count - target);
    const rank = getTasmee3Rank(count);
    const totalAllTasmee3 = allFacesAcrossQuran.reduce((sum, f) => sum + (f.count || 0), 0);
    const isFavFace = await isFavorite(face.id);

    if (threeTasmee3Ctrl) threeTasmee3Ctrl.updateCount(count);

    const headerHolder = document.getElementById('tasmee3-face-header');
    if (headerHolder) {
      headerHolder.innerHTML = `
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;text-align:right;">
          <div>
            <div style="font-size:0.86rem;color:var(--green-primary);font-weight:600;">${esc(sMeta.name)} · ${esc(rank.title)}</div>
            <h2 style="font-family:var(--font-quran);font-size:1.85rem;margin-top:2px;">${esc(face.title)}</h2>
            <div style="font-size:0.88rem;color:var(--text-secondary);">الآيات ${toArabicDigits(face.startAyah)}–${toArabicDigits(face.endAyah)} · صفحة ${toArabicDigits(face.mushafPage)}</div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-outline btn-sm" id="tasmee3-fav-face-btn">${isFavFace ? 'بالمفضلة' : 'حفظ للمفضلة'}</button>
            <button type="button" class="btn btn-outline btn-sm" id="tasmee3-edit-face-btn">تعديل</button>
          </div>
        </div>`;
    }

    const bodyHolder = document.getElementById('tasmee3-dynamic-body');
    if (bodyHolder) {
      bodyHolder.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:center;gap:20px;flex-wrap:wrap;margin-top:6px;">
          ${createProgressRingSVG({
            percent,
            size: 132,
            strokeWidth: 10,
            label: `${toArabicDigits(percent)}٪`,
            sublabel: count >= target ? 'هدف مكتمل' : `المتبقي ${toArabicDigits(remaining)}`
          })}
          <div class="tasmee3-metrics-triplet" style="flex:1;min-width:220px;margin-top:0;">
            <div class="triplet-box">
              <div class="triplet-num tabular-nums" style="color:var(--gold);">${toArabicDigits(count)}</div>
              <div class="triplet-label">المنجز</div>
            </div>
            <div class="triplet-box">
              <div class="triplet-num tabular-nums">${toArabicDigits(remaining)}</div>
              <div class="triplet-label">المتبقي</div>
            </div>
            <div class="triplet-box">
              <div class="triplet-num tabular-nums">${toArabicDigits(target)}</div>
              <div class="triplet-label">الهدف</div>
            </div>
          </div>
        </div>

        ${
          count >= target
            ? `<div class="goal-celebration-banner">
                <div style="font-weight:700;margin-bottom:4px;">✓ مبارك! أتممت ٣٣ تسميعًا لهذا الوجه</div>
                <div style="font-size:0.9rem;color:var(--text-secondary);">
                  التسميعات الإضافية: <strong class="tabular-nums" style="color:var(--gold);">${toArabicDigits(extraCount)}</strong> — العداد مستمر بلا سقف (${toArabicDigits(percent)}٪).
                </div>
              </div>`
            : ''
        }

        <button type="button" class="tasmee3-main-btn" id="tasmee3-record-btn">
          <span>+ تسجيل تسميع مكتمل</span>
        </button>

        <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:10px;margin-top:14px;">
          <button type="button" class="btn btn-outline btn-sm" id="tasmee3-undo-btn" ${count <= 0 ? 'disabled' : ''}>تراجع</button>
          <button type="button" class="btn btn-danger btn-sm" id="tasmee3-reset-btn" ${count <= 0 ? 'disabled' : ''}>إعادة ضبط الوجه</button>
          <a href="/surah.html?surah=${activeSurahNum}&page=${face.mushafPage}" class="btn btn-outline btn-sm">قراءة الوجه</a>
          <button type="button" class="btn btn-gold btn-sm" id="tasmee3-share-card-btn">بطاقة إنجاز (صورة)</button>
        </div>`;

      document.getElementById('tasmee3-share-card-btn')?.addEventListener('click', () => {
        openShareCardModal({
          title: `بطاقة إنجاز ${face.title}`,
          badgeLabel: `إنجاز التسميع · ${rank.title}`,
          mainText: `أتممت بحمد الله ${toArabicDigits(count)} تسميعًا لـ ${face.title} من ${sMeta.name} بنسبة جاهزية ${toArabicDigits(percent)}٪`,
          footerRight: 'مَقْرَأَةُ ارْتَقِ',
          footerLeft: `الآيات ${toArabicDigits(face.startAyah)}–${toArabicDigits(face.endAyah)}`,
          filename: `artaqi-tasmee3-${face.id}.png`
        });
      });

      document.getElementById('tasmee3-record-btn')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        btn.classList.remove('is-rippling');
        void btn.offsetWidth;
        btn.classList.add('is-rippling');
        const updated = await recordTasmee3(face.id);
        await renderTasmee3();
        const freshBtn = document.getElementById('tasmee3-record-btn');
        if (freshBtn) {
          freshBtn.classList.add('is-rippling');
          setTimeout(() => freshBtn.classList.remove('is-rippling'), 460);
        }
        document.querySelector('#tasmee3-dynamic-body .triplet-num')?.classList.add('counter-pop');
        if (updated.count === TASMEE3_TARGET) {
          triggerGoldenCelebration(freshBtn || btn);
          if (state.settings.notifyGoal) {
            showToast(`أحسنت! أتممت ٣٣ تسميعًا للوجه ${updated.title}`, 'success');
          }
        }
      });

      document.getElementById('tasmee3-undo-btn')?.addEventListener('click', async () => {
        await undoTasmee3(face.id);
        await renderTasmee3();
        showToast('تم التراجع عن آخر تسميع');
      });

      document.getElementById('tasmee3-reset-btn')?.addEventListener('click', () => {
        askConfirm('إعادة ضبط عداد الوجه', `هل تريد تصفير عداد ${face.title} والبدء من الصفر؟`, async () => {
          await resetFaceTasmee3(face.id);
          await renderTasmee3();
          showToast('تم إعادة ضبط الوجه');
        });
      });
    }

    document.getElementById('tasmee3-fav-face-btn')?.addEventListener('click', async () => {
      const added = await toggleFavorite({
        id: face.id,
        type: 'face',
        refId: face.id,
        title: `${face.title} — ${sMeta.shortName}`,
        subtitle: `من الآية ${face.startAyah} إلى ${face.endAyah} · صفحة ${face.mushafPage}`,
        extra: { surahNumber: activeSurahNum, faceNumber: face.faceNumber || 1 }
      });
      await renderTasmee3();
      showToast(added ? 'تم حفظ الوجه في المفضلة' : 'تمت إزالة الوجه من المفضلة', 'success');
    });

    document.getElementById('tasmee3-edit-face-btn')?.addEventListener('click', () => {
      if (editFaceSurahSel) editFaceSurahSel.value = String(activeSurahNum);
      syncModalAyahBounds(activeSurahNum, 'edit');
      document.getElementById('edit-face-title').value = face.title;
      document.getElementById('edit-face-start').value = String(face.startAyah);
      document.getElementById('edit-face-end').value = String(face.endAyah);
      document.getElementById('edit-face-page').value = String(face.mushafPage);
      enhanceAllSelects();
      openModal('edit-face-modal');
    });

    const sideSummary = document.getElementById('tasmee3-side-summary');
    if (sideSummary) {
      sideSummary.innerHTML = `
        <div class="card" style="margin-bottom:18px;">
          <h3 style="font-family:var(--font-quran);font-size:1.35rem;margin-bottom:10px;">السورة والجاهزية</h3>
          <div style="margin-bottom:12px;">
            <select id="tasmee3-surah-select" class="select-control" style="width:100%;" aria-label="اختر السورة للتسميع">
              ${meta.surahs
                .map(
                  (s) =>
                    `<option value="${s.number}" ${s.number === activeSurahNum ? 'selected' : ''}>${toArabicDigits(s.number)}. ${esc(s.name)} (${toArabicDigits(s.pageCount)} صفحة)</option>`
                )
                .join('')}
            </select>
          </div>
          <div style="display:grid;gap:10px;font-size:0.93rem;">
            <div style="display:flex;justify-content:space-between;"><span>الوجه الحالي:</span><strong>${esc(face.title)}</strong></div>
            <div style="display:flex;justify-content:space-between;"><span>الجاهزية:</span><strong class="tabular-nums" style="color:var(--gold);">${toArabicDigits(percent)}٪</strong></div>
            <div style="display:flex;justify-content:space-between;"><span>إجمالي تسميعات القرآن:</span><strong class="tabular-nums">${toArabicDigits(totalAllTasmee3)}</strong></div>
            <div style="padding-top:10px;border-top:1px solid var(--border-color);">
              <div style="font-weight:700;color:var(--green-primary);">الموعد الرسمي القادم: ${esc(session.nextDayName)}</div>
              <div style="font-size:0.84rem;color:var(--text-secondary);">${esc(session.relativeLabel)} (السبت · الاثنين · الأربعاء)</div>
            </div>
          </div>
        </div>

        <div class="card" style="margin-bottom:18px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;gap:8px;flex-wrap:wrap;">
            <h3 style="font-family:var(--font-quran);font-size:1.3rem;">أوجه ${esc(sMeta.shortName)}</h3>
            <button type="button" class="btn btn-outline btn-sm" id="open-new-face-modal-btn">+ مقطع جديد</button>
          </div>
          <div class="faces-selector-grid">
            ${faces
              .map((f) => {
                const fPct = Math.round(((f.count || 0) / (f.target || TASMEE3_TARGET)) * 100);
                return `
                  <button type="button" class="face-tile-btn ${f.id === activeFaceId ? 'is-current' : ''} ${(f.count || 0) >= TASMEE3_TARGET ? 'is-completed' : ''}" data-select-face="${esc(f.id)}" title="${esc(f.title)}">
                    <strong class="tabular-nums" style="font-size:0.9rem;">${f.isCustom ? 'مقطع' : `و ${toArabicDigits(f.faceNumber)}`}</strong>
                    <span class="tabular-nums" style="font-size:0.74rem;opacity:0.85;">${toArabicDigits(fPct)}٪</span>
                  </button>`;
              })
              .join('')}
          </div>
        </div>

        <div class="card">
          <h3 style="font-family:var(--font-quran);font-size:1.25rem;margin-bottom:10px;">سجل ${esc(face.title)}</h3>
          ${
            face.logs && face.logs.length
              ? `<div style="max-height:190px;overflow-y:auto;display:grid;gap:8px;">
                  ${face.logs
                    .slice(0, 15)
                    .map(
                      (log) => `
                    <div style="display:flex;justify-content:space-between;font-size:0.84rem;padding:8px 10px;background:var(--bg-secondary);border-radius:10px;">
                      <span>تسميع رقم ${toArabicDigits(log.countAfter)}</span>
                      <span style="color:var(--text-secondary);">${formatDateAr(log.timestamp)}</span>
                    </div>`
                    )
                    .join('')}
                </div>`
              : '<div style="font-size:0.88rem;color:var(--text-secondary);">لا يوجد سجل لهذا الوجه بعد.</div>'
          }
        </div>`;

      document.getElementById('tasmee3-surah-select')?.addEventListener('change', async (e) => {
        await switchSurah(Number(e.target.value) || 2);
      });

      sideSummary.querySelectorAll('[data-select-face]').forEach((btn) =>
        btn.addEventListener('click', async () => {
          activeFaceId = btn.dataset.selectFace;
          setCurrentFaceId(activeFaceId);
          await renderTasmee3();
        })
      );

      document.getElementById('open-new-face-modal-btn')?.addEventListener('click', () => {
        if (newFaceSurahSel) newFaceSurahSel.value = String(activeSurahNum);
        syncModalAyahBounds(activeSurahNum, 'new');
        enhanceAllSelects();
        openModal('new-face-modal');
      });

      enhanceAllSelects();
    }
  }

  document.getElementById('new-face-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const chosenSurah = Number(newFaceSurahSel?.value) || activeSurahNum;
    const sMeta = meta.surahs[chosenSurah - 1];
    const created = await createCustomFace({
      title: document.getElementById('new-face-title').value,
      surahNumber: chosenSurah,
      startAyah: document.getElementById('new-face-start').value,
      endAyah: document.getElementById('new-face-end').value,
      mushafPage: document.getElementById('new-face-page').value,
      maxAyah: sMeta?.ayahCount || 286
    });
    if (chosenSurah !== activeSurahNum) {
      activeSurahNum = setCurrentSurahNumber(chosenSurah);
      activeBundle = await loadSurahBundle(activeSurahNum);
    }
    activeFaceId = created.id;
    setCurrentFaceId(activeFaceId);
    closeModal('new-face-modal');
    await renderTasmee3();
    showToast('تم إنشاء مقطع التسميع الجديد', 'success');
  });

  document.getElementById('edit-face-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const chosenSurah = Number(editFaceSurahSel?.value) || activeSurahNum;
    const sMeta = meta.surahs[chosenSurah - 1];
    await updateFaceDetails(activeFaceId, {
      title: document.getElementById('edit-face-title').value,
      surahNumber: chosenSurah,
      startAyah: document.getElementById('edit-face-start').value,
      endAyah: document.getElementById('edit-face-end').value,
      mushafPage: document.getElementById('edit-face-page').value,
      maxAyah: sMeta?.ayahCount || 286
    });
    closeModal('edit-face-modal');
    await renderTasmee3();
    showToast('تم تحديث بيانات الوجه', 'success');
  });

  await renderTasmee3();
}

/* ---------------- 4. Adhkar Hub & Details Pages ---------------- */

async function initAdhkarPage() {
  const adhkar = await loadAdhkarData();
  state.adhkar = adhkar;
  const grid = document.getElementById('adhkar-categories-grid');
  if (!grid) return;

  const cardsHtml = [];
  for (const cat of adhkar.categories) {
    const prog = await getAdhkarCategoryProgress(cat);
    let totalTarget = 0;
    let totalDone = 0;
    for (const item of cat.items) {
      const rem = prog.counts[item.id] ?? item.count;
      totalTarget += item.count;
      totalDone += Math.max(0, item.count - rem);
    }
    const percent = totalTarget > 0 ? Math.round((totalDone / totalTarget) * 100) : 0;

    cardsHtml.push(`
      <a href="/adhkar-details.html?category=${encodeURIComponent(cat.id)}" class="card card-interactive" style="display:flex;align-items:center;justify-content:space-between;gap:14px;">
        <div>
          <h2 style="font-family:var(--font-quran);font-size:1.38rem;margin-bottom:4px;">${esc(cat.title)}</h2>
          <p style="font-size:0.86rem;color:var(--text-secondary);margin-bottom:8px;">${esc(cat.description)}</p>
          <div style="font-size:0.82rem;color:var(--green-primary);">${toArabicDigits(cat.items.length)} أذكار · المنجز ${toArabicDigits(totalDone)} / ${toArabicDigits(totalTarget)}</div>
        </div>
        ${createProgressRingSVG({ percent, size: 78, strokeWidth: 7 })}
      </a>`);
  }
  grid.innerHTML = cardsHtml.join('');
}

async function initAdhkarDetailsPage() {
  const adhkar = await loadAdhkarData();
  state.adhkar = adhkar;
  const params = new URLSearchParams(window.location.search);
  const catId = params.get('category') || adhkar.categories[0].id;
  const category = adhkar.categories.find((c) => c.id === catId) || adhkar.categories[0];

  const headerEl = document.getElementById('adhkar-details-header');
  const listEl = document.getElementById('adhkar-items-list');

  function calcCategoryStats(progress) {
    let totalTarget = 0;
    let totalDone = 0;
    for (const item of category.items) {
      const rem = progress.counts[item.id] ?? item.count;
      totalTarget += item.count;
      totalDone += Math.max(0, item.count - rem);
    }
    const percent = totalTarget > 0 ? Math.round((totalDone / totalTarget) * 100) : 0;
    return { totalTarget, totalDone, percent };
  }

  function updateHeaderProgress(progress) {
    const { totalTarget, totalDone, percent } = calcCategoryStats(progress);
    const ringHost = document.getElementById('adhkar-header-ring');
    if (ringHost) {
      ringHost.innerHTML = createProgressRingSVG({
        percent,
        size: 112,
        strokeWidth: 9,
        sublabel: percent >= 100 ? 'مكتمل' : `${toArabicDigits(totalDone)}/${toArabicDigits(totalTarget)}`
      });
    }
    const undoBtn = document.getElementById('adhkar-undo-btn');
    if (undoBtn) undoBtn.disabled = !progress.history?.length;
  }

  function updateSingleDhikrCard(item, progress) {
    const card = listEl?.querySelector(`[data-dhikr-card="${item.id}"]`);
    if (!card) return;
    const remaining = progress.counts[item.id] ?? item.count;
    const done = Math.max(0, item.count - remaining);
    const isDone = remaining === 0;

    card.classList.toggle('is-done', isDone);
    const tapBtn = card.querySelector('[data-tap-dhikr]');
    if (tapBtn) {
      tapBtn.classList.toggle('is-done', isDone);
      tapBtn.innerHTML = isDone
        ? `<span>✓ مكتمل (${toArabicDigits(item.count)} / ${toArabicDigits(item.count)})</span>`
        : `<span>اضغط للذكر · المتبقي <strong class="tabular-nums">${toArabicDigits(remaining)}</strong></span>`;
    }
    const countLabel = card.querySelector('.dhikr-done-count');
    if (countLabel) {
      countLabel.textContent = `المنجز: ${toArabicDigits(done)} / ${toArabicDigits(item.count)}`;
    }
  }

  async function renderDetails() {
    const progress = await getAdhkarCategoryProgress(category);
    const { totalTarget, totalDone, percent } = calcCategoryStats(progress);

    if (headerEl) {
      headerEl.innerHTML = `
        <div class="card" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:16px;margin-bottom:22px;">
          <div>
            <a href="/adhkar.html" style="font-size:0.86rem;color:var(--green-primary);font-weight:600;">← العودة إلى أقسام الأذكار</a>
            <h1 class="page-title" style="margin-top:4px;">${esc(category.title)}</h1>
            <p class="page-subtitle">${esc(category.description)}</p>
            <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap;">
              <button type="button" class="btn btn-outline btn-sm" id="adhkar-undo-btn" ${!progress.history?.length ? 'disabled' : ''}>تراجع عن آخر ضغطة</button>
              <button type="button" class="btn btn-danger btn-sm" id="adhkar-reset-cat-btn">إعادة ضبط القسم</button>
            </div>
          </div>
          <div id="adhkar-header-ring">
            ${createProgressRingSVG({ percent, size: 112, strokeWidth: 9, sublabel: percent >= 100 ? 'مكتمل' : `${toArabicDigits(totalDone)}/${toArabicDigits(totalTarget)}` })}
          </div>
        </div>`;

      document.getElementById('adhkar-undo-btn')?.addEventListener('click', async () => {
        await undoDhikrTap(category);
        await renderDetails();
      });
      document.getElementById('adhkar-reset-cat-btn')?.addEventListener('click', () => {
        askConfirm('إعادة ضبط الأذكار', `هل تريد تصفير عدادات ${category.title}؟`, async () => {
          await resetAdhkarCategory(category);
          await renderDetails();
          showToast('تمت إعادة ضبط القسم');
        });
      });
    }

    if (listEl) {
      const allFavs = await getAllFavorites();
      const favIdSet = new Set(allFavs.map((f) => f.id));
      const itemsHtml = [];
      for (const item of category.items) {
        const remaining = progress.counts[item.id] ?? item.count;
        const done = Math.max(0, item.count - remaining);
        const isDone = remaining === 0;
        const fav = favIdSet.has(`dhikr-${item.id}`);

        itemsHtml.push(`
          <article class="dhikr-card ${isDone ? 'is-done' : ''}" data-dhikr-card="${esc(item.id)}">
            <div class="dhikr-text">${esc(item.text)}</div>
            <div class="dhikr-virtue">
              ${item.virtue ? `<div><strong>الفضل:</strong> ${esc(item.virtue)}</div>` : ''}
              <div style="font-size:0.8rem;margin-top:4px;opacity:0.85;">المصدر: ${esc(item.reference)}</div>
            </div>
            <div class="dhikr-actions-row">
              <button type="button" class="dhikr-tap-btn ${isDone ? 'is-done' : ''}" data-tap-dhikr="${esc(item.id)}">
                ${
                  isDone
                    ? `<span>✓ مكتمل (${toArabicDigits(item.count)} / ${toArabicDigits(item.count)})</span>`
                    : `<span>اضغط للذكر · المتبقي <strong class="tabular-nums">${toArabicDigits(remaining)}</strong></span>`
                }
              </button>
              <div style="display:flex;align-items:center;gap:8px;">
                <span style="font-size:0.85rem;color:var(--text-secondary);" class="tabular-nums dhikr-done-count">المنجز: ${toArabicDigits(done)} / ${toArabicDigits(item.count)}</span>
                <button type="button" class="btn btn-outline btn-sm" data-fav-dhikr="${esc(item.id)}">${fav ? '★ بالمفضلة' : '☆ مفضلة'}</button>
              </div>
            </div>
          </article>`);
      }
      listEl.innerHTML = itemsHtml.join('');

      listEl.querySelectorAll('[data-tap-dhikr]').forEach((btn) =>
        btn.addEventListener('click', async () => {
          const itemId = btn.dataset.tapDhikr;
          const item = category.items.find((x) => x.id === itemId);
          const res = await tapDhikrItem(category, itemId);
          if (item && res.progress) {
            updateSingleDhikrCard(item, res.progress);
            updateHeaderProgress(res.progress);
          }
          if (res.justCompletedCategory) {
            triggerGoldenCelebration(btn);
            showToast(`أحسنت، أتممت ${category.title} كاملة!`, 'success');
          }
        })
      );

      listEl.querySelectorAll('[data-fav-dhikr]').forEach((btn) =>
        btn.addEventListener('click', async () => {
          const item = category.items.find((x) => x.id === btn.dataset.favDhikr);
          if (!item) return;
          const added = await toggleFavorite({
            id: `dhikr-${item.id}`,
            type: 'dhikr',
            refId: item.id,
            title: category.title,
            subtitle: item.text,
            extra: { categoryId: category.id }
          });
          btn.textContent = added ? '★ بالمفضلة' : '☆ مفضلة';
          showToast(added ? 'تم حفظ الذكر في المفضلة' : 'تمت إزالة الذكر من المفضلة', 'success');
        })
      );
    }
  }

  await renderDetails();
}

/* ---------------- 5. Achievements Page (achievements.html) ---------------- */

async function initAchievementsPage() {
  const [meta, adhkar] = await Promise.all([loadQuranMeta(), loadAdhkarData()]);
  const activeSurahNum = getCurrentSurahNumber();
  const activeBundle = await loadSurahBundle(activeSurahNum);
  const stats = await computeUserStats(meta, adhkar, activeBundle);
  const badges = evaluateBadges(stats);
  const unlockedCount = badges.filter((b) => b.unlocked).length;
  const surahShort = activeBundle?.surah?.shortName || 'البقرة';

  const statsEl = document.getElementById('achievements-stats-grid');
  if (statsEl) {
    statsEl.innerHTML = `
      <div class="stat-card"><div class="stat-label">حفظ القرآن الكريم</div><div class="stat-value stat-value-gold">${toArabicDigits(stats.quranMemorizationPercent)}٪</div><div class="stat-sub">${toArabicDigits(stats.quranPagesCompleted)} / ${toArabicDigits(stats.quranTotalPages)} صفحة</div></div>
      <div class="stat-card"><div class="stat-label">السور المكتملة</div><div class="stat-value">${toArabicDigits(stats.completedSurahsCount)} / ١١٤</div><div class="stat-sub">سورة ${esc(surahShort)}: ${toArabicDigits(stats.facesCompleted)} / ${toArabicDigits(stats.totalStandardFaces)} وجه</div></div>
      <div class="stat-card"><div class="stat-label">أوجه نشطة (${esc(surahShort)})</div><div class="stat-value">${toArabicDigits(stats.facesWorkedOn)}</div></div>
      <div class="stat-card"><div class="stat-label">إجمالي التسميعات</div><div class="stat-value stat-value-gold">${toArabicDigits(stats.totalTasmee3)}</div></div>
      <div class="stat-card"><div class="stat-label">التسميعات الإضافية</div><div class="stat-value">${toArabicDigits(stats.totalExtraTasmee3)}</div></div>
      <div class="stat-card"><div class="stat-label">الأذكار المكتملة</div><div class="stat-value">${toArabicDigits(stats.totalAdhkarCompletedCount)}</div></div>
      <div class="stat-card"><div class="stat-label">أيام المداومة</div><div class="stat-value">${toArabicDigits(stats.streakDays)}</div><div class="stat-sub">أيام النشاط: ${toArabicDigits(stats.activeDaysCount)}</div></div>
      <div class="stat-card"><div class="stat-label">أعلى نسبة تسميع</div><div class="stat-value stat-value-gold">${toArabicDigits(stats.maxFacePercent)}٪</div><div class="stat-sub">الشارات: ${toArabicDigits(unlockedCount)} / ${toArabicDigits(badges.length)}</div></div>`;
  }

  const chartsEl = document.getElementById('achievements-charts-grid');
  if (chartsEl) {
    const workedFaces = (stats.allWorkedFaces || stats.faces)
      .filter((f) => (f.count || 0) > 0)
      .sort((a, b) => (b.count || 0) - (a.count || 0))
      .slice(0, 10);
    const recentActivities = stats.activities.slice(-7);
    const maxActVal = Math.max(1, ...recentActivities.map((a) => (a.tasmee3Count || 0) + (a.adhkarTaps || 0)));

    chartsEl.innerHTML = `
      <div class="card">
        <h3 style="font-family:var(--font-quran);font-size:1.3rem;margin-bottom:14px;">التقدم العام في القرآن والأذكار</h3>
        <div style="display:flex;justify-content:space-around;flex-wrap:wrap;gap:14px;padding:10px 0;">
          ${createProgressRingSVG({ percent: stats.quranMemorizationPercent, size: 108, strokeWidth: 9, sublabel: 'المصحف كاملًا' })}
          ${createProgressRingSVG({ percent: stats.surahMemorizationPercent, size: 108, strokeWidth: 9, sublabel: `سورة ${surahShort}` })}
          ${createProgressRingSVG({ percent: stats.adhkarOverallPercent, size: 108, strokeWidth: 9, sublabel: 'الأذكار اليومية' })}
        </div>
      </div>

      <div class="card">
        <h3 style="font-family:var(--font-quran);font-size:1.3rem;margin-bottom:14px;">تطور التسميع في الأوجه النشطة</h3>
        ${
          workedFaces.length
            ? workedFaces
                .map((f) => {
                  const fSurah = Number(f.surahNumber) || inferSurahFromFaceId(f.id) || 2;
                  const fSurahName = meta.surahs[fSurah - 1]?.shortName || '';
                  const label = fSurahName && !String(f.title || '').includes(fSurahName)
                    ? `${fSurahName} · ${f.title}`
                    : f.title;
                  const pct = Math.round(((f.count || 0) / (f.target || TASMEE3_TARGET)) * 100);
                  return `
                    <div style="margin-bottom:10px;">
                      <div style="display:flex;justify-content:space-between;font-size:0.84rem;margin-bottom:4px;">
                        <span>${esc(label)}</span>
                        <span class="tabular-nums">${toArabicDigits(f.count)} مرة (${toArabicDigits(pct)}٪)</span>
                      </div>
                      <div class="progress-bar-track"><div class="progress-bar-fill" style="width:${Math.min(100, pct)}%;"></div></div>
                    </div>`;
                })
                .join('')
            : '<div class="empty-state" style="padding:22px;">ستظهر رسوم التطور تلقائيًا عند تسجيل أول تسميع.</div>'
        }
      </div>

      <div class="card" style="grid-column:1 / -1;">
        <h3 style="font-family:var(--font-quran);font-size:1.3rem;margin-bottom:14px;">النشاط اليومي (آخر ٧ أيام مسجلة)</h3>
        ${
          recentActivities.length
            ? `<div style="display:flex;align-items:flex-end;gap:12px;height:160px;padding-top:16px;">
                ${recentActivities
                  .map((act) => {
                    const total = (act.tasmee3Count || 0) + (act.adhkarTaps || 0);
                    const hPct = Math.max(8, Math.round((total / maxActVal) * 100));
                    return `
                      <div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:6px;height:100%;justify-content:flex-end;">
                        <span style="font-size:0.78rem;color:var(--gold);" class="tabular-nums">${toArabicDigits(total)}</span>
                        <div style="width:100%;max-width:44px;height:${hPct}%;background:linear-gradient(180deg,var(--gold),var(--green-primary));border-radius:8px 8px 4px 4px;"></div>
                        <span style="font-size:0.72rem;color:var(--text-secondary);" class="tabular-nums">${toArabicDigits(act.date.slice(5).replace('-', '/'))}</span>
                      </div>`;
                  })
                  .join('')}
              </div>`
            : '<div class="empty-state" style="padding:22px;">لا يوجد نشاط مسجل بعد.</div>'
        }
      </div>`;
  }

  const badgesEl = document.getElementById('achievements-badges-grid');
  if (badgesEl) {
    const unlockedBadgeSvg = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>`;
    const lockedBadgeSvg = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`;
    badgesEl.innerHTML = badges
      .map(
        (b) => `
      <div class="badge-card ${b.unlocked ? 'is-unlocked' : ''}">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <div class="badge-icon-box" aria-hidden="true">${b.unlocked ? unlockedBadgeSvg : lockedBadgeSvg}</div>
          <span style="font-size:0.8rem;color:${b.unlocked ? 'var(--gold)' : 'var(--text-secondary)'};">${b.unlocked ? 'مفتوحة' : 'مقفلة'}</span>
        </div>
        <h4 style="font-size:1.02rem;font-weight:700;">${esc(b.title)}</h4>
        <p style="font-size:0.84rem;color:var(--text-secondary);">${esc(b.description)}</p>
        <div class="progress-bar-track"><div class="progress-bar-fill" style="width:${b.progressPercent}%;"></div></div>
        <div style="font-size:0.78rem;color:var(--text-secondary);" class="tabular-nums">التقدم: ${toArabicDigits(Math.min(b.current, b.target))} / ${toArabicDigits(b.target)}</div>
      </div>`
      )
      .join('');
  }
}

/* ---------------- 6. Settings Page (settings.html) ---------------- */

function renderSettingsAccountCard() {
  const card = document.getElementById('settings-cloud-account-card');
  if (!card) return;
  const user = state.authUser;
  const standalone = isRunningStandalone();

  if (user) {
    card.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:14px;">
        <div style="display:flex;align-items:center;gap:12px;">
          ${user.photoURL ? `<img src="${esc(user.photoURL)}" alt="" referrerpolicy="no-referrer" style="width:46px;height:46px;border-radius:50%;border:2px solid var(--gold);" />` : ''}
          <div>
            <h2 style="font-family:var(--font-quran);font-size:1.35rem;">${esc(user.displayName || 'حسابك السحابي')}</h2>
            <div style="font-size:0.85rem;color:var(--text-secondary);">${esc(user.email || '')} · <span style="color:var(--green-light);">مزامنة سحابية نشطة</span></div>
          </div>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          <button type="button" class="btn btn-primary btn-sm" id="settings-sync-now-btn">مزامنة الآن</button>
          ${!standalone ? '<button type="button" class="btn btn-gold btn-sm" id="settings-pwa-install-btn">تثبيت التطبيق على الهاتف</button>' : ''}
          <button type="button" class="btn btn-danger btn-sm" id="settings-logout-btn">تسجيل الخروج</button>
        </div>
      </div>`;

    document.getElementById('settings-sync-now-btn')?.addEventListener('click', async () => {
      try {
        await syncWithCloudOnLogin();
        showToast('تمت مزامنة جميع بياناتك بنجاح', 'success');
      } catch {
        showToast('تعذر الاتصال بالسحابة حاليًا', 'error');
      }
    });
    document.getElementById('settings-logout-btn')?.addEventListener('click', async () => {
      await signOutUser();
      showToast('تم تسجيل الخروج بنجاح');
    });
    document.getElementById('settings-pwa-install-btn')?.addEventListener('click', triggerPWAInstall);
  } else {
    card.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:14px;">
        <div>
          <h2 style="font-family:var(--font-quran);font-size:1.35rem;margin-bottom:4px;">تسجيل الدخول والمزامنة السحابية وتطبيق الهاتف</h2>
          <p style="font-size:0.88rem;color:var(--text-secondary);line-height:1.7;">
            سجّل دخولك لحفظ تقدمك وتسميعاتك وأذكارك في السحابة ومزامنتها تلقائيًا بين هاتفك والكمبيوتر، أو ثبّت التطبيق على جوالك.
          </p>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          <button type="button" class="btn btn-primary" id="settings-google-login-btn">تسجيل الدخول بحساب Google</button>
          ${!standalone ? '<button type="button" class="btn btn-gold" id="settings-pwa-install-btn">تثبيت على الهاتف</button>' : ''}
        </div>
      </div>`;

    document.getElementById('settings-google-login-btn')?.addEventListener('click', handleGoogleLoginFlow);
    document.getElementById('settings-pwa-install-btn')?.addEventListener('click', triggerPWAInstall);
  }
}

async function initSettingsPage() {
  renderSettingsAccountCard();
  const s = state.settings;
  const setVal = (id, val) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (el.type === 'checkbox') el.checked = Boolean(val);
    else el.value = String(val ?? '');
  };

  setVal('set-theme-select', s.theme);
  setVal('set-font-size', s.fontSize);
  setVal('set-font-family', s.fontFamily);
  setVal('set-ornaments', s.ornaments);
  setVal('set-animations', s.animations);
  setVal('set-audio-volume', s.audioVolume);
  setVal('set-audio-speed', s.audioSpeed);
  setVal('set-audio-repeat', s.repeatMode);
  setVal('set-audio-provider', s.audioProvider);
  setVal('set-custom-audio-url', s.customAudioUrl);
  setVal('set-notify-days', s.notifyTasmee3Days);
  setVal('set-notify-goal', s.notifyGoal);
  setVal('set-notify-adhkar', s.notifyAdhkar);

  const fontValLabel = document.getElementById('set-font-size-label');
  if (fontValLabel) fontValLabel.textContent = `${toArabicDigits(s.fontSize)} px`;

  const updateAndApply = (patch) => {
    state.settings = saveSettings(patch);
    applySettingsToDOM(state.settings);
    updateNotificationsBadge();
  };

  document.getElementById('set-theme-select')?.addEventListener('change', (e) => updateAndApply({ theme: e.target.value }));
  document.getElementById('set-font-size')?.addEventListener('input', (e) => {
    const val = Number(e.target.value);
    if (fontValLabel) fontValLabel.textContent = `${toArabicDigits(val)} px`;
    updateAndApply({ fontSize: val });
  });
  document.getElementById('set-font-family')?.addEventListener('change', (e) => updateAndApply({ fontFamily: e.target.value }));
  document.getElementById('set-ornaments')?.addEventListener('change', (e) => updateAndApply({ ornaments: e.target.checked }));
  document.getElementById('set-animations')?.addEventListener('change', (e) => updateAndApply({ animations: e.target.checked }));
  document.getElementById('set-audio-volume')?.addEventListener('input', (e) => updateAndApply({ audioVolume: Number(e.target.value) }));
  document.getElementById('set-audio-speed')?.addEventListener('change', (e) => updateAndApply({ audioSpeed: Number(e.target.value) }));
  document.getElementById('set-audio-repeat')?.addEventListener('change', (e) => updateAndApply({ repeatMode: e.target.value }));
  document.getElementById('set-audio-provider')?.addEventListener('change', (e) => updateAndApply({ audioProvider: e.target.value }));
  document.getElementById('set-custom-audio-url')?.addEventListener('change', (e) => updateAndApply({ customAudioUrl: e.target.value.trim() }));
  document.getElementById('set-notify-days')?.addEventListener('change', (e) => updateAndApply({ notifyTasmee3Days: e.target.checked }));
  document.getElementById('set-notify-goal')?.addEventListener('change', (e) => updateAndApply({ notifyGoal: e.target.checked }));
  document.getElementById('set-notify-adhkar')?.addEventListener('change', (e) => updateAndApply({ notifyAdhkar: e.target.checked }));

  document.getElementById('request-browser-notif-btn')?.addEventListener('click', async () => {
    if (!('Notification' in window)) {
      showToast('المتصفح الحالي لا يدعم إشعارات النظام', 'error');
      return;
    }
    const perm = await Notification.requestPermission();
    updateAndApply({ notificationsEnabled: perm === 'granted' });
    showToast(perm === 'granted' ? 'تم تفعيل إشعارات المتصفح' : 'لم يتم السماح بالإشعارات');
  });

  const backupStatusEl = document.getElementById('local-backup-status');
  const refreshBackupLabel = async () => {
    if (!backupStatusEl) return;
    const info = await getLocalBackupInfo();
    backupStatusEl.textContent = info?.savedAt ? `آخر نسخة محلية محفوظة: ${formatDateAr(info.savedAt)}` : 'لا توجد نسخة احتياطية محلية بعد.';
  };
  await refreshBackupLabel();

  document.getElementById('btn-export-data')?.addEventListener('click', async () => {
    const data = await exportAllData();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `maqraa-artaqi-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('تم تصدير جميع بياناتك بنجاح', 'success');
  });

  document.getElementById('input-import-file')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      await importAllData(JSON.parse(text));
      state.settings = getSettings();
      applySettingsToDOM(state.settings);
      showToast('تم استيراد البيانات بنجاح', 'success');
      setTimeout(() => window.location.reload(), 600);
    } catch {
      showToast('تعذر قراءة الملف؛ تأكد من صحة ملف JSON', 'error');
    }
  });

  document.getElementById('btn-create-backup')?.addEventListener('click', async () => {
    await createLocalBackupSnapshot();
    await refreshBackupLabel();
    showToast('تم إنشاء نسخة احتياطية محلية بنجاح', 'success');
  });

  document.getElementById('btn-restore-backup')?.addEventListener('click', () => {
    askConfirm('استعادة النسخة الاحتياطية', 'سيتم استبدال البيانات الحالية بآخر نسخة احتياطية محفوظة محليًا. هل تريد المتابعة؟', async () => {
      try {
        await restoreLocalBackupSnapshot();
        showToast('تمت استعادة النسخة الاحتياطية بنجاح', 'success');
        setTimeout(() => window.location.reload(), 500);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  document.getElementById('btn-reset-all-data')?.addEventListener('click', () => {
    askConfirm('إعادة ضبط جميع البيانات', 'تحذير: سيتم حذف جميع السجلات نهائيًا. هل أنت متأكد؟', async () => {
      await resetAllAppData();
      showToast('تمت إعادة ضبط التطبيق بالكامل');
      setTimeout(() => window.location.reload(), 500);
    });
  });
}

/* ---------------- 7. Favorites Page (favorites.html) ---------------- */

async function initFavoritesPage() {
  const meta = await loadQuranMeta();
  const surahBundleCache = new Map();
  let activeFilter = 'all';
  const listEl = document.getElementById('favorites-list');
  const previewAudio = new Audio();
  let playingFavId = null;

  function syncFavPlayButtons() {
    listEl?.querySelectorAll('[data-play-fav-ayah]').forEach((btn) => {
      const isPlayingThis = playingFavId === btn.dataset.favId && !previewAudio.paused;
      btn.textContent = isPlayingThis ? 'إيقاف مؤقت' : 'تشغيل التلاوة';
      btn.classList.toggle('btn-gold', isPlayingThis);
      btn.classList.toggle('btn-outline', !isPlayingThis);
    });
  }

  previewAudio.addEventListener('ended', () => {
    playingFavId = null;
    syncFavPlayButtons();
  });

  async function renderFavorites() {
    const allFavs = await getAllFavorites();
    const items = activeFilter === 'all' ? allFavs : allFavs.filter((f) => f.type === activeFilter);

    if (!listEl) return;
    if (!items.length) {
      listEl.innerHTML = '<div class="empty-state">لا توجد عناصر محفوظة في هذا القسم بعد.</div>';
      return;
    }

    listEl.innerHTML = items
      .map((fav) => {
        const sNum = Number(fav.extra?.surahNumber) || inferSurahFromFaceId(fav.refId) || 2;
        const sName = meta.surahs[sNum - 1]?.shortName || 'البقرة';
        const ayahNum = Number(fav.extra?.ayah || fav.refId) || 1;
        let openHref = '/index.html';
        if (fav.type === 'ayah') {
          const pageParam = fav.extra?.page ? `&page=${fav.extra.page}` : '';
          openHref = `/surah.html?surah=${sNum}${pageParam}&ayah=${ayahNum}`;
        } else if (fav.type === 'face') {
          openHref = `/tasmee3.html?surah=${sNum}&face=${encodeURIComponent(fav.refId)}`;
        } else if (fav.type === 'dhikr') {
          openHref = `/adhkar-details.html?category=${encodeURIComponent(fav.extra?.categoryId || 'sabah')}`;
        }

        const typeLabel =
          fav.type === 'ayah'
            ? `آية قرآنية · سورة ${esc(sName)}`
            : fav.type === 'face'
              ? `وجه حفظ · سورة ${esc(sName)}`
              : 'ذكر';

        return `
          <div class="card" style="margin-bottom:14px;">
            <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-start;gap:10px;">
              <div>
                <div style="font-size:0.82rem;color:var(--green-primary);margin-bottom:4px;">${typeLabel}</div>
                <h3 style="font-family:var(--font-quran);font-size:1.3rem;">${esc(fav.title)}</h3>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                ${
                  fav.type === 'ayah'
                    ? `<button type="button" class="btn btn-outline btn-sm" data-play-fav-ayah="${ayahNum}" data-fav-id="${esc(fav.id)}" data-fav-surah="${sNum}">تشغيل التلاوة</button>`
                    : ''
                }
                <a href="${openHref}" class="btn btn-primary btn-sm">فتح</a>
                <button type="button" class="btn btn-danger btn-sm" data-remove-fav="${esc(fav.id)}">حذف</button>
              </div>
            </div>
            <p style="margin-top:10px;font-family:var(--font-quran);font-size:1.2rem;line-height:1.9;">${esc(fav.subtitle)}</p>
          </div>`;
      })
      .join('');

    listEl.querySelectorAll('[data-remove-fav]').forEach((btn) =>
      btn.addEventListener('click', async () => {
        const id = btn.dataset.removeFav;
        if (id === playingFavId) {
          previewAudio.pause();
          playingFavId = null;
        }
        await removeFavorite(id);
        await renderFavorites();
        showToast('تمت الإزالة من المفضلة');
      })
    );

    listEl.querySelectorAll('[data-play-fav-ayah]').forEach((btn) =>
      btn.addEventListener('click', async () => {
        const favId = btn.dataset.favId;
        const sNum = Number(btn.dataset.favSurah) || 2;
        const ayahNum = Number(btn.dataset.playFavAyah) || 1;

        if (playingFavId === favId && !previewAudio.paused) {
          previewAudio.pause();
          syncFavPlayButtons();
          return;
        }
        if (playingFavId === favId && previewAudio.paused && previewAudio.src) {
          previewAudio.play().then(syncFavPlayButtons).catch(() => showToast('تعذر تشغيل التلاوة', 'error'));
          return;
        }

        let bundle = surahBundleCache.get(sNum);
        if (!bundle) {
          bundle = await loadSurahBundle(sNum);
          if (bundle) surahBundleCache.set(sNum, bundle);
        }
        const ayahObj = bundle?.ayahs?.[ayahNum - 1];
        if (!ayahObj) return;

        playingFavId = favId;
        previewAudio.src = getAyahAudioUrl(ayahObj, state.settings.audioProvider, state.settings.customAudioUrl);
        previewAudio.play().then(syncFavPlayButtons).catch(() => {
          playingFavId = null;
          syncFavPlayButtons();
          showToast('تعذر تشغيل التلاوة', 'error');
        });
      })
    );

    syncFavPlayButtons();
  }

  document.querySelectorAll('[data-fav-tab]').forEach((tab) =>
    tab.addEventListener('click', async () => {
      document.querySelectorAll('[data-fav-tab]').forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      activeFilter = tab.dataset.favTab;
      await renderFavorites();
    })
  );

  await renderFavorites();
}

/* ---------------- 8. Notes Page (notes.html) ---------------- */

async function initNotesPage() {
  const meta = await loadQuranMeta();
  const surahSel = document.getElementById('note-surah-select');
  const faceSel = document.getElementById('note-face-select');
  const listEl = document.getElementById('notes-list');
  const form = document.getElementById('note-editor-form');
  const idInput = document.getElementById('note-edit-id');
  const titleInput = document.getElementById('note-title-input');
  const contentInput = document.getElementById('note-content-input');
  const ayahInput = document.getElementById('note-ayah-input');
  const searchInput = document.getElementById('notes-search-input');
  const submitBtn = document.getElementById('note-submit-btn');

  if (surahSel) {
    surahSel.innerHTML =
      `<option value="">عام (بدون ربط بسورة)</option>` +
      meta.surahs
        .map(
          (s) =>
            `<option value="${s.number}">${toArabicDigits(s.number)}. سورة ${esc(s.shortName)} (${toArabicDigits(s.ayahCount)} آية)</option>`
        )
        .join('');
  }

  async function syncNoteSurahInputs(surahVal) {
    const sNum = Number(surahVal);
    if (!sNum || sNum < 1 || sNum > 114) {
      if (ayahInput) ayahInput.max = '286';
      if (faceSel) faceSel.innerHTML = '<option value="">بدون ربط بوجه</option>';
      enhanceAllSelects();
      return;
    }
    const sMeta = meta.surahs[sNum - 1];
    if (ayahInput && sMeta) ayahInput.max = String(sMeta.ayahCount);
    const bundle = await loadSurahBundle(sNum);
    if (faceSel) {
      faceSel.innerHTML =
        `<option value="">بدون ربط بوجه</option>` +
        (bundle?.faces || [])
          .map((f) => `<option value="${f.faceNumber}">الوجه ${toArabicDigits(f.faceNumber)} (ص ${toArabicDigits(f.mushafPage)})</option>`)
          .join('');
    }
    enhanceAllSelects();
  }

  surahSel?.addEventListener('change', async () => {
    await syncNoteSurahInputs(surahSel.value);
  });

  await syncNoteSurahInputs('');

  async function renderNotes() {
    const notes = await getAllNotes();
    const q = normalizeArabic(searchInput?.value || '');
    const filtered = q
      ? notes.filter((n) => {
          const sName = n.surahNumber ? meta.surahs[n.surahNumber - 1]?.shortName || '' : '';
          return (
            normalizeArabic(n.title).includes(q) ||
            normalizeArabic(n.content).includes(q) ||
            normalizeArabic(sName).includes(q)
          );
        })
      : notes;

    if (!listEl) return;
    if (!filtered.length) {
      listEl.innerHTML = '<div class="empty-state">لا توجد ملاحظات مسجلة بعد. أضف أول ملاحظة أو فائدة تدبرية.</div>';
      return;
    }

    listEl.innerHTML = filtered
      .map((n) => {
        const nSurah = Number(n.surahNumber) || (n.ayahNumber || n.faceNumber ? 2 : null);
        const nSurahName = nSurah ? meta.surahs[nSurah - 1]?.shortName : '';
        return `
      <article class="card" style="margin-bottom:14px;">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-start;gap:10px;">
          <div>
            <h3 style="font-family:var(--font-quran);font-size:1.35rem;">${esc(n.title)}</h3>
            <div style="font-size:0.8rem;color:var(--text-secondary);margin-top:2px;">
              ${formatDateAr(n.createdAt)}
              ${nSurahName ? ` · سورة ${esc(nSurahName)}` : ''}
              ${n.ayahNumber ? ` · <a href="/surah.html?surah=${nSurah || 2}&ayah=${n.ayahNumber}" style="color:var(--green-primary);">الآية ${toArabicDigits(n.ayahNumber)}</a>` : ''}
              ${n.faceNumber ? ` · <a href="/surah.html?surah=${nSurah || 2}&face=${n.faceNumber}" style="color:var(--green-primary);">الوجه ${toArabicDigits(n.faceNumber)}</a>` : ''}
            </div>
          </div>
          <div style="display:flex;gap:8px;">
            <button type="button" class="btn btn-outline btn-sm" data-edit-note="${esc(n.id)}">تعديل</button>
            <button type="button" class="btn btn-danger btn-sm" data-delete-note="${esc(n.id)}">حذف</button>
          </div>
        </div>
        <p style="margin-top:12px;white-space:pre-line;line-height:1.8;">${esc(n.content)}</p>
      </article>`;
      })
      .join('');

    listEl.querySelectorAll('[data-edit-note]').forEach((btn) =>
      btn.addEventListener('click', async () => {
        const all = await getAllNotes();
        const found = all.find((x) => x.id === btn.dataset.editNote);
        if (!found) return;
        const editSurah = found.surahNumber || (found.ayahNumber || found.faceNumber ? 2 : '');
        idInput.value = found.id;
        titleInput.value = found.title;
        contentInput.value = found.content;
        if (surahSel) surahSel.value = editSurah ? String(editSurah) : '';
        await syncNoteSurahInputs(editSurah);
        ayahInput.value = found.ayahNumber ? String(found.ayahNumber) : '';
        if (faceSel) faceSel.value = found.faceNumber ? String(found.faceNumber) : '';
        enhanceAllSelects();
        submitBtn.textContent = 'تحديث الملاحظة';
        window.scrollTo({ top: 0, behavior: 'smooth' });
      })
    );

    listEl.querySelectorAll('[data-delete-note]').forEach((btn) =>
      btn.addEventListener('click', () => {
        askConfirm('حذف الملاحظة', 'هل تريد حذف هذه الملاحظة نهائيًا؟', async () => {
          await deleteNote(btn.dataset.deleteNote);
          await renderNotes();
          showToast('تم حذف الملاحظة');
        });
      })
    );
  }

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const content = contentInput.value.trim();
    if (!content) {
      showToast('يرجى كتابة محتوى الملاحظة', 'error');
      return;
    }
    await saveNote({
      id: idInput.value || null,
      title: titleInput.value,
      content,
      surahNumber: surahSel?.value ? Number(surahSel.value) : null,
      ayahNumber: ayahInput.value,
      faceNumber: faceSel?.value
    });
    form.reset();
    idInput.value = '';
    await syncNoteSurahInputs('');
    submitBtn.textContent = 'حفظ الملاحظة';
    await renderNotes();
    showToast('تم حفظ الملاحظة تلقائيًا', 'success');
  });

  searchInput?.addEventListener('input', renderNotes);
  await renderNotes();
}

/* ---------------- 9. Prayers, Geolocation & Qibla Page (prayers.html) ---------------- */

async function initPrayersPage() {
  const heroEl = document.getElementById('prayers-smart-hero');
  const checklistCard = document.getElementById('prayers-checklist-card');
  const locationCard = document.getElementById('prayers-location-card');
  const historyCard = document.getElementById('prayers-history-card');

  const adhkarData = state.adhkar || (await loadAdhkarData().catch(() => null));
  if (adhkarData) state.adhkar = adhkarData;

  async function renderPrayersPage() {
    clearActivePrayerCountdown();

    const routine = await getDailyRoutine();
    const activities = await getAllActivity().catch(() => []);
    const adhkarProgressMap = adhkarData
      ? await getAllAdhkarProgress(adhkarData.categories).catch(() => null)
      : null;

    const ctx = getSmartSpiritualContext({
      settings: state.settings,
      routine,
      adhkarProgressMap
    });
    const prayerPct = Math.round((ctx.prayersDoneCount / ctx.totalPrayers) * 100);
    const qibla = computeQiblaBearing(ctx.location.lat, ctx.location.lng);

    if (heroEl) {
      heroEl.innerHTML = `
        <div class="prayer-hero-top">
          <div style="flex:1;min-width:240px;">
            <div class="fajr-window-pill">✦ ${esc(ctx.window.badge)}</div>
            <h2 style="font-family:var(--font-quran);font-size:1.58rem;margin-top:8px;">${esc(ctx.window.title)}</h2>
            <p style="font-size:0.9rem;color:var(--text-secondary);margin-top:4px;line-height:1.7;">${esc(ctx.window.subtitle)}</p>
            <div style="margin-top:12px;">
              <a href="${esc(ctx.window.adhkarHref)}" class="btn btn-gold btn-sm">${esc(ctx.window.adhkarLabel)}</a>
            </div>
          </div>

          <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap;">
            <div class="prayer-countdown-box">
              <span style="font-size:0.8rem;color:var(--text-secondary);">
                الصلاة القادمة: <strong style="color:var(--text-primary);">${esc(ctx.nextPrayer.label)}</strong> (${esc(ctx.nextPrayer.formatted)})
              </span>
              <span class="prayer-countdown-clock" id="prayers-hero-countdown">${esc(ctx.nextPrayer.countdownText)}</span>
              <span style="font-size:0.74rem;color:var(--text-secondary);">${esc(ctx.location.city)}</span>
            </div>
            ${createProgressRingSVG({
              percent: prayerPct,
              size: 92,
              strokeWidth: 8,
              label: `${toArabicDigits(ctx.prayersDoneCount)}/٥`,
              sublabel: 'اليوم'
            })}
          </div>
        </div>`;
    }

    if (checklistCard) {
      const prayerKeyById = new Map(DAILY_PRAYERS_META.map((p) => [p.id, p.key]));
      checklistCard.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
          <div>
            <h2 style="font-family:var(--font-quran);font-size:1.38rem;">صلوات اليوم ومواقيتها</h2>
            <p style="font-size:0.84rem;color:var(--text-secondary);">${esc(ctx.location.city)} · ${esc(ctx.method.name)}</p>
          </div>
          <span class="tabular-nums" style="font-weight:700;color:var(--gold);">${toArabicDigits(ctx.prayersDoneCount)} من ٥</span>
        </div>

        <div class="prayer-cards-grid">
          ${ctx.allPoints
            .map((pt) => {
              const pKey = prayerKeyById.get(pt.id);
              if (!pKey) {
                return `
                  <div class="prayer-row-card is-info-only">
                    <div>
                      <strong style="font-family:var(--font-quran);font-size:1.18rem;">${esc(pt.label)}</strong>
                      <div style="font-size:0.78rem;color:var(--text-secondary);">نهاية وقت الفجر وبداية الضحى</div>
                    </div>
                    <div style="display:flex;align-items:center;gap:10px;">
                      <strong class="tabular-nums" style="font-size:1.05rem;color:var(--text-secondary);">${esc(pt.formatted)}</strong>
                      <span style="font-size:0.78rem;padding:4px 10px;border-radius:999px;background:var(--bg-card);border:1px solid var(--border-color);color:var(--text-secondary);">إشراق</span>
                    </div>
                  </div>`;
              }
              const isDone = Boolean(routine[pKey]);
              const isNext = ctx.nextPrayer.id === pt.id;
              return `
                <div class="prayer-row-card ${isDone ? 'is-done' : ''} ${isNext ? 'is-next' : ''}">
                  <div>
                    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                      <strong style="font-family:var(--font-quran);font-size:1.22rem;">${esc(pt.label)}</strong>
                      ${isNext ? '<span style="font-size:0.74rem;padding:2px 8px;border-radius:999px;background:var(--gold-soft);color:var(--gold);font-weight:700;">الصلاة القادمة</span>' : ''}
                    </div>
                    <div style="font-size:0.82rem;color:var(--text-secondary);">الأذان: <strong class="tabular-nums">${esc(pt.formatted)}</strong></div>
                  </div>
                  <button type="button" class="btn ${isDone ? 'btn-primary' : 'btn-outline'} btn-sm" data-prayer-toggle="${pKey}">
                    ${isDone ? '✓ مُصلّاة' : 'تحديد كمُصلّاة'}
                  </button>
                </div>`;
            })
            .join('')}
        </div>`;

      checklistCard.querySelectorAll('[data-prayer-toggle]').forEach((btn) =>
        btn.addEventListener('click', async () => {
          const key = btn.dataset.prayerToggle;
          const updated = await toggleRoutineItem(key);
          const allDone = DAILY_PRAYERS_META.every((p) => Boolean(updated[p.key]));
          if (allDone && updated[key]) {
            triggerGoldenCelebration(btn);
            showToast('ما شاء الله! أتممت الصلوات الخمس اليوم', 'success');
          }
          updateNotificationsBadge();
          await renderPageRoutineStrip();
          await renderPrayersPage();
        })
      );
    }

    if (locationCard) {
      const matchedPreset = PRESET_CITIES.find(
        (c) => Math.abs(c.lat - ctx.location.lat) < 0.05 && Math.abs(c.lng - ctx.location.lng) < 0.05
      );
      locationCard.innerHTML = `
        <h2 style="font-family:var(--font-quran);font-size:1.38rem;margin-bottom:6px;">الموقع الجغرافي واتجاه القبلة</h2>
        <div style="padding:12px 14px;background:var(--bg-secondary);border-radius:14px;border:1px solid var(--border-color);margin-bottom:14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
            <strong style="color:var(--gold);">${esc(ctx.location.city)}</strong>
            <span style="font-size:0.76rem;padding:2px 9px;border-radius:999px;background:var(--green-soft);color:var(--green-light);">
              ${ctx.location.source === 'gps' ? 'محدّد عبر GPS' : ctx.location.source === 'manual' ? 'اختيار يدوي' : 'تلقائي حسب المنطقة'}
            </span>
          </div>
          <div style="font-size:0.8rem;color:var(--text-secondary);margin-top:4px;" class="tabular-nums">
            الإحداثيات: ${ctx.location.lat.toFixed(3)}° ، ${ctx.location.lng.toFixed(3)}°
          </div>
        </div>

        <button type="button" class="btn btn-primary" id="prayers-gps-btn" style="width:100%;margin-bottom:14px;">
          📍 تحديد موقعي تلقائيًا (GPS)
        </button>

        <div style="display:grid;gap:12px;">
          <div>
            <label for="prayers-city-select" style="display:block;font-size:0.84rem;color:var(--text-secondary);margin-bottom:5px;">أو اختر مدينتك يدويًا:</label>
            <select id="prayers-city-select" class="select-control" style="width:100%;">
              ${!matchedPreset ? `<option value="custom" selected>${esc(ctx.location.city)} (إحداثيات محفوظة)</option>` : ''}
              ${PRESET_CITIES.map(
                (c) => `<option value="${c.id}" ${matchedPreset?.id === c.id ? 'selected' : ''}>${esc(c.name)}</option>`
              ).join('')}
            </select>
          </div>
          <div>
            <label for="prayers-method-select" style="display:block;font-size:0.84rem;color:var(--text-secondary);margin-bottom:5px;">طريقة الحساب المعتمدة:</label>
            <select id="prayers-method-select" class="select-control" style="width:100%;">
              ${PRAYER_METHODS.map(
                (m) => `<option value="${m.id}" ${ctx.location.method === m.id ? 'selected' : ''}>${esc(m.name)}</option>`
              ).join('')}
            </select>
          </div>
          <div>
            <label for="prayers-asr-select" style="display:block;font-size:0.84rem;color:var(--text-secondary);margin-bottom:5px;">حساب وقت العصر:</label>
            <select id="prayers-asr-select" class="select-control" style="width:100%;">
              <option value="shafi" ${ctx.location.asrSchool !== 'hanafi' ? 'selected' : ''}>الجمهور (الشافعي والمالكي والحنبلي)</option>
              <option value="hanafi" ${ctx.location.asrSchool === 'hanafi' ? 'selected' : ''}>المذهب الحنفي</option>
            </select>
          </div>
        </div>

        <div class="qibla-compass-wrap" aria-label="اتجاه القبلة">
          <div class="qibla-compass-ring" title="اتجاه الكعبة المشرفة">
            <svg class="qibla-needle" viewBox="0 0 48 48" style="transform:rotate(${qibla.degrees}deg);" aria-hidden="true">
              <polygon points="24,4 30,24 24,20 18,24" fill="#D49E32"/>
              <polygon points="24,44 29,24 24,27 19,24" fill="#6E8277"/>
              <circle cx="24" cy="24" r="3.2" fill="#147E54" stroke="#D49E32" stroke-width="1.5"/>
            </svg>
          </div>
          <div>
            <div style="font-weight:700;font-size:1rem;">اتجاه القبلة نحو الكعبة المشرفة</div>
            <div style="font-size:0.9rem;color:var(--gold);font-weight:700;margin-top:2px;" class="tabular-nums">
              ${toArabicDigits(qibla.degrees)}° (${esc(qibla.directionLabel)})
            </div>
            <div style="font-size:0.78rem;color:var(--text-secondary);margin-top:2px;">مقاسًا باتجاه عقارب الساعة من الشمال الحقيقي</div>
          </div>
        </div>`;

      enhanceAllSelects(locationCard);

      document.getElementById('prayers-gps-btn')?.addEventListener('click', async (e) => {
        const gpsBtn = e.currentTarget;
        const origText = gpsBtn.textContent;
        gpsBtn.disabled = true;
        gpsBtn.textContent = 'جاري تحديد موقعك بدقة...';
        try {
          const gpsLoc = await detectUserLocationGPS();
          state.settings = saveSettings({
            prayerLocation: {
              ...gpsLoc,
              asrSchool: ctx.location.asrSchool || 'shafi'
            }
          });
          showToast(`تم تحديث المواقيت لموقعك: ${gpsLoc.city}`, 'success');
          updateNotificationsBadge();
          await renderPrayersPage();
        } catch (err) {
          showToast(
            err?.code === 1
              ? 'تم رفض إذن الموقع؛ يمكنك اختيار مدينتك من القائمة بالأسفل'
              : err?.message || 'تعذر تحديد الموقع حاليًا؛ اختر مدينتك يدويًا',
            'error'
          );
          gpsBtn.disabled = false;
          gpsBtn.textContent = origText;
        }
      });

      document.getElementById('prayers-city-select')?.addEventListener('change', async (e) => {
        const city = PRESET_CITIES.find((c) => c.id === e.target.value);
        if (!city) return;
        state.settings = saveSettings({
          prayerLocation: {
            city: city.name,
            lat: city.lat,
            lng: city.lng,
            method: city.method,
            asrSchool: ctx.location.asrSchool || 'shafi',
            source: 'manual',
            updatedAt: new Date().toISOString()
          }
        });
        showToast(`تم اختيار ${city.name}`, 'success');
        updateNotificationsBadge();
        await renderPrayersPage();
      });

      document.getElementById('prayers-method-select')?.addEventListener('change', async (e) => {
        state.settings = saveSettings({
          prayerLocation: {
            ...ctx.location,
            method: e.target.value,
            updatedAt: new Date().toISOString()
          }
        });
        showToast('تم تحديث طريقة حساب المواقيت', 'success');
        updateNotificationsBadge();
        await renderPrayersPage();
      });

      document.getElementById('prayers-asr-select')?.addEventListener('change', async (e) => {
        state.settings = saveSettings({
          prayerLocation: {
            ...ctx.location,
            asrSchool: e.target.value === 'hanafi' ? 'hanafi' : 'shafi',
            updatedAt: new Date().toISOString()
          }
        });
        showToast('تم تحديث حساب وقت العصر', 'success');
        updateNotificationsBadge();
        await renderPrayersPage();
      });
    }

    if (historyCard) {
      const actMap = new Map(activities.map((a) => [a.date, a]));
      const days = [];
      for (let offset = 6; offset >= 0; offset--) {
        const d = new Date();
        d.setDate(d.getDate() - offset);
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const dd = String(d.getDate()).padStart(2, '0');
        const dateKey = `${y}-${m}-${dd}`;
        const rec = actMap.get(dateKey);
        const doneCount = DAILY_PRAYERS_META.filter((p) => Boolean(rec?.[p.key])).length;
        let dayName = '';
        try {
          dayName = offset === 0 ? 'اليوم' : new Intl.DateTimeFormat('ar-EG', { weekday: 'short' }).format(d);
        } catch {
          dayName = dateKey.slice(5);
        }
        days.push({ dateKey, dayName, doneCount });
      }

      historyCard.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
          <div>
            <h2 style="font-family:var(--font-quran);font-size:1.35rem;">سجل التزامك بالصلوات (آخر ٧ أيام)</h2>
            <p style="font-size:0.84rem;color:var(--text-secondary);">ثباتك اليومي على الصلوات الخمس يثمر بركةً في الحفظ والمراجعة</p>
          </div>
          <a href="/achievements.html" class="btn btn-outline btn-sm">إنجازاتي الشاملة</a>
        </div>
        <div class="prayer-history-strip">
          ${days
            .map(
              (day) => `
            <div class="prayer-history-day ${day.doneCount >= 5 ? 'is-full' : ''}">
              <div style="font-size:0.78rem;color:var(--text-secondary);">${esc(day.dayName)}</div>
              <div class="tabular-nums" style="font-size:1.15rem;font-weight:700;margin-top:4px;color:${day.doneCount >= 5 ? 'var(--gold)' : day.doneCount > 0 ? 'var(--green-light)' : 'var(--text-secondary)'};">
                ${toArabicDigits(day.doneCount)}/٥
              </div>
            </div>`
            )
            .join('')}
        </div>`;
    }

    const nextTargetMs = ctx.nextPrayer.date.getTime();
    activePrayerCountdownTimer = setInterval(() => {
      const clockEl = document.getElementById('prayers-hero-countdown');
      if (!clockEl) {
        clearActivePrayerCountdown();
        return;
      }
      const rem = nextTargetMs - Date.now();
      if (rem <= 0) {
        clearActivePrayerCountdown();
        renderPrayersPage();
        return;
      }
      clockEl.textContent = formatCountdownAr(rem);
    }, 1000);
  }

  await renderPrayersPage();
  state.refreshPageFn = renderPrayersPage;
}

/* ---------------- Bootstrap ---------------- */

async function bootstrap() {
  state.settings = getSettings();
  applySettingsToDOM(state.settings);
  registerPWA();
  initGlobalHeaderAndModals();

  const page = document.body.dataset.page;
  try {
    let pageTask = Promise.resolve();
    if (page === 'home') pageTask = initHomePage();
    else if (page === 'surah') pageTask = initSurahPage();
    else if (page === 'prayers') pageTask = initPrayersPage();
    else if (page === 'tasmee3') pageTask = initTasmee3Page();
    else if (page === 'adhkar') pageTask = initAdhkarPage();
    else if (page === 'adhkar-details') pageTask = initAdhkarDetailsPage();
    else if (page === 'achievements') pageTask = initAchievementsPage();
    else if (page === 'settings') pageTask = initSettingsPage();
    else if (page === 'favorites') pageTask = initFavoritesPage();
    else if (page === 'notes') pageTask = initNotesPage();

    await Promise.all([renderPageRoutineStrip(), pageTask]);

    enhanceAllSelects();
    document
      .querySelectorAll('.stats-grid > .stat-card:not(.stagger-reveal), #achievements-badges-grid > .badge-card')
      .forEach((el, idx) => {
        el.style.setProperty('--stagger-i', String(Math.min(idx, 10)));
        el.classList.add('stagger-reveal');
      });
  } catch (err) {
    console.error(err);
    showToast('حدث خطأ أثناء تحميل البيانات، يرجى المحاولة مرة أخرى.', 'error');
  }
}

document.addEventListener('DOMContentLoaded', bootstrap);
