import { describe, expect, it } from 'vitest';
import { matchesFilters, setRange, type FilterState } from '@/lib/filters';
import { equipmentFilterGroups } from '@/pages/character/equipmentFilters';
import type { ItemKind } from '@/types/equipment';
import { equipmentDefinitions as definitions } from '../../fixtures/equipment';

const NO_LIMIT = Infinity;
const filter = (kind: ItemKind, key: string, range: [number, number], brawn = 2) => {
    const items = [...definitions.items[kind].values()];
    const groups = equipmentFilterGroups(kind, items, definitions, { credits: 0, brawn, forceRating: 0 }).filter(group => group.key !== 'source');
    const group = groups.find(group => group.key === key)!;
    const state: FilterState = setRange({}, group, range);
    return { group, state, names: items.filter(item => matchesFilters(item, groups.filter(({ selectAll }) => !selectAll), state)).map(item => item.name).sort() };
};

describe('the number filters of the shop', () => {
    it('leaves out what has no price once there is a limit on it', () => {
        expect(filter('gear', 'price', [0, 100]).names).toEqual(['Backpack', 'Climbing Gloves', 'Modular Backpack']);
        expect(filter('gear', 'price', [0, NO_LIMIT]).names).toContain('Cracked Crystal');
    });

    it('counts Brawn in the damage of a weapon that adds it', () => {
        expect(filter('weapon', 'damage', [6, NO_LIMIT]).names).toEqual(['Blaster Pistol']);
        expect(filter('weapon', 'damage', [6, NO_LIMIT], 4).names).toEqual(['Blaster Pistol', 'Club']);
    });

    it('counts a weapon without a critical rating as 0', () => {
        const weapons = new Map([...definitions.items.weapon, ['NET', { key: 'NET', name: 'Net', skillKey: 'MELEE' }]]);
        const groups = equipmentFilterGroups('weapon', [...weapons.values()], definitions, { credits: 0, brawn: 2, forceRating: 0 });
        const crit = groups.find(group => group.key === 'crit')!;
        expect(crit.range?.min).toBe(0);
        const shown = (range: [number, number]) => [...weapons.values()].filter(item => matchesFilters(item, [crit], setRange({}, crit, range))).map(item => item.name);
        expect(shown([0, 0])).toEqual(['Net']);
        expect(shown([1, NO_LIMIT])).not.toContain('Net');
    });

    it('finds armor by soak, defense and hard points', () => {
        expect(filter('armor', 'soak', [1, NO_LIMIT]).names).toEqual(['Laminate', 'Padded Armor']);
        expect(filter('armor', 'defense', [2, NO_LIMIT]).names).toEqual(['Deflector Shield']);
        expect(filter('armor', 'hardPoints', [1, NO_LIMIT]).names).toEqual(['Laminate']);
    });

    it('uses fields for prices and a slider for a short scale', () => {
        expect(filter('armor', 'price', [0, 1]).group.range?.fields).toBe(true);
        expect(filter('armor', 'soak', [0, 1]).group.range?.fields).toBe(false);
    });
});
