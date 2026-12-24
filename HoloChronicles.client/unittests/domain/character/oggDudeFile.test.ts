import { describe, expect, it } from 'vitest';
import { deriveCharacteristicStats, recalculateTotalCharacteristic } from '@/domain/character/derivedStats';
import { readOggDudeFile, writeOggDudeFile, type OggDudeDefinitions } from '@/domain/character/oggDudeFile';
import { readCharacter } from '@/domain/character/validation';
import type { Character } from '@/types/character';
import { createDefaultCharacter } from '@/types/defaultCharacter';
import { humanSpecies, skillDefinitions } from '../../fixtures/character';

const link = { up: false, down: true, left: false, right: false };
const definitions = {
    ...skillDefinitions,
    species: [{ ...humanSpecies, optionChoices: [{ key: 'CHOICE', options: [
        { key: 'FIRST', skillModifiers: [{ key: 'ATHL', rankStart: 1 }] },
        { key: 'SECOND', talentModifiers: [{ key: 'GRIT', rankAdd: 1 }] },
    ] }] }],
    specializations: [{ ...skillDefinitions.specializations[0], key: 'TECH', name: 'Tech', talentRows: [
        { cost: 5, talents: ['ONCE', 'GRIT'], directions: [link, link] }, { cost: 10, talents: ['ONCE', 'DEDI'], directions: [link, link] }] }],
    talents: [{ key: 'ONCE', ranked: false }, { key: 'GRIT', ranked: true }, { key: 'DEDI', ranked: true }],
} as unknown as OggDudeDefinitions;

const talent = (key: string, row: number, col: number, more = '') => `<CharTalent><Key>${key}</Key><Col>${col}</Col><Row>${row}</Row>${more}</CharTalent>`;
const BOUGHT = '<Purchased>true</Purchased>';
const FILE = `\uFEFF<?xml version="1.0"?>
<Character>
  <LastChanged>2024-05-30T13:24:35</LastChanged><Key>original-key</Key>
  <Description><CharName>Vex &amp; co</CharName><PlayerName>Someone</PlayerName><GenderValue>cdgFemale</GenderValue><Gender>Female</Gender></Description>
  <Characteristics>
    <CharCharacteristic><Key>BR</Key><Rank><SpeciesRanks>2</SpeciesRanks><PurchasedRanks>1</PurchasedRanks><CyberRanks>1</CyberRanks></Rank></CharCharacteristic>
    <CharCharacteristic><Key>INT</Key><Rank><SpeciesRanks>3</SpeciesRanks><TalentRanks>1</TalentRanks></Rank></CharCharacteristic>
  </Characteristics>
  <Motivations><CharMotivation><Key>0</Key><Name>Quest</Name></CharMotivation></Motivations>
  <Specializations><CharSpecialization><Key>TECH</Key><Name>Tech</Name><isStartingSpec>true</isStartingSpec><isCareerSpec>true</isCareerSpec>
    <Talents>${talent('ONCE', 0, 0, BOUGHT)}${talent('GRIT', 0, 1)}${talent('ONCE', 1, 0, BOUGHT)}${talent('DEDI', 1, 1,
        BOUGHT + '<BonusChars><BonusChar><CharKey>INT</CharKey><Bonus>1</Bonus></BonusChar></BonusChars>')}</Talents></CharSpecialization></Specializations>
  <Skills>
    <CharSkill><Key>ATHL</Key><Rank><CareerRanks>2</CareerRanks><PurchasedRanks>1</PurchasedRanks></Rank><isCareer>true</isCareer></CharSkill>
    <CharSkill><Key>STEALTH</Key><Rank><PurchasedRanks>2</PurchasedRanks><NonCareerRanks>1</NonCareerRanks></Rank></CharSkill>
  </Skills>
  <Experience><ExperienceRanks><StartingRanks>10</StartingRanks><SpeciesRanks>110</SpeciesRanks></ExperienceRanks><UsedExperience>90</UsedExperience></Experience>
  <Attributes><SoakValue><StartingRanks>3</StartingRanks></SoakValue><StrainThreshold><StartingRanks>2</StartingRanks><SpeciesRanks>10</SpeciesRanks></StrainThreshold>
    <WoundThreshold><StartingRanks>3</StartingRanks><SpeciesRanks>10</SpeciesRanks><TalentRanks>2</TalentRanks></WoundThreshold>
    <ForceRating><TalentRanks>1</TalentRanks></ForceRating></Attributes>
  <Species><SpeciesKey>HUMAN</SpeciesKey><SubSpeciesKey /><SelectedOptions><CharOption><ChoiceKey>CHOICE</ChoiceKey><OptionKey>FIRST</OptionKey></CharOption></SelectedOptions></Species>
  <Career><CareerKey>CAREER</CareerKey><StartingSpecKey>TECH</StartingSpecKey><CareerSkills><Key>ATHL</Key></CareerSkills><CareerSpecSkills><Key>ATHL</Key></CareerSpecSkills></Career>
  <Gear><CharGear><ItemKey>ROPE</ItemKey><Count>2</Count></CharGear></Gear>
  <Story>A long
story</Story><Credits>300</Credits><Portrait>aGVs
bG8=</Portrait>
</Character>`;

const read = (xml: string) => {
    const file = readOggDudeFile(xml, definitions.talents)!;
    const result = readCharacter(JSON.parse(JSON.stringify(file.character)));
    if (!result.ok) throw new Error(result.message);
    return { ...file, character: result.character };
};
const write = (character: Character, imported?: string, portrait?: string) =>
    writeOggDudeFile(character, definitions, { imported, portrait, fileName: 'New.xml', key: 'new-key' });
const xmlOf = (text: string) => new DOMParser().parseFromString(text, 'text/xml').documentElement;
const at = (root: Element, path: string) => root.querySelector(path.replaceAll('/', ' > '))?.textContent;

describe('reading a file from OggDude\'s generator', () => {
    it('reads the choices, ranks and XP', () => {
        const { character, portrait } = read(FILE);
        expect(character).toMatchObject({
            name: 'Vex & co', details: { playerName: 'Someone', gender: 'Female' }, background: 'A long\nstory', credits: 300,
            species: 'HUMAN', speciesChoices: { options: [{ choiceKey: 'CHOICE', optionKey: 'FIRST' }] },
            career: 'CAREER', specializations: ['TECH'], xp: 30, forceRating: 1, wounds: { threshold: 15, current: 0 },
            experience: { usedExperience: 90, experienceRanks: { startingRanks: 10, speciesRanks: 110, purchasedRanks: 0 } },
            skills: [
                { key: 'ATHL', rank: { careerRanks: 1, specializationRanks: 1, purchasedRanks: 1 }, isCareer: true },
                { key: 'STEALTH', rank: { purchasedRanks: 2, nonCareerRanks: 1 } },
            ],
        });
        expect(character.characteristics.brawn).toEqual({ total: 4, species: 2, bought: 1, gear: 0, cybernetics: 1 });
        expect(character).not.toHaveProperty('nonCareerSpecializations');
        expect(portrait).toBe('aGVsbG8=');
    });

    it('reads skill ranks from talents, the GM, rewards and gear, and keeps them in the file', () => {
        const file = FILE.replace('<PurchasedRanks>2</PurchasedRanks>', '<TalentRanks>1</TalentRanks><GrantRanks>1</GrantRanks><RewardRanks>1</RewardRanks>'
                + '<AttachRanks>1</AttachRanks><ItemRanks>1</ItemRanks><PurchasedRanks>2</PurchasedRanks>');
        const { character, rest } = read(file);
        expect(character.skills[1].rank).toEqual({ purchasedRanks: 2, nonCareerRanks: 1, talentRanks: 1, grantedRanks: 2, gearRanks: 2 });

        expect(read(write(character, rest)).character.skills.find(skill => skill.key === 'STEALTH')?.rank).toEqual(character.skills[1].rank);
    });

    it('reads bought talents, with the second copy of one without ranks for free', () => {
        const { character } = read(FILE);
        expect(character.talents).toEqual([{ specializationKey: 'TECH', talents: [
            { key: 'ONCE', row: 0, col: 0 }, { key: 'ONCE', row: 1, col: 0, free: true },
            { key: 'DEDI', row: 1, col: 1, bonuses: [{ characteristic: 'intellect', ranks: 1 }] }] }]);
        // Dedication counts for as long as it's bought.
        expect(character.characteristics.intellect.total).toBe(4);
        expect(recalculateTotalCharacteristic({ ...character, talents: [] }, 'intellect')).toBe(3);
        expect(deriveCharacteristicStats(character, humanSpecies).characteristics.intellect.total).toBe(4);
    });

    it('refuses other XML and damaged numbers', () => {
        for (const text of ['<Species />', '<Character />', FILE.slice(0, 900)]) expect(readOggDudeFile(text, [])).toBeNull();
        expect(() => read(FILE.replace('<UsedExperience>90', '<UsedExperience>lots'))).toThrow('experience.usedExperience');
    });
});

describe('writing a file for OggDude\'s generator', () => {
    it('gives back an imported file with everything that the app does not support', () => {
        const { character, rest, portrait } = read(FILE);
        const text = write(character, rest, portrait);
        expect(read(text)).toMatchObject({ character, portrait });
        const root = xmlOf(text);
        for (const [path, value] of Object.entries({ 'Gear/CharGear/ItemKey': 'ROPE', 'Motivations/CharMotivation/Name': 'Quest', Key: 'original-key',
            'Attributes/WoundThreshold/TalentRanks': '2', 'Attributes/ForceRating/TalentRanks': '1', 'Description/GenderValue': 'cdgFemale' })) {
            expect(at(root, path), path).toBe(value);
        }
    });

    it('writes changes over the imported file, and removes what the character no longer has', () => {
        const { character, rest } = read(FILE);
        const root = xmlOf(write({
            ...character, name: 'New name', details: undefined, career: '', specializations: [], talents: [], forceRating: 0,
            speciesChoices: { options: [{ choiceKey: 'CHOICE', optionKey: 'SECOND' }], nonCareerSkills: ['STEALTH'], optionSkills: [] },
            skills: [{ key: 'STEALTH', rank: { speciesRanks: 1 } }],
        }, rest));
        expect(at(root, 'Description/CharName')).toBe('New name');
        expect(at(root, 'Description/PlayerName')).toBeUndefined();
        expect(root.querySelectorAll('CharSpecialization')).toHaveLength(0);
        expect(at(root, 'Attributes/ForceRating/TalentRanks')).toBeUndefined();
        const options = root.querySelector('SelectedOptions')!;
        expect(options.querySelector('OptionKey')?.textContent).toBe('SECOND');
        expect(options.querySelector('TalentModifiers > TalentModifier > RankAdd')?.textContent).toBe('1');
        expect(at(root, 'Species/SpeciesTalents/CharTalent/Key')).toBe('GRIT');
        expect(at(root, 'Species/NonCareerSkills/Key')).toBe('STEALTH');
        expect(at(root, 'Skills/CharSkill/Rank/CareerRanks')).toBeUndefined();
        expect(at(root, 'Gear/CharGear/ItemKey')).toBe('ROPE');
    });

    it('leaves out empty portraits, because OggDude refuses a file that has one', () => {
        const vehicles = '<Vehicles><CharVehicle><Key>0</Key><Portrait /></CharVehicle><CharVehicle><Key>1</Key><Portrait>aGVs</Portrait></CharVehicle></Vehicles>';
        const { character, rest, portrait } = read(FILE.replace('<Gear>', vehicles + '<Gear>'));
        expect(write(createDefaultCharacter('New'))).not.toContain('<Portrait');
        const without = xmlOf(write(character, rest));
        expect(Array.from(without.querySelectorAll('Portrait'), item => item.textContent)).toEqual(['aGVs']);
        expect(without.querySelectorAll('CharVehicle')).toHaveLength(2);
        expect(Array.from(xmlOf(write(character, rest, portrait)).querySelectorAll('Portrait'), item => item.textContent)).toEqual(['aGVs', portrait]);
    });

    it('writes a character of our own, with the whole talent tree and our own fields', () => {
        const character: Character = { ...createDefaultCharacter('Bell\u0007 <b>'), description: 'Short', unlimitedExperience: true, career: 'CAREER', specializations: ['TECH'],
            wounds: { threshold: 12, current: 3 }, talents: [{ specializationKey: 'TECH', talents: [{ key: 'GRIT', row: 0, col: 1 }] }],
            speciesChoices: { options: [], nonCareerSkills: [], optionSkills: [] } };
        const text = write(character);
        const root = xmlOf(text);
        expect(at(root, 'Key')).toBe('new-key');
        // OggDude crashes on a character without these.
        expect(['Class/ClassKey', 'Hook/HookKey', 'Attitude/AttitudeKey'].map(path => at(root, path))).toEqual(['LOW', 'OPP', 'ANCIENTRELIGION']);
        expect(at(root, 'Species/SelectedOptions/CharOption/OptionKey')).toBe('FIRST');
        expect(Array.from(root.querySelectorAll('Talents > CharTalent'), item => item.textContent)).toEqual(['ONCE00', 'GRIT10true', 'ONCE01', 'DEDI11']);
        expect(read(text).character).toMatchObject({ name: 'Bell <b>', description: 'Short', unlimitedExperience: true, wounds: { current: 3 }, talents: character.talents, career: 'CAREER' });
    });
});
