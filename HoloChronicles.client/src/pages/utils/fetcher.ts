import { useState, useEffect } from 'react';
import { fetchDataWithRetryAndCache } from '@/api/dataFetcher';

/**
 * Game data is cached in localStorage with no expiry. Raise this whenever the server sends the data in a new shape
 * (a parser reads more of OggDude's XML, a field changes type), so browsers fetch it again instead of using old copies.
 * 2: species parser reads sub-species modifiers and options, isCareer, talent ranks and boolean requirements.
 * 3: Karkarodon description written out.
 */
export const DATA_CACHE_VERSION = 3;
const versionedCacheKey = (name: string) => `HoloChronicles${name}Cache.v${DATA_CACHE_VERSION}`;

export const CAREERS_CACHE_KEY = versionedCacheKey('Careers');
export const CHARACTERISTICS_CACHE_KEY = versionedCacheKey('Characteristics');
export const SKILLS_CACHE_KEY = versionedCacheKey('Skills');
export const SPECIALIZATIONS_CACHE_KEY = versionedCacheKey('Specializations');
export const SPECIES_CACHE_KEY = versionedCacheKey('Species');
export const TALENTS_CACHE_KEY = versionedCacheKey('Talents');

/** Drop game data cached under an older version. */
export function removeOutdatedDataCaches(storage: Storage = localStorage): void {
    const current = `.v${DATA_CACHE_VERSION}`;
    for (let index = storage.length - 1; index >= 0; index--) {
        const key = storage.key(index);
        if (key && /^HoloChronicles\w+Cache(\.v\d+)?$/.test(key) && !key.endsWith(current)) storage.removeItem(key);
    }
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

    useEffect(() => {
        let cancelled = false;

        (async () => {
            setLoading(true);
            try {
                const result = await fetchDataWithRetryAndCache<T>(apiUrl, cacheKey);
                if (!cancelled) {
                    if (result) setData(result);
                    else setError('No data returned');
                }
            } catch (e) {
                if (!cancelled) {
                    console.error(e);
                    setError(`Failed to fetch ${cacheKey}`);
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [apiUrl, cacheKey]);

    return { data, loading, error };
}