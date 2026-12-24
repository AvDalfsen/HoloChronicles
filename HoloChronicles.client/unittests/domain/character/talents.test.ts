import { describe, expect, it } from 'vitest';
import type { Character } from '@/types/character';
import type { Direction, Specialization } from '@/types/specialization';
import { createDefaultCharacter } from '@/types/defaultCharacter';
import { isTalentAvailable, planTalentChange } from '@/domain/character/talents';

const links = (...on: (keyof Direction)[]): Direction =>
    ({ up: on.includes('up'), down: on.includes('down'), left: on.includes('left'), right: on.includes('right') });

// A   B
// |   |
// C - D   E
// |
// F
const tree: Specialization = {
    key: 'TREE', name: 'Tree', description: '', sources: [], careerSkills: [], attributes: {},
    talentRows: [
        { cost: 5, talents: ['A', 'B'], directions: [links('down'), links('down')] },
        { cost: 10, talents: ['C', 'D', 'E'], directions: [links('up', 'down', 'right'), links('up', 'left'), links()] },
        { cost: 15, talents: ['F'], directions: [links('up')] },
    ],
};
const at = { A: [0, 0], B: [0, 1], C: [1, 0], D: [1, 1], E: [1, 2], F: [2, 0] } as const;
type Name = keyof typeof at;
const position = (name: Name) => ({ row: at[name][0], col: at[name][1] });
const stored = (name: Name) => ({ key: name, ...position(name) });

function withTalents(names: Name[], usedExperience = 0): Character {
    const character = createDefaultCharacter();
    return {
        ...character, specializations: ['TREE'],
        talents: names.length ? [{ specializationKey: 'TREE', talents: names.map(stored) }] : [],
        experience: { ...character.experience, usedExperience },
    };
}
const plan = (character: Character, type: 'purchase' | 'sell', name: Name) => planTalentChange(character, { type, ...position(name) }, tree);

describe('buying a talent', () => {
    it('adds it to the tree and charges the cost of its row', () => {
        const before = withTalents(['A'], 5);
        const result = plan(before, 'purchase', 'C');
        expect(result).toMatchObject({ ok: true, xpChange: 10, removedTalents: [], character: {
            talents: [{ specializationKey: 'TREE', talents: [stored('A'), stored('C')] }], experience: { usedExperience: 15 },
        } });
        if (result.ok) expect(result.character.xp).toBe(before.xp - 15);
        expect(before.talents[0].talents).toEqual([stored('A')]);
    });

    it('starts a sheet for a tree without purchases and keeps the other sheets', () => {
        const other = { specializationKey: 'OTHER', talents: [{ key: 'X', row: 0, col: 0 }] };
        expect(plan({ ...withTalents([]), talents: [other] }, 'purchase', 'A'))
            .toMatchObject({ ok: true, character: { talents: [other, { specializationKey: 'TREE', talents: [stored('A')] }] } });
    });

    it('needs a link from a purchased neighbour, below, above or beside it', () => {
        const available = (names: Name[], name: Name) => isTalentAvailable(withTalents(names), tree, position(name));
        expect(available([], 'A')).toBe(true);
        expect(available([], 'C')).toBe(false);
        expect(available(['A'], 'C')).toBe(true);
        expect(available(['B', 'D'], 'C')).toBe(true);
        expect(available(['F'], 'C')).toBe(true);
        expect(available(['A', 'B', 'C', 'D', 'F'], 'E')).toBe(false);
        expect(plan(withTalents(['B']), 'purchase', 'C')).toMatchObject({ ok: false, code: 'invalid-choice' });
    });

    it('rejects a talent that is owned, too expensive, not in the tree, or in a tree the character does not own', () => {
        expect(plan(withTalents(['A']), 'purchase', 'A')).toMatchObject({ ok: false, code: 'invalid-choice' });
        const poor = withTalents(['A']);
        poor.experience = { ...poor.experience, usedExperience: poor.xp - 9 };
        expect(plan(poor, 'purchase', 'C')).toMatchObject({ ok: false, code: 'insufficient-xp' });
        expect(plan({ ...poor, unlimitedExperience: true }, 'purchase', 'C')).toMatchObject({ ok: true, character: { xp: -1 } });
        expect(planTalentChange(withTalents(['A']), { type: 'purchase', row: 9, col: 0 }, tree)).toMatchObject({ ok: false, code: 'missing-definition' });
        expect(plan({ ...withTalents([]), specializations: [] }, 'purchase', 'A')).toMatchObject({ ok: false, code: 'invalid-choice' });
    });
});

describe('selling a talent', () => {
    it('keeps talents that are still connected another way', () => {
        const result = plan(withTalents(['A', 'C', 'D', 'B', 'F'], 45), 'sell', 'A');
        expect(result).toMatchObject({ ok: true, xpChange: -5, removedTalents: [stored('A')], character: {
            talents: [{ talents: [stored('C'), stored('D'), stored('B'), stored('F')] }], experience: { usedExperience: 40 },
        } });
    });

    it('also sells talents that lose their last connection to the first row, except for the price of free ones', () => {
        const character = withTalents(['A', 'C', 'F', 'B'], 35);
        character.talents[0].talents[2].free = true;
        const result = plan(character, 'sell', 'A');
        expect(result).toMatchObject({ ok: true, xpChange: -15, character: { talents: [{ talents: [stored('B')] }], experience: { usedExperience: 20 } } });
        expect(result.ok && result.removedTalents.map(talent => talent.key)).toEqual(['A', 'C', 'F']);
    });

    it('removes the sheet with its last talent', () => {
        expect(plan(withTalents(['A'], 5), 'sell', 'A')).toMatchObject({ ok: true, character: { talents: [], experience: { usedExperience: 0 } } });
    });

    it('rejects a talent that is not owned, and a refund above the spent XP', () => {
        expect(plan(withTalents(['A'], 5), 'sell', 'B')).toMatchObject({ ok: false, code: 'invalid-choice' });
        expect(plan(withTalents(['A'], 4), 'sell', 'A')).toMatchObject({ ok: false, code: 'invalid-character' });
    });
});
