// API client + offline queue (IndexedDB). Queued writes carry an Idempotency-Key so a replay
// after reconnecting can never create duplicates. Failed items stay in the queue (never silently
// discarded) and are shown in the Sync panel for retry or explicit removal.
const DB_NAME = 'bhie-pharmacy'; const STORE = 'outbox';
const listeners = new Set();
export const onSyncChange = (fn) => listeners.add(fn);
const emit = async () => { const items = await queueList(); listeners.forEach((fn) => fn(items)); };

function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function store(mode, fn) {
  const db = await idb();
  return new Promise((res, rej) => { const tx = db.transaction(STORE, mode); const out = fn(tx.objectStore(STORE)); tx.oncomplete = () => res(out?.result ?? out); tx.onerror = () => rej(tx.error); });
}
export const queueList = () => store('readonly', (s) => s.getAll());
const queuePut = (item) => store('readwrite', (s) => s.put(item));
export const queueRemove = async (id) => { await store('readwrite', (s) => s.delete(id)); emit(); };

export class ApiError extends Error { constructor(status, body) { super(body?.error?.message || `Request failed (${status})`); this.status = status; this.code = body?.error?.code; this.details = body?.error?.details; } }

export async function api(path, { method = 'GET', body, headers = {}, raw = false } = {}) {
  const res = await fetch(`/api${path}`, {
    method, credentials: 'same-origin',
    headers: { 'X-Requested-With': 'fetch', ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (raw) { if (!res.ok) throw new ApiError(res.status, await res.json().catch(() => ({}))); return res; }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data);
  return data;
}

/**
 * Submit a write that is allowed offline. If the network is down (or the request fails at
 * network level), the form is saved locally and synced later. Returns {queued:true} in that case.
 */
export async function submitOfflineCapable(path, body, label) {
  const id = crypto.randomUUID();
  if (navigator.onLine) {
    try { return await api(path, { method: 'POST', body, headers: { 'Idempotency-Key': id } }); }
    catch (e) { if (!(e instanceof TypeError)) throw e; } // TypeError = network failure
  }
  await queuePut({ id, path, body, label, createdAt: new Date().toISOString(), status: 'pending', attempts: 0 });
  emit();
  return { queued: true, id };
}

let syncing = false;
export async function syncNow() {
  if (syncing || !navigator.onLine) return;
  syncing = true;
  try {
    const items = (await queueList()).filter((i) => i.status === 'pending' || i.status === 'failed');
    for (const it of items) {
      try {
        await api(it.path, { method: 'POST', body: it.body, headers: { 'Idempotency-Key': it.id } });
        await store('readwrite', (s) => s.delete(it.id));
      } catch (e) {
        if (e instanceof TypeError) break; // still offline
        // Server rejected (validation/conflict): keep it for the user to review - never drop silently.
        await queuePut({ ...it, status: e.status === 409 ? 'conflict' : 'failed', error: e.message, attempts: it.attempts + 1 });
      }
    }
  } finally { syncing = false; emit(); }
}
export async function retryItem(id) { const it = (await queueList()).find((x) => x.id === id); if (it) { await queuePut({ ...it, status: 'pending' }); await syncNow(); } }

window.addEventListener('online', () => { syncNow(); emit(); });
window.addEventListener('offline', emit);
setInterval(syncNow, 30000);
