import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';

export const RECORD_KEY = 'hoshitsugi_kintsugi_record_v5';
export const RUN_KEY = 'hoshitsugi_kintsugi_run_v1';
const recordKeys = [RECORD_KEY, 'hoshitsugi_kintsugi_record_v4', 'hoshitsugi_kintsugi_record_v3'];
const nativeKey = 'hoshitsugi_save_v1';
const pendingKey = nativeKey + '_pending';
type SaveKey = typeof RECORD_KEY | typeof RUN_KEY;
type Save = Record<SaveKey, string | null>;

let nativeSave: Save | undefined;
let pending: string | null = null;
let writing = false;

function readLegacy(key: SaveKey): string | null {
  for (const candidate of key === RECORD_KEY ? recordKeys : [RUN_KEY]) {
    const value = localStorage.getItem(candidate);
    if (value !== null) return value;
  }
  return null;
}

function validateSave(save: Save): Save {
  for (const key of [RECORD_KEY, RUN_KEY] as const) {
    if (save[key] === null) continue;
    if (typeof save[key] !== 'string') throw new Error('Invalid save entry');
    const entry = JSON.parse(save[key]);
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) throw new Error('Invalid save data');
    if (key === RUN_KEY && !(Number.isInteger(entry.stage) && entry.stage >= 1)) throw new Error('Invalid saved stage');
  }
  return save;
}

// A single native value commits the record and the run together, including a cleared run.
export async function initializeGameSave(): Promise<void> {
  if (Capacitor.getPlatform() !== 'ios') return;
  const stored = await Preferences.get({ key: nativeKey });
  let journal: string | null = null;
  try { journal = localStorage.getItem(pendingKey); } catch { /* Web storage may be unavailable. */ }
  const raw = journal ?? stored.value;
  const save = validateSave(raw === null
    ? { [RECORD_KEY]: readLegacy(RECORD_KEY), [RUN_KEY]: readLegacy(RUN_KEY) }
    : JSON.parse(raw));
  if (journal !== null || stored.value === null) {
    await Preferences.set({ key: nativeKey, value: JSON.stringify(save) });
    if (journal !== null) localStorage.removeItem(pendingKey);
  }
  nativeSave = save;
  document.addEventListener('visibilitychange', flushSave);
}

export function readGameSave(key: SaveKey): string | null {
  return nativeSave ? nativeSave[key] : readLegacy(key);
}

async function flushSave(): Promise<void> {
  if (writing || pending === null) return;
  writing = true;
  try {
    while (pending !== null) {
      const value: string = pending;
      await Preferences.set({ key: nativeKey, value });
      if (pending === value) {
        pending = null;
        try { localStorage.removeItem(pendingKey); } catch { /* Native write succeeded. */ }
      }
    }
  } catch (error) {
    console.error('Could not save game to Preferences', error);
    // Retry on the next save or app visibility change. Startup also replays the journal.
  } finally {
    writing = false;
  }
}

export function writeGameSave(key: SaveKey, value: string | null): void {
  if (!nativeSave) {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
    return;
  }
  nativeSave[key] = value;
  pending = JSON.stringify(nativeSave);
  // Survive termination between a synchronous game event and the asynchronous native write.
  try { localStorage.setItem(pendingKey, pending); } catch { /* Still write to Preferences. */ }
  void flushSave();
}
