import { useCallback, useEffect, useState } from 'react';
import { fetchDataWithRetryAndCache } from '@/api/dataFetcher';
import { createEquipmentDefinitions, type EquipmentDefinitions } from '@/domain/equipment/definitions';
import type { AttachmentDefinition, CraftImprovement, CraftTemplate, ItemDefinition, ItemDescriptor } from '@/types/equipment';
import type { Skill } from '@/types/skill';
import type { Talent } from '@/types/talent';
import {
    ARMOR_API_KEY, ARMOR_CACHE_KEY, CRAFT_IMPROVEMENTS_API_KEY, CRAFT_IMPROVEMENTS_CACHE_KEY, CRAFT_TEMPLATES_API_KEY, CRAFT_TEMPLATES_CACHE_KEY,
    GEAR_API_KEY, GEAR_CACHE_KEY, ITEM_ATTACHMENTS_API_KEY, ITEM_ATTACHMENTS_CACHE_KEY, ITEM_DESCRIPTORS_API_KEY, ITEM_DESCRIPTORS_CACHE_KEY,
    SKILLS_API_KEY, SKILLS_CACHE_KEY, TALENTS_API_KEY, TALENTS_CACHE_KEY, WEAPONS_API_KEY, WEAPONS_CACHE_KEY,
} from './fetcher';

export const loadItemAttachments = () => fetchDataWithRetryAndCache<AttachmentDefinition[]>(ITEM_ATTACHMENTS_API_KEY, ITEM_ATTACHMENTS_CACHE_KEY);

let loaded: EquipmentDefinitions | null = null;

/** Everything about equipment and crafting, loaded together. Fails when any of it can't be loaded. */
export async function loadEquipmentData(): Promise<EquipmentDefinitions> {
    if (loaded) return loaded;
    const [weapons, armor, gear, attachments, descriptors, templates, improvements, skills, talents] = await Promise.all([
        fetchDataWithRetryAndCache<ItemDefinition[]>(WEAPONS_API_KEY, WEAPONS_CACHE_KEY),
        fetchDataWithRetryAndCache<ItemDefinition[]>(ARMOR_API_KEY, ARMOR_CACHE_KEY),
        fetchDataWithRetryAndCache<ItemDefinition[]>(GEAR_API_KEY, GEAR_CACHE_KEY),
        loadItemAttachments(),
        fetchDataWithRetryAndCache<ItemDescriptor[]>(ITEM_DESCRIPTORS_API_KEY, ITEM_DESCRIPTORS_CACHE_KEY),
        fetchDataWithRetryAndCache<CraftTemplate[]>(CRAFT_TEMPLATES_API_KEY, CRAFT_TEMPLATES_CACHE_KEY),
        fetchDataWithRetryAndCache<CraftImprovement[]>(CRAFT_IMPROVEMENTS_API_KEY, CRAFT_IMPROVEMENTS_CACHE_KEY),
        fetchDataWithRetryAndCache<Skill[]>(SKILLS_API_KEY, SKILLS_CACHE_KEY),
        fetchDataWithRetryAndCache<Talent[]>(TALENTS_API_KEY, TALENTS_CACHE_KEY),
    ]);
    loaded = createEquipmentDefinitions({ weapons, armor, gear, attachments, descriptors, templates, improvements, skills, talents });
    return loaded;
}

/** Loads nothing while it isn't needed. */
export function useEquipmentData(isNeeded = true) {
    const [data, setData] = useState<EquipmentDefinitions | null>(loaded);
    const [error, setError] = useState<string | null>(null);
    const [attempt, setAttempt] = useState(0);
    useEffect(() => {
        if (!isNeeded) return;
        let cancelled = false;
        setError(null);
        loadEquipmentData().then(
            result => { if (!cancelled) setData(result); },
            (reason: unknown) => { if (!cancelled) setError(reason instanceof Error ? reason.message : 'The game data couldn\'t be loaded.'); },
        );
        return () => { cancelled = true; };
    }, [attempt, isNeeded]);
    const retry = useCallback(() => setAttempt(count => count + 1), []);
    return { data, loading: !data && !error, error, retry };
}
