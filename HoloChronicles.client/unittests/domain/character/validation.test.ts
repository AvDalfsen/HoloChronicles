import { describe, expect, it } from 'vitest';
import { readCharacter } from '@/domain/character/validation';
import { createDefaultCharacter } from '@/types/defaultCharacter';
import type { Character } from '@/types/character';

const complete: Character = {
    ...createDefaultCharacter('Vette'),
    speciesChoices: { subSpeciesKey: 'SUB', options: [{ choiceKey: 'A', optionKey: 'B' }], nonCareerSkills: ['ATHL'], optionSkills: [] },
    nonCareerSpecializations: ['SPEC'],
    skills: [{ key: 'ATHL', rank: { purchasedRanks: 1 }, isCareer: true }],
    talents: [{ specializationKey: 'SPEC', talents: [{ key: 'GRIT', row: 0, col: 1, free: true }] }],
};

describe('reading a character from outside the app', () => {
    it('accepts a new and a complete character without changing them', () => {
        for (const character of [createDefaultCharacter(), complete]) {
            expect(readCharacter(JSON.parse(JSON.stringify(character)))).toEqual({ ok: true, character });
        }
    });

    it('keeps fields it does not know', () => {
        expect(readCharacter({ ...complete, future: 1 })).toMatchObject({ ok: true, character: { future: 1 } });
    });

    it('fills in fields that no rule depends on', () => {
        const { equipment: _equipment, credits: _credits, ...rest } = complete;
        expect(readCharacter(rest)).toMatchObject({ ok: true, character: { equipment: [], credits: 500, name: 'Vette' } });
    });

    it.each([null, undefined, [], 'text', 5])('refuses %j, which is no character', value => {
        expect(readCharacter(value)).toMatchObject({ ok: false, message: 'It doesn\'t contain a character.' });
    });

    it.each([
        ['name', {}],
        ['species', { name: 'OggDude' }],
        ['experience.usedExperience', { ...complete, experience: { ...complete.experience, usedExperience: null } }],
        ['characteristics.brawn', { ...complete, characteristics: { ...complete.characteristics, brawn: 3 } }],
        ['skills[1].key', { ...complete, skills: [...complete.skills, { rank: {} }] }],
        ['talents[0].talents[0].row', { ...complete, talents: [{ specializationKey: 'SPEC', talents: [{ key: 'GRIT', col: 1 }] }] }],
        ['speciesChoices.options', { ...complete, speciesChoices: { nonCareerSkills: [], optionSkills: [] } }],
        ['credits', { ...complete, credits: 'many' }],
    ])('names the damaged part: %s', (part, value) => {
        expect(readCharacter(value)).toMatchObject({ ok: false, message: `This part is missing or damaged: ${part}.` });
    });
});
