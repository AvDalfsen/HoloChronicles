/**
 * Game data that this tab has loaded, by cache key. Every page shares these objects, so never change them.
 * IndexedDB can only answer later, so this copy also serves code that needs an answer at once.
 */
const loaded = new Map<string, unknown>();

// The browser's own database keeps the data between visits. It has far more room than localStorage, where the
// character is saved. Losing it does no harm: the data is then requested from the server again.
const DATABASE = 'HoloChronicles';
const STORE = 'gameData';
let database: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
    database ??= new Promise((resolve, reject) => {
        const request = indexedDB.open(DATABASE, 1);
        request.onupgradeneeded = () => request.result.createObjectStore(STORE);
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
            const connection = request.result;
            // The browser closes it when the player clears the site's data. Another tab may need it closed to upgrade it.
            connection.onclose = () => { database = null; };
            connection.onversionchange = () => { connection.close(); database = null; };
            resolve(connection);
        };
    });
    return database;
}

/** Run one request in its own transaction. Answers undefined when the browser refuses, since the app works without it. */
async function runRequest<T>(mode: IDBTransactionMode, start: (store: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
    try {
        if (typeof indexedDB === 'undefined') return undefined; // inside the try, since a blocked one can throw here already
        const connection = await openDatabase();
        return await new Promise<T>((resolve, reject) => {
            const transaction = connection.transaction(STORE, mode);
            const request = start(transaction.objectStore(STORE));
            transaction.oncomplete = () => resolve(request.result);
            transaction.onabort = () => reject(transaction.error);
        });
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

/** Usable in this tab at once. The promise resolves when the browser has stored it for later visits, or has refused to. */
export async function setCachedData<T>(key: string, data: T): Promise<void> {
    if (!isUsable(data)) return;
    loaded.set(key, data);
    await runRequest('readwrite', store => store.put(data, key));
}

/** Remove the stored data whose key doesn't pass the test. */
export async function removeCachedData(keep: (key: string) => boolean): Promise<void> {
    const keys = await runRequest('readonly', store => store.getAllKeys()) ?? [];
    for (const key of keys) if (!keep(String(key))) await runRequest('readwrite', store => store.delete(key));
}
