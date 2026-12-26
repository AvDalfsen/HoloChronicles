import { describe, expect, it } from 'vitest';
import { buildCraftedItem, getCraftingBalance, getCraftingChecks, getEffectChoice, getEffectLimit, NO_RESULTS } from '@/domain/equipment/crafting';
import type { CraftedEffect, CraftedItem } from '@/types/equipment';
import { equipmentDefinitions as definitions } from '../../fixtures/equipment';

const craft = (templateKey: string, effects: CraftedEffect[], more: Partial<CraftedItem> = {}) =>
    buildCraftedItem({ templateKey, effects, results: NO_RESULTS, ...more }, definitions)!;

describe('the balance of a crafting check', () => {
    const balance = (effects: CraftedEffect[], results = {}) => getCraftingBalance(effects, { ...NO_RESULTS, ...results }, definitions);

    it('pays with advantage first, and keeps the Triumph', () => {
        expect(balance([{ key: 'CUSTOM', count: 1 }], { advantage: 3, triumph: 1 })).toMatchObject({ overspent: false, left: { advantage: 0, triumph: 1 } });
    });

    it('spreads what doesn\'t fit in one kind of symbol over both', () => {
        const picked = [{ key: 'LIGHT', count: 1 }, { key: 'SCHEMATIC', count: 1 }];
        expect(balance(picked, { advantage: 2, triumph: 1 })).toMatchObject({ overspent: false, left: { advantage: 1, triumph: 0 } });
    });

    it('says how much is spent too much', () => {
        expect(balance([{ key: 'CUSTOM', count: 1 }], { advantage: 1 })).toMatchObject({ overspent: true, left: { advantage: -2 } });
    });

    it('pays flaws with threat and Despair', () => {
        expect(balance([{ key: 'HEAVY', count: 2 }], { advantage: -1, despair: 1 })).toMatchObject({ overspent: false, left: { threat: 0, despair: 0 } });
        expect(balance([{ key: 'HEAVY', count: 1 }], { advantage: 4 })).toMatchObject({ overspent: true, left: { advantage: 4, threat: -1 } });
    });
});

describe('a crafted item', () => {
    it('gets the numbers of its template with the effects', () => {
        const { kind, definition, cost, copies } = craft('HILT', [{ key: 'CUSTOM', count: 1 }, { key: 'HEAVY', count: 2 }]);
        expect({ kind, cost, copies }).toEqual({ kind: 'weapon', cost: 100, copies: 1 });
        expect(definition).toMatchObject({ name: 'Standard Hilt', hp: 6, encumbrance: 3, price: 100, rarity: 4 });
    });

    it('doesn\'t weigh less than 1 after making it lighter', () => {
        expect(craft('TOOL', [{ key: 'LIGHT', count: 5 }]).definition.encumbrance).toBe(1);
    });

    it('knows about effects on the making itself, without putting them on the item', () => {
        const effects = [{ key: 'CHEAP', count: 1 }, { key: 'SCHEMATIC', count: 1 }, { key: 'TWICE', count: 1 }];
        const result = craft('TOOL', effects, { skillKey: 'ATHL' });
        expect(result).toMatchObject({ cost: 25, copies: 2, schematicLevels: 1 });
        expect(result.definition.baseMods).toEqual([{ miscDesc: 'Counts as tools for Athletics checks.' }]);
    });

    it('describes an effect that has no number, with what was picked', () => {
        expect(getEffectChoice(definitions.improvements.get('SPECIAL')!, definitions)).toMatchObject({ type: 'skill', skills: [{ key: 'ATHL' }, { key: 'MECH' }] });
        expect(craft('TOOL', [{ key: 'SPECIAL', count: 1, choice: 'MECH' }]).definition.baseMods!.at(-1)!.miscDesc).toBe('[B]Specialist[b] (Mechanics). Add [BO] to one skill.');
    });

    it('limits how often an effect can be picked', () => {
        const limit = (key: string) => getEffectLimit(definitions.improvements.get(key)!, definitions);
        expect([limit('CUSTOM'), limit('SPECIAL'), limit('HEAVY')]).toEqual([1, 1, 20]);
    });

    it('gets easier with a schematic, down to no difficulty', () => {
        const check = (level: number) => getCraftingChecks(definitions.templates.get('HILT')!, [{ templateKey: 'HILT', level }])[0].difficulty;
        expect([check(0), check(1), check(5)]).toEqual([2, 1, 0]);
    });

    it('is nothing without its template', () => {
        expect(craft('GONE', [])).toBeNull();
    });
});
