import { openBrowserStore } from '@/lib/browserDatabase';

/**
 * Game data that this tab has loaded, by cache key. Every page shares these objects, so never change them.
 * IndexedDB can only answer later, so this copy also serves code that needs an answer at once.
 */
const loaded = new Map<string, unknown>();

// The browser's own database keeps the data between visits. It has far more room than localStorage, where the
// character is saved. Losing it does no harm: the data is then requested from the server again.
const runStoreRequest = openBrowserStore('HoloChronicles', 'gameData');

/** Answers undefined when the browser refuses, since the app works without its cache. */
async function runRequest<T>(mode: IDBTransactionMode, start: (store: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
    try {
        return await runStoreRequest(mode, start);
    } catch (error) {
        console.warn('The browser\'s cache for game data can\'t be used:', error);
        return undefined;
    }
}

const isUsable = (data: unknown) => Array.isArray(data) ? data.length > 0 : data !== undefined && data !== null;

/** Data that this tab has already loaded, without waiting. */
export function getLoadedData<T>(key: string): T | null {
    return (loaded.get(key) as T | undefined) ?? null;
}

/** Data from this tab or from an earlier visit. */
export async function getCachedData<T>(key: string): Promise<T | null> {
    if (!loaded.has(key)) {
        const stored = await runRequest('readonly', store => store.get(key));
        if (!isUsable(stored)) return null;
        loaded.set(key, stored);
    }
    return getLoadedData<T>(key);
}

/**
 * Usable in this tab at once. The promise resolves when the browser has stored it for later visits, or has refused to.
 * With keep false, the data is only for this tab, so that the next visit requests it again.
 */
export async function setCachedData<T>(key: string, data: T, keep = true): Promise<void> {
    if (!isUsable(data)) return;
    loaded.set(key, data);
    if (!keep) return;
    await runRequest('readwrite', store => store.put(data, key));
}

/** Remove the stored data whose key doesn't pass the test. */
export async function removeCachedData(keep: (key: string) => boolean): Promise<void> {
    const keys = await runRequest('readonly', store => store.getAllKeys()) ?? [];
    for (const key of keys) if (!keep(String(key))) await runRequest('readwrite', store => store.delete(key));
}
