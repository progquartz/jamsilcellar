/**
 * Shared resilience utilities for real-world web / mobile Safari / flaky network usage.
 * - Safe localStorage wrappers (Private Mode / WebView / Quota safe)
 * - Cross-browser UUID v4 generator (non-HTTPS / older Safari safe)
 * - fetchWithTimeout with AbortController, offline check, and transient retry
 * - Friendly Korean error formatter + non-blocking toast & offline banner
 */

const memoryFallback = new Map();

export function safeGet(key, fallback = '') {
  try {
    const val = window.localStorage.getItem(key);
    return val !== null ? val : fallback;
  } catch {
    return memoryFallback.has(key) ? memoryFallback.get(key) : fallback;
  }
}

export function safeSet(key, value) {
  const str = String(value);
  try {
    window.localStorage.setItem(key, str);
    return true;
  } catch {
    memoryFallback.set(key, str);
    return false;
  }
}

export function safeRemove(key) {
  memoryFallback.delete(key);
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore restricted storage errors
  }
}

export function generateUuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    try {
      return crypto.randomUUID();
    } catch {
      // Fall through to getRandomValues
    }
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map(b => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function friendlyError(err) {
  const name = String(err?.name || '');
  const msg = String(err?.message || err || '');
  const low = msg.toLowerCase();

  if (name === 'QuotaExceededError' || low.includes('quota')) {
    return '기기 저장 공간이 부족합니다. 사진 용량을 줄이거나 불필요한 기록을 정리해 주세요.';
  }
  if (name === 'AbortError' || low.includes('aborted') || low.includes('timeout')) {
    return '네트워크 응답 시간이 초과되었습니다. 연결 상태를 확인하고 다시 시도해 주세요.';
  }
  if (
    low.includes('failed to fetch') ||
    low.includes('load failed') ||
    low.includes('networkerror') ||
    low.includes('network request failed')
  ) {
    return '네트워크 연결이 불안정하거나 오프라인 상태입니다. 인터넷 연결을 확인해 주세요.';
  }
  if (name === 'InvalidStateError' || low.includes('connection is closing')) {
    return '브라우저 저장소 연결이 잠시 끊어졌습니다. 다시 시도해 주세요.';
  }
  if (name === 'SecurityError') {
    return '브라우저 개인정보 보호 설정으로 저장소 접근이 제한되었습니다.';
  }
  return msg || '알 수 없는 오류가 발생했습니다.';
}

export async function fetchWithTimeout(url, opts = {}, config = {}) {
  const {
    timeoutMs = 15000,
    retries = 0,
    retryDelayMs = 450,
    requireOnline = false,
    fetcher = fetch,
  } = config;

  if (requireOnline && typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('현재 오프라인 상태입니다. 인터넷 연결 후 다시 시도해 주세요.');
  }

  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const res = await fetcher(url, controller ? { ...opts, signal: controller.signal } : opts);
      if (timer) clearTimeout(timer);
      if (attempt < retries && (res.status === 429 || res.status >= 502)) {
        await new Promise(r => setTimeout(r, retryDelayMs * (attempt + 1)));
        continue;
      }
      return res;
    } catch (err) {
      if (timer) clearTimeout(timer);
      lastErr = err;
      const isTimeout = err?.name === 'AbortError';
      if (attempt < retries && !isTimeout) {
        await new Promise(r => setTimeout(r, retryDelayMs * (attempt + 1)));
        continue;
      }
      if (isTimeout) {
        throw new Error('네트워크 응답 시간이 초과되었습니다. 잠시 후 다시 시도해 주세요.');
      }
      throw err;
    }
  }
  throw lastErr;
}

let toastContainer = null;
function ensureToastContainer() {
  if (toastContainer && document.body.contains(toastContainer)) return toastContainer;
  toastContainer = document.createElement('div');
  toastContainer.className = 'cn-toast-wrap';
  toastContainer.setAttribute('aria-live', 'polite');
  document.body.appendChild(toastContainer);
  return toastContainer;
}

export function showToast(message, { type = 'info', duration = 4200 } = {}) {
  if (typeof document === 'undefined' || !document.body) return;
  const wrap = ensureToastContainer();
  const el = document.createElement('div');
  el.className = `cn-toast is-${type}`;
  el.textContent = String(message || '');
  wrap.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  const remove = () => {
    el.classList.remove('show');
    setTimeout(() => el.remove(), 220);
  };
  el.onclick = remove;
  if (duration > 0) setTimeout(remove, duration);
}

let guardsInstalled = false;
export function installGlobalErrorGuards() {
  if (guardsInstalled || typeof window === 'undefined') return;
  guardsInstalled = true;

  let offlineBar = null;
  function syncOnlineBanner(justReconnected = false) {
    if (typeof navigator === 'undefined') return;
    if (navigator.onLine === false) {
      if (!offlineBar) {
        offlineBar = document.createElement('div');
        offlineBar.className = 'cn-offline-bar';
        offlineBar.textContent = '오프라인 상태입니다 · 카탈로그 조회 및 기기 내 시음 기록은 계속 이용할 수 있습니다.';
        document.body.prepend(offlineBar);
      }
    } else {
      if (offlineBar) {
        offlineBar.remove();
        offlineBar = null;
      }
      if (justReconnected) showToast('인터넷에 다시 연결되었습니다.', { type: 'info', duration: 2800 });
    }
  }

  window.addEventListener('offline', () => syncOnlineBanner(false));
  window.addEventListener('online', () => syncOnlineBanner(true));
  syncOnlineBanner(false);

  window.addEventListener('unhandledrejection', event => {
    const reason = event.reason;
    const msg = friendlyError(reason);
    // Avoid noisy toast for benign aborted local probes
    if (String(reason?.message || '').includes('/__entries')) return;
    console.error('[CellarNote unhandledrejection]', reason);
    showToast('일시적인 오류: ' + msg, { type: 'error', duration: 5000 });
  });
}
