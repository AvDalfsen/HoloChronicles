import type { EquipmentDefinitions } from '@/domain/equipment/definitions';
import { rangeName, RANGES } from '@/domain/equipment/itemStats';
import { optionsFrom, type FilterGroup } from '@/lib/filters';
import { bookFilterGroup } from '@/lib/officialBooks';
import type { ItemDefinition, ItemKind } from '@/types/equipment';

export const ITEM_FEATURES = {
    affordable: 'Within your credits',
    restricted: 'Restricted',
    unrestricted: 'Not restricted',
    hardPoints: 'Has hard points',
} as const;

const RARITIES = 10;

/** The filters of one list of items, built from the data so every chip matches at least one of them. */
export function equipmentFilterGroups(kind: ItemKind, items: readonly ItemDefinition[], definitions: EquipmentDefinitions, credits: number): FilterGroup<ItemDefinition>[] {
    const type = (item: ItemDefinition) => item.type ? [item.type] : [];
    const categories = (item: ItemDefinition) => item.categories ?? [];
    const skill = (item: ItemDefinition) => item.skillKey ? [item.skillKey] : [];
    const range = (item: ItemDefinition) => RANGES.includes(item.rangeValue as typeof RANGES[number]) ? [item.rangeValue!] : [];
    const qualities = (item: ItemDefinition) => (item.qualities ?? []).flatMap(quality => quality.key ? [quality.key] : []);
    const features = (item: ItemDefinition) => [
        ...((item.price ?? 0) <= credits ? [ITEM_FEATURES.affordable] : []),
        item.restricted ? ITEM_FEATURES.restricted : ITEM_FEATURES.unrestricted,
        ...(item.hp ? [ITEM_FEATURES.hardPoints] : []),
    ];
    const rarity = (item: ItemDefinition) => [String(item.rarity ?? 0)];
    const group = (key: string, label: string, values: (item: ItemDefinition) => string[], name?: (value: string) => string,
        compare?: (a: string, b: string) => number): FilterGroup<ItemDefinition> => ({ key, label, values, options: optionsFrom(items, values, name, compare) });
    const inOrder = (order: readonly string[]) => (a: string, b: string) => order.indexOf(a) - order.indexOf(b);

    return [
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
