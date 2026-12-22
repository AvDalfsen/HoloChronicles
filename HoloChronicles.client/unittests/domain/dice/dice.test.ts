import { describe, expect, it } from 'vitest';
import { changeDice, createPool, DIE_TYPES, FACES, getRollResult, MAX_DICE_PER_TYPE, rollPool, upgradePool, type DieSymbol, type DieType, type RolledDie } from '@/domain/dice/dice';

/** A rolled die that shows exactly these symbols. */
const die = (type: DieType, ...symbols: DieSymbol[]): RolledDie => {
    const face = FACES[type].findIndex(side => side.join() === symbols.join());
    if (face < 0) throw new Error(`No ${type} side with ${symbols.join()}`);
    return { type, face };
};

describe('dice faces', () => {
    it.each([
        ['boost', 6, { success: 2, advantage: 4 }],
        ['setback', 6, { failure: 2, threat: 2 }],
        ['ability', 8, { success: 5, advantage: 5 }],
        ['difficulty', 8, { failure: 4, threat: 6 }],
        ['proficiency', 12, { success: 9, advantage: 8, triumph: 1 }],
        ['challenge', 12, { failure: 8, threat: 8, despair: 1 }],
        ['force', 12, { light: 8, dark: 8 }],
    ] as const)('%s has %i sides with the symbols of the real die', (type, sides, symbols) => {
        expect(FACES[type]).toHaveLength(sides);
        const counts: Record<string, number> = {};
        for (const symbol of FACES[type].flat()) counts[symbol] = (counts[symbol] ?? 0) + 1;
        expect(counts).toEqual(symbols);
    });
});

describe('pools', () => {
    it('upgrades a basic die, and adds one when none is left', () => {
        let pool = createPool({ ability: 1 });
        pool = upgradePool(pool, 'ability');
        expect(pool).toEqual(createPool({ proficiency: 1 }));
        pool = upgradePool(pool, 'ability');
        expect(pool).toEqual(createPool({ proficiency: 1, ability: 1 }));
        pool = upgradePool(pool, 'ability');
        expect(pool).toEqual(createPool({ proficiency: 2 }));
        expect(upgradePool(createPool({ difficulty: 2 }), 'difficulty')).toEqual(createPool({ difficulty: 1, challenge: 1 }));
    });

    it('keeps the number of dice between 0 and the limit', () => {
        expect(changeDice(createPool(), 'boost', -1).boost).toBe(0);
        expect(changeDice(createPool({ boost: MAX_DICE_PER_TYPE }), 'boost', 1).boost).toBe(MAX_DICE_PER_TYPE);
    });
});

describe('rolling', () => {
    it('rolls every die in the pool, and can reach the first and last side', () => {
        const pool = createPool({ ability: 2, difficulty: 1, force: 1 });
        expect(rollPool(pool, () => 0)).toEqual([
            { type: 'ability', face: 0 }, { type: 'ability', face: 0 }, { type: 'difficulty', face: 0 }, { type: 'force', face: 0 }]);
        const all = createPool(Object.fromEntries(DIE_TYPES.map(type => [type, 1])));
        for (const { type, face } of rollPool(all, () => 0.999999)) expect(face).toBe(FACES[type].length - 1);
    });

    it('cancels successes with failures and advantages with threats', () => {
        const result = getRollResult([die('ability', 'success', 'success'), die('boost', 'advantage'), die('difficulty', 'failure', 'threat'), die('setback', 'threat')]);
        expect(result).toMatchObject({ success: 1, failure: 0, advantage: 0, threat: 1 });
    });

    it('counts a Triumph as a success and a Despair as a failure, without cancelling either', () => {
        const result = getRollResult([die('proficiency', 'triumph'), die('challenge', 'despair')]);
        expect(result).toMatchObject({ success: 0, failure: 0, triumph: 1, despair: 1 });
    });

    it('keeps light and dark side points apart', () => {
        expect(getRollResult([die('force', 'light', 'light'), die('force', 'dark')])).toMatchObject({ light: 2, dark: 1 });
    });
});
