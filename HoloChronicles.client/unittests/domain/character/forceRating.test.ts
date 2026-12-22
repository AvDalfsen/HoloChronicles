// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { Character } from '@/types/character';
import { planCharacterChoice, type CharacterChoice } from '@/domain/character/careerChoices';
import { planPaidSpecializationChange } from '@/domain/character/paidSpecializations';
import { choiceCharacter, choiceDefinitions } from '../../fixtures/characterChoices';

/** EXTRA and the starting choice FORCESPEC both grant Force rating 1; so does the career SHARED. */
function forceDefinitions() {
    const base = choiceDefinitions();
    const force = { attributes: { forceRating: 1 } };
    return { ...base,
        careers: base.careers.map(career => career.key === 'CAREER' ? { ...career, specializations: ['SPEC', 'FORCESPEC'] } : career),
        specializations: [
            ...base.specializations.map(spec => spec.key === 'EXTRA' ? { ...spec, ...force } : spec),
            { ...base.specializations[0], key: 'FORCESPEC', ...force },
        ],
    };
}

const defs = forceDefinitions();
const trade = (character: Character, type: 'purchase' | 'sell', key = 'EXTRA') => {
    const result = planPaidSpecializationChange(character, { type, key }, defs);
    if (!result.ok) throw new Error(result.message);
    return result.character;
};
const choose = (character: Character, choice: CharacterChoice) => {
    const result = planCharacterChoice(character, choice, defs);
    if (!result.ok) throw new Error(result.message);
    return result.character;
};

describe('Force rating from specializations', () => {
    it('is granted by a purchase and taken back by the sale', () => {
        const bought = trade(choiceCharacter(), 'purchase');
        expect(bought.forceRating).toBe(1);
        expect(trade(bought, 'sell').forceRating).toBe(0);
    });

    it('is granted by a starting specialization and taken back when it is removed', () => {
        const chosen = choose({ ...choiceCharacter(), specializations: [] }, { type: 'starting-specialization', key: 'FORCESPEC' });
        expect(chosen.forceRating).toBe(1);
        expect(choose(chosen, { type: 'starting-specialization', key: null }).forceRating).toBe(0);
    });

    it('does not add up with a Force career or a second Force specialization', () => {
        const jedi: Character = { ...choiceCharacter(), career: 'SHARED', forceRating: 1 };
        const both = trade(jedi, 'purchase');
        expect(both.forceRating).toBe(1);
        expect(trade(both, 'sell').forceRating).toBe(1);
        // Leaving the Force career keeps the rating that the specialization still grants.
        expect(choose(both, { type: 'career', key: 'CAREER' }).forceRating).toBe(1);
        expect(trade(trade({ ...choiceCharacter(), specializations: ['FORCESPEC'], forceRating: 1 }, 'purchase'), 'sell').forceRating).toBe(1);
    });

    it('keeps a rating gained elsewhere on top', () => {
        const bought = trade({ ...choiceCharacter(), forceRating: 1 }, 'purchase');
        expect(bought.forceRating).toBe(2);
        expect(trade(bought, 'sell').forceRating).toBe(1);
    });

    it('corrects a character saved before specializations granted a rating', () => {
        const saved: Character = { ...choiceCharacter(), specializations: ['SPEC', 'EXTRA'], forceRating: 0 };
        expect(choose(saved, { type: 'career', key: 'OTHER' }).forceRating).toBe(1);
    });
});
