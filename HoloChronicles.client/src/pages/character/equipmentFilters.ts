import type { EquipmentDefinitions } from '@/domain/equipment/definitions';
import { getArmorStats, getHardPoints, getItemEncumbrance, getWeaponStats, NO_PARTS, rangeName, RANGES } from '@/domain/equipment/itemStats';
import { optionsFrom, type FilterGroup } from '@/lib/filters';
import { bookFilterGroup } from '@/lib/officialBooks';
import type { ItemDefinition, ItemKind } from '@/types/equipment';

export const ITEM_FEATURES = {
    affordable: 'Within your credits',
    restricted: 'Restricted',
    unrestricted: 'Not restricted',
} as const;

const RARITIES = 10;
/** A scale longer than this gets fields to type in, because a slider can't be set precisely on it. */
const LONGEST_SLIDER = 30;

/** What the character changes about the filters. */
export interface FilterCharacter {
    credits: number;
    brawn: number;
    forceRating: number;
}

/** The filters of one list of items, built from the data so every chip matches at least one of them. */
export function equipmentFilterGroups(kind: ItemKind, items: readonly ItemDefinition[], definitions: EquipmentDefinitions, { credits, brawn, forceRating }: FilterCharacter): FilterGroup<ItemDefinition>[] {
    const type = (item: ItemDefinition) => item.type ? [item.type] : [];
    const categories = (item: ItemDefinition) => item.categories ?? [];
    const skill = (item: ItemDefinition) => item.skillKey ? [item.skillKey] : [];
    const range = (item: ItemDefinition) => RANGES.includes(item.rangeValue as typeof RANGES[number]) ? [item.rangeValue!] : [];
    const qualities = (item: ItemDefinition) => (item.qualities ?? []).flatMap(quality => quality.key ? [quality.key] : []);
    const features = (item: ItemDefinition) => [
        ...((item.price ?? 0) <= credits ? [ITEM_FEATURES.affordable] : []),
        item.restricted ? ITEM_FEATURES.restricted : ITEM_FEATURES.unrestricted,
    ];
    const rarity = (item: ItemDefinition) => [String(item.rarity ?? 0)];
    const group = (key: string, label: string, values: (item: ItemDefinition) => string[], name?: (value: string) => string,
        compare?: (a: string, b: string) => number): FilterGroup<ItemDefinition> => ({ key, label, values, options: optionsFrom(items, values, name, compare) });
    const inOrder = (order: readonly string[]) => (a: string, b: string) => order.indexOf(a) - order.indexOf(b);

    // The same numbers as in the list, so with what an item's own mods change.
    const weapons = new Map(kind === 'weapon' ? items.map(item => [item, getWeaponStats(item, NO_PARTS, definitions)]) : []);
    const armor = new Map(kind === 'armor' ? items.map(item => [item, getArmorStats(item, NO_PARTS, definitions, forceRating)]) : []);
    /** An item without this number, such as a price, only shows while there's no limit on it. */
    const numbers = (key: string, label: string, read: (item: ItemDefinition) => readonly (number | null | undefined)[], hint?: string): FilterGroup<ItemDefinition>[] => {
        const known = new Map(items.map(item => [item, read(item).filter(value => value !== null && value !== undefined)]));
        const all = [...known.values()].flat();
        const min = Math.min(...all), max = Math.max(...all);
        if (all.length === 0 || min === max) return [];
        const fields = max - min > LONGEST_SLIDER;
        return [{ key, label, section: 'Price and stats', options: [], values: () => [], range: { min: fields ? Math.min(0, min) : min, max, step: 1, fields, hint, numbers: item => known.get(item) ?? [] } }];
    };

    return [
        ...numbers('price', 'Price', item => [item.price], 'Items without a price are left out'),
        ...(kind === 'weapon' ? [
            ...numbers('damage', 'Damage', item => {
                const { damage, addsBrawn } = weapons.get(item)!;
                return [damage === null || !addsBrawn ? damage ?? 0 : damage + brawn];
            }, `Includes your Brawn of ${brawn} where a weapon adds it. 0 is for weapons without damage`),
            ...numbers('crit', 'Critical rating', item => [weapons.get(item)!.crit ?? 0], 'Lower is better. 0 is for weapons without one'),
        ] : []),
        ...(kind === 'armor' ? [
            ...numbers('soak', 'Soak', item => [armor.get(item)!.soak]),
            ...numbers('defense', 'Defense', item => [armor.get(item)!.melee, armor.get(item)!.ranged]),
        ] : []),
        ...numbers('encumbrance', 'Encumbrance', item => [getItemEncumbrance(item, NO_PARTS, definitions)]),
        ...(kind === 'gear' ? [] : numbers('hardPoints', 'Hard points', item => [getHardPoints(item, NO_PARTS, definitions).total])),
        bookFilterGroup(items),
        ...(kind === 'weapon' ? [
            group('skill', 'Skill', skill, key => definitions.skills.get(key)?.name ?? key),
            group('range', 'Range', range, rangeName, inOrder(RANGES)),
            group('qualities', 'Qualities', qualities, key => definitions.descriptors.get(key)?.name.replace(/ Quality$/, '') ?? key),
        ] : []),
        ...(kind === 'armor' ? [] : [group('type', 'Type', type)]),
        ...(kind === 'gear' ? [] : [group('categories', 'Categories', categories)]),
        group('features', 'Features', features, undefined, inOrder(Object.values(ITEM_FEATURES))),
        {
            ...group('rarity', 'Rarity', rarity, undefined, (a, b) => Number(a) - Number(b)), layout: 'row',
            range: { min: 0, max: RARITIES, step: 1, numbers: item => [item.rarity ?? 0] },
        },
    ];
}
