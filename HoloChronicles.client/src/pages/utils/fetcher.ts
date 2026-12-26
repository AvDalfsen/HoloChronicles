import { useCallback, useEffect, useState } from 'react';
import { removeCachedData } from '@/api/cache';
import { fetchDataWithRetryAndCache } from '@/api/dataFetcher';

/**
 * Game data is cached in IndexedDB with no expiry. Raise this whenever the server sends the data in a new shape
 * (a parser reads more of OggDude's XML, a field changes type), so browsers fetch it again instead of using old copies.
 * When only the content changed, the button in the top bar is enough.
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
export const WEAPONS_CACHE_KEY = versionedCacheKey('Weapons');
export const ARMOR_CACHE_KEY = versionedCacheKey('Armor');
export const GEAR_CACHE_KEY = versionedCacheKey('Gear');
export const ITEM_ATTACHMENTS_CACHE_KEY = versionedCacheKey('ItemAttachments');
export const ITEM_DESCRIPTORS_CACHE_KEY = versionedCacheKey('ItemDescriptors');
export const CRAFT_TEMPLATES_CACHE_KEY = versionedCacheKey('CraftTemplates');
export const CRAFT_IMPROVEMENTS_CACHE_KEY = versionedCacheKey('CraftImprovements');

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
export const WEAPONS_API_KEY = '/api/weapons';
export const ARMOR_API_KEY = '/api/armor';
export const GEAR_API_KEY = '/api/gear';
export const ITEM_ATTACHMENTS_API_KEY = '/api/itemattachments';
export const ITEM_DESCRIPTORS_API_KEY = '/api/itemdescriptors';
export const CRAFT_TEMPLATES_API_KEY = '/api/crafttemplates';
export const CRAFT_IMPROVEMENTS_API_KEY = '/api/craftimprovements';

/** Forget all game data in this browser, once it's clear that the server can send it again. Answers whether it did. */
export async function clearGameData(): Promise<boolean> {
    const works = await fetch(SKILLS_API_KEY).then(response => response.ok, () => false);
    if (works) await removeCachedData(() => false);
    return works;
}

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
