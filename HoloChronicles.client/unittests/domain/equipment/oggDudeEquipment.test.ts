import { describe, expect, it } from 'vitest';
import { readOggDudeFile, writeOggDudeFile, type OggDudeDefinitions } from '@/domain/character/oggDudeFile';
import { readCharacter } from '@/domain/character/validation';
import type { Character } from '@/types/character';
import { humanSpecies, skillDefinitions } from '../../fixtures/character';
import { equipmentDefinitions, equipmentLists } from '../../fixtures/equipment';

const definitions: OggDudeDefinitions = { ...skillDefinitions, species: [humanSpecies], talents: [], equipment: equipmentDefinitions };
const mod = (key: string, count: number) => `<Mod><Key>${key}</Key><Count>${count}</Count></Mod>`;
const FILE = `<Character>
  <Characteristics><CharCharacteristic><Key>BR</Key><Rank><SpeciesRanks>2</SpeciesRanks><CyberRanks>1</CyberRanks></Rank></CharCharacteristic></Characteristics>
  <Attributes><SoakValue><StartingRanks>3</StartingRanks><PurchasedRanks>2</PurchasedRanks></SoakValue></Attributes>
  <Species><SpeciesKey>HUMAN</SpeciesKey></Species><Credits>300</Credits>
  <Weapons>
    <CharWeapon><ItemKey>UNARMED</ItemKey><Key>UNARMED</Key><Innate>true</Innate></CharWeapon>
    <CharWeapon><ItemKey>PISTOL</ItemKey><Key>w1</Key><Equipped>true</Equipped><Held>true</Held><Count>1</Count><Rename>Old friend</Rename><Damaged>2</Damaged>
      <PurchasedAttachments><CharItemAttachment><AttachKey>MODULE</AttachKey><PurchasedMods>${mod('DAMADD', 1)}</PurchasedMods>
        <FailedMods><Item><Key>DAMADD_1_</Key><Value>true</Value></Item></FailedMods></CharItemAttachment></PurchasedAttachments></CharWeapon>
    <CharWeapon><Key>w2</Key><CustomWeap><Name>Odd gun</Name><SkillKey>RANGLT</SkillKey><Damage>4</Damage><Crit>4</Crit><RangeValue>wrShort</RangeValue>
      <Qualities>${mod('PIERCE', 2)}</Qualities></CustomWeap></CharWeapon>
  </Weapons>
  <Armor><CharArmor><ItemKey>PADDED</ItemKey><Key>a1</Key><Equipped>true</Equipped></CharArmor></Armor>
  <Gear><CharGear><ItemKey>LEGS</ItemKey><Key>g1</Key><Equipped>true</Equipped></CharGear></Gear>
  <Schematics><CharSchematic><TemplateKey>TOOL</TemplateKey><Level>1</Level></CharSchematic></Schematics>
</Character>`;

const read = (xml: string) => {
    const file = readOggDudeFile(xml, [], equipmentLists.attachments)!;
    const result = readCharacter(JSON.parse(JSON.stringify(file.character)));
    if (!result.ok) throw new Error(result.message);
    return { character: result.character, rest: file.rest };
};
const write = (character: Character, imported?: string) => writeOggDudeFile(character, definitions, { imported, fileName: 'New.xml', key: 'new' });
const xmlOf = (text: string) => new DOMParser().parseFromString(text, 'text/xml').documentElement;

describe('equipment in OggDude files', () => {
    it('reads items, their attachments and mods, and what they add', () => {
        const { character } = read(FILE);
        expect(character.equipment).toMatchObject([
            { id: 'w1', kind: 'weapon', key: 'PISTOL', name: 'Old friend', equipped: true, attachments: [{ key: 'MODULE', mods: [{ index: 0, installed: 1, failed: 1 }] }] },
            { id: 'w2', kind: 'weapon', custom: { name: 'Odd gun', damage: 4, qualities: [{ key: 'PIERCE', count: 2 }] } },
            { id: 'a1', kind: 'armor', equipped: true, carried: true }, { id: 'g1', kind: 'gear' },
        ]);
        expect(character).toMatchObject({ soak: 5, equipmentStats: { soak: 2 }, schematics: [{ templateKey: 'TOOL', level: 1 }] });
    });

    it('gives the same equipment back, with what the app doesn\'t know', () => {
        const { character, rest } = read(FILE);
        const written = write(character, rest);
        expect(read(written).character.equipment).toEqual(character.equipment);
        const weapons = xmlOf(written).querySelector('Weapons')!;
        expect(weapons.children).toHaveLength(3);
        expect(weapons.querySelector('Damaged')?.textContent).toBe('2');
        expect(weapons.querySelector('Innate')?.textContent).toBe('true');
    });

    it('takes sold items out, and adds new ones', () => {
        const { character, rest } = read(FILE);
        const [pistol] = character.equipment;
        const rope = { id: 'new', kind: 'gear' as const, key: 'BACKPACK', count: 2, equipped: false, carried: true, attachments: [] };
        expect(read(write({ ...character, equipment: [pistol, rope] }, rest)).character.equipment).toEqual([pistol, rope]);
    });

    it('writes a crafted item as a whole item for OggDude, and remembers how it was made', () => {
        const { character } = read(FILE);
        const crafted = { templateKey: 'HILT', effects: [{ key: 'CUSTOM', count: 1 }], results: { advantage: 3, triumph: 0, despair: 0, light: 0, dark: 0 } };
        const hilt = { id: 'h1', kind: 'weapon' as const, key: '', name: 'Mine', count: 1, equipped: false, carried: true, crafted, attachments: [{ key: 'CRYSTAL', mods: [] }] };
        const written = write({ ...character, equipment: [hilt] });
        expect(read(written).character.equipment).toEqual([hilt]);
        const custom = xmlOf(written).querySelector('CustomWeap')!;
        expect([custom.querySelector('Name')?.textContent, custom.querySelector('HP')?.textContent]).toEqual(['Standard Hilt', '6']);
    });

    it('writes a loose crystal as a whole item for OggDude, and remembers which one it is', () => {
        const { character } = read(FILE);
        const crystal = { id: 'c1', kind: 'gear' as const, key: 'CRYSTAL', count: 2, equipped: false, carried: true, attachments: [] };
        const written = write({ ...character, equipment: [crystal] });
        expect(read(written).character.equipment).toEqual([crystal]);
        const element = xmlOf(written).querySelector('CharGear')!;
        expect([element.querySelector('ItemKey')?.textContent, element.querySelector('CustomGear > Name')?.textContent]).toEqual(['', 'Ilum Crystal']);
    });

    it('leaves the equipment alone of a character that never read it', () => {
        const { character, rest } = read(FILE);
        const { equipmentStats: _, ...old } = character;
        expect(read(write({ ...old, equipment: [] }, rest)).character.equipment).toHaveLength(4);
    });

    it.each(['not json', '{}', '{"templateKey":"HILT","effects":5}'])('survives a damaged record of how something was made: %s', data => {
        const xml = FILE.replace('</Character>', `<HoloChronicles><Crafted><Item><Key>w2</Key><Data>${data}</Data></Item></Crafted></HoloChronicles></Character>`);
        const file = readOggDudeFile(xml, [], equipmentLists.attachments)!;
        const result = readCharacter(JSON.parse(JSON.stringify(file.character)));
        expect(result.ok && result.character.equipment.find(item => item.id === 'w2')?.custom?.name).toBe('Odd gun');
    });
});
