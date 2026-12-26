import { describe, expect, it } from 'vitest';
import { deriveCharacteristicStats } from '@/domain/character/derivedStats';
import { planEquipmentChange, type EquipmentChange } from '@/domain/equipment/changes';
import { NO_RESULTS } from '@/domain/equipment/crafting';
import { getEncumbrance } from '@/domain/equipment/totals';
import type { Character } from '@/types/character';
import { createDefaultCharacter } from '@/types/defaultCharacter';
import { humanSpecies } from '../../fixtures/character';
import { equipmentDefinitions as definitions } from '../../fixtures/equipment';

const start = (changes: Partial<Character> = {}): Character => ({ ...deriveCharacteristicStats(createDefaultCharacter(), humanSpecies), credits: 1000, ...changes });
const apply = (character: Character, change: EquipmentChange) => {
    const result = planEquipmentChange(character, change, definitions);
    if (!result.ok) throw new Error(result.message);
    return result.character;
};
const refusal = (character: Character, change: EquipmentChange) => planEquipmentChange(character, change, definitions);
const add = (character: Character, kind: 'weapon' | 'armor' | 'gear', key: string, count = 1, price = 0) => apply(character, { type: 'add', kind, key, count, price });
const last = (character: Character) => character.equipment.at(-1)!;
const wear = (character: Character, kind: 'weapon' | 'armor' | 'gear', key: string) => {
    const owner = add(character, kind, key);
    return apply(owner, { type: 'equip', id: last(owner).id, equipped: true });
};

describe('buying and selling', () => {
    it('pays for an item, and gives credits back for selling it', () => {
        const owner = add(start(), 'weapon', 'PISTOL', 1, 400);
        expect(owner).toMatchObject({ credits: 600, equipment: [{ kind: 'weapon', key: 'PISTOL', count: 1, equipped: false, carried: true }] });
        expect(apply(owner, { type: 'remove', id: last(owner).id, count: 1, price: 100 })).toMatchObject({ credits: 700, equipment: [] });
    });

    it('refuses what is too expensive, except in sandbox mode', () => {
        const change: EquipmentChange = { type: 'add', kind: 'armor', key: 'LAMINATE', count: 1, price: 2500 };
        expect(refusal(start(), change)).toMatchObject({ ok: false, code: 'insufficient-credits' });
        expect(apply(start({ unlimitedExperience: true }), change).credits).toBe(-1500);
    });

    it('keeps items with attachments of their own apart, and puts each of those on once', () => {
        const owner = add(start(), 'gear', 'MODPACK', 2);
        expect(owner.equipment).toMatchObject([{ count: 1 }, { count: 1 }]);
        const attach: EquipmentChange = { type: 'attach', id: last(owner).id, key: 'POUCH', price: 0 };
        expect(refusal(apply(owner, attach), attach)).toMatchObject({ ok: false, code: 'no-room' });
        expect(refusal(owner, { ...attach, key: 'HIDDEN' })).toMatchObject({ ok: false, code: 'no-room' });
    });

    it('stacks the same items, but keeps those with hard points apart', () => {
        expect(add(add(start(), 'gear', 'BACKPACK', 2), 'gear', 'BACKPACK').equipment).toMatchObject([{ count: 3 }]);
        expect(add(start(), 'weapon', 'PISTOL', 2).equipment).toMatchObject([{ count: 1 }, { count: 1 }]);
    });

    it.each([0, -1, 1.5, NaN, 1000])('refuses a count of %d', count => {
        expect(refusal(start(), { type: 'add', kind: 'gear', key: 'BACKPACK', count, price: 0 })).toMatchObject({ ok: false, code: 'invalid-change' });
    });

    it.each([-1, 0.5, NaN])('refuses a price of %d', price => {
        expect(refusal(start(), { type: 'add', kind: 'gear', key: 'BACKPACK', count: 1, price })).toMatchObject({ ok: false, code: 'invalid-change' });
    });
});

describe('using equipment', () => {
    it('adds armor to soak and defense, and takes it off again', () => {
        const worn = wear(start(), 'armor', 'LAMINATE');
        expect(worn).toMatchObject({ soak: 4, defense: { melee: 1, ranged: 1 } });
        expect(apply(worn, { type: 'equip', id: last(worn).id, equipped: false })).toMatchObject({ soak: 2, defense: { melee: 0, ranged: 0 } });
    });

    it('wears one suit of armor at a time', () => {
        expect(wear(wear(start(), 'armor', 'PADDED'), 'armor', 'LAMINATE').equipment.map(item => item.equipped)).toEqual([false, true]);
    });

    it('wears something without soak together with a suit, and uses the best defense', () => {
        const worn = wear(wear(start(), 'armor', 'LAMINATE'), 'armor', 'DEFLECTOR');
        expect(worn).toMatchObject({ soak: 4, defense: { melee: 2, ranged: 2 }, equipment: [{ equipped: true }, { equipped: true }] });
        expect(wear(worn, 'armor', 'PADDED').equipment.map(item => item.equipped)).toEqual([false, true, true]);
    });

    it('sets no limit on weapons, because of extra arms and mounted weapons', () => {
        const armed = ['PISTOL', 'PISTOL', 'CLUB', 'PISTOL'].reduce((character, key) => wear(character, 'weapon', key), start());
        expect(armed.equipment.every(item => item.equipped)).toBe(true);
    });

    it('raises a characteristic with cybernetics, and soak with that Brawn', () => {
        const better = wear(start(), 'gear', 'LEGS');
        expect(better.characteristics.brawn).toMatchObject({ total: 3, cybernetics: 1 });
        expect(better).toMatchObject({ soak: 3, skills: [{ key: 'ATHL', rank: { cyberRanks: 1 } }] });
        expect(wear(better, 'gear', 'GLOVES').skills[0].rank).toEqual({ cyberRanks: 1, gearRanks: 1 });
        const without = apply(better, { type: 'remove', id: last(better).id, count: 1, price: 0 });
        expect(without.characteristics.brawn.total).toBe(2);
        expect(without.skills[0].rank).toEqual({});
    });

    it('leaves what talents gave an imported character, and stops defense at 4', () => {
        const imported = start({ soak: 5, defense: { melee: 4, ranged: 3 } });
        const worn = wear(imported, 'armor', 'LAMINATE');
        expect(worn).toMatchObject({ soak: 7, defense: { melee: 4, ranged: 4 } });
        expect(apply(worn, { type: 'equip', id: last(worn).id, equipped: false })).toMatchObject({ soak: 5, defense: { melee: 4, ranged: 3 } });
    });

    it('counts what is carried, and less for worn armor', () => {
        const owner = add(add(start(), 'armor', 'LAMINATE'), 'weapon', 'CLUB', 2);
        expect(getEncumbrance(owner, definitions, humanSpecies)).toEqual({ carried: 8, threshold: 7 });
        const worn = apply(owner, { type: 'equip', id: owner.equipment[0].id, equipped: true });
        const left = apply(worn, { type: 'carry', id: last(worn).id, carried: false });
        expect(getEncumbrance(wear(left, 'gear', 'BACKPACK'), definitions, humanSpecies)).toEqual({ carried: 1, threshold: 11 });
    });
});

describe('attachments', () => {
    it('installs an attachment and its mods, up to their number', () => {
        let owner = add(start(), 'weapon', 'PISTOL');
        const { id } = last(owner);
        owner = apply(owner, { type: 'attach', id, key: 'MODULE', price: 500 });
        owner = apply(owner, { type: 'mod', id, attachment: 0, mod: 0, installed: 1, failed: 1, price: 100 });
        expect(owner).toMatchObject({ credits: 400, equipment: [{ attachments: [{ key: 'MODULE', mods: [{ index: 0, installed: 1, failed: 1 }] }] }] });
        expect(refusal(owner, { type: 'mod', id, attachment: 0, mod: 0, installed: 2, failed: 1, price: 100 })).toMatchObject({ ok: false });
        expect(refusal(owner, { type: 'attach', id, key: 'BIG', price: 0 })).toMatchObject({ ok: false, code: 'no-room' });
        expect(apply(owner, { type: 'detach', id, index: 0, price: 600 })).toMatchObject({ credits: 1000, equipment: [{ attachments: [] }] });
    });
});

describe('crafting', () => {
    const crafted = { templateKey: 'TOOL', skillKey: 'ATHL', results: NO_RESULTS, effects: [{ key: 'TWICE', count: 1 }, { key: 'SCHEMATIC', count: 1 }] };

    it('makes the item, its copies and the schematic', () => {
        const maker = apply(start(), { type: 'craft', crafted, name: ' My tool ', price: 50 });
        expect(maker).toMatchObject({ credits: 950, schematics: [{ templateKey: 'TOOL', level: 1 }], equipment: [{ kind: 'gear', key: '', name: 'My tool', crafted }, { name: 'My tool' }] });
    });

    it('changes an item without making it again', () => {
        const maker = apply(start(), { type: 'craft', crafted, name: 'My tool', price: 50 });
        const { id } = maker.equipment[0];
        const changed = apply(maker, { type: 'craft', crafted: { ...crafted, effects: [] }, name: 'Plain', price: 0, replaces: id });
        expect(changed.equipment).toMatchObject([{ id, name: 'Plain', crafted: { effects: [] } }, { name: 'My tool' }]);
        expect(changed.schematics).toEqual(maker.schematics);
    });
});

describe('crystals', () => {
    const withHilt = () => apply(start(), { type: 'craft', name: '', price: 0, crafted: { templateKey: 'HILT', effects: [], results: NO_RESULTS } });

    it('go in only when the character has one, and one of a stack at a time', () => {
        const owner = withHilt();
        const { id } = last(owner);
        const attach: EquipmentChange = { type: 'attach', id, key: 'CRYSTAL', price: 0 };
        expect(refusal(owner, attach)).toMatchObject({ ok: false, message: 'You don\'t have this crystal.' });
        const armed = apply(add(owner, 'gear', 'CRYSTAL', 2), attach);
        expect(armed.equipment).toMatchObject([{ id, attachments: [{ key: 'CRYSTAL' }] }, { key: 'CRYSTAL', count: 1 }]);
        expect(refusal(armed, attach)).toMatchObject({ ok: false, code: 'no-room' });
        expect(apply(armed, { type: 'detach', id, index: 0, price: 0 }).equipment).toMatchObject([{ id, attachments: [] }, { key: 'CRYSTAL', count: 2 }]);
    });

    it('don\'t go in a blaster, also when the data doesn\'t say what they\'re for', () => {
        const owner = add(add(start(), 'gear', 'CRACKED'), 'weapon', 'PISTOL');
        expect(refusal(owner, { type: 'attach', id: last(owner).id, key: 'CRACKED', price: 0 })).toMatchObject({ ok: false, message: 'This attachment doesn\'t suit the item.' });
    });
});
