import { useCallback, useEffect, useState } from 'react';
import { removeCachedData } from '@/api/cache';
import { fetchDataWithRetryAndCache } from '@/api/dataFetcher';

/**
 * Game data is cached in IndexedDB with no expiry. Raise this whenever the server sends the data in a new shape
 * (a parser reads more of OggDude's XML, a field changes type), so browsers fetch it again instead of using old copies.
 * 2: species parser reads sub-species modifiers and options, isCareer, talent ranks and boolean requirements.
 * 3: Karkarodon description written out.
 * 4: descriptions keep their headings, except the one at the top. Skills have sources instead of source.
 */
export const DATA_CACHE_VERSION = 4;
const versionedCacheKey = (name: string) => `HoloChronicles${name}Cache.v${DATA_CACHE_VERSION}`;

export const CAREERS_CACHE_KEY = versionedCacheKey('Careers');
export const CHARACTERISTICS_CACHE_KEY = versionedCacheKey('Characteristics');
export const SKILLS_CACHE_KEY = versionedCacheKey('Skills');
export const SPECIALIZATIONS_CACHE_KEY = versionedCacheKey('Specializations');
export const SPECIES_CACHE_KEY = versionedCacheKey('Species');
export const TALENTS_CACHE_KEY = versionedCacheKey('Talents');

/** Drop game data cached under an older version, and all of it from localStorage, where it was kept before IndexedDB. */
export async function removeOutdatedDataCaches(): Promise<void> {
    try {
        for (const key of Object.keys(localStorage)) {
            if (/^HoloChronicles\w+Cache(\.v\d+)?$/.test(key)) localStorage.removeItem(key);
        }
    } catch {
        // The browser blocks localStorage, so there are no old copies to remove.
    }
    await removeCachedData(key => key.endsWith(`.v${DATA_CACHE_VERSION}`));
}

export const CAREERS_API_KEY = '/api/careers';
export const CHARACTERISTICS_API = '/api/characteristics';
export const SKILLS_API_KEY = '/api/skills';
export const SPECIALIZATIONS_API_KEY = '/api/specializations';
export const SPECIES_API_KEY = '/api/species';
export const TALENTS_API_KEY = '/api/talents';

export function useCachedData<T>(apiUrl: string, cacheKey: string) {
    const [data, setData] = useState<T | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        let cancelled = false;

        (async () => {
            setLoading(true);
            setError(null);
            try {
                const result = await fetchDataWithRetryAndCache<T>(apiUrl, cacheKey);
                if (!cancelled) setData(result);
            } catch (e) {
                if (!cancelled) setError(e instanceof Error ? e.message : 'The game data couldn\'t be loaded.');
            } finally {
                if (!cancelled) setLoading(false);
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [apiUrl, cacheKey, attempt]);

    /** Request the data again after an error. */
    const retry = useCallback(() => setAttempt(count => count + 1), []);

    return { data, loading, error, retry };
}
