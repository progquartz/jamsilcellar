// Supabase Persistent Google Auth + Bidirectional Cloud Sync (notes, wishlist, owned cellar)
import { all, getDeletedMap, remove, save, setDeletedMap } from './storage.js?v=20261222e';
import {
  getCellarState,
  getWishlistState,
  mergeCellarStates,
  mergeWishlistStates,
  setCellarState,
  setWishlistState,
} from './insights.js?v=20261228b';
import { safeGet, safeSet } from './resilience.js?v=20261207c';

export const SUPABASE_URL = 'https://gjlfifxmiyvtpmwrntof.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_DHQD_32LK-tdYLnauYaW-g_ulyiPSnL';

const LAST_CLOUD_SYNC_KEY = 'cellarnote-sb-last-sync';
const SDK_URL = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

let clientPromise = null;
let currentUser = null;
let inFlightSync = null;

async function getClient() {
  if (clientPromise) return clientPromise;
  clientPromise = (async () => {
    const mod = await import(SDK_URL);
    return mod.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  })();
  return clientPromise;
}

export function getSupabaseUser() {
  return currentUser;
}

export function isSupabaseSignedIn() {
  return Boolean(currentUser?.id);
}

export function getLastCloudSync() {
  return safeGet(LAST_CLOUD_SYNC_KEY, '');
}

export async function initSupabaseAuth(onChange) {
  try {
    const sb = await getClient();
    let notifiedInitial = false;
    sb.auth.onAuthStateChange((event, session) => {
      const prevId = currentUser?.id || '';
      currentUser = session?.user || null;
      const nextId = currentUser?.id || '';
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'INITIAL_SESSION' || prevId !== nextId) {
        notifiedInitial = true;
        onChange?.(currentUser, event);
      }
    });
    const { data } = await sb.auth.getSession();
    currentUser = data?.session?.user || null;
    if (!notifiedInitial) {
      onChange?.(currentUser, 'INITIAL');
    }
    // Clean OAuth callback tokens/code from URL after Supabase has processed them
    try {
      const h = String(window.location.hash || '');
      const s = String(window.location.search || '');
      if (/access_token=|refresh_token=|token_type=/.test(h) || /[?&]code=/.test(s)) {
        const cleanUrl = window.location.origin + window.location.pathname;
        window.history.replaceState(window.history.state, '', cleanUrl);
      }
    } catch {}
    return currentUser;
  } catch (err) {
    console.warn('[CellarNote Supabase init]', err);
    return null;
  }
}

export async function signInWithGoogle() {
  const sb = await getClient();
  const redirectTo = window.location.origin + window.location.pathname;
  const { error } = await sb.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo },
  });
  if (error) throw error;
}

export async function signOutSupabase() {
  const sb = await getClient();
  const { error } = await sb.auth.signOut();
  if (error) throw error;
  currentUser = null;
}

export async function deleteSupabaseCloudData() {
  if (!currentUser?.id) throw new Error('로그인 상태가 아닙니다.');
  const sb = await getClient();
  const { error } = await sb
    .from('user_cellar_state')
    .delete()
    .eq('user_id', currentUser.id);
  if (error) throw error;
  await sb.auth.signOut();
  currentUser = null;
}

function toMs(iso) {
  const t = Date.parse(String(iso || ''));
  return Number.isFinite(t) ? t : 0;
}

function mergeDeletedMaps(localDel, remoteDel) {
  const out = { ...(remoteDel || {}) };
  for (const [id, iso] of Object.entries(localDel || {})) {
    if (toMs(iso) >= toMs(out[id])) out[id] = iso;
  }
  return out;
}

const PHOTO_BUCKET = 'note-photos';
const PHOTO_PREFIX = 'sb-photo:';
let photoStorageAvailable = true;

function dataUrlToBlob(dataUrl) {
  const parts = String(dataUrl || '').split(',');
  if (parts.length < 2) return null;
  const mimeMatch = parts[0].match(/data:([^;]+);base64/i);
  const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const bin = atob(parts[1]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Blob read failed'));
    reader.readAsDataURL(blob);
  });
}

async function offloadNotePhoto(sb, uid, entry) {
  if (!photoStorageAvailable || !entry?.photo || !String(entry.photo).startsWith('data:image/')) {
    return entry;
  }
  const blob = dataUrlToBlob(entry.photo);
  if (!blob) return entry;
  const path = `${uid}/${String(entry.id).replace(/[^a-zA-Z0-9_-]/g, '_')}.jpg`;
  const { error } = await sb.storage.from(PHOTO_BUCKET).upload(path, blob, {
    upsert: true,
    contentType: blob.type || 'image/jpeg',
  });
  if (error) {
    // Gracefully fall back to inline base64 if bucket is not yet created
    if (/not found|bucket|404/i.test(String(error.message || ''))) {
      photoStorageAvailable = false;
    }
    return entry;
  }
  return { ...entry, photo: PHOTO_PREFIX + path };
}

async function hydrateNotePhoto(sb, entry) {
  if (!entry?.photo || !String(entry.photo).startsWith(PHOTO_PREFIX)) {
    return entry;
  }
  const path = String(entry.photo).slice(PHOTO_PREFIX.length);
  try {
    const { data, error } = await sb.storage.from(PHOTO_BUCKET).download(path);
    if (error || !data) return entry;
    const dataUrl = await blobToDataUrl(data);
    return dataUrl ? { ...entry, photo: dataUrl } : entry;
  } catch {
    return entry;
  }
}

export async function syncSupabaseCloud({ silent = false } = {}) {
  if (!currentUser?.id) return { skipped: true, changed: false };
  if (inFlightSync) return inFlightSync;

  inFlightSync = (async () => {
    const sb = await getClient();
    const uid = currentUser.id;

    // 1. Fetch remote snapshot
    const { data: remoteRow, error: fetchErr } = await sb
      .from('user_cellar_state')
      .select('entries, deleted, wishlist, cellar, updated_at')
      .eq('user_id', uid)
      .maybeSingle();

    if (fetchErr) {
      if (fetchErr.code === '42P01' || /user_cellar_state/i.test(fetchErr.message || '')) {
        throw new Error('Supabase 테이블(user_cellar_state)이 아직 생성되지 않았습니다. SQL Editor에서 schema.sql을 먼저 실행해 주세요.');
      }
      throw fetchErr;
    }

    // 2. Load local state
    const localEntries = await all();
    const localDel = getDeletedMap();
    const localWish = getWishlistState();
    const localCellar = getCellarState();

    const remoteEntries = Array.isArray(remoteRow?.entries) ? remoteRow.entries : [];
    const remoteDel = remoteRow?.deleted && typeof remoteRow.deleted === 'object' ? remoteRow.deleted : {};
    const remoteWish = remoteRow?.wishlist && typeof remoteRow.wishlist === 'object' ? remoteRow.wishlist : { items: {}, deleted: {} };
    const remoteCellar = remoteRow?.cellar && typeof remoteRow.cellar === 'object' ? remoteRow.cellar : { items: {}, deleted: {} };

    // 3. Merge deleted tombstones + entries (last-write-wins by updatedAt/date)
    const mergedDel = mergeDeletedMaps(localDel, remoteDel);
    const localMap = new Map(localEntries.map(e => [String(e.id), e]));
    const remoteMap = new Map(remoteEntries.map(e => [String(e.id), e]));
    const allIds = new Set([...localMap.keys(), ...remoteMap.keys()]);

    let pulled = 0;
    let deletedLocal = 0;
    const finalEntries = [];

    for (const id of allIds) {
      const loc = localMap.get(id);
      const rem = remoteMap.get(id);
      const delMs = toMs(mergedDel[id]);
      const locMs = loc ? toMs(loc.updatedAt || loc.date) : 0;
      const remMs = rem ? toMs(rem.updatedAt || rem.date) : 0;
      const maxMs = Math.max(locMs, remMs);

      if (delMs && delMs >= maxMs) {
        if (loc) {
          await remove(id);
          deletedLocal++;
        }
        continue;
      }

      if (delMs && maxMs > delMs) {
        delete mergedDel[id];
      }

      if (rem && (!loc || remMs > locMs)) {
        const hydrated = await hydrateNotePhoto(sb, rem);
        await save(hydrated);
        pulled++;
        finalEntries.push(hydrated);
      } else if (loc) {
        finalEntries.push(loc);
      }
    }

    if (JSON.stringify(mergedDel) !== JSON.stringify(localDel)) {
      setDeletedMap(mergedDel);
    }

    // 4. Merge wishlist & owned cellar
    const mergedWish = mergeWishlistStates(localWish, remoteWish);
    const wishChangedLocal = JSON.stringify(mergedWish) !== JSON.stringify(localWish);
    if (wishChangedLocal) setWishlistState(mergedWish);

    const mergedCellar = mergeCellarStates(localCellar, remoteCellar);
    const cellarChangedLocal = JSON.stringify(mergedCellar) !== JSON.stringify(localCellar);
    if (cellarChangedLocal) setCellarState(mergedCellar);

    // 5. Upsert merged snapshot to Supabase (offloading base64 photos to Storage when available)
    const remotePayloadEntries = [];
    for (const e of finalEntries) {
      remotePayloadEntries.push(await offloadNotePhoto(sb, uid, e));
    }
    const needPush =
      !remoteRow ||
      JSON.stringify(remotePayloadEntries) !== JSON.stringify(remoteEntries) ||
      JSON.stringify(mergedDel) !== JSON.stringify(remoteDel) ||
      JSON.stringify(mergedWish) !== JSON.stringify(remoteWish) ||
      JSON.stringify(mergedCellar) !== JSON.stringify(remoteCellar);

    const nowIso = new Date().toISOString();
    if (needPush) {
      const { error: upErr } = await sb.from('user_cellar_state').upsert(
        {
          user_id: uid,
          entries: remotePayloadEntries,
          deleted: mergedDel,
          wishlist: mergedWish,
          cellar: mergedCellar,
          updated_at: nowIso,
        },
        { onConflict: 'user_id' }
      );
      if (upErr) throw upErr;
    }

    safeSet(LAST_CLOUD_SYNC_KEY, nowIso);
    const changed = pulled > 0 || deletedLocal > 0 || wishChangedLocal || cellarChangedLocal;
    return {
      changed,
      pulled,
      deleted: deletedLocal,
      total: finalEntries.length,
      message: `클라우드 동기화 완료 · 기록 ${finalEntries.length}건 · 찜 ${Object.keys(mergedWish.items).length}종 · 보유 ${Object.keys(mergedCellar.items).length}종`,
    };
  })().finally(() => {
    inFlightSync = null;
  });

  return inFlightSync;
}
