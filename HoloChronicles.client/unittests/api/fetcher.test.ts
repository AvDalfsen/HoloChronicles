import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { setCachedData } from '@/api/cache';
import { removeOutdatedDataCaches, SPECIES_CACHE_KEY, DATA_CACHE_VERSION } from '@/pages/utils/fetcher';

describe('data caches', () => {
    beforeEach(() => localStorage.clear());

    it('keys carry the data version', () => {
        expect(SPECIES_CACHE_KEY).toBe(`HoloChroniclesSpeciesCache.v${DATA_CACHE_VERSION}`);
    });

    it('removes game data under an older version, and the copies from before IndexedDB', async () => {
        const oldKey = 'HoloChroniclesSpeciesCache.v1';
        for (const key of [oldKey, SPECIES_CACHE_KEY, 'swrpg-character', 'theme']) localStorage.setItem(key, '[]');
        await setCachedData(oldKey, ['old']);
        await setCachedData(SPECIES_CACHE_KEY, ['current']);

        await removeOutdatedDataCaches();
        expect(Object.keys(localStorage).sort()).toEqual(['swrpg-character', 'theme']);

        vi.resetModules(); // a new page, which has only what the browser stored
        const { getCachedData } = await import('@/api/cache');
        expect(await getCachedData(oldKey)).toBeNull();
        expect(await getCachedData(SPECIES_CACHE_KEY)).toEqual(['current']);
    });
});
