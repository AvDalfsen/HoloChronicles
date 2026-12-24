import type { Character, CharacterDetails, CharacteristicKey } from '@/types/character';
import { createDefaultCharacter } from '@/types/defaultCharacter';
import { CHARACTERISTIC_KEYS } from './derivedStats';

/** Where a value differs from what the app expects, such as `.skills[2].key`, or null when it's fine. */
type Check = (value: unknown) => string | null;

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

const text: Check = value => typeof value === 'string' ? null : '';
const number: Check = value => typeof value === 'number' && Number.isFinite(value) ? null : '';
const yesNo: Check = value => typeof value === 'boolean' ? null : '';
/** JSON has no undefined, so a missing value can also be null. */
const optional = (check: Check): Check => value => value === undefined || value === null ? null : check(value);

const listOf = (check: Check): Check => value => {
    if (!Array.isArray(value)) return '';
    for (const [index, item] of value.entries()) {
        const problem = check(item);
        if (problem !== null) return `[${index}]${problem}`;
    }
    return null;
};

/** Checks the listed fields. Other fields are left alone. */
const fields = (checks: Record<string, Check>): Check => value => {
    if (!isRecord(value)) return '';
    for (const [key, check] of Object.entries(checks)) {
        const problem = check(value[key]);
        if (problem !== null) return `.${key}${problem}`;
    }
    return null;
};

const oneOf = (values: readonly string[]): Check => value => values.includes(value as string) ? null : '';

const characteristic = fields({ total: number, species: number, bought: number, gear: number, cybernetics: number });
const threshold = fields({ threshold: number, current: number });

// `satisfies` makes the compiler ask for a check when Character gets a new field.
const CHARACTER = fields({
    name: text,
    description: optional(text),
    details: optional(fields({
        playerName: optional(text), campaign: optional(text), gender: optional(text), age: optional(text), height: optional(text),
        build: optional(text), hair: optional(text), eyes: optional(text), otherFeatures: optional(text),
    } satisfies Record<keyof CharacterDetails, Check>)),
    portrait: optional(text),
    oggDudeFile: optional(text),
    species: text,
    speciesChoices: optional(fields({
        subSpeciesKey: optional(text),
        options: listOf(fields({ choiceKey: text, optionKey: text })),
        nonCareerSkills: listOf(text),
        optionSkills: listOf(text),
    })),
    experience: fields({
        experienceRanks: fields({ startingRanks: number, purchasedRanks: number, speciesRanks: number }),
        usedExperience: number,
    }),
    unlimitedExperience: optional(yesNo),
    xp: number,
    career: text,
    specializations: listOf(text),
    nonCareerSpecializations: optional(listOf(text)),
    characteristics: fields({
        brawn: characteristic, agility: characteristic, intellect: characteristic,
        cunning: characteristic, willpower: characteristic, presence: characteristic,
    }),
    skills: listOf(fields({
        key: text,
        rank: fields({
            speciesRanks: optional(number), careerRanks: optional(number), specializationRanks: optional(number),
            purchasedRanks: optional(number), nonCareerRanks: optional(number), cyberRanks: optional(number),
            talentRanks: optional(number), grantedRanks: optional(number), gearRanks: optional(number),
        }),
        isCareer: optional(yesNo),
        charKeyOverride: optional(text),
    })),
    talents: listOf(fields({
        specializationKey: text,
        talents: listOf(fields({
            key: text, col: number, row: number, free: optional(yesNo),
            bonuses: optional(listOf(fields({ characteristic: oneOf(CHARACTERISTIC_KEYS satisfies readonly CharacteristicKey[]), ranks: number }))),
        })),
    })),
    wounds: threshold,
    strain: threshold,
    soak: number,
    defense: fields({ melee: number, ranged: number }),
    forceRating: number,
    gear: listOf(text),
    credits: number,
    background: text,
    motivations: listOf(text),
} satisfies Record<keyof Character, Check>);

/** Fields that no rule depends on yet, so a character without them gets the values of a new one. */
const REPLACEABLE = ['gear', 'credits', 'background', 'motivations'] as const satisfies readonly (keyof Character)[];

export type ReadCharacterResult =
    | { ok: true; character: Character }
    | { ok: false; code: 'invalid-character'; message: string };

/** Check a character that comes from outside the app: a saved one or a file. It isn't checked against the game data. */
export function readCharacter(value: unknown): ReadCharacterResult {
    let candidate = value;
    if (isRecord(value)) {
        const fallback = createDefaultCharacter();
        candidate = { ...Object.fromEntries(REPLACEABLE.map(key => [key, fallback[key]])), ...value };
    }
    const problem = CHARACTER(candidate);
    if (problem === null) return { ok: true, character: candidate as Character };
    return {
        ok: false,
        code: 'invalid-character',
        message: problem ? `This part is missing or damaged: ${problem.slice(1)}.` : 'It doesn\'t contain a character.',
    };
}
