import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as cache from '@/api/cache';
import { getLoadedData } from '@/api/cache';
import { fetchDataWithRetryAndCache } from '@/api/dataFetcher';

const fetchMock = vi.fn();
const answer = (status: number, body = '[{"key":"A"}]') => new Response(body, { status });
// Loaded data stays available in this tab, so every test uses its own cache key.
let cacheKey = 0;
const load = () => fetchDataWithRetryAndCache('/api/things', `ThingsCache${cacheKey}`);

beforeEach(() => {
    cacheKey++;
    vi.useFakeTimers();
    vi.stubGlobal('fetch', fetchMock.mockReset());
    vi.spyOn(console, 'error').mockImplementation(() => { });
    sessionStorage.clear();
});
afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('loading game data', () => {
    it('requests only the data itself, then answers from the cache', async () => {
        fetchMock.mockResolvedValue(answer(200));
        expect(await load()).toEqual([{ key: 'A' }]);
        expect(await load()).toEqual([{ key: 'A' }]);
        expect(fetchMock.mock.calls).toEqual([['/api/things']]);
    });

    it('does not store a list from which the server left something out', async () => {
        const store = vi.spyOn(cache, 'setCachedData');
        fetchMock.mockResolvedValue(new Response('[{"key":"A"}]', { headers: { 'X-Dataset-Incomplete': 'true' } }));
        expect(await load()).toEqual([{ key: 'A' }]);
        expect(store.mock.calls[0]?.[2]).toBe(false);
    });

    it('waits longer after each failure and carries on when the server recovers', async () => {
        fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValueOnce(answer(502)).mockResolvedValueOnce(answer(200));
        const result = load();
        await vi.advanceTimersByTimeAsync(499);
        expect(fetchMock).toHaveBeenCalledTimes(1);
        await vi.advanceTimersByTimeAsync(1);
        expect(fetchMock).toHaveBeenCalledTimes(2);
        await vi.advanceTimersByTimeAsync(1000);
        expect(await result).toEqual([{ key: 'A' }]);
    });

    it('gives up after five attempts without remembering the failure', async () => {
        fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
        const failed = expect(load()).rejects.toThrow('The server can\'t be reached');
        await vi.advanceTimersByTimeAsync(7500);
        await failed;
        expect(fetchMock).toHaveBeenCalledTimes(5);
        expect(sessionStorage).toHaveLength(0);

        fetchMock.mockResolvedValue(answer(200));
        expect(await load()).toEqual([{ key: 'A' }]);
    });

    it.each([
        ['a refused request', () => answer(404), 'error 404'],
        ['an answer that is not JSON', () => answer(200, '<html>'), 'can\'t be read'],
    ])('does not repeat %s', async (_, response, message) => {
        fetchMock.mockResolvedValue(response());
        await expect(load()).rejects.toThrow(message);
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(getLoadedData(`ThingsCache${cacheKey}`)).toBeNull();
    });

    it('shares one request between callers that need the same data', async () => {
        fetchMock.mockResolvedValue(answer(200));
        expect(await Promise.all([load(), load()])).toEqual([[{ key: 'A' }], [{ key: 'A' }]]);
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });
});
