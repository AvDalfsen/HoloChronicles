import { describe, expect, it } from 'vitest';
import { getAttachmentProblem, suitsItem } from '@/domain/equipment/attachments';
import { damageText, getArmorStats, getHardPoints, getItemEncumbrance, getWeaponStats, modText, NO_PARTS } from '@/domain/equipment/itemStats';
import type { ItemDefinition, OwnedAttachment } from '@/types/equipment';
import { equipmentDefinitions as definitions } from '../../fixtures/equipment';

const item = (kind: 'weapon' | 'armor' | 'gear', key: string) => definitions.items[kind].get(key)!;
const attachment = (key: string) => definitions.attachments.get(key)!;
const withParts = (...attachments: OwnedAttachment[]) => ({ attachments });
const armor = (changes: Partial<ItemDefinition>, forceRating = 0) =>
    getArmorStats({ key: 'A', name: 'A', soak: 1, defense: 1, ...changes }, NO_PARTS, definitions, forceRating);

describe('what an item does', () => {
    it('leaves weapons for vehicles out', () => {
        expect([...definitions.items.weapon.keys()]).toEqual(['PISTOL', 'CLUB', 'FANBLADE']);
    });

    it('adds the installed mods of an attachment to a weapon, but not failed ones', () => {
        const parts = withParts({ key: 'MODULE', mods: [{ index: 0, installed: 1, failed: 1 }, { index: 1, installed: 1 }] });
        const stats = getWeaponStats(item('weapon', 'PISTOL'), parts, definitions);
        expect(stats).toMatchObject({ damage: 8, crit: 3, range: 'wrMedium' });
        expect([...stats.qualities]).toEqual([['STUNSETTING', 1], ['PIERCE', 1]]);
        expect(getHardPoints(item('weapon', 'PISTOL'), parts, definitions)).toEqual({ total: 3, used: 1 });
    });

    it('adds Brawn to the damage of a melee weapon', () => {
        const stats = getWeaponStats(item('weapon', 'CLUB'), NO_PARTS, definitions);
        expect([damageText(stats), damageText(stats, 3)]).toEqual(['Br+2', '5']);
    });

    it('gives a hilt damage only with a crystal, and counts one crystal', () => {
        const hilt: ItemDefinition = { key: '', name: 'Hilt', skillKey: 'LTSABER', noMelee: true, hp: 5, categories: ['Lightsaber'] };
        expect(damageText(getWeaponStats(hilt, NO_PARTS, definitions), 3)).toBe('—');
        const crystal = { key: 'CRYSTAL', mods: [] };
        expect(getWeaponStats(hilt, withParts(crystal), definitions)).toMatchObject({ damage: 6, crit: 2 });
        expect(getAttachmentProblem(attachment('CRYSTAL'), 'weapon', hilt, NO_PARTS, definitions)).toBeNull();
        expect(getAttachmentProblem(attachment('CRYSTAL'), 'weapon', hilt, withParts(crystal), definitions)).toContain('another crystal');
    });

    it('makes superior armor better and inferior armor worse', () => {
        expect(armor({ baseMods: [{ key: 'SUPERIOR' }] })).toEqual({ soak: 2, melee: 1, ranged: 1 });
        expect(armor({ baseMods: [{ key: 'INFERIOR' }] })).toEqual({ soak: 1, melee: 0, ranged: 0 });
        expect(armor({ defense: 0, baseMods: [{ key: 'INFERIOR' }] })).toEqual({ soak: 0, melee: 0, ranged: 0 });
    });

    it('gives some defense only to a wearer with a Force rating', () => {
        const baseMods = [{ key: 'DEFADDFORCE', count: 1 }];
        expect([armor({ baseMods }).melee, armor({ baseMods }, 1).melee]).toEqual([1, 2]);
    });

    it('never makes an item weightless with a mod', () => {
        const light = (encumbrance: number) => getItemEncumbrance({ key: 'A', name: 'A', encumbrance, baseMods: [{ key: 'ENCSUB', count: 3 }] }, NO_PARTS, definitions);
        expect([light(5), light(2), light(0)]).toEqual([2, 1, 0]);
    });

    it('says why an attachment can\'t be added', () => {
        const pistol = item('weapon', 'PISTOL');
        expect(suitsItem(attachment('MODULE'), 'weapon', item('weapon', 'CLUB'), NO_PARTS, definitions)).toBe(false);
        expect(suitsItem({ ...attachment('MODULE'), hidden: true }, 'weapon', pistol, NO_PARTS, definitions)).toBe(false);
        expect(getAttachmentProblem(attachment('PLATING'), 'weapon', pistol, NO_PARTS, definitions)).toContain('doesn\'t suit');
        expect(getAttachmentProblem(attachment('BIG'), 'weapon', pistol, withParts({ key: 'MODULE', mods: [] }), definitions)).toBe('It needs 3 hard points, and 2 are left.');
    });

    it('puts mods into words', () => {
        expect(modText({ key: 'DAMADD', count: 2 }, definitions)).toBe('Damage +2');
        expect(modText({ key: 'REMQUALPIERCE' }, definitions)).toBe('Removes the Pierce quality');
        expect(modText({ miscDesc: ' Glows ' }, definitions)).toBe('Glows');
    });
});
