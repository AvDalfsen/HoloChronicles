// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { Character } from '@/types/character';
import type { Species } from '@/types/species';
import { planCharacterChoice } from '@/domain/character/careerChoices';
import { planPaidSpecializationChange } from '@/domain/character/paidSpecializations';
import { planSpeciesChange } from '@/domain/character/speciesChoices';
import { choiceCharacter, choiceDefinitions } from '../../fixtures/characterChoices';
import { humanSpecies } from '../../fixtures/character';

/** A Human with free picks in Piloting (a career skill of EXTRA) and Vigilance (of CAREER). */
function human(): Character {
    return { ...choiceCharacter(), career: 'OTHER', specializations: ['SPEC'],
        speciesChoices: { options: [], nonCareerSkills: ['PILOT', 'VIGIL'], optionSkills: [] },
        skills: [{ key: 'PILOT', rank: { speciesRanks: 1 } }, { key: 'VIGIL', rank: { speciesRanks: 1 } }] };
}
const pick = (character: Character, key: string) => character.skills.find(skill => skill.key === key);

describe('free non-career picks that become career skills', () => {
    it('are removed with a confirmation when the career changes, keeping the other pick', () => {
        const character = human();
        const before = structuredClone(character);
        const result = planCharacterChoice(character, { type: 'career', key: 'CAREER' }, choiceDefinitions());
        expect(result).toMatchObject({ ok: true, xpChange: 0, requiresConfirmation: true,
            consequences: { speciesPicksRemoved: ['VIGIL'], skillsRefunded: [] },
            character: { speciesChoices: { nonCareerSkills: ['PILOT'] } } });
        if (!result.ok) throw new Error(result.message);
        expect(pick(result.character, 'VIGIL')).toEqual({ key: 'VIGIL', rank: {}, isCareer: true });
        expect(pick(result.character, 'PILOT')?.rank.speciesRanks).toBe(1);
        expect(character).toEqual(before);
    });

    it('refund the ranks bought on top of the free rank', () => {
        const character = human();
        // Rank 2, bought while non-career: 10 + 5 XP.
        character.skills[1].rank = { speciesRanks: 1, purchasedRanks: 1, nonCareerRanks: 1 };
        character.experience.usedExperience = 15;
        const result = planCharacterChoice(character, { type: 'career', key: 'CAREER' }, choiceDefinitions());
        expect(result).toMatchObject({ ok: true, xpChange: -15, character: { experience: { usedExperience: 0 }, xp: 110 },
            consequences: { skillsRefunded: [{ skillKey: 'VIGIL', ranks: 1, xp: 15 }] } });
        if (!result.ok) throw new Error(result.message);
        expect(pick(result.character, 'VIGIL')?.rank).toEqual({ purchasedRanks: 0 });
    });

    it('are removed when a specialization is bought', () => {
        const character = human();
        character.skills[0].rank = { speciesRanks: 1, purchasedRanks: 1, nonCareerRanks: 1 };
        character.experience.usedExperience = 15;
        const result = planPaidSpecializationChange(character, { type: 'purchase', key: 'EXTRA' }, choiceDefinitions());
        expect(result).toMatchObject({ ok: true, xpChange: 5, requiresConfirmation: true, speciesPicksRemoved: ['PILOT'],
            skillsRefunded: [{ skillKey: 'PILOT', ranks: 1, xp: 15 }],
            character: { experience: { usedExperience: 20 }, xp: 90, speciesChoices: { nonCareerSkills: ['VIGIL'] } } });
    });

    it('stay when no career skill is gained, and the change needs no confirmation', () => {
        const character = { ...human(), career: 'CAREER' };
        character.speciesChoices!.nonCareerSkills = ['PILOT'];
        expect(planCharacterChoice(character, { type: 'career', key: 'SHARED' }, choiceDefinitions()))
            .toMatchObject({ ok: true, requiresConfirmation: false, character: { speciesChoices: { nonCareerSkills: ['PILOT'] } } });
    });

    it('are removed when a species option makes them career skills', () => {
        const training = [{ skillCount: 2, requirement: { nonCareer: true } }];
        const species: Species = { ...humanSpecies, optionChoices: [{ key: 'C', name: 'Skills', options: [
            { key: 'A', name: 'A', startingSkillTraining: training },
            { key: 'B', name: 'B', startingSkillTraining: training, skillModifiers: [{ key: 'PILOT', isCareer: true }] },
        ] }] };
        const result = planSpeciesChange(human(), { type: 'option', choiceKey: 'C', optionKey: 'B' }, { ...choiceDefinitions(), species: [species] });
        expect(result).toMatchObject({ ok: true, requiresConfirmation: true, consequences: { speciesSkillsRemoved: ['PILOT'] },
            character: { speciesChoices: { nonCareerSkills: ['VIGIL'] } } });
    });
});
