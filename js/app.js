/**
 * app.js — المنطق الرئيسي للواجهة والتنقل والمشغل الصوتي ومشاهد Three.js ثلاثية الأبعاد
 * مقرأة ارتقِ
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

import {
  BAQARAH_MUTASHABIHAT,
  OFFICIAL_TASMEE3_DAYS,
  TASMEE3_TARGET,
  VERIFIED_VOCABULARY,
  evaluateBadges,
  getAyahAudioUrl,
  getNextOfficialTasmee3Session,
  getTasmee3Rank,
  loadAdhkarData,
  loadQuranData,
  loadTafsirData,
  normalizeArabic,
  toArabicDigits
} from './data.js';

import {
  computeUserStats,
  createCustomFace,
  createLocalBackupSnapshot,
  deleteNote,
  ensureFacesInitialized,
  exportAllData,
  getAdhkarCategoryProgress,
  getAllBookmarks,
  getAllFacesProgress,
  getAllFavorites,
  getAllNotes,
  getAudioDockHidden,
  getCurrentAuthUser,
  getCurrentFaceId,
  getDailyRoutine,
  getFaceProgress,
  getLastAudio,
  getLastRead,
  getLocalBackupInfo,
  getOnboardingDone,
  getSettings,
  importAllData,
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

/* ---------------- Shared State & Helpers ---------------- */

const state = {
  settings: getSettings(),
  quran: null,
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

  function syncUI() {
    const options = Array.from(selectEl.options);
    const activeOpt = options.find((o) => o.value === selectEl.value) || options[0];
    labelEl.textContent = activeOpt ? activeOpt.textContent : 'اختر...';

    menu.innerHTML = '';
    options.forEach((opt) => {
      const optBtn = document.createElement('button');
      optBtn.type = 'button';
      const isSelected = opt.value === selectEl.value;
      optBtn.className = `custom-select-option ${isSelected ? 'is-selected' : ''}`;
      optBtn.setAttribute('role', 'option');
      optBtn.setAttribute('aria-selected', isSelected ? 'true' : 'false');
      optBtn.innerHTML = `<span>${esc(opt.textContent)}</span>${isSelected ? '<span>✓</span>' : ''}`;
      optBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (selectEl.value !== opt.value) {
          selectEl.value = opt.value;
          selectEl.dispatchEvent(new Event('change', { bubbles: true }));
        }
        syncUI();
        closeAllCustomSelects();
      });
      menu.appendChild(optBtn);
    });
  }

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

  const mo = new MutationObserver(() => syncUI());
  mo.observe(selectEl, { childList: true });

  selectEl._syncCustomUI = syncUI;
  selectEl.addEventListener('change', syncUI);
  selectEl.form?.addEventListener('reset', () => setTimeout(syncUI, 0));

  trigger.addEventListener('click', (e) => {
    e.stopPropagation();
    const willOpen = !wrap.classList.contains('is-open');
    closeAllCustomSelects(wrap);
    if (willOpen) {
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
  ctx.fillText(badgeLabel || 'سُورَةُ البَقَرَةِ', W / 2, 84);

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

function createMushafPageTexture(isRightPage, maxAniso) {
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
    ctx.font = 'bold 34px "Amiri", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('سُورَةُ البَقَرَةِ', 256, 100);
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
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height);
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  mountEl.innerHTML = '';
  mountEl.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 60);
  camera.position.set(0, 2.35, 5.25);

  const hemi = new THREE.HemisphereLight(0xfef9eb, 0x164a33, 1.05);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.1);
  keyLight.position.set(3.8, 5.5, 4.2);
  keyLight.castShadow = !isSoftwareGl;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.02;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x4ad094, 0.9);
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

    function tick() {
      if (disposed) return;
      drawFn();
      renderer.render(scene, camera);
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
    };
  }

  return { renderer, scene, camera, controls, isSoftwareGl, scheduleLoop };
}

function mountHomeThreeScene(mountEl, faces) {
  if (!mountEl) return null;
  const ctx = createThreeRendererAndStudio(mountEl);
  if (!ctx) {
    mountEl.innerHTML = '<div class="empty-state" style="margin:24px;">عرض ثلاثي الأبعاد غير متاح على هذا المتصفح</div>';
    return null;
  }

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
    map: createMushafPageTexture(false, maxAniso),
    roughness: 0.75,
    metalness: 0.02,
    side: THREE.DoubleSide
  });
  const pageMatR = new THREE.MeshStandardMaterial({
    map: createMushafPageTexture(true, maxAniso),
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

  // 6. 48 Face Progress Motes (InstancedMesh representing the 48 faces of Surah Al-Baqarah)
  const moteGeo = new THREE.OctahedronGeometry(0.052, 0);
  const moteMat = new THREE.MeshStandardMaterial({ roughness: 0.2, metalness: 0.75 });
  const faceCount = Math.min(48, faces.length || 48);
  const motes = new THREE.InstancedMesh(moteGeo, moteMat, faceCount);
  motes.frustumCulled = false;

  let highlightedFaceIdx = Math.max(0, (faces.find((f) => f.id === getCurrentFaceId())?.faceNumber || 1) - 1);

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

function applySettingsToDOM(settings) {
  const root = document.documentElement;
  if (settings.theme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }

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
    themeMeta.setAttribute('content', settings.theme === 'dark' ? '#061A12' : '#FAF9F4');
  }

  const themeBtnIcon = document.getElementById('theme-toggle-icon');
  if (themeBtnIcon) {
    themeBtnIcon.innerHTML =
      settings.theme === 'light'
        ? '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 12.79A9 9 0 1111.21 3a7 7 0 009.79 9.79z"/>'
        : '<circle cx="12" cy="12" r="4" stroke-width="2"/><path stroke-linecap="round" stroke-width="2" d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32l1.41-1.41"/>';
  }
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
    navigator.serviceWorker.register('./service-worker.js').catch(() => {});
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
  home: 'أهلاً بك في الصفحة الرئيسية! هنا تتابع وجهك الحالي في سورة البقرة، والروتين اليومي للحفظ والعبادة، وموعد التسميع القادم.',
  surah: 'أهلاً بك في مصحف سورة البقرة! يمكنك القراءة بالرسم العثماني، تشغيل التلاوة مع إمكانية إخفاء المشغل، فتح التفسير، أو تفعيل اختبار الحفظ.',
  tasmee3: 'أهلاً بك في صفحة التسميع! اضغط على الزر لتسجيل كل مرة حتى تصل لـ ٣٣ مرة وتواصل بعدها بلا سقف لترسيخ الحفظ.',
  adhkar: 'أهلاً بك في قسم الأذكار اليومية! اختر أذكار الصباح أو المساء أو النوم وتابع إنجازك اليومي.',
  'adhkar-details': 'اضغط على زر الذكر لتقليل العداد تلقائيًا، وعند الإتمام يكتمل في روتينك اليومي.',
  achievements: 'هنا ترى إحصائياتك الحقيقية، أيام المداومة، والشارات التي فتحتها.',
  favorites: 'هنا تجمع آياتك وأوجهك وأذكارك المفضلة للوصول السريع.',
  notes: 'هنا تدون خواطر التدبر وتنبيهات التجويد وتربطها برقم الآية والوجه.',
  settings: 'من هنا تسجّل دخولك للمزامنة السحابية، وتخصص الخط والألوان، وتثبت التطبيق على هاتفك.'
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
  if (q.includes('33') || q.includes('٣٣') || q.includes('تسميع') || q.includes('عداد')) {
    return 'في صفحة التسميع، كرر قراءة الوجه غيبًا واضغط «+ تسجيل تسميع مكتمل» حتى تصل إلى ٣٣ مرة (١٠٠٪)، ويمكنك المواصلة بعدها بلا حد لترسيخ الحفظ. أيام التسميع الرسمية للمجموعة هي: السبت والاثنين والأربعاء.';
  }
  if (q.includes('روتين') || q.includes('مزامن') || q.includes('دخول') || q.includes('سحاب')) {
    return 'يعرض الروتين اليومي خطوات وردك من التلاوة والتسميع والأذكار والتدبر. عند تسجيل الدخول بحساب Google من الأعلى أو من صفحة الإعدادات، تُحفظ إنجازاتك وتتزامن تلقائيًا بين الهاتف والكمبيوتر.';
  }
  if (q.includes('بد') || q.includes('حفظ') || q.includes('بقره') || q.includes('مصحف')) {
    return 'لبدء حفظ سورة البقرة: ١) افتح صفحة «المصحف» واقرأ الوجه الحالي واستمع لتلاوة الشيخ الحصري. ٢) راجع التفسير والمتشابهات واختبر نفسك من شريط «أدوات القراءة والحفظ». ٣) انتقل لصفحة «التسميع» لتكرار الوجه ٣٣ مرة.';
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
            <button type="button" class="ai-starter-chip" data-ai-prompt="كيف أبدأ حفظ سورة البقرة هنا؟">كيف أبدأ الحفظ؟</button>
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
    themeBtn.addEventListener('click', () => {
      const nextTheme = state.settings.theme === 'dark' ? 'light' : 'dark';
      state.settings = saveSettings({ theme: nextTheme });
      applySettingsToDOM(state.settings);
    });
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

  updateNotificationsBadge();
  initDesktopSidebarToggle();
  initAIGuideWidget();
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
  let count = session.isOfficialToday ? 1 : 0;
  if (state.settings.notifyAdhkar) count += 1;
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
          <h3 class="modal-title">التنبيهات والتذكير</h3>
          <button type="button" class="icon-btn" data-close-modal="global-notifications-modal" aria-label="إغلاق">✕</button>
        </div>
        <div class="modal-body" id="notifications-modal-body"></div>
      </div>`;
    document.body.appendChild(modal);
  }

  const body = document.getElementById('notifications-modal-body');
  const session = getNextOfficialTasmee3Session();
  const quran = state.quran || (await loadQuranData());
  const adhkar = state.adhkar || (await loadAdhkarData());
  const stats = await computeUserStats(quran, adhkar);
  const currentFace = (await getFaceProgress(getCurrentFaceId())) || stats.faces[0];
  const remaining = Math.max(0, (currentFace.target || TASMEE3_TARGET) - (currentFace.count || 0));

  const items = [];
  if (state.settings.notifyTasmee3Days) {
    items.push({
      title: session.isOfficialToday ? 'اليوم موعد تسميع رسمي للمجموعة' : `موعد التسميع القادم: ${session.nextDayName}`,
      desc: `${session.relativeLabel} — ${session.formattedGregorian}`
    });
  }
  if (state.settings.notifyGoal) {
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
          <h3 class="modal-title">البحث في المقرأة</h3>
          <button type="button" class="icon-btn" data-close-modal="global-search-modal" aria-label="إغلاق">✕</button>
        </div>
        <div class="modal-body">
          <input type="search" id="global-search-input" class="input-control" style="width:100%;margin-bottom:14px;" placeholder="ابحث عن آية أو رقم آية أو ذكر أو ملاحظة...">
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
  const q = normalizeArabic(query);
  if (!q) {
    container.innerHTML = '<div class="empty-state">اكتب كلمة من الآية أو رقمها أو عنوان ملاحظة للبحث الفوري.</div>';
    return;
  }

  const [quran, adhkar, notes] = await Promise.all([
    state.quran || loadQuranData(),
    state.adhkar || loadAdhkarData(),
    getAllNotes()
  ]);

  const ayahMatches = quran.ayahs
    .filter((a) => String(a.number) === query.trim() || normalizeArabic(a.text).includes(q))
    .slice(0, 8);

  const dhikrMatches = [];
  for (const cat of adhkar.categories) {
    for (const item of cat.items) {
      if (normalizeArabic(item.text).includes(q) || normalizeArabic(cat.title).includes(q)) {
        dhikrMatches.push({ cat, item });
      }
    }
  }

  const noteMatches = notes.filter(
    (n) => normalizeArabic(n.title).includes(q) || normalizeArabic(n.content).includes(q)
  );

  let html = '';
  if (ayahMatches.length) {
    html += `<div style="font-weight:700;color:var(--green-primary);margin:8px 0;">آيات سورة البقرة</div>`;
    html += ayahMatches
      .map(
        (a) => `
      <a href="./surah.html?ayah=${a.number}" class="card" style="display:block;margin-bottom:8px;padding:12px;">
        <div style="font-family:var(--font-quran);font-size:1.15rem;margin-bottom:4px;">${esc(a.text)}</div>
        <div style="font-size:0.8rem;color:var(--text-secondary);">الآية ${toArabicDigits(a.number)} · الوجه ${toArabicDigits(a.face)} · صفحة ${toArabicDigits(a.page)}</div>
      </a>`
      )
      .join('');
  }

  if (dhikrMatches.length) {
    html += `<div style="font-weight:700;color:var(--green-primary);margin:12px 0 8px;">الأذكار</div>`;
    html += dhikrMatches
      .slice(0, 5)
      .map(
        ({ cat, item }) => `
      <a href="./adhkar-details.html?category=${encodeURIComponent(cat.id)}" class="card" style="display:block;margin-bottom:8px;padding:12px;">
        <div style="font-size:0.94rem;margin-bottom:4px;">${esc(item.text.slice(0, 120))}...</div>
        <div style="font-size:0.8rem;color:var(--text-secondary);">${esc(cat.title)}</div>
      </a>`
      )
      .join('');
  }

  if (noteMatches.length) {
    html += `<div style="font-weight:700;color:var(--green-primary);margin:12px 0 8px;">الملاحظات</div>`;
    html += noteMatches
      .slice(0, 5)
      .map(
        (n) => `
      <a href="./notes.html" class="card" style="display:block;margin-bottom:8px;padding:12px;">
        <div style="font-weight:700;">${esc(n.title)}</div>
        <div style="font-size:0.85rem;color:var(--text-secondary);">${esc(n.content.slice(0, 100))}</div>
      </a>`
      )
      .join('');
  }

  container.innerHTML = html || '<div class="empty-state">لم يتم العثور على نتائج مطابقة.</div>';
}

/* ---------------- Daily Routine & Page-by-Page Routine ---------------- */

function getFajrSpiritualWindow() {
  const hour = new Date().getHours();
  if (hour >= 3 && hour < 8) {
    return {
      badge: 'وقت الفجر وأذكار الصباح',
      subtitle: 'بداية مباركة لليوم: صلاة الفجر، أذكار الصباح، ووجه جديد من سورة البقرة',
      adhkarHref: './adhkar-details.html?category=sabah',
      adhkarLabel: 'فتح أذكار الصباح'
    };
  }
  if (hour >= 8 && hour < 15) {
    return {
      badge: 'ورد الضحى والتثبيت',
      subtitle: 'أفضل وقت لمراجعة وجهك بتدبر وتكرار التسميع للوصول إلى ٣٣ مرة',
      adhkarHref: './surah.html',
      adhkarLabel: 'فتح المصحف الآن'
    };
  }
  if (hour >= 15 && hour < 19) {
    return {
      badge: 'وقت أذكار المساء والمراجعة',
      subtitle: 'حصّن مساءك بأذكار المساء وراجع محفوظك من سورة البقرة',
      adhkarHref: './adhkar-details.html?category=masaa',
      adhkarLabel: 'فتح أذكار المساء'
    };
  }
  return {
    badge: 'سكون الليل وأذكار النوم',
    subtitle: 'تلاوة هادئة وتدبر قبل النوم مع إتمام ورد التسميع وأذكار النوم',
    adhkarHref: './adhkar-details.html?category=nawm',
    adhkarLabel: 'فتح أذكار النوم'
  };
}

const DAILY_ROUTINE_ITEMS = [
  { key: 'fajrPrayer', label: 'صلاة الفجر وبداية اليوم', href: './adhkar-details.html?category=sabah' },
  { key: 'tilawahDone', label: 'ورد التلاوة (سورة البقرة)', href: './surah.html' },
  { key: 'tasmee3Done', label: 'ورد التسميع (٣٣ مرة)', href: './tasmee3.html' },
  { key: 'morningAdhkar', label: 'أذكار الصباح', href: './adhkar-details.html?category=sabah' },
  { key: 'eveningAdhkar', label: 'أذكار المساء', href: './adhkar-details.html?category=masaa' },
  { key: 'tadabburDone', label: 'تفسير وتدبر آية', href: './notes.html' }
];

const PAGE_ROUTINES = {
  home: {
    title: 'روتين الصفحة الرئيسية',
    steps: [
      { label: 'تفقد الوجه الحالي', href: '#home-hero-face', routineKey: 'tilawahDone', active: true },
      { label: 'تحقق من الورد اليومي', href: '#home-daily-routine-card', routineKey: 'fajrPrayer' },
      { label: 'انتقل للتلاوة أو التسميع', href: './tasmee3.html', routineKey: 'tasmee3Done' }
    ]
  },
  surah: {
    title: 'روتين صفحة المصحف',
    steps: [
      { label: 'تلاوة واستماع بالحصري', href: '#surah-audio-dock', routineKey: 'tilawahDone', active: true },
      { label: 'فهم التفسير والمتشابهات', href: '#mushaf-reader-content', routineKey: 'tadabburDone' },
      { label: 'اختبار الحفظ ثم التسميع', href: './tasmee3.html', routineKey: 'tasmee3Done' }
    ]
  },
  tasmee3: {
    title: 'روتين صفحة التسميع',
    steps: [
      { label: 'اختيار الوجه المطلوب', href: '#tasmee3-side-summary' },
      { label: 'تسجيل التكرار حتى ٣٣ مرة', href: '#tasmee3-counter-container', routineKey: 'tasmee3Done', active: true },
      { label: 'مراجعة الأوجه وتوثيق الإنجاز', href: './achievements.html' }
    ]
  },
  adhkar: {
    title: 'روتين الأذكار اليومية',
    steps: [
      { label: 'أذكار الصباح', href: './adhkar-details.html?category=sabah', routineKey: 'morningAdhkar', active: true },
      { label: 'أذكار المساء', href: './adhkar-details.html?category=masaa', routineKey: 'eveningAdhkar' },
      { label: 'أذكار ما بعد الصلاة والنوم', href: './adhkar-details.html?category=nawm' }
    ]
  },
  'adhkar-details': {
    title: 'روتين ترديد الذكر',
    steps: [
      { label: 'قراءة الذكر بتركيز', href: '#adhkar-items-list', active: true },
      { label: 'الضغط حتى يكتمل العداد', href: '#adhkar-items-list' },
      { label: 'العودة لباقي الأذكار', href: './adhkar.html' }
    ]
  },
  achievements: {
    title: 'روتين متابعة الإنجاز',
    steps: [
      { label: 'مراجعة نسبة حفظ البقرة', href: '#achievements-stats-grid', active: true },
      { label: 'مراقبة أيام المداومة', href: '#achievements-charts-grid' },
      { label: 'استكمال الشارات المفتوحة', href: '#achievements-badges-grid' }
    ]
  },
  favorites: {
    title: 'روتين المفضلة',
    steps: [
      { label: 'مراجعة الآيات المحفوظة', href: '#favorites-list', active: true },
      { label: 'الاستماع السريع للآية', href: '#favorites-list' },
      { label: 'فتح الموضع في المصحف', href: './surah.html' }
    ]
  },
  notes: {
    title: 'روتين التدبر والملاحظات',
    steps: [
      { label: 'تدوين فائدة أو تنبيه تجويد', href: '#note-editor-form', routineKey: 'tadabburDone', active: true },
      { label: 'ربط الفائدة برقم الآية', href: '#note-ayah-input' },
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

async function renderHomeDailyRoutineCard() {
  const card = document.getElementById('home-daily-routine-card');
  if (!card) return;
  const routine = await getDailyRoutine();
  const win = getFajrSpiritualWindow();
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
      await renderPageRoutineStrip();
    })
  );
}

/* ---------------- 1. Home Page (index.html) ---------------- */

async function initHomePage() {
  const [quran, adhkar] = await Promise.all([loadQuranData(), loadAdhkarData()]);
  state.quran = quran;
  state.adhkar = adhkar;

  const stats = await computeUserStats(quran, adhkar);
  const currentFaceId = getCurrentFaceId();
  const currentFace = stats.faces.find((f) => f.id === currentFaceId) || stats.faces[0];
  setCurrentFaceId(currentFace.id);

  const target = currentFace.target || TASMEE3_TARGET;
  const count = currentFace.count || 0;
  const remaining = Math.max(0, target - count);
  const readinessPercent = Math.round((count / target) * 100);
  const rank = getTasmee3Rank(count);
  const session = getNextOfficialTasmee3Session();
  const lastRead = getLastRead();

  // Hero Current Face + Interactive 3D Three.js Showcase
  let threeCtrl = null;
  const heroEl = document.getElementById('home-hero-face');
  if (heroEl) {
    heroEl.innerHTML = `
      <div class="hero-grid">
        <div>
          <div class="hero-kicker">
            <span>الوجه الحالي</span>
            <span>·</span>
            <span>${esc(rank.title)}</span>
          </div>
          <h1 class="hero-face-title">${esc(currentFace.title)} — سورة البقرة</h1>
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
            <a href="./tasmee3.html?face=${encodeURIComponent(currentFace.id)}" class="btn btn-primary btn-lg">الانتقال إلى التسميع</a>
            <a href="./surah.html?face=${currentFace.faceNumber || 1}" class="btn btn-outline btn-lg">تلاوة الوجه</a>
          </div>
        </div>

        <div class="three-stage-card" aria-label="عرض ثلاثي الأبعاد للمصحف الشريف">
          <div class="three-hud-top">مجسم المصحف · ٤٨ وجهًا</div>
          <div id="home-three-mount" class="three-canvas-mount"></div>
          <div class="three-hud-bar">
            <button type="button" class="three-hud-btn active" data-three-preset="mushaf">المصحف</button>
            <button type="button" class="three-hud-btn" data-three-preset="orbit">المدار</button>
            <button type="button" class="three-hud-btn" id="home-three-flip-btn">تقليب</button>
            <button type="button" class="three-hud-btn" id="home-three-spin-btn">تدوير</button>
          </div>
        </div>
      </div>`;

    const threeMount = document.getElementById('home-three-mount');
    try {
      threeCtrl = mountHomeThreeScene(threeMount, stats.standardFaces);
    } catch (threeError) {
      // A WebGL/3D failure must never prevent the rest of the dashboard from rendering.
      console.error('Home Three.js scene failed:', threeError);
      if (threeMount) {
        threeMount.innerHTML = '<div class="empty-state" style="margin:24px;">تعذر تشغيل العرض ثلاثي الأبعاد على هذا الجهاز، لكن يمكنك استخدام بقية المقرأة بشكل طبيعي.</div>';
      }
      threeCtrl = null;
    }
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
  }

  // Clean 4-Card Primary Metrics Row (uncluttered!)
  const statsGrid = document.getElementById('home-secondary-stats');
  if (statsGrid) {
    statsGrid.innerHTML = `
      <div class="stat-card">
        <div class="stat-label">حفظ سورة البقرة</div>
        <div class="stat-value stat-value-gold">${toArabicDigits(stats.surahMemorizationPercent)}٪</div>
        <div class="stat-sub">${toArabicDigits(stats.facesCompleted)} من ${toArabicDigits(stats.totalStandardFaces)} وجهًا مكتملًا</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">إجمالي التسميعات</div>
        <div class="stat-value">${toArabicDigits(stats.totalTasmee3)}</div>
        <div class="stat-sub">أوجه قيد العمل: ${toArabicDigits(stats.facesWorkedOn)}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">إنجاز الأذكار اليومي</div>
        <div class="stat-value stat-value-gold">${toArabicDigits(stats.adhkarOverallPercent)}٪</div>
        <div class="stat-sub">${toArabicDigits(stats.totalAdhkarCompletedCount)} / ${toArabicDigits(stats.totalAdhkarTarget)} ذكرًا</div>
      </div>
      <a href="./surah.html?ayah=${lastRead.ayah}" class="stat-card card-interactive">
        <div class="stat-label">آخر موضع قراءة</div>
        <div class="stat-value" style="font-size:1.3rem;">الآية ${toArabicDigits(lastRead.ayah)}</div>
        <div class="stat-sub">الوجه ${toArabicDigits(lastRead.face)} · صفحة ${toArabicDigits(lastRead.page)}</div>
      </a>`;
  }

  // Clean Schedule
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

  // Interactive 48-Face Map synced with Three.js 3D Scene
  const mapSection = document.getElementById('home-faces-map-section');
  if (mapSection) {
    let selectedMapFace = currentFace.faceNumber || 1;

    function renderFacesMap() {
      const fObj = stats.standardFaces.find((x) => x.faceNumber === selectedMapFace) || stats.standardFaces[0];
      const fCnt = fObj?.count || 0;
      const fPct = Math.round((fCnt / TASMEE3_TARGET) * 100);
      const fRank = getTasmee3Rank(fCnt);

      mapSection.innerHTML = `
        <div class="faces-map-header">
          <div>
            <h2 style="font-family:var(--font-quran);font-size:1.45rem;">خريطة أوجه سورة البقرة (٤٨ وجهًا)</h2>
            <p style="font-size:0.86rem;color:var(--text-secondary);">اضغط على أي وجه لإضاءة موضعه في المجسم ثلاثي الأبعاد والانتقال المباشر</p>
          </div>
          <div class="faces-map-legend">
            <span><i class="legend-dot" style="background:var(--bg-secondary);border:1px solid var(--border-color);"></i>لم يبدأ</span>
            <span><i class="legend-dot" style="background:var(--green-primary);"></i>قيد التسميع</span>
            <span><i class="legend-dot" style="background:var(--gold);"></i>أتم ٣٣</span>
          </div>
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
        <div class="face-map-inspector">
          <div>
            <div style="font-weight:700;font-size:1.05rem;">${esc(fObj.title)} · <span style="color:var(--gold);">${esc(fRank.title)}</span></div>
            <div style="font-size:0.86rem;color:var(--text-secondary);">
              الآيات ${toArabicDigits(fObj.startAyah)}–${toArabicDigits(fObj.endAyah)} · صفحة ${toArabicDigits(fObj.mushafPage)} · المنجز ${toArabicDigits(fCnt)} (${toArabicDigits(fPct)}٪)
            </div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <a href="./surah.html?face=${fObj.faceNumber}" class="btn btn-outline btn-sm">تلاوة الوجه</a>
            <a href="./tasmee3.html?face=${encodeURIComponent(fObj.id)}" class="btn btn-primary btn-sm">تسميع الوجه</a>
          </div>
        </div>`;

      mapSection.querySelectorAll('[data-map-face]').forEach((btn) =>
        btn.addEventListener('click', () => {
          selectedMapFace = Number(btn.dataset.mapFace);
          renderFacesMap();
          if (threeCtrl) {
            threeCtrl.focusFace(selectedMapFace);
          }
        })
      );
    }

    renderFacesMap();
  }

  await renderHomeDailyRoutineCard();
  state.refreshPageFn = async () => {
    await renderHomeDailyRoutineCard();
  };
}

/* ---------------- 2. Surah Al-Baqarah Reader & Audio Player (surah.html) ---------------- */

function initSurahAudioController(quran, getActiveFaceNum = () => 1, initialAyah = null) {
  const audio = new Audio();
  const lastAudio = getLastAudio();
  const startingAyah = Number(initialAyah) || lastAudio.ayah || 1;
  const audioState = {
    currentAyah: Math.max(1, Math.min(286, startingAyah)),
    isPlaying: false,
    repeatMode: state.settings.repeatMode || 'none',
    rangeStart: 1,
    rangeEnd: 5,
    rangeRepeatTarget: 3,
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

  function highlightAyah(ayahNum, shouldScroll = true) {
    document.querySelectorAll('.ayah-span.is-playing').forEach((el) => el.classList.remove('is-playing'));
    const target = document.getElementById(`ayah-node-${ayahNum}`);
    if (target) {
      target.classList.add('is-playing');
      if (shouldScroll) {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
    if (els.currentLabel) {
      const ayahObj = quran.ayahs[ayahNum - 1];
      els.currentLabel.textContent = `الشيخ الحصري · الآية ${toArabicDigits(ayahNum)} (الوجه ${toArabicDigits(ayahObj?.face || 1)})`;
    }
  }

  async function playAyah(ayahNum, resumeTime = 0) {
    const clamped = Math.max(1, Math.min(286, Number(ayahNum) || 1));
    const ayahObj = quran.ayahs[clamped - 1];
    if (!ayahObj) return;

    audioState.currentAyah = clamped;
    const url = getAyahAudioUrl(ayahObj, state.settings.audioProvider, state.settings.customAudioUrl);

    if (audio.src !== url) audio.src = url;
    audio.playbackRate = Number(state.settings.audioSpeed ?? 1);
    audio.volume = Number(state.settings.audioVolume ?? 0.9);
    if (resumeTime > 0) audio.currentTime = resumeTime;

    highlightAyah(clamped);
    try {
      await audio.play();
      audioState.isPlaying = true;
      if (els.playBtn) els.playBtn.textContent = 'إيقاف مؤقت';
      saveLastAudio({ ayah: clamped, position: audio.currentTime || 0 });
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
      }).catch(() => playAyah(audioState.currentAyah));
    } else {
      playAyah(audioState.currentAyah);
    }
  }

  function stopAudio() {
    audio.pause();
    audio.currentTime = 0;
    audioState.isPlaying = false;
    if (els.playBtn) els.playBtn.textContent = 'تشغيل';
    if (els.progress) els.progress.value = '0';
  }

  audio.addEventListener('timeupdate', () => {
    if (audio.duration && els.progress) {
      els.progress.value = String((audio.currentTime / audio.duration) * 100);
    }
    if (els.timeLabel) {
      els.timeLabel.textContent = `${formatTime(audio.currentTime)} / ${formatTime(audio.duration)}`;
    }
    if (Math.floor(audio.currentTime) % 3 === 0) {
      saveLastAudio({ ayah: audioState.currentAyah, position: audio.currentTime });
    }
  });

  audio.addEventListener('ended', () => {
    if (audioState.repeatMode === 'single') {
      playAyah(audioState.currentAyah, 0);
      return;
    }
    if (audioState.repeatMode === 'face') {
      const fNum = getActiveFaceNum();
      const faceObj = quran.faces.find((x) => x.faceNumber === fNum) || quran.faces[0];
      const targetLoops = Math.max(1, Number(els.faceLoopCount?.value) || 3);
      if (audioState.currentAyah < faceObj.endAyah) {
        playAyah(audioState.currentAyah + 1);
      } else if (audioState.faceRepeatDone + 1 < targetLoops) {
        audioState.faceRepeatDone += 1;
        playAyah(faceObj.startAyah);
      } else {
        audioState.faceRepeatDone = 0;
        stopAudio();
        showToast(`تم إتمام تكرار الوجه ${toArabicDigits(fNum)} (${toArabicDigits(targetLoops)} مرات)`, 'success');
      }
      return;
    }
    if (audioState.repeatMode === 'range') {
      const start = Math.max(1, Math.min(286, Number(els.rangeStartInput?.value) || 1));
      const end = Math.max(start, Math.min(286, Number(els.rangeEndInput?.value) || start));
      const targetRepeats = Math.max(1, Number(els.rangeCountInput?.value) || 1);
      if (audioState.currentAyah < end) {
        playAyah(audioState.currentAyah + 1);
      } else if (audioState.rangeRepeatDone + 1 < targetRepeats) {
        audioState.rangeRepeatDone += 1;
        playAyah(start);
      } else {
        audioState.rangeRepeatDone = 0;
        stopAudio();
        showToast('تم إنهاء تكرار مجموعة الآيات المحددة', 'success');
      }
      return;
    }
    if (audioState.currentAyah < 286) playAyah(audioState.currentAyah + 1);
    else stopAudio();
  });

  els.playBtn?.addEventListener('click', togglePlayPause);
  els.stopBtn?.addEventListener('click', stopAudio);
  els.prevBtn?.addEventListener('click', () => playAyah(Math.max(1, audioState.currentAyah - 1)));
  els.nextBtn?.addEventListener('click', () => playAyah(Math.min(286, audioState.currentAyah + 1)));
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
  highlightAyah(audioState.currentAyah, false);

  return {
    playAyah,
    togglePlayPause,
    stopAudio,
    setAudioDockHiddenState,
    isDockHidden: () => Boolean(els.dock?.classList.contains('is-hidden')),
    reapplyHighlight: () => highlightAyah(audioState.currentAyah, false),
    getState: () => ({ ...audioState, paused: audio.paused }),
    setRange: (s, e) => {
      if (els.rangeStartInput) els.rangeStartInput.value = String(s);
      if (els.rangeEndInput) els.rangeEndInput.value = String(e);
    }
  };
}

async function initSurahPage() {
  const [quran, tafsir] = await Promise.all([loadQuranData(), loadTafsirData()]);
  state.quran = quran;
  state.tafsir = tafsir;

  const params = new URLSearchParams(window.location.search);
  const lastRead = getLastRead();
  let viewMode = params.get('view') || 'face';
  let activeFaceNum = Number(params.get('face')) || lastRead.face || 1;
  const targetAyahParam = Number(params.get('ayah'));
  if (targetAyahParam && quran.ayahs[targetAyahParam - 1]) {
    activeFaceNum = quran.ayahs[targetAyahParam - 1].face;
  }

  const initialFaceObj = quran.faces.find((f) => f.faceNumber === activeFaceNum) || quran.faces[0];
  const initialAudioAyah = targetAyahParam || (params.get('face') ? initialFaceObj?.startAyah : lastRead.ayah || 1);
  const audioCtrl = initSurahAudioController(quran, () => activeFaceNum, initialAudioAyah);
  const bookmarks = await getAllBookmarks();
  const bookmarkedAyahSet = new Set(bookmarks.map((b) => b.ayah));
  let selectedAyahNum = targetAyahParam || lastRead.ayah || 1;
  let hifzMode = 'off'; // off | first-word | hidden
  const revealedAyahSet = new Set();

  const readerContainer = document.getElementById('mushaf-reader-content');
  const faceSelect = document.getElementById('surah-face-select');
  const pageSelect = document.getElementById('surah-page-select');
  const viewModeBtn = document.getElementById('surah-view-mode-btn');
  const faceTafsirBtn = document.getElementById('surah-face-tafsir-btn');
  const hifzBar = document.getElementById('surah-hifz-bar');
  const timerBar = document.getElementById('surah-timer-bar');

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

  // Memorization Test Mode Controls
  document.getElementById('surah-hifz-mode-btn')?.addEventListener('click', () => {
    const nextOpen = !hifzBar?.classList.contains('is-open');
    hifzBar?.classList.toggle('is-open', nextOpen);
    hifzMode = nextOpen ? 'first-word' : 'off';
    revealedAyahSet.clear();
    renderMushaf(document.getElementById('surah-search-input')?.value || '');
  });

  hifzBar?.querySelectorAll('[data-hifz-level]').forEach((btn) =>
    btn.addEventListener('click', () => {
      const level = btn.dataset.hifzLevel;
      hifzMode = level;
      revealedAyahSet.clear();
      if (level === 'off') hifzBar.classList.remove('is-open');
      renderMushaf(document.getElementById('surah-search-input')?.value || '');
    })
  );

  document.getElementById('hifz-reveal-all-btn')?.addEventListener('click', () => {
    quran.ayahs.forEach((a) => revealedAyahSet.add(a.number));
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

  if (faceSelect) {
    faceSelect.innerHTML = quran.faces
      .map((f) => `<option value="${f.faceNumber}">الوجه ${toArabicDigits(f.faceNumber)} (آيات ${toArabicDigits(f.startAyah)}–${toArabicDigits(f.endAyah)})</option>`)
      .join('');
    faceSelect.value = String(activeFaceNum);
  }

  if (pageSelect) {
    pageSelect.innerHTML = quran.faces
      .map((f) => `<option value="${f.faceNumber}">صفحة ${toArabicDigits(f.mushafPage)}</option>`)
      .join('');
    pageSelect.value = String(activeFaceNum);
  }

  function formatAyahInnerHTML(a) {
    const words = a.text.split(' ');
    const firstWord = words[0] || '';
    const restWords = words.slice(1).join(' ');
    const isRevealed = revealedAyahSet.has(a.number);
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

    return `<span class="ayah-span ${bookmarkedAyahSet.has(a.number) ? 'is-bookmarked' : ''} ${modeClass}" id="ayah-node-${a.number}" data-ayah="${a.number}">${inner} <span class="ayah-end-ornament" aria-label="الآية ${toArabicDigits(a.number)}">${toArabicDigits(a.number)}</span></span> `;
  }

  function getJuzArabicLabel(juzNum) {
    if (juzNum === 2) return 'الجزء الثاني';
    if (juzNum === 3) return 'الجزء الثالث';
    return 'الجزء الأول';
  }

  function renderMushaf(searchFilter = '') {
    if (!readerContainer) return;
    const normQuery = normalizeArabic(searchFilter);
    const facesToRender = normQuery
      ? quran.faces.filter((f) =>
          quran.ayahs.some(
            (a) => a.face === f.faceNumber && (String(a.number) === searchFilter.trim() || normalizeArabic(a.text).includes(normQuery))
          )
        )
      : viewMode === 'all'
      ? quran.faces
      : quran.faces.filter((f) => f.faceNumber === activeFaceNum);

    if (facesToRender.length === 0) {
      readerContainer.innerHTML = '<div class="empty-state">لم يتم العثور على آيات مطابقة لبحثك.</div>';
      return;
    }

    readerContainer.innerHTML = facesToRender
      .map((face) => {
        const ayahs = quran.ayahs.filter((a) => {
          if (a.face !== face.faceNumber) return false;
          if (!normQuery) return true;
          return String(a.number) === searchFilter.trim() || normalizeArabic(a.text).includes(normQuery);
        });
        const juzLabel = getJuzArabicLabel(face.juz);
        return `
          <section class="mushaf-face-section" id="mushaf-face-${face.faceNumber}">
            <div class="mushaf-page-topbar">
              <div class="mushaf-ornate-plate">سُورَةُ البَقَرَةِ</div>
              <div class="mushaf-topbar-meta">الوجه ${toArabicDigits(face.faceNumber)} · الآيات ${toArabicDigits(face.startAyah)}–${toArabicDigits(face.endAyah)}</div>
              <div class="mushaf-topbar-left">
                <div class="mushaf-ornate-plate">${esc(juzLabel)}</div>
                <a href="./index.html" class="mushaf-page-backbtn" title="العودة للرئيسية" aria-label="العودة للرئيسية">
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
                </a>
              </div>
            </div>
            ${face.faceNumber === 1 ? `<div class="mushaf-bismillah">${esc(quran.surah.bismillah)}</div>` : ''}
            <div class="mushaf-ayahs-flow">
              ${ayahs.map(formatAyahInnerHTML).join('')}
            </div>
            <div class="mushaf-page-bottombar">
              <div class="mushaf-page-num-box" title="صفحة ${toArabicDigits(face.mushafPage)}">${toArabicDigits(face.mushafPage)}</div>
              <div class="mushaf-bottom-dock">
                <button type="button" class="mushaf-dock-btn" data-toggle-surah-tools title="أدوات القراءة والبحث">▲ الأدوات</button>
                <button type="button" class="mushaf-dock-btn" data-face-tafsir="${face.faceNumber}" title="تفسير الوجه">التفسير</button>
                <button type="button" class="mushaf-dock-btn is-accent" data-save-face-read="${face.faceNumber}" title="حفظ موضع القراءة">★ حفظ</button>
                <button type="button" class="mushaf-dock-btn" data-face-play="${face.startAyah}" data-face-end="${face.endAyah}" title="استماع للوجه بالحصري">🎧 تلاوة</button>
              </div>
              ${
                viewMode === 'face' && !normQuery
                  ? `<div class="mushaf-face-nav-pair">
                      <button type="button" class="btn btn-outline btn-sm" ${face.faceNumber <= 1 ? 'disabled' : ''} data-goto-face="${face.faceNumber - 1}">السابق</button>
                      <button type="button" class="btn btn-primary btn-sm" ${face.faceNumber >= quran.faces.length ? 'disabled' : ''} data-goto-face="${face.faceNumber + 1}">التالي</button>
                    </div>`
                  : `<span style="font-size:0.8rem;color:var(--text-secondary);">الوجه ${toArabicDigits(face.faceNumber)}</span>`
              }
            </div>
          </section>`;
      })
      .join('');
    audioCtrl.reapplyHighlight();
  }

  function showMutashabihatModal(filterAyah = null) {
    const titleEl = document.getElementById('mutashabihat-modal-title');
    const bodyEl = document.getElementById('mutashabihat-modal-body');
    if (!bodyEl) return;

    const matching = filterAyah
      ? BAQARAH_MUTASHABIHAT.filter((m) => m.ayahNumbers.includes(filterAyah))
      : BAQARAH_MUTASHABIHAT;
    const list = matching.length ? matching : BAQARAH_MUTASHABIHAT;

    if (titleEl) {
      titleEl.textContent =
        filterAyah && matching.length
          ? `متشابهات الآية ${toArabicDigits(filterAyah)}`
          : 'متشابهات سورة البقرة المشهورة';
    }

    bodyEl.innerHTML = list
      .map(
        (m) => `
      <div class="mutashabih-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
          <strong style="color:var(--gold);font-size:0.96rem;">${esc(m.title)}</strong>
          <button type="button" class="btn btn-outline btn-sm" data-jump-mutashabih="${m.ayahNumbers[0]}">الانتقال للآية</button>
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
      btn.addEventListener('click', () => {
        const ayahNum = Number(btn.dataset.jumpMutashabih);
        const ayahObj = quran.ayahs[ayahNum - 1];
        if (!ayahObj) return;
        closeModal('mutashabihat-modal');
        activeFaceNum = ayahObj.face;
        if (faceSelect) faceSelect.value = String(activeFaceNum);
        if (pageSelect) pageSelect.value = String(activeFaceNum);
        viewMode = 'face';
        renderMushaf();
        setTimeout(() => document.getElementById(`ayah-node-${ayahNum}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 80);
      })
    );

    openModal('mutashabihat-modal');
  }

  document.getElementById('surah-mutashabihat-btn')?.addEventListener('click', () => showMutashabihatModal(null));

  function showFaceTafsirModal(faceNum) {
    const faceObj = quran.faces.find((f) => f.faceNumber === faceNum);
    if (!faceObj) return;
    const faceAyahs = quran.ayahs.filter((a) => a.face === faceNum);
    document.getElementById('tafsir-modal-title').textContent = `تفسير الوجه ${toArabicDigits(faceNum)} كاملًا (صفحة ${toArabicDigits(faceObj.mushafPage)})`;
    document.getElementById('tafsir-modal-body').innerHTML = `
      <div style="font-size:0.84rem;color:var(--green-primary);margin-bottom:14px;">المصدر: ${esc(tafsir.sources.primary)}</div>
      ${faceAyahs
        .map((a) => {
          const tf = tafsir.ayahs[a.number - 1];
          return `
            <div class="card" style="margin-bottom:12px;padding:16px;">
              <div style="font-family:var(--font-quran);font-size:1.3rem;margin-bottom:8px;">${esc(a.text)} ﴿${toArabicDigits(a.number)}﴾</div>
              <p style="font-size:0.95rem;color:var(--text-secondary);line-height:1.8;">${esc(tf?.muyassar || '')}</p>
            </div>`;
        })
        .join('')}`;
    openModal('tafsir-modal');
  }

  function showAyahTafsirModal(ayahNum, mode = 'tafsir') {
    const a = quran.ayahs[ayahNum - 1];
    const tf = tafsir.ayahs[ayahNum - 1];
    if (!a || !tf) return;
    const vocab = VERIFIED_VOCABULARY[ayahNum] || [];

    document.getElementById('tafsir-modal-title').textContent =
      mode === 'tadabbur' ? `تدبر الآية ${toArabicDigits(ayahNum)}` : `تفسير الآية ${toArabicDigits(ayahNum)}`;

    document.getElementById('tafsir-modal-body').innerHTML = `
      <div class="card" style="background:var(--bg-secondary);margin-bottom:16px;">
        <div style="font-family:var(--font-quran);font-size:1.55rem;line-height:2.1;">${esc(a.text)} <span class="ayah-end-ornament">﴿${toArabicDigits(a.number)}﴾</span></div>
        <div style="font-size:0.82rem;color:var(--text-secondary);margin-top:8px;">الوجه ${toArabicDigits(a.face)} · صفحة ${toArabicDigits(a.page)}</div>
      </div>
      <div style="margin-bottom:16px;">
        <h4 style="color:var(--green-primary);margin-bottom:6px;">التفسير الميسر</h4>
        <p style="line-height:1.9;">${esc(tf.muyassar)}</p>
        <div style="font-size:0.78rem;color:var(--text-secondary);margin-top:6px;">المصدر: ${esc(tafsir.sources.primary)}</div>
      </div>
      <div style="margin-bottom:16px;">
        <h4 style="color:var(--green-primary);margin-bottom:6px;">تفسير الجلالين</h4>
        <p style="line-height:1.85;color:var(--text-secondary);">${esc(tf.jalalayn)}</p>
        <div style="font-size:0.78rem;color:var(--text-secondary);margin-top:6px;">المصدر: ${esc(tafsir.sources.secondary)}</div>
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
          title: `تدبر الآية ${a.number} — سورة البقرة`,
          content: text,
          ayahNumber: a.number,
          faceNumber: a.face
        });
        showToast('تم حفظ خاطرتك التدبرية في الملاحظات', 'success');
        closeModal('tafsir-modal');
      });
    }
    openModal('tafsir-modal');
  }

  async function openAyahActionMenu(ayahNum) {
    selectedAyahNum = ayahNum;
    const a = quran.ayahs[ayahNum - 1];
    if (!a) return;
    const fav = await isFavorite(`ayah-${ayahNum}`);
    const isBm = bookmarkedAyahSet.has(ayahNum);

    document.getElementById('ayah-menu-title').textContent = `الآية ${toArabicDigits(ayahNum)} · الوجه ${toArabicDigits(a.face)}`;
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
    const saveFaceBtnEl = e.target.closest('[data-save-face-read]');
    if (saveFaceBtnEl) {
      const fNum = Number(saveFaceBtnEl.dataset.saveFaceRead);
      const f = quran.faces.find((x) => x.faceNumber === fNum) || quran.faces[0];
      const ayahToSave = selectedAyahNum >= f.startAyah && selectedAyahNum <= f.endAyah ? selectedAyahNum : f.startAyah;
      saveLastRead({ ayah: ayahToSave, face: f.faceNumber, page: f.mushafPage });
      await logActivity({ quranDelta: 1, label: `حفظ موضع القراءة: الوجه ${f.faceNumber}` });
      showToast(`تم حفظ موضع القراءة عند الوجه ${toArabicDigits(f.faceNumber)} (الآية ${toArabicDigits(ayahToSave)})`, 'success');
      return;
    }
    const faceTafsirBtnEl = e.target.closest('[data-face-tafsir]');
    if (faceTafsirBtnEl) {
      showFaceTafsirModal(Number(faceTafsirBtnEl.dataset.faceTafsir));
      return;
    }
    const facePlayBtnEl = e.target.closest('[data-face-play]');
    if (facePlayBtnEl) {
      const start = Number(facePlayBtnEl.dataset.facePlay);
      const end = Number(facePlayBtnEl.dataset.faceEnd);
      const st = audioCtrl.getState();
      audioCtrl.setAudioDockHiddenState(false);
      audioCtrl.setRange(start, end);
      if (st.currentAyah >= start && st.currentAyah <= end && (st.isPlaying || !st.paused)) {
        audioCtrl.togglePlayPause();
      } else {
        audioCtrl.playAyah(start);
      }
      return;
    }
    const gotoFaceBtn = e.target.closest('[data-goto-face]');
    if (gotoFaceBtn) {
      activeFaceNum = Number(gotoFaceBtn.dataset.gotoFace);
      if (faceSelect) faceSelect.value = String(activeFaceNum);
      if (pageSelect) pageSelect.value = String(activeFaceNum);
      const f = quran.faces.find((x) => x.faceNumber === activeFaceNum);
      if (f) saveLastRead({ ayah: f.startAyah, face: f.faceNumber, page: f.mushafPage });
      renderMushaf();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const ayahEl = e.target.closest('[data-ayah]');
    if (ayahEl) {
      const ayahNum = Number(ayahEl.dataset.ayah);
      if (hifzMode !== 'off') {
        if (revealedAyahSet.has(ayahNum)) revealedAyahSet.delete(ayahNum);
        else revealedAyahSet.add(ayahNum);
        renderMushaf(document.getElementById('surah-search-input')?.value || '');
        return;
      }
      openAyahActionMenu(ayahNum);
    }
  });

  document.getElementById('ayah-act-play')?.addEventListener('click', () => {
    closeModal('ayah-action-modal');
    audioCtrl.playAyah(selectedAyahNum);
  });
  document.getElementById('ayah-act-tafsir')?.addEventListener('click', () => {
    closeModal('ayah-action-modal');
    showAyahTafsirModal(selectedAyahNum, 'tafsir');
  });
  document.getElementById('ayah-act-tadabbur')?.addEventListener('click', () => {
    closeModal('ayah-action-modal');
    showAyahTafsirModal(selectedAyahNum, 'tadabbur');
  });
  document.getElementById('ayah-act-mutashabih')?.addEventListener('click', () => {
    closeModal('ayah-action-modal');
    showMutashabihatModal(selectedAyahNum);
  });
  document.getElementById('ayah-act-share-card')?.addEventListener('click', () => {
    closeModal('ayah-action-modal');
    const a = quran.ayahs[selectedAyahNum - 1];
    if (!a) return;
    openShareCardModal({
      title: `بطاقة الآية ${toArabicDigits(a.number)} — سورة البقرة`,
      badgeLabel: `سُورَةُ البَقَرَةِ · الآية ${toArabicDigits(a.number)}`,
      mainText: a.text,
      footerRight: 'مَقْرَأَةُ ارْتَقِ',
      footerLeft: `الوجه ${toArabicDigits(a.face)} · صفحة ${toArabicDigits(a.page)}`,
      filename: `baqarah-ayah-${a.number}.png`
    });
  });
  document.getElementById('ayah-act-fav')?.addEventListener('click', async () => {
    const a = quran.ayahs[selectedAyahNum - 1];
    const added = await toggleFavorite({
      id: `ayah-${a.number}`,
      type: 'ayah',
      refId: a.number,
      title: `الآية ${a.number} — سورة البقرة`,
      subtitle: a.text,
      extra: { ayah: a.number, face: a.face, page: a.page }
    });
    showToast(added ? 'تمت إضافة الآية إلى المفضلة' : 'تمت إزالة الآية من المفضلة', 'success');
    closeModal('ayah-action-modal');
  });
  document.getElementById('ayah-act-bookmark')?.addEventListener('click', async () => {
    const a = quran.ayahs[selectedAyahNum - 1];
    const added = await toggleBookmark({ ayah: a.number, face: a.face, page: a.page });
    if (added) bookmarkedAyahSet.add(a.number);
    else bookmarkedAyahSet.delete(a.number);
    renderMushaf(document.getElementById('surah-search-input')?.value || '');
    showToast(added ? 'تم حفظ العلامة المرجعية' : 'تمت إزالة العلامة المرجعية', 'success');
    closeModal('ayah-action-modal');
  });
  document.getElementById('ayah-act-note')?.addEventListener('click', () => {
    closeModal('ayah-action-modal');
    const a = quran.ayahs[selectedAyahNum - 1];
    document.getElementById('surah-note-ayah').value = String(a.number);
    document.getElementById('surah-note-face').value = String(a.face);
    document.getElementById('surah-note-title').value = `ملاحظة على الآية ${a.number}`;
    document.getElementById('surah-note-content').value = '';
    openModal('surah-note-modal');
  });
  document.getElementById('ayah-act-copy')?.addEventListener('click', async () => {
    const a = quran.ayahs[selectedAyahNum - 1];
    try {
      await navigator.clipboard.writeText(`${a.text} ﴿البقرة: ${a.number}﴾`);
      showToast('تم نسخ الآية الكريمة', 'success');
    } catch {
      showToast('تعذر النسخ التلقائي', 'error');
    }
    closeModal('ayah-action-modal');
  });
  document.getElementById('ayah-act-share')?.addEventListener('click', async () => {
    const a = quran.ayahs[selectedAyahNum - 1];
    const shareText = `${a.text} ﴿سورة البقرة: ${a.number}﴾ — مقرأة ارتقِ`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'مقرأة ارتقِ — سورة البقرة', text: shareText });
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
      ayahNumber: document.getElementById('surah-note-ayah').value,
      faceNumber: document.getElementById('surah-note-face').value
    });
    closeModal('surah-note-modal');
    showToast('تم حفظ الملاحظة وربطها بالآية', 'success');
  });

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
  document.getElementById('surah-save-lastread-btn')?.addEventListener('click', async () => {
    const f = quran.faces.find((x) => x.faceNumber === activeFaceNum) || quran.faces[0];
    const ayahToSave = selectedAyahNum >= f.startAyah && selectedAyahNum <= f.endAyah ? selectedAyahNum : f.startAyah;
    saveLastRead({ ayah: ayahToSave, face: f.faceNumber, page: f.mushafPage });
    await logActivity({ quranDelta: 1, label: `حفظ موضع القراءة: الآية ${ayahToSave}` });
    showToast(`تم حفظ آخر موضع قراءة (الآية ${toArabicDigits(ayahToSave)})`, 'success');
  });

  faceSelect?.addEventListener('change', (e) => {
    activeFaceNum = Number(e.target.value);
    if (pageSelect) pageSelect.value = String(activeFaceNum);
    viewMode = 'face';
    if (viewModeBtn) viewModeBtn.textContent = 'عرض السورة كاملة';
    renderMushaf();
  });
  pageSelect?.addEventListener('change', (e) => {
    activeFaceNum = Number(e.target.value);
    if (faceSelect) faceSelect.value = String(activeFaceNum);
    viewMode = 'face';
    if (viewModeBtn) viewModeBtn.textContent = 'عرض السورة كاملة';
    renderMushaf();
  });
  document.getElementById('surah-jump-ayah-btn')?.addEventListener('click', () => {
    const val = Number(document.getElementById('surah-jump-ayah-input')?.value);
    if (!val || val < 1 || val > 286) {
      showToast('أدخل رقم آية صحيح بين ١ و ٢٨٦', 'error');
      return;
    }
    const ayahObj = quran.ayahs[val - 1];
    activeFaceNum = ayahObj.face;
    if (faceSelect) faceSelect.value = String(activeFaceNum);
    if (pageSelect) pageSelect.value = String(activeFaceNum);
    renderMushaf();
    setTimeout(() => {
      const node = document.getElementById(`ayah-node-${val}`);
      if (node) {
        node.classList.add('is-playing');
        node.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 60);
  });
  document.getElementById('surah-search-input')?.addEventListener('input', (e) => {
    renderMushaf(e.target.value);
  });
  viewModeBtn?.addEventListener('click', () => {
    viewMode = viewMode === 'face' ? 'all' : 'face';
    viewModeBtn.textContent = viewMode === 'face' ? 'عرض السورة كاملة' : 'عرض وجه واحد';
    renderMushaf(document.getElementById('surah-search-input')?.value || '');
  });
  faceTafsirBtn?.addEventListener('click', () => showFaceTafsirModal(activeFaceNum));

  renderMushaf();
  if (targetAyahParam) {
    setTimeout(() => document.getElementById(`ayah-node-${targetAyahParam}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 100);
  }

  document.addEventListener('keydown', (e) => {
    if (viewMode !== 'face') return;
    if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
    if (document.querySelector('.modal-backdrop.is-open')) return;

    if (e.key === 'ArrowLeft' && activeFaceNum < quran.faces.length) {
      e.preventDefault();
      activeFaceNum += 1;
    } else if (e.key === 'ArrowRight' && activeFaceNum > 1) {
      e.preventDefault();
      activeFaceNum -= 1;
    } else {
      return;
    }
    if (faceSelect) faceSelect.value = String(activeFaceNum);
    if (pageSelect) pageSelect.value = String(activeFaceNum);
    const f = quran.faces.find((x) => x.faceNumber === activeFaceNum);
    if (f) saveLastRead({ ayah: f.startAyah, face: f.faceNumber, page: f.mushafPage });
    renderMushaf();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
}

/* ---------------- 3. Tasmee3 Counter Page with 3D Ascension Ring (tasmee3.html) ---------------- */

async function initTasmee3Page() {
  const quran = await loadQuranData();
  state.quran = quran;
  let faces = await ensureFacesInitialized(quran.faces);

  const params = new URLSearchParams(window.location.search);
  let activeFaceId = params.get('face') || getCurrentFaceId();
  if (!faces.some((f) => f.id === activeFaceId)) activeFaceId = faces[0].id;
  setCurrentFaceId(activeFaceId);

  const session = getNextOfficialTasmee3Session();
  const counterBox = document.getElementById('tasmee3-counter-container');
  let threeTasmee3Ctrl = null;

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
    threeTasmee3Ctrl = mountTasmee3ThreeScene(document.getElementById('tasmee3-three-mount'), initialFace.count || 0);
  }

  async function renderTasmee3() {
    faces = await getAllFacesProgress();
    const face = faces.find((f) => f.id === activeFaceId) || faces[0];
    activeFaceId = face.id;
    setCurrentFaceId(activeFaceId);

    const target = face.target || TASMEE3_TARGET;
    const count = face.count || 0;
    const remaining = Math.max(0, target - count);
    const percent = Math.round((count / target) * 100);
    const extraCount = Math.max(0, count - target);
    const rank = getTasmee3Rank(count);
    const totalAllTasmee3 = faces.reduce((sum, f) => sum + (f.count || 0), 0);
    const isFavFace = await isFavorite(face.id);

    if (threeTasmee3Ctrl) threeTasmee3Ctrl.updateCount(count);

    const headerHolder = document.getElementById('tasmee3-face-header');
    if (headerHolder) {
      headerHolder.innerHTML = `
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;text-align:right;">
          <div>
            <div style="font-size:0.86rem;color:var(--green-primary);font-weight:600;">${esc(rank.title)} · ${esc(rank.description)}</div>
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
          <a href="./surah.html?face=${face.faceNumber || 1}" class="btn btn-outline btn-sm">قراءة الوجه</a>
          <button type="button" class="btn btn-gold btn-sm" id="tasmee3-share-card-btn">بطاقة إنجاز (صورة)</button>
        </div>`;

      document.getElementById('tasmee3-share-card-btn')?.addEventListener('click', () => {
        openShareCardModal({
          title: `بطاقة إنجاز ${face.title}`,
          badgeLabel: `إنجاز التسميع · ${rank.title}`,
          mainText: `أتممت بحمد الله ${toArabicDigits(count)} تسميعًا لـ ${face.title} من سورة البقرة بنسبة جاهزية ${toArabicDigits(percent)}٪`,
          footerRight: 'مَقْرَأَةُ ارْتَقِ',
          footerLeft: `الآيات ${toArabicDigits(face.startAyah)}–${toArabicDigits(face.endAyah)}`,
          filename: `artaqi-tasmee3-${face.id}.png`
        });
      });

      document.getElementById('tasmee3-record-btn')?.addEventListener('click', async () => {
        const updated = await recordTasmee3(face.id);
        await renderTasmee3();
        if (updated.count === TASMEE3_TARGET && state.settings.notifyGoal) {
          showToast(`أحسنت! أتممت ٣٣ تسميعًا للوجه ${updated.title}`, 'success');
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
        title: face.title,
        subtitle: `من الآية ${face.startAyah} إلى ${face.endAyah} · صفحة ${face.mushafPage}`,
        extra: { faceNumber: face.faceNumber || 1 }
      });
      await renderTasmee3();
      showToast(added ? 'تم حفظ الوجه في المفضلة' : 'تمت إزالة الوجه من المفضلة', 'success');
    });

    document.getElementById('tasmee3-edit-face-btn')?.addEventListener('click', () => {
      document.getElementById('edit-face-title').value = face.title;
      document.getElementById('edit-face-start').value = String(face.startAyah);
      document.getElementById('edit-face-end').value = String(face.endAyah);
      document.getElementById('edit-face-page').value = String(face.mushafPage);
      openModal('edit-face-modal');
    });

    const sideSummary = document.getElementById('tasmee3-side-summary');
    if (sideSummary) {
      sideSummary.innerHTML = `
        <div class="card" style="margin-bottom:18px;">
          <h3 style="font-family:var(--font-quran);font-size:1.35rem;margin-bottom:12px;">ملخص الاستعداد</h3>
          <div style="display:grid;gap:10px;font-size:0.93rem;">
            <div style="display:flex;justify-content:space-between;"><span>الوجه الحالي:</span><strong>${esc(face.title)}</strong></div>
            <div style="display:flex;justify-content:space-between;"><span>الجاهزية:</span><strong class="tabular-nums" style="color:var(--gold);">${toArabicDigits(percent)}٪</strong></div>
            <div style="display:flex;justify-content:space-between;"><span>إجمالي تسميعاتك:</span><strong class="tabular-nums">${toArabicDigits(totalAllTasmee3)}</strong></div>
            <div style="padding-top:10px;border-top:1px solid var(--border-color);">
              <div style="font-weight:700;color:var(--green-primary);">الموعد الرسمي القادم: ${esc(session.nextDayName)}</div>
              <div style="font-size:0.84rem;color:var(--text-secondary);">${esc(session.relativeLabel)} (السبت · الاثنين · الأربعاء)</div>
            </div>
          </div>
        </div>

        <div class="card" style="margin-bottom:18px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
            <h3 style="font-family:var(--font-quran);font-size:1.3rem;">اختيار الوجه</h3>
            <button type="button" class="btn btn-outline btn-sm" id="open-new-face-modal-btn">+ وجه جديد</button>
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

      sideSummary.querySelectorAll('[data-select-face]').forEach((btn) =>
        btn.addEventListener('click', async () => {
          activeFaceId = btn.dataset.selectFace;
          setCurrentFaceId(activeFaceId);
          await renderTasmee3();
        })
      );

      document.getElementById('open-new-face-modal-btn')?.addEventListener('click', () => openModal('new-face-modal'));
    }
  }

  document.getElementById('new-face-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const created = await createCustomFace({
      title: document.getElementById('new-face-title').value,
      startAyah: document.getElementById('new-face-start').value,
      endAyah: document.getElementById('new-face-end').value,
      mushafPage: document.getElementById('new-face-page').value
    });
    activeFaceId = created.id;
    setCurrentFaceId(activeFaceId);
    closeModal('new-face-modal');
    await renderTasmee3();
    showToast('تم إنشاء مقطع التسميع الجديد', 'success');
  });

  document.getElementById('edit-face-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    await updateFaceDetails(activeFaceId, {
      title: document.getElementById('edit-face-title').value,
      startAyah: document.getElementById('edit-face-start').value,
      endAyah: document.getElementById('edit-face-end').value,
      mushafPage: document.getElementById('edit-face-page').value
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
      <a href="./adhkar-details.html?category=${encodeURIComponent(cat.id)}" class="card card-interactive" style="display:flex;align-items:center;justify-content:space-between;gap:14px;">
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
            <a href="./adhkar.html" style="font-size:0.86rem;color:var(--green-primary);font-weight:600;">← العودة إلى أقسام الأذكار</a>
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
      const itemsHtml = [];
      for (const item of category.items) {
        const remaining = progress.counts[item.id] ?? item.count;
        const done = Math.max(0, item.count - remaining);
        const isDone = remaining === 0;
        const fav = await isFavorite(`dhikr-${item.id}`);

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
          if (res.justCompletedCategory) showToast(`أحسنت، أتممت ${category.title} كاملة!`, 'success');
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
  const [quran, adhkar] = await Promise.all([loadQuranData(), loadAdhkarData()]);
  const stats = await computeUserStats(quran, adhkar);
  const badges = evaluateBadges(stats);
  const unlockedCount = badges.filter((b) => b.unlocked).length;

  const statsEl = document.getElementById('achievements-stats-grid');
  if (statsEl) {
    statsEl.innerHTML = `
      <div class="stat-card"><div class="stat-label">نسبة حفظ سورة البقرة</div><div class="stat-value stat-value-gold">${toArabicDigits(stats.surahMemorizationPercent)}٪</div><div class="stat-sub">${toArabicDigits(stats.facesCompleted)} / ٤٨ وجهًا</div></div>
      <div class="stat-card"><div class="stat-label">الأوجه قيد العمل</div><div class="stat-value">${toArabicDigits(stats.facesWorkedOn)}</div></div>
      <div class="stat-card"><div class="stat-label">أوجه حققت ٣٣ مرة</div><div class="stat-value">${toArabicDigits(stats.facesCompleted)}</div></div>
      <div class="stat-card"><div class="stat-label">إجمالي التسميعات</div><div class="stat-value stat-value-gold">${toArabicDigits(stats.totalTasmee3)}</div></div>
      <div class="stat-card"><div class="stat-label">التسميعات الإضافية</div><div class="stat-value">${toArabicDigits(stats.totalExtraTasmee3)}</div></div>
      <div class="stat-card"><div class="stat-label">الأذكار المكتملة</div><div class="stat-value">${toArabicDigits(stats.totalAdhkarCompletedCount)}</div></div>
      <div class="stat-card"><div class="stat-label">أيام المداومة</div><div class="stat-value">${toArabicDigits(stats.streakDays)}</div><div class="stat-sub">أيام النشاط: ${toArabicDigits(stats.activeDaysCount)}</div></div>
      <div class="stat-card"><div class="stat-label">أعلى نسبة تسميع</div><div class="stat-value stat-value-gold">${toArabicDigits(stats.maxFacePercent)}٪</div><div class="stat-sub">الشارات: ${toArabicDigits(unlockedCount)} / ${toArabicDigits(badges.length)}</div></div>`;
  }

  const chartsEl = document.getElementById('achievements-charts-grid');
  if (chartsEl) {
    const workedFaces = stats.faces.filter((f) => (f.count || 0) > 0).slice(0, 10);
    const recentActivities = stats.activities.slice(-7);
    const maxActVal = Math.max(1, ...recentActivities.map((a) => (a.tasmee3Count || 0) + (a.adhkarTaps || 0)));

    chartsEl.innerHTML = `
      <div class="card">
        <h3 style="font-family:var(--font-quran);font-size:1.3rem;margin-bottom:14px;">تقدم سورة البقرة والأذكار</h3>
        <div style="display:flex;justify-content:space-around;flex-wrap:wrap;gap:16px;padding:10px 0;">
          ${createProgressRingSVG({ percent: stats.surahMemorizationPercent, size: 118, strokeWidth: 10, sublabel: 'سورة البقرة' })}
          ${createProgressRingSVG({ percent: stats.adhkarOverallPercent, size: 118, strokeWidth: 10, sublabel: 'الأذكار اليومية' })}
        </div>
      </div>

      <div class="card">
        <h3 style="font-family:var(--font-quran);font-size:1.3rem;margin-bottom:14px;">تطور التسميع في الأوجه النشطة</h3>
        ${
          workedFaces.length
            ? workedFaces
                .map((f) => {
                  const pct = Math.round(((f.count || 0) / TASMEE3_TARGET) * 100);
                  return `
                    <div style="margin-bottom:10px;">
                      <div style="display:flex;justify-content:space-between;font-size:0.84rem;margin-bottom:4px;">
                        <span>${esc(f.title)}</span>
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
  const quran = await loadQuranData();
  state.quran = quran;
  let activeFilter = 'all';
  const listEl = document.getElementById('favorites-list');
  const previewAudio = new Audio();
  let playingAyahNum = null;

  function syncFavPlayButtons() {
    listEl?.querySelectorAll('[data-play-fav-ayah]').forEach((btn) => {
      const num = Number(btn.dataset.playFavAyah);
      const isPlayingThis = playingAyahNum === num && !previewAudio.paused;
      btn.textContent = isPlayingThis ? 'إيقاف مؤقت' : 'تشغيل التلاوة';
      btn.classList.toggle('btn-gold', isPlayingThis);
      btn.classList.toggle('btn-outline', !isPlayingThis);
    });
  }

  previewAudio.addEventListener('ended', () => {
    playingAyahNum = null;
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
        let openHref = './index.html';
        if (fav.type === 'ayah') openHref = `./surah.html?ayah=${fav.refId}`;
        else if (fav.type === 'face') openHref = `./tasmee3.html?face=${encodeURIComponent(fav.refId)}`;
        else if (fav.type === 'dhikr') openHref = `./adhkar-details.html?category=${encodeURIComponent(fav.extra?.categoryId || 'sabah')}`;

        return `
          <div class="card" style="margin-bottom:14px;">
            <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-start;gap:10px;">
              <div>
                <div style="font-size:0.82rem;color:var(--green-primary);margin-bottom:4px;">${fav.type === 'ayah' ? 'آية قرآنية' : fav.type === 'face' ? 'وجه حفظ' : 'ذكر'}</div>
                <h3 style="font-family:var(--font-quran);font-size:1.3rem;">${esc(fav.title)}</h3>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                ${fav.type === 'ayah' ? `<button type="button" class="btn btn-outline btn-sm" data-play-fav-ayah="${fav.refId}">تشغيل التلاوة</button>` : ''}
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
        if (id === `ayah-${playingAyahNum}`) {
          previewAudio.pause();
          playingAyahNum = null;
        }
        await removeFavorite(id);
        await renderFavorites();
        showToast('تمت الإزالة من المفضلة');
      })
    );

    listEl.querySelectorAll('[data-play-fav-ayah]').forEach((btn) =>
      btn.addEventListener('click', () => {
        const num = Number(btn.dataset.playFavAyah);
        const ayahObj = quran.ayahs[num - 1];
        if (!ayahObj) return;
        if (playingAyahNum === num && !previewAudio.paused) {
          previewAudio.pause();
          syncFavPlayButtons();
          return;
        }
        if (playingAyahNum === num && previewAudio.paused && previewAudio.src) {
          previewAudio.play().then(syncFavPlayButtons).catch(() => showToast('تعذر تشغيل التلاوة', 'error'));
          return;
        }
        playingAyahNum = num;
        previewAudio.src = getAyahAudioUrl(ayahObj, state.settings.audioProvider, state.settings.customAudioUrl);
        previewAudio.play().then(syncFavPlayButtons).catch(() => {
          playingAyahNum = null;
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
  const quran = await loadQuranData();
  const faceSel = document.getElementById('note-face-select');
  if (faceSel) {
    faceSel.innerHTML = `<option value="">بدون ربط بوجه</option>` + quran.faces.map((f) => `<option value="${f.faceNumber}">الوجه ${toArabicDigits(f.faceNumber)} (ص ${toArabicDigits(f.mushafPage)})</option>`).join('');
  }

  const listEl = document.getElementById('notes-list');
  const form = document.getElementById('note-editor-form');
  const idInput = document.getElementById('note-edit-id');
  const titleInput = document.getElementById('note-title-input');
  const contentInput = document.getElementById('note-content-input');
  const ayahInput = document.getElementById('note-ayah-input');
  const searchInput = document.getElementById('notes-search-input');
  const submitBtn = document.getElementById('note-submit-btn');

  async function renderNotes() {
    const notes = await getAllNotes();
    const q = normalizeArabic(searchInput?.value || '');
    const filtered = q
      ? notes.filter((n) => normalizeArabic(n.title).includes(q) || normalizeArabic(n.content).includes(q))
      : notes;

    if (!listEl) return;
    if (!filtered.length) {
      listEl.innerHTML = '<div class="empty-state">لا توجد ملاحظات مسجلة بعد. أضف أول ملاحظة أو فائدة تدبرية.</div>';
      return;
    }

    listEl.innerHTML = filtered
      .map(
        (n) => `
      <article class="card" style="margin-bottom:14px;">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-start;gap:10px;">
          <div>
            <h3 style="font-family:var(--font-quran);font-size:1.35rem;">${esc(n.title)}</h3>
            <div style="font-size:0.8rem;color:var(--text-secondary);margin-top:2px;">
              ${formatDateAr(n.createdAt)}
              ${n.ayahNumber ? ` · <a href="./surah.html?ayah=${n.ayahNumber}" style="color:var(--green-primary);">الآية ${toArabicDigits(n.ayahNumber)}</a>` : ''}
              ${n.faceNumber ? ` · <a href="./surah.html?face=${n.faceNumber}" style="color:var(--green-primary);">الوجه ${toArabicDigits(n.faceNumber)}</a>` : ''}
            </div>
          </div>
          <div style="display:flex;gap:8px;">
            <button type="button" class="btn btn-outline btn-sm" data-edit-note="${esc(n.id)}">تعديل</button>
            <button type="button" class="btn btn-danger btn-sm" data-delete-note="${esc(n.id)}">حذف</button>
          </div>
        </div>
        <p style="margin-top:12px;white-space:pre-line;line-height:1.8;">${esc(n.content)}</p>
      </article>`
      )
      .join('');

    listEl.querySelectorAll('[data-edit-note]').forEach((btn) =>
      btn.addEventListener('click', async () => {
        const all = await getAllNotes();
        const found = all.find((x) => x.id === btn.dataset.editNote);
        if (!found) return;
        idInput.value = found.id;
        titleInput.value = found.title;
        contentInput.value = found.content;
        ayahInput.value = found.ayahNumber ? String(found.ayahNumber) : '';
        if (faceSel) faceSel.value = found.faceNumber ? String(found.faceNumber) : '';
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
      ayahNumber: ayahInput.value,
      faceNumber: faceSel?.value
    });
    form.reset();
    idInput.value = '';
    submitBtn.textContent = 'حفظ الملاحظة';
    await renderNotes();
    showToast('تم حفظ الملاحظة تلقائيًا', 'success');
  });

  searchInput?.addEventListener('input', renderNotes);
  await renderNotes();
}

/* ---------------- Bootstrap ---------------- */

async function bootstrap() {
  state.settings = getSettings();
  applySettingsToDOM(state.settings);
  registerPWA();
  initGlobalHeaderAndModals();

  const page = document.body.dataset.page;
  try {
    await renderPageRoutineStrip();
    if (page === 'home') await initHomePage();
    else if (page === 'surah') await initSurahPage();
    else if (page === 'tasmee3') await initTasmee3Page();
    else if (page === 'adhkar') await initAdhkarPage();
    else if (page === 'adhkar-details') await initAdhkarDetailsPage();
    else if (page === 'achievements') await initAchievementsPage();
    else if (page === 'settings') await initSettingsPage();
    else if (page === 'favorites') await initFavoritesPage();
    else if (page === 'notes') await initNotesPage();

    enhanceAllSelects();
  } catch (err) {
    console.error(err);
    showToast('حدث خطأ أثناء تحميل البيانات، يرجى المحاولة مرة أخرى.', 'error');
  }
}

document.addEventListener('DOMContentLoaded', bootstrap);
