/**
 * The narrative dice: pools, rolls and results. Nothing here knows about characters or screens, so skills, weapons,
 * crafting and custom rolls all use the same rules. Pools and rolls are plain data, safe to save or send.
 */

export const DIE_TYPES = ['proficiency', 'ability', 'boost', 'challenge', 'difficulty', 'setback', 'force'] as const;
export type DieType = typeof DIE_TYPES[number];

export type DieSymbol = 'success' | 'advantage' | 'triumph' | 'failure' | 'threat' | 'despair' | 'light' | 'dark';
export type DieFace = readonly DieSymbol[];

/** How many dice of each type to roll. */
export type DicePool = Record<DieType, number>;

export interface RolledDie {
    type: DieType;
    /** Index into FACES[type]. */
    face: number;
}

/** What is left after opposite symbols cancel. At most one of success and failure is above 0, and the same goes for advantage and threat. */
export type RollResult = Record<DieSymbol, number>;

export const MAX_DICE_PER_TYPE = 20;

/** Average: the level the core rulebooks call a routine action, and the one they ask for most often. */
export const DEFAULT_DIFFICULTY = 2;

const S = 'success', A = 'advantage', F = 'failure', T = 'threat', L = 'light', D = 'dark';

/** Every side of every die, one entry per side, so repeated sides keep their real odds. */
export const FACES: Record<DieType, readonly DieFace[]> = {
    boost: [[], [], [S], [S, A], [A, A], [A]],
    setback: [[], [], [F], [F], [T], [T]],
    ability: [[], [S], [S], [S, S], [A], [A], [S, A], [A, A]],
    difficulty: [[], [F], [F, F], [T], [T], [T], [T, T], [F, T]],
    proficiency: [[], [S], [S], [S, S], [S, S], [A], [S, A], [S, A], [S, A], [A, A], [A, A], ['triumph']],
    challenge: [[], [F], [F], [F, F], [F, F], [T], [T], [F, T], [F, T], [T, T], [T, T], ['despair']],
    force: [[D], [D], [D], [D], [D], [D], [D, D], [L], [L], [L, L], [L, L], [L, L]],
};

export function createPool(dice: Partial<DicePool> = {}): DicePool {
    return { proficiency: 0, ability: 0, boost: 0, challenge: 0, difficulty: 0, setback: 0, force: 0, ...dice };
}

export function poolSize(pool: DicePool): number {
    return DIE_TYPES.reduce((total, type) => total + pool[type], 0);
}

/** Add or remove dice of one type, within 0 and the limit. */
export function changeDice(pool: DicePool, type: DieType, delta: number): DicePool {
    return { ...pool, [type]: Math.min(MAX_DICE_PER_TYPE, Math.max(0, pool[type] + delta)) };
}

/** The better die that each die upgrades to. */
const UPGRADES = { ability: 'proficiency', difficulty: 'challenge' } as const;

/** One upgrade: a basic die becomes the better die. With no basic die left, one is added instead. */
export function upgradePool(pool: DicePool, type: keyof typeof UPGRADES): DicePool {
    return pool[type] > 0 ? changeDice(changeDice(pool, type, -1), UPGRADES[type], 1) : changeDice(pool, type, 1);
}

/** The dice of a pool one by one, in the order that `rollPool` rolls them. */
export function listDice(pool: DicePool): DieType[] {
    return DIE_TYPES.flatMap(type => Array.from({ length: pool[type] }, () => type));
}

/** `random` returns a number from 0 up to 1, like Math.random; tests pass their own. */
export function rollPool(pool: DicePool, random: () => number = Math.random): RolledDie[] {
    return listDice(pool).map(type => ({ type, face: Math.floor(random() * FACES[type].length) }));
}

/** Cancels opposite symbols. A Triumph also counts as a success and a Despair as a failure; neither cancels the other. */
export function getRollResult(dice: readonly RolledDie[]): RollResult {
    const symbols = dice.flatMap(die => FACES[die.type][die.face]);
    const count = (symbol: DieSymbol) => symbols.filter(item => item === symbol).length;
    const triumph = count('triumph');
    const despair = count('despair');
    const successes = count('success') + triumph - count('failure') - despair;
    const advantages = count('advantage') - count('threat');
    return {
        success: Math.max(0, successes), failure: Math.max(0, -successes),
        advantage: Math.max(0, advantages), threat: Math.max(0, -advantages),
        triumph, despair, light: count('light'), dark: count('dark'),
    };
}
