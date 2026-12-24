/**
 * A database that the browser keeps for this site (IndexedDB), with one list of values by key. It has far more room than
 * localStorage. Answers a function that runs one request in its own transaction, and fails when the browser refuses.
 */
export function openBrowserStore(databaseName: string, storeName: string) {
    let database: Promise<IDBDatabase> | null = null;

    const openDatabase = () => database ??= new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(databaseName, 1);
        request.onupgradeneeded = () => request.result.createObjectStore(storeName);
        request.onerror = () => { database = null; reject(request.error); }; // so that the next request tries again
        request.onsuccess = () => {
            const connection = request.result;
            // The browser closes it when the player clears the site's data. Another tab may need it closed to upgrade it.
            connection.onclose = () => { database = null; };
            connection.onversionchange = () => { connection.close(); database = null; };
            resolve(connection);
        };
    });

    return async <T>(mode: IDBTransactionMode, start: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
        const connection = await openDatabase();
        return new Promise<T>((resolve, reject) => {
            const transaction = connection.transaction(storeName, mode);
            const request = start(transaction.objectStore(storeName));
            transaction.oncomplete = () => resolve(request.result);
            transaction.onabort = () => reject(transaction.error);
        });
    };
}
