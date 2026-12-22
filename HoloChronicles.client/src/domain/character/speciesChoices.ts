import type { Character, CharacteristicKey, CharacterSkill, SpeciesChoices } from '@/types/character';
import type { Species } from '@/types/species';
import { CHARACTERISTIC_KEYS, deriveCharacteristicStats } from './derivedStats';
import { getExperienceSummary } from './experience';
import { getFreeSkillAllowance, type FreeSkillSource } from './careerChoices';
import { resolveCareerSkillKeys } from './careerSkills';
import { getSkillPurchaseValue, type SkillDefinitions } from './skills';
import {
    completeSpecies, getSpeciesChoices, getSpeciesExperience, getSpeciesSkillGrants, getSpeciesSkillTraining,
    getSubSpeciesKey, NO_SPECIES_CHOICES, skillMatchesType,
} from './species';

export type SpeciesSkillPool = 'non-career' | 'skill-type';

export type SpeciesChange =
    /** Choosing a species; subSpeciesKey picks its sub-species at once (the first one otherwise). */
    | { type: 'species'; key: string; subSpeciesKey?: string }
    | { type: 'sub-species'; key: string }
    | { type: 'option'; choiceKey: string; optionKey: string }
    | { type: 'skill'; pool: SpeciesSkillPool; skillKey: string; selected: boolean };

export type SpeciesDefinitions = Required<Pick<SkillDefinitions, 'skills' | 'careers' | 'specializations' | 'species'>>;

export interface SpeciesChangeConsequences {
    characteristicsRefunded: { key: CharacteristicKey; ranks: number; xp: number }[];
    skillsRefunded: { skillKey: string; ranks: number; xp: number }[];
    /** Free ranks that would leave a skill above rank 2. */
    freeRanksRemoved: { skillKey: string; source: FreeSkillSource }[];
    /** Sources with more free picks than they now allow. All their picks are removed, so the player chooses again. */
    freePicksReset: { source: FreeSkillSource; allowance: number; skillKeys: string[] }[];
    speciesSkillsRemoved: string[];
}

export type SpeciesChangeResult =
    | { ok: true; character: Character; xpChange: number; consequences: SpeciesChangeConsequences; requiresConfirmation: boolean }
    | { ok: false; code: 'missing-definition' | 'invalid-choice' | 'invalid-character' | 'allowance-exhausted' | 'stale-plan'; message: string };

const reject = (code: Extract<SpeciesChangeResult, { ok: false }>['code'], message: string): SpeciesChangeResult => ({ ok: false, code, message });

/** Drop picks the species no longer allows: more picks than its options grant, a non-career pick in a career skill,
 * or a skill outside every skill-type pool. */
function trimSkillPicks(choices: SpeciesChoices, species: Species, definitions: SpeciesDefinitions, careerSkillKeys: ReadonlySet<string>, removed: string[]): SpeciesChoices {
    const training = getSpeciesSkillTraining(species, choices);
    const keep = (keys: string[], allowed: number, fits: (key: string) => boolean) => keys.filter(key => {
        if (allowed > 0 && fits(key)) {
            allowed--;
            return true;
        }
        removed.push(key);
        return false;
    });
    const skillTypeCount = training.skillType.reduce((sum, pool) => sum + pool.count, 0);
    const fitsSkillType = (key: string) => {
        const skill = definitions.skills.find(item => item.key === key);
        return !!skill && training.skillType.some(pool => skillMatchesType(skill, pool.type));
    };
    return {
        ...choices,
        nonCareerSkills: keep(choices.nonCareerSkills, training.nonCareer, key => !careerSkillKeys.has(key)),
        optionSkills: keep(choices.optionSkills, skillTypeCount, fitsSkillType),
    };
}

function freeRanks(skill: CharacterSkill | undefined): number {
    return (skill?.rank.speciesRanks ?? 0) + (skill?.rank.careerRanks ?? 0) + (skill?.rank.specializationRanks ?? 0);
}

function validatePick(character: Character, choices: SpeciesChoices, species: Species, change: Extract<SpeciesChange, { type: 'skill' }>,
    definitions: SpeciesDefinitions): string | null {
    const list = change.pool === 'non-career' ? choices.nonCareerSkills : choices.optionSkills;
    if (!change.selected) return list.includes(change.skillKey) ? null : 'That skill is not one of the species picks.';
    const skill = definitions.skills.find(item => item.key === change.skillKey);
    if (!skill) return 'That skill definition is missing.';
    if (choices.nonCareerSkills.includes(change.skillKey) || choices.optionSkills.includes(change.skillKey)) {
        return 'Each species pick must be a different skill.';
    }
    const training = getSpeciesSkillTraining(species, choices);
    if (change.pool === 'non-career') {
        if (list.length >= training.nonCareer) return 'All free non-career skill picks from the species are used.';
        const membership = resolveCareerSkillKeys(character, definitions);
        if (!membership.ok) return membership.message;
        if (membership.keys.has(change.skillKey)) return 'This pick must be a skill that is not a career skill.';
    } else {
        const total = training.skillType.reduce((sum, pool) => sum + pool.count, 0);
        if (list.length >= total) return 'All free skill picks from the species are used.';
        if (!training.skillType.some(pool => skillMatchesType(skill, pool.type))) return 'The species does not allow a pick of this type of skill.';
    }
    if (freeRanks(character.skills.find(item => item.key === change.skillKey)) >= 2) {
        return 'Free creation choices cannot raise the skill above rank 2.';
    }
    return null;
}

/**
 * Plan a species edit: choosing a species or sub-species, an option, or a free skill pick.
 * Purchases priced on something the change moves are refunded: bought ranks of a characteristic whose species
 * value changes, and purchased ranks of a skill whose species ranks change. Free career and specialization
 * picks that would leave a skill above rank 2 are removed. When the species allows fewer career or specialization
 * picks than were made (a Droid's six and three), all picks of that source are removed. Nothing is mutated.
 */
export function planSpeciesChange(character: Character, change: SpeciesChange, definitions: SpeciesDefinitions): SpeciesChangeResult {
    const consequences: SpeciesChangeConsequences = { characteristicsRefunded: [], skillsRefunded: [], freeRanksRemoved: [], freePicksReset: [], speciesSkillsRemoved: [] };
    const unchanged = (): SpeciesChangeResult => ({ ok: true, character, xpChange: 0, consequences, requiresConfirmation: false });

    const speciesKey = change.type === 'species' ? change.key : character.species;
    const definition = definitions.species.find(item => item.key === speciesKey);
    if (!definition) return reject('missing-definition', 'The species definition is missing.');
    const previous = definitions.species.find(item => item.key === character.species);
    if (!previous && change.type !== 'species') return reject('missing-definition', 'The current species definition is missing.');

    const current = getSpeciesChoices(character);
    let choices: SpeciesChoices;
    if (change.type === 'species') {
        if (change.subSpeciesKey !== undefined && !definition.subSpeciesList?.some(sub => sub.key === change.subSpeciesKey)) {
            return reject('invalid-choice', 'Choose a sub-species of this species.');
        }
        if (change.key === character.species && previous) {
            return change.subSpeciesKey === undefined ? unchanged() : planSpeciesChange(character, { type: 'sub-species', key: change.subSpeciesKey }, definitions);
        }
        choices = NO_SPECIES_CHOICES;
        consequences.speciesSkillsRemoved.push(...current.nonCareerSkills, ...current.optionSkills);
    } else if (change.type === 'sub-species') {
        if (!definition.subSpeciesList?.some(sub => sub.key === change.key)) return reject('invalid-choice', 'Choose a sub-species of this species.');
        if (change.key === getSubSpeciesKey(definition, current)) return unchanged();
        choices = { ...current, subSpeciesKey: change.key };
    } else if (change.type === 'option') {
        const complete = completeSpecies(definition, current.subSpeciesKey);
        const choice = complete.optionChoices?.find(item => item.key === change.choiceKey);
        if (!choice?.options?.some(option => option.key === change.optionKey)) return reject('invalid-choice', 'Choose one of this species\' options.');
        choices = { ...current, options: [...current.options.filter(item => item.choiceKey !== change.choiceKey), { choiceKey: change.choiceKey, optionKey: change.optionKey }] };
    } else {
        const problem = validatePick(character, current, completeSpecies(definition, current.subSpeciesKey), change, definitions);
        if (problem) return reject(problem.startsWith('All free') ? 'allowance-exhausted' : 'invalid-choice', problem);
        const field = change.pool === 'non-career' ? 'nonCareerSkills' : 'optionSkills';
        choices = { ...current, [field]: change.selected ? [...current[field], change.skillKey] : current[field].filter(key => key !== change.skillKey) };
        if (!change.selected) consequences.speciesSkillsRemoved.push(change.skillKey);
    }

    if (change.type === 'species' && definition.subSpeciesList?.length) {
        choices = { ...choices, subSpeciesKey: change.subSpeciesKey ?? definition.subSpeciesList[0].key };
    }
    const species = completeSpecies(definition, choices.subSpeciesKey);
    if (change.type === 'sub-species') {
        // Options of the old sub-species no longer apply.
        choices = { ...choices, options: choices.options.filter(item => species.optionChoices?.some(choice => choice.key === item.choiceKey)) };
    }
    if (change.type !== 'species' && change.type !== 'skill') {
        const membership = resolveCareerSkillKeys({ ...character, speciesChoices: choices }, definitions);
        if (!membership.ok) return reject('missing-definition', membership.message);
        choices = trimSkillPicks(choices, species, definitions, membership.keys, consequences.speciesSkillsRemoved);
    }

    // Characteristics: a bought rank's price depends on the species value beneath it.
    let refund = 0;
    const characteristics = { ...character.characteristics };
    for (const key of CHARACTERISTIC_KEYS) {
        const value = characteristics[key];
        const base = species.startingChars?.[key] ?? 0;
        if (base === value.species) continue;
        if (value.bought > 0) {
            let xp = 0;
            for (let rank = value.species + 1; rank <= value.species + value.bought; rank++) xp += rank * 10;
            consequences.characteristicsRefunded.push({ key, ranks: value.bought, xp });
            refund += xp;
        }
        characteristics[key] = { ...value, species: base, bought: 0 };
    }

    // The order of the picks isn't stored, so a surplus can't be traced to the last ones: the whole source starts over.
    if (change.type !== 'skill') {
        for (const source of ['career', 'starting-specialization'] as const) {
            const { allowance, remaining } = getFreeSkillAllowance({ ...character, species: definition.key, speciesChoices: choices }, source, definitions);
            if (remaining >= 0) continue;
            const field = source === 'career' ? 'careerRanks' : 'specializationRanks';
            consequences.freePicksReset.push({ source, allowance, skillKeys: character.skills.filter(skill => skill.rank[field]).map(skill => skill.key) });
        }
    }
    const isReset = (source: FreeSkillSource, key: string) =>
        consequences.freePicksReset.some(item => item.source === source && item.skillKeys.includes(key));

    // Skills: species ranks are recalculated; purchases above changed free ranks are refunded.
    const grants = getSpeciesSkillGrants(species, choices, definitions.skills);
    const keys = new Set([...character.skills.map(skill => skill.key), ...grants.ranks.keys()]);
    const skills: CharacterSkill[] = [];
    for (const key of keys) {
        const before = character.skills.find(skill => skill.key === key);
        const speciesRanks = grants.ranks.get(key) ?? 0;
        const resetCareer = isReset('career', key);
        const resetSpecialization = isReset('starting-specialization', key);
        if ((before?.rank.speciesRanks ?? 0) === speciesRanks && !resetCareer && !resetSpecialization) {
            if (before) skills.push(before);
            continue;
        }
        const rank = { ...before?.rank };
        if (speciesRanks > 0) rank.speciesRanks = speciesRanks;
        else delete rank.speciesRanks;
        if (resetCareer) rank.careerRanks = 0;
        if (resetSpecialization) rank.specializationRanks = 0;
        const purchased = rank.purchasedRanks ?? 0;
        if (purchased > 0) {
            const xp = getSkillPurchaseValue(before);
            consequences.skillsRefunded.push({ skillKey: key, ranks: purchased, xp });
            refund += xp;
            delete rank.purchasedRanks;
            delete rank.nonCareerRanks;
        }
        if (speciesRanks + (rank.careerRanks ?? 0) + (rank.specializationRanks ?? 0) > 2 && rank.specializationRanks) {
            consequences.freeRanksRemoved.push({ skillKey: key, source: 'starting-specialization' });
            rank.specializationRanks = 0;
        }
        if (speciesRanks + (rank.careerRanks ?? 0) + (rank.specializationRanks ?? 0) > 2 && rank.careerRanks) {
            consequences.freeRanksRemoved.push({ skillKey: key, source: 'career' });
            rank.careerRanks = 0;
        }
        skills.push({ ...before, key, rank });
    }

    const usedExperience = character.experience.usedExperience - refund;
    if (!Number.isSafeInteger(usedExperience) || usedExperience < 0) {
        return reject('invalid-character', 'The refunds would exceed the spent XP; correct the character before changing species.');
    }
    let next: Character = {
        ...character,
        species: definition.key,
        speciesChoices: choices,
        characteristics,
        skills,
        experience: {
            ...character.experience,
            usedExperience,
            experienceRanks: { ...character.experience.experienceRanks, speciesRanks: getSpeciesExperience(species, choices) },
        },
    };
    const membership = resolveCareerSkillKeys(next, definitions);
    if (!membership.ok) return reject('missing-definition', membership.message);
    next = { ...next, skills: next.skills.map(skill => ({ ...skill, isCareer: membership.keys.has(skill.key) })) };
    next = deriveCharacteristicStats(next, species);
    return {
        ok: true,
        character: { ...next, xp: getExperienceSummary(next).available },
        xpChange: -refund,
        consequences,
        requiresConfirmation: consequences.characteristicsRefunded.length > 0 || consequences.skillsRefunded.length > 0
            || consequences.freeRanksRemoved.length > 0 || consequences.freePicksReset.length > 0
            || (change.type !== 'skill' && consequences.speciesSkillsRemoved.length > 0),
    };
}
