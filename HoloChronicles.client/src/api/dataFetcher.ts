import { getCachedData, getLoadedData, setCachedData } from './cache';

/** Waits before the second and later attempts, in milliseconds. */
const RETRY_DELAYS = [500, 1000, 2000, 4000];

const SERVER_DOWN = 'The server can\'t be reached or isn\'t working right now, so the game data couldn\'t be loaded.';

/** A failed request. Only failures that can pass by themselves (no connection, a server error) are worth repeating. */
class RequestError extends Error {
    readonly canRetry: boolean;
    constructor(message: string, canRetry: boolean) {
        super(message);
        this.canRetry = canRetry;
    }
}

/** Complete is false when the server had to leave something out, because it couldn't read one of its files. */
type Answer<T> = { data: T; complete: boolean };

async function requestJson<T>(url: string): Promise<Answer<T>> {
    let response: Response;
    try {
        response = await fetch(url);
    } catch {
        throw new RequestError(SERVER_DOWN, true);
    }
    if (response.status >= 500) throw new RequestError(SERVER_DOWN, true);
    if (!response.ok) throw new RequestError(`The server refused the request for game data (error ${response.status}).`, false);
    try {
        return { data: await response.json() as T, complete: !response.headers.has('X-Dataset-Incomplete') };
    } catch (error) {
        // Text that isn't JSON stays wrong; anything else means that the connection broke halfway.
        if (error instanceof SyntaxError) throw new RequestError('The server sent game data that can\'t be read.', false);
        throw new RequestError(SERVER_DOWN, true);
    }
}

async function requestWithRetry<T>(url: string): Promise<Answer<T>> {
    for (let attempt = 0; ; attempt++) {
        try {
            return await requestJson<T>(url);
        } catch (error) {
            console.error(`Attempt ${attempt + 1} to load ${url} failed:`, error);
            if (!(error instanceof RequestError) || !error.canRetry || attempt >= RETRY_DELAYS.length) throw error;
        }
        await new Promise(resolve => setTimeout(resolve, RETRY_DELAYS[attempt]));
    }
}

/** Requests that are still running, so that pages needing the same data share one. */
const running = new Map<string, Promise<unknown>>();

/**
 * Game data from the browser's cache, or else from the server. The request itself shows whether the server works: it's
 * repeated a few times when the server can't be reached, and nothing about a failure is remembered. Throws an error
 * with a message for the player when the data can't be loaded.
 */
export async function fetchDataWithRetryAndCache<T>(url: string, cacheKey: string): Promise<T> {
    const loaded = getLoadedData<T>(cacheKey);
    if (loaded) return loaded;

    let request = running.get(cacheKey) as Promise<T> | undefined;
    if (!request) {
        request = getCachedData<T>(cacheKey)
            .then(async cached => {
                if (cached) return cached;
                const { data, complete } = await requestWithRetry<T>(url);
                void setCachedData(cacheKey, data, complete); // storing it needn't delay the page
                return data;
            })
            .finally(() => running.delete(cacheKey));
        running.set(cacheKey, request);
    }
    return request;
}
