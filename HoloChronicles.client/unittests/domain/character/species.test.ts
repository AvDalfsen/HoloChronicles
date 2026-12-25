import { describe, expect, it } from 'vitest';
import type { Character } from '@/types/character';
import type { Species } from '@/types/species';
import { createDefaultCharacter } from '@/types/defaultCharacter';
import { completeSpecies, getSpeciesSkillGrants, getSpeciesTalents } from '@/domain/character/species';
import { planSpeciesChange, type SpeciesDefinitions } from '@/domain/character/speciesChoices';
import { getFreeSkillAllowance } from '@/domain/character/careerChoices';
import { resolveCareerSkillKeys } from '@/domain/character/careerSkills';
import { planSkillPurchaseChange } from '@/domain/character/skills';
import { humanSpecies, skillDefinitions } from '../../fixtures/character';

const chars = (value: number) => ({ brawn: value, agility: value, intellect: value, cunning: value, willpower: value, presence: value });
const base = (key: string, extra: Partial<Species> = {}): Species => ({
    key, name: key, description: '', startingChars: chars(2), startingAttrs: { experience: 100, woundThreshold: 10, strainThreshold: 10 }, ...extra,
});

const human: Species = { ...humanSpecies, optionChoices: [{ key: 'HUMANAB', name: 'Skills', options: [{ key: 'HUMANABSK', name: 'Non-career skills',
    startingSkillTraining: [{ skillCount: 2, requirement: { nonCareer: true } }] }] }] };
const bothan = base('BOTH', { startingChars: { ...chars(2), brawn: 1, cunning: 3 },
    skillModifiers: [{ key: 'SW', rankStart: 1, rankLimit: 2 }], talentModifiers: [{ key: 'CONV', rankAdd: 1 }] });
const droid = base('DROID', { startingChars: chars(1), startingAttrs: { experience: 175, woundThreshold: 10, strainThreshold: 10 },
    talentModifiers: [{ key: 'ENDUR', rankAdd: 1 }],
    optionChoices: [{ key: 'DROIDAB', name: 'Skills', options: [{ key: 'DROIDABSK', name: 'Career skills', startingSkillTraining: [
        { skillCount: 2, requirement: { career: true } }, { skillCount: 1, requirement: { specialization: true } }] }] }] });
const cerean = base('CEREAN', { skillModifiers: [{ key: 'ATHL', rankStart: 1 }, { key: '', isCareer: true, skillType: 'Knowledge' }] });
const twoOptions = base('TWI', { optionChoices: [{ key: 'TWISK', name: 'Skills', options: [
    { key: 'A', name: 'Stealth', skillModifiers: [{ key: 'STEALTH', rankStart: 1 }] },
    { key: 'B', name: 'Lore', skillModifiers: [{ key: 'LORE', rankStart: 1 }], experience: 10 }] }] });
const withSubs = base('AQUA', { skillModifiers: [{ key: 'BRAWL', rankStart: 1 }], subSpeciesList: [
    { key: 'SUB1', name: 'First', skillModifiers: [{ key: 'ATHL', rankStart: 1 }] },
    { key: 'SUB2', name: 'Second', startingChars: { brawn: 3 }, startingAttrs: { woundThreshold: 12 }, talentModifiers: [{ key: 'TOUGH', rankStart: 2, rankAdd: 1, rankLimit: 2 }] }] });
const anySkill = base('GEO', { optionChoices: [{ key: 'GEOSK', name: 'Skills', options: [{ key: 'GEOSKOP', name: 'Any skill',
    startingSkillTraining: [{ skillCount: 1, requirement: { fromSkillType: true, skillType: 'stKnowledge' } }] }] }] });

const definitions: SpeciesDefinitions = {
    ...skillDefinitions,
    skills: [...skillDefinitions.skills,
        { key: 'SW', name: 'Streetwise', charKey: 'CUN', description: '', typeValue: 'stGeneral', sources: [] },
        { key: 'LORE', name: 'Lore', charKey: 'INT', description: '', typeValue: 'stKnowledge', sources: [] },
        { key: 'BRAWL', name: 'Brawl', charKey: 'BR', description: '', typeValue: 'stCombat', sources: [] }],
    species: [human, bothan, droid, cerean, twoOptions, withSubs, anySkill],
};

function ok(result: ReturnType<typeof planSpeciesChange>) {
    if (!result.ok) throw new Error(result.message);
    return result;
}
const choose = (character: Character, key: string) => ok(planSpeciesChange(character, { type: 'species', key }, definitions)).character;
const skill = (character: Character, key: string) => character.skills.find(item => item.key === key);

describe('species definitions', () => {
    it('applies a sub-species the way OggDude does: overrides set values and adds modifiers', () => {
        const second = completeSpecies(withSubs, 'SUB2');
        expect(second.startingChars.brawn).toBe(3);
        expect(second.startingChars.agility).toBe(2);
        expect(second.startingAttrs).toMatchObject({ woundThreshold: 12, strainThreshold: 10, experience: 100 });
        expect(completeSpecies(withSubs).skillModifiers).toEqual([{ key: 'BRAWL', rankStart: 1 }, { key: 'ATHL', rankStart: 1 }]);
    });

    it('grants species ranks and career skills by key and by skill type', () => {
        const grants = getSpeciesSkillGrants(cerean, { options: [], nonCareerSkills: [], optionSkills: [] }, definitions.skills);
        expect([...grants.ranks]).toEqual([['ATHL', 1]]);
        expect([...grants.careerKeys]).toEqual(['LORE']);
    });

    it('lists species talents with the ranks of ranked talents', () => {
        expect(getSpeciesTalents(bothan, { options: [], nonCareerSkills: [], optionSkills: [] })).toEqual([{ key: 'CONV', ranks: 1 }]);
        expect(getSpeciesTalents(completeSpecies(withSubs, 'SUB2'), { options: [], nonCareerSkills: [], optionSkills: [] }))
            .toEqual([{ key: 'TOUGH', ranks: 2 }]);
    });
});

describe('changing species', () => {
    it('sets characteristics, starting XP and free skill ranks from the new species', () => {
        const next = choose(createDefaultCharacter(), 'BOTH');
        expect(next.species).toBe('BOTH');
        expect(next.characteristics.brawn).toMatchObject({ species: 1, bought: 0, total: 1 });
        expect(next.experience.experienceRanks.speciesRanks).toBe(100);
        expect(skill(next, 'SW')?.rank.speciesRanks).toBe(1);
        expect(next.wounds.threshold).toBe(11);
        expect(next.xp).toBe(100);
    });

    it('refunds bought characteristic ranks only where the species value changes', () => {
        const character = createDefaultCharacter();
        character.characteristics.brawn.bought = 1;
        character.characteristics.agility.bought = 1;
        character.experience.usedExperience = 60;
        const plan = ok(planSpeciesChange(character, { type: 'species', key: 'BOTH' }, definitions));
        expect(plan.consequences.characteristicsRefunded).toEqual([{ key: 'brawn', ranks: 1, xp: 30 }]);
        expect(plan.requiresConfirmation).toBe(true);
        expect(plan.character.characteristics.agility).toMatchObject({ species: 2, bought: 1 });
        expect(plan.character.experience.usedExperience).toBe(30);
        expect(plan.xpChange).toBe(-30);
    });

    it('refunds purchased ranks above changed species ranks and drops free picks above rank 2', () => {
        const character = createDefaultCharacter();
        character.skills = [{ key: 'SW', rank: { careerRanks: 1, specializationRanks: 1, purchasedRanks: 1, nonCareerRanks: 1 } }];
        character.experience.usedExperience = 20;
        const plan = ok(planSpeciesChange(character, { type: 'species', key: 'BOTH' }, definitions));
        expect(plan.consequences.skillsRefunded).toEqual([{ skillKey: 'SW', ranks: 1, xp: 20 }]);
        expect(plan.consequences.freeRanksRemoved).toEqual([{ skillKey: 'SW', source: 'starting-specialization' }]);
        expect(skill(plan.character, 'SW')?.rank).toEqual({ speciesRanks: 1, careerRanks: 1, specializationRanks: 0 });
        expect(plan.character.experience.usedExperience).toBe(0);
    });

    it('does nothing when the species is already selected', () => {
        const character = choose(createDefaultCharacter(), 'BOTH');
        const plan = ok(planSpeciesChange(character, { type: 'species', key: 'BOTH' }, definitions));
        expect(plan.character).toBe(character);
    });

    it('rejects a species that is missing from the definitions', () => {
        expect(planSpeciesChange(createDefaultCharacter(), { type: 'species', key: 'NOPE' }, definitions))
            .toMatchObject({ ok: false, code: 'missing-definition' });
    });

    it('starts on the first sub-species and switches between them', () => {
        const first = choose(createDefaultCharacter(), 'AQUA');
        expect(first.speciesChoices?.subSpeciesKey).toBe('SUB1');
        expect(skill(first, 'ATHL')?.rank.speciesRanks).toBe(1);
        const second = ok(planSpeciesChange(first, { type: 'sub-species', key: 'SUB2' }, definitions)).character;
        expect(skill(second, 'ATHL')?.rank.speciesRanks).toBeUndefined();
        expect(second.characteristics.brawn.species).toBe(3);
        expect(second.wounds.threshold).toBe(15);
    });

    it('takes a chosen sub-species along with the species, and rejects one of another species', () => {
        const character = ok(planSpeciesChange(createDefaultCharacter(), { type: 'species', key: 'AQUA', subSpeciesKey: 'SUB2' }, definitions)).character;
        expect(character.speciesChoices?.subSpeciesKey).toBe('SUB2');
        expect(character.characteristics.brawn.species).toBe(3);
        expect(skill(character, 'ATHL')?.rank.speciesRanks).toBeUndefined();
        expect(planSpeciesChange(createDefaultCharacter(), { type: 'species', key: 'AQUA', subSpeciesKey: 'NOPE' }, definitions))
            .toMatchObject({ ok: false, code: 'invalid-choice' });
    });

    it('swaps free ranks and option XP when another option is chosen', () => {
        const first = choose(createDefaultCharacter(), 'TWI');
        expect(skill(first, 'STEALTH')?.rank.speciesRanks).toBe(1);
        const second = ok(planSpeciesChange(first, { type: 'option', choiceKey: 'TWISK', optionKey: 'B' }, definitions)).character;
        expect(skill(second, 'STEALTH')?.rank.speciesRanks).toBeUndefined();
        expect(skill(second, 'LORE')?.rank.speciesRanks).toBe(1);
        expect(second.experience.experienceRanks.speciesRanks).toBe(110);
    });
});

describe('species skill picks', () => {
    const human = () => ({ ...createDefaultCharacter(), career: 'CAREER', specializations: ['SPEC'] });

    it('lets a Human pick two different non-career skills for a free rank each', () => {
        let character = human();
        character = ok(planSpeciesChange(character, { type: 'skill', pool: 'non-career', skillKey: 'SW', selected: true }, definitions)).character;
        character = ok(planSpeciesChange(character, { type: 'skill', pool: 'non-career', skillKey: 'LORE', selected: true }, definitions)).character;
        expect(character.speciesChoices?.nonCareerSkills).toEqual(['SW', 'LORE']);
        expect(skill(character, 'SW')?.rank.speciesRanks).toBe(1);
        expect(planSpeciesChange(character, { type: 'skill', pool: 'non-career', skillKey: 'BRAWL', selected: true }, definitions))
            .toMatchObject({ ok: false, code: 'allowance-exhausted' });
        const removed = ok(planSpeciesChange(character, { type: 'skill', pool: 'non-career', skillKey: 'SW', selected: false }, definitions)).character;
        expect(skill(removed, 'SW')?.rank.speciesRanks).toBeUndefined();
    });

    it('rejects a career skill, a repeated skill, or a pick above rank 2', () => {
        const character = human();
        expect(planSpeciesChange(character, { type: 'skill', pool: 'non-career', skillKey: 'ATHL', selected: true }, definitions))
            .toMatchObject({ ok: false, code: 'invalid-choice' });
        character.skills = [{ key: 'SW', rank: { careerRanks: 1, specializationRanks: 1 } }];
        expect(planSpeciesChange(character, { type: 'skill', pool: 'non-career', skillKey: 'SW', selected: true }, definitions))
            .toMatchObject({ ok: false, message: 'Free creation choices cannot raise the skill above rank 2.' });
    });

    it('limits skill-type picks to that type', () => {
        const character = choose(human(), 'GEO');
        expect(planSpeciesChange(character, { type: 'skill', pool: 'skill-type', skillKey: 'BRAWL', selected: true }, definitions))
            .toMatchObject({ ok: false, code: 'invalid-choice' });
        const next = ok(planSpeciesChange(character, { type: 'skill', pool: 'skill-type', skillKey: 'LORE', selected: true }, definitions)).character;
        expect(skill(next, 'LORE')?.rank.speciesRanks).toBe(1);
    });

    it('clears the picks when the species changes', () => {
        const character = ok(planSpeciesChange(human(), { type: 'skill', pool: 'non-career', skillKey: 'SW', selected: true }, definitions)).character;
        const plan = ok(planSpeciesChange(character, { type: 'species', key: 'DROID' }, definitions));
        expect(plan.consequences.speciesSkillsRemoved).toEqual(['SW']);
        expect(plan.requiresConfirmation).toBe(true);
        expect(skill(plan.character, 'SW')?.rank.speciesRanks).toBeUndefined();
    });
});

describe('free career and specialization picks after a species change', () => {
    const careerKeys = ['A1', 'A2', 'A3', 'A4', 'A5', 'A6'];
    const specializationKeys = ['A1', 'B1', 'B2'];
    const twoWays = base('WAYS', { optionChoices: [{ key: 'WAY', name: 'Skills', options: [
        { key: 'MORE', name: 'More', startingSkillTraining: [{ skillCount: 1, requirement: { career: true } }] }, { key: 'LESS', name: 'Less' }] }] });
    const wide: SpeciesDefinitions = {
        ...definitions,
        species: [...definitions.species, twoWays],
        skills: [...definitions.skills, ...[...careerKeys, 'B1', 'B2'].map(key => ({ ...definitions.skills[0], key, name: key }))],
        careers: definitions.careers.map(item => ({ ...item, careerSkills: careerKeys })),
        specializations: definitions.specializations.map(item => ({ ...item, careerSkills: specializationKeys })),
    };
    const picked = (species: string, career: number, specialization: number, purchasedRanks: Record<string, number> = {}): Character => {
        const created = { ...createDefaultCharacter(), career: 'CAREER', specializations: ['SPEC'] };
        const character = ok(planSpeciesChange(created, { type: 'species', key: species }, wide)).character;
        return { ...character, skills: [...careerKeys, 'B1', 'B2'].map(key => ({ key, isCareer: true, rank: {
            ...(careerKeys.indexOf(key) >= 0 && careerKeys.indexOf(key) < career && { careerRanks: 1 }),
            ...(specializationKeys.indexOf(key) >= 0 && specializationKeys.indexOf(key) < specialization && { specializationRanks: 1 }),
            ...(purchasedRanks[key] && { purchasedRanks: purchasedRanks[key] }),
        } })) };
    };
    const toHuman = (character: Character) => ok(planSpeciesChange(character, { type: 'species', key: human.key }, wide));

    it('removes all picks of both sources when a Droid with six and three becomes a Human', () => {
        const plan = toHuman(picked('DROID', 6, 3));
        expect(plan.requiresConfirmation).toBe(true);
        expect(plan.consequences.freePicksReset).toEqual([
            { source: 'career', allowance: 4, skillKeys: careerKeys },
            { source: 'starting-specialization', allowance: 2, skillKeys: specializationKeys },
        ]);
        expect(plan.consequences.freeRanksRemoved).toEqual([]);
        expect(getFreeSkillAllowance(plan.character, 'career', wide)).toMatchObject({ allocated: 0, remaining: 4 });
        expect(getFreeSkillAllowance(plan.character, 'starting-specialization', wide)).toMatchObject({ allocated: 0, remaining: 2 });
    });

    it('keeps the picks of a source that still fit', () => {
        const fits = toHuman(picked('DROID', 4, 2));
        expect(fits).toMatchObject({ requiresConfirmation: false, consequences: { freePicksReset: [] } });
        expect(getFreeSkillAllowance(fits.character, 'career', wide).allocated).toBe(4);

        const careerOnly = toHuman(picked('DROID', 5, 2));
        expect(careerOnly.consequences.freePicksReset.map(item => item.source)).toEqual(['career']);
        expect(getFreeSkillAllowance(careerOnly.character, 'career', wide).allocated).toBe(0);
        expect(getFreeSkillAllowance(careerOnly.character, 'starting-specialization', wide).allocated).toBe(2);
    });

    it('refunds ranks bought on top of the removed picks once, and leaves other purchases alone', () => {
        // A1 has a career and a specialization pick, so its bought rank 3 cost 15 XP. A6 was bought from rank 1 for 10 XP.
        const before = picked('DROID', 5, 3, { A1: 1, A6: 1 });
        before.experience = { ...before.experience, usedExperience: 20 };
        const plan = toHuman(before);
        expect(plan.consequences.skillsRefunded).toEqual([{ skillKey: 'A1', ranks: 1, xp: 15 }]);
        expect(plan.xpChange).toBe(-15);
        expect(plan.character.experience.usedExperience).toBe(5);
        expect(skill(plan.character, 'A1')?.rank).toEqual({ careerRanks: 0, specializationRanks: 0 });
        expect(skill(plan.character, 'A6')?.rank.purchasedRanks).toBe(1);
        expect(before.skills[0].rank.careerRanks).toBe(1);
    });

    it('also applies when another option gives fewer picks', () => {
        const plan = ok(planSpeciesChange(picked('WAYS', 5, 2), { type: 'option', choiceKey: 'WAY', optionKey: 'LESS' }, wide));
        expect(plan.consequences.freePicksReset).toEqual([{ source: 'career', allowance: 4, skillKeys: careerKeys.slice(0, 5) }]);
        expect(plan.requiresConfirmation).toBe(true);
    });
});

describe('species effects on careers and skills', () => {
    it('adds a Droid\'s extra career and specialization skill picks', () => {
        const droidCharacter = { ...choose(createDefaultCharacter(), 'DROID'), career: 'CAREER', specializations: ['SPEC'] };
        expect(getFreeSkillAllowance(droidCharacter, 'career', definitions).allowance).toBe(6);
        expect(getFreeSkillAllowance(droidCharacter, 'starting-specialization', definitions).allowance).toBe(3);
        expect(getFreeSkillAllowance(droidCharacter, 'career', { ...definitions, species: undefined }).allowance).toBe(4);
    });

    it('makes species career skills cost career prices', () => {
        const character = { ...choose(createDefaultCharacter(), 'CEREAN'), career: 'CAREER', specializations: ['SPEC'] };
        const membership = resolveCareerSkillKeys(character, definitions);
        expect(membership.ok && membership.keys.has('LORE')).toBe(true);
        expect(planSkillPurchaseChange(character, { key: 'LORE', delta: 1 }, definitions)).toMatchObject({ ok: true, xpChange: 5 });
        expect(planSkillPurchaseChange(character, { key: 'BRAWL', delta: 1 }, definitions)).toMatchObject({ ok: true, xpChange: 10 });
    });
});
