// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { Character } from '@/types/character';
import { planCharacterChoice, type CharacterChoiceResult } from '@/domain/character/careerChoices';
import { planPaidSpecializationChange, type PaidSpecializationChange, type PaidSpecializationResult } from '@/domain/character/paidSpecializations';
import { choiceCharacter, choiceDefinitions } from '../../fixtures/characterChoices';

function testDefinitions() {
    const definitions = choiceDefinitions();
    const outside = { ...definitions.specializations[0], key: 'OUTSIDE', careerSkills: ['PILOT', 'VIGIL'] };
    const second = { ...definitions.specializations[1], key: 'SECOND', careerSkills: ['VIGIL'] };
    return {
        ...definitions,
        careers: definitions.careers.map(career => career.key === 'OTHER'
            ? { ...career, specializations: ['OUTSIDE'] } : career),
        specializations: [...definitions.specializations, outside, second],
    };
}

function accepted<T extends PaidSpecializationResult | CharacterChoiceResult>(result: T): Extract<T, { ok: true }> {
    if (!result.ok) throw new Error(result.message);
    return result as Extract<T, { ok: true }>;
}

describe('paid specialization transactions', () => {
    it('needs enough XP, unless the XP is unlimited', () => {
        const starting = choiceCharacter();
        const spent = { ...starting, experience: { experienceRanks: { startingRanks: 0, purchasedRanks: 0, speciesRanks: 10 }, usedExperience: 0 } };
        const buy = (character: Character) => planPaidSpecializationChange(character, { type: 'purchase', key: 'EXTRA' }, testDefinitions());
        expect(buy(spent)).toMatchObject({ ok: false, code: 'insufficient-xp' });
        expect(buy({ ...spent, unlimitedExperience: true })).toMatchObject({ ok: true, character: { xp: -10 } });
    });

    it('reverses the top tier on an out-of-order sale and charges the same tier for a replacement', () => {
        const defs = testDefinitions();
        const starting = choiceCharacter();
        const first = accepted(planPaidSpecializationChange(starting, { type: 'purchase', key: 'EXTRA' }, defs));
        const second = accepted(planPaidSpecializationChange(first.character, { type: 'purchase', key: 'SECOND' }, defs));
        const sale = accepted(planPaidSpecializationChange(second.character, { type: 'sell', key: 'EXTRA' }, defs));
        const replacement = accepted(planPaidSpecializationChange(sale.character, { type: 'purchase', key: 'EXTRA' }, defs));
        expect([first.xpChange, second.xpChange, sale.xpChange, replacement.xpChange]).toEqual([20, 30, -30, 30]);
        expect(replacement.character.experience.usedExperience).toBe(50);
        expect(sale.character).toMatchObject({ specializations: ['SPEC', 'SECOND'], xp: 90 });
        expect(starting.specializations).toEqual(['SPEC']);
    });

    it('reserves the starting tier during a rebuild and cleans up a now-empty specialization list', () => {
        const defs = testDefinitions();
        const bought = accepted(planPaidSpecializationChange(choiceCharacter(), { type: 'purchase', key: 'EXTRA' }, defs)).character;
        const cleared = accepted(planCharacterChoice(bought, { type: 'starting-specialization', key: null }, defs)).character;
        expect(cleared.specializations).toEqual(['', 'EXTRA']);
        expect(planPaidSpecializationChange(cleared, { type: 'purchase', key: 'SECOND' }, defs)).toMatchObject({ ok: false, code: 'invalid-choice' });
        const sale = accepted(planPaidSpecializationChange(cleared, { type: 'sell', key: 'EXTRA' }, defs));
        expect(sale).toMatchObject({ xpChange: -20, character: { specializations: [], experience: { usedExperience: 0 } } });
    });

    it('records the out-of-career surcharge at purchase and keeps it through a career change', () => {
        const defs = testDefinitions();
        const bought = accepted(planPaidSpecializationChange(choiceCharacter(), { type: 'purchase', key: 'OUTSIDE' }, defs));
        expect(bought).toMatchObject({ xpChange: 30, character: { nonCareerSpecializations: ['OUTSIDE'] } });

        const inCareer = accepted(planCharacterChoice(bought.character, { type: 'career', key: 'OTHER' }, defs));
        expect(inCareer).toMatchObject({
            xpChange: 0, character: { specializations: ['', 'OUTSIDE'], nonCareerSpecializations: ['OUTSIDE'], experience: { usedExperience: 30 } },
        });
        const sale = accepted(planPaidSpecializationChange(inCareer.character, { type: 'sell', key: 'OUTSIDE' }, defs));
        expect(sale).toMatchObject({ xpChange: -30, character: { experience: { usedExperience: 0 } } });
        expect(sale.character.nonCareerSpecializations).toBeUndefined();
    });

    it('refunds an in-career purchase without a surcharge even after the career changes', () => {
        const defs = testDefinitions();
        const character: Character = { ...choiceCharacter(), career: 'OTHER', specializations: ['', 'OUTSIDE'] };
        character.experience.usedExperience = 20;
        const changed = accepted(planCharacterChoice(character, { type: 'career', key: 'CAREER' }, defs));
        expect(changed).toMatchObject({ xpChange: 0, character: { career: 'CAREER', experience: { usedExperience: 20 } } });
        const sale = accepted(planPaidSpecializationChange(changed.character, { type: 'sell', key: 'OUTSIDE' }, defs));
        expect(sale).toMatchObject({ xpChange: -20, character: { experience: { usedExperience: 0 } } });
    });

    it('removes only the sold tree’s talents and skill eligibility while preserving paid ranks and their non-career count', () => {
        const defs = testDefinitions();
        const starting = choiceCharacter();
        starting.experience.usedExperience = 10;
        starting.skills = [
            { key: 'PILOT', rank: { purchasedRanks: 1, nonCareerRanks: 1 } },
            { key: 'VIGIL', rank: { careerRanks: 1 } },
        ];
        const bought = accepted(planPaidSpecializationChange(starting, { type: 'purchase', key: 'OUTSIDE' }, defs)).character;
        expect(bought.skills[0]).toMatchObject({ isCareer: true, rank: { purchasedRanks: 1 } });
        expect(bought.skills[0].rank.specializationRanks).toBeUndefined();
        const kept = { specializationKey: 'SPEC', talents: [{ key: 'ROOT', row: 0, col: 0 }] };
        const removed = [{ key: 'ROOT', row: 0, col: 0, free: true }, { key: 'T', row: 1, col: 0 }];
        const character = { ...bought,
            talents: [kept, { specializationKey: 'OUTSIDE', talents: removed }],
            experience: { ...bought.experience, usedExperience: 57 },
        };
        const sale = accepted(planPaidSpecializationChange(character, { type: 'sell', key: 'OUTSIDE' }, defs));
        expect(sale).toMatchObject({ xpChange: -42, talentRefund: 12, removedTalents: removed });
        expect(sale.character.talents).toEqual([kept]);
        expect(sale.character.skills).toEqual([
            { ...starting.skills[0], isCareer: false },
            { ...starting.skills[1], isCareer: true },
        ]);
        expect(sale.character.experience.usedExperience).toBe(15);
    });

    it.each<PaidSpecializationChange>([
        { type: 'purchase', key: 'SPEC' },
        { type: 'sell', key: 'SPEC' },
        { type: 'sell', key: 'EXTRA' },
    ])('rejects a purchase or sale against the wrong ownership state: %j', change => {
        expect(planPaidSpecializationChange(choiceCharacter(), change, testDefinitions())).toMatchObject({ ok: false, code: 'invalid-choice' });
    });

    it('rejects a duplicate talent refund before changing ownership or spending', () => {
        const character = choiceCharacter();
        character.specializations.push('EXTRA');
        character.experience.usedExperience = 30;
        const talent = { key: 'ROOT', row: 0, col: 0 };
        character.talents = [{ specializationKey: 'EXTRA', talents: [talent, { ...talent }] }];
        const before = structuredClone(character);
        expect(planPaidSpecializationChange(character, { type: 'sell', key: 'EXTRA' }, testDefinitions())).toMatchObject({ ok: false, code: 'invalid-character' });
        expect(character).toEqual(before);
    });

    it('rejects a paid tree sale if the active dataset is missing a price', () => {
        const original = testDefinitions();
        const definitions = { ...original, specializations: original.specializations.map(spec => spec.key === 'EXTRA'
            ? { ...spec, talentRows: spec.talentRows.map(row => ({ ...row, cost: undefined })) }
            : spec) };
        const character = choiceCharacter();
        character.specializations.push('EXTRA');
        character.experience.usedExperience = 25;
        character.talents = [{ specializationKey: 'EXTRA', talents: [{ key: 'ROOT', row: 0, col: 0 }] }];
        const before = structuredClone(character);
        expect(planPaidSpecializationChange(character, { type: 'sell', key: 'EXTRA' }, definitions)).toMatchObject({ ok: false, code: 'invalid-definition' });
        expect(character).toEqual(before);
    });
});
