import { describe, expect, it } from 'vitest';
import { deriveCharacteristicStats } from '@/domain/character/derivedStats';
import { planEquipmentChange } from '@/domain/equipment/changes';
import { getImplants, getWeaponMounts, groupInventory } from '@/domain/equipment/loadout';
import type { Character } from '@/types/character';
import { createDefaultCharacter } from '@/types/defaultCharacter';
import type { ItemKind, OwnedItem } from '@/types/equipment';
import { humanSpecies } from '../../fixtures/character';
import { equipmentDefinitions as definitions } from '../../fixtures/equipment';

const wear = (items: [ItemKind, string][]): Character => items.reduce((character, [kind, key]) => {
    const added = planEquipmentChange(character, { type: 'add', kind, key, count: 1, price: 0 }, definitions);
    if (!added.ok) throw new Error(added.message);
    const worn = planEquipmentChange(added.character, { type: 'equip', id: added.character.equipment.at(-1)!.id, equipped: true }, definitions);
    if (!worn.ok) throw new Error(worn.message);
    return worn.character;
}, deriveCharacteristicStats(createDefaultCharacter(), humanSpecies));

it('groups what the character has by how it is used', () => {
    const { equipment } = wear([['gear', 'BACKPACK'], ['gear', 'LEGS'], ['armor', 'PADDED'], ['weapon', 'CLUB'], ['weapon', 'PISTOL'], ['gear', 'GLOVES']]);
    const items: OwnedItem[] = equipment.map((item, index) => index === 4 ? { ...item, equipped: false } : index === 5 ? { ...item, equipped: false, carried: false } : item);
    expect(groupInventory(items, definitions).map(({ key, items }) => [key, items.map(item => item.key)])).toEqual([
        ['weapons', ['CLUB']], ['armor', ['PADDED']], ['implants', ['LEGS']], ['gear', ['BACKPACK']], ['stowed', ['PISTOL']], ['left', ['GLOVES']],
    ]);
});

describe('the limit on implants', () => {
    it('is Brawn, and implants can raise it or not count', () => {
        expect(getImplants(wear([]), definitions, humanSpecies)).toEqual({ used: 0, limit: 2 });
        expect(getImplants(wear([['gear', 'SLOTS'], ['gear', 'LEGS']]), definitions, humanSpecies)).toEqual({ used: 1, limit: 5 });
    });

    it('is 6 for a droid, and some species have more', () => {
        expect(getImplants(wear([]), definitions, { ...humanSpecies, key: 'DROID' }).limit).toBe(6);
        expect(getImplants(wear([]), definitions, { ...humanSpecies, cyberneticsAdjust: 3 }).limit).toBe(5);
    });
});

it('knows what the worn armor can mount', () => {
    const character = wear([['armor', 'LAMINATE']]);
    const armor = character.equipment[0];
    const mounted = planEquipmentChange(character, { type: 'attach', id: armor.id, key: 'MOUNTING', price: 0 }, definitions);
    if (!mounted.ok) throw new Error(mounted.message);
    expect(getWeaponMounts(mounted.character, definitions)).toEqual(['Mount 1 weapon up to encumbrance 3']);
    expect(getWeaponMounts({ ...mounted.character, equipment: [{ ...armor, equipped: false }] }, definitions)).toEqual([]);
});
