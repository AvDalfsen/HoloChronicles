import { describe, it, expect, beforeEach } from 'vitest';
import { removeOutdatedDataCaches, SPECIES_CACHE_KEY, DATA_CACHE_VERSION } from '@/pages/utils/fetcher';

describe('data caches', () => {
    beforeEach(() => localStorage.clear());

    it('keys carry the data version', () => {
        expect(SPECIES_CACHE_KEY).toBe(`HoloChroniclesSpeciesCache.v${DATA_CACHE_VERSION}`);
    });

    it('removes game data cached under an older version and keeps everything else', () => {
        localStorage.setItem('HoloChroniclesSpeciesCache', '[]');
        localStorage.setItem('HoloChroniclesSkillsCache.v1', '[]');
        localStorage.setItem(SPECIES_CACHE_KEY, '[]');
        localStorage.setItem('swrpg-character', '{}');
        localStorage.setItem('theme', 'dark');
        removeOutdatedDataCaches();
        expect(Object.keys(localStorage).sort()).toEqual([SPECIES_CACHE_KEY, 'swrpg-character', 'theme'].sort());
    });
});