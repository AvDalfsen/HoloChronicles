import type { Character, SpeciesChoices } from '@/types/character';
import type { Option, OptionChoice, SkillModifier, Species, TalentModifier } from '@/types/species';
import type { Skill } from '@/types/skill';

// Species rules follow OggDude's Species.CompleteSpecies and Character.Recalc: a sub-species overrides the values it
// sets and adds its modifiers and option choices; every option choice has exactly one selected option (the first by
// default); skill modifiers and picked skills become species ranks.

export const NO_SPECIES_CHOICES: SpeciesChoices = { options: [], nonCareerSkills: [], optionSkills: [] };

export function getSpeciesChoices(character: Character): SpeciesChoices {
    return character.speciesChoices ?? NO_SPECIES_CHOICES;
}

/** The species with its sub-species applied. A species with sub-species always has one; the first is the default. */
export function completeSpecies(species: Species, subSpeciesKey?: string): Species {
    const subs = species.subSpeciesList ?? [];
    const sub = subs.find(item => item.key === subSpeciesKey) ?? subs[0];
    if (!sub) return species;
    const defined = <T extends object>(values: T | undefined) =>
        Object.fromEntries(Object.entries(values ?? {}).filter(([, value]) => value !== undefined && value !== null)) as Partial<T>;
    return {
        ...species,
        startingChars: { ...species.startingChars, ...defined(sub.startingChars) },
        startingAttrs: { ...species.startingAttrs, ...defined(sub.startingAttrs) },
        cyberneticsAdjust: sub.cyberneticsAdjust ?? species.cyberneticsAdjust,
        skillModifiers: [...species.skillModifiers ?? [], ...sub.skillModifiers ?? []],
        talentModifiers: [...species.talentModifiers ?? [], ...sub.talentModifiers ?? []],
        optionChoices: [...species.optionChoices ?? [], ...sub.optionChoices ?? []],
        weaponModifiers: [...species.weaponModifiers ?? [], ...sub.weaponModifiers ?? []],
    };
}

export function getSubSpeciesKey(species: Species, choices: SpeciesChoices): string | undefined {
    const subs = species.subSpeciesList ?? [];
    return (subs.find(item => item.key === choices.subSpeciesKey) ?? subs[0])?.key;
}

/** The character's species definition with its sub-species applied, or undefined when it isn't in the list. */
export function getCharacterSpecies(character: Character, speciesList: readonly Species[]): Species | undefined {
    const species = speciesList.find(item => item.key === character.species);
    return species && completeSpecies(species, getSpeciesChoices(character).subSpeciesKey);
}

export function getSelectedOptions(species: Species, choices: SpeciesChoices): { choice: OptionChoice; option: Option }[] {
    return (species.optionChoices ?? []).flatMap(choice => {
        const options = choice.options ?? [];
        const stored = choices.options.find(item => item.choiceKey === choice.key);
        const option = options.find(item => item.key === stored?.optionKey) ?? options[0];
        return option ? [{ choice, option }] : [];
    });
}

export interface SpeciesSkillTraining {
    career: number;
    specialization: number;
    nonCareer: number;
    /** Normalized skill types ('all' for any skill), one entry per pool. */
    skillType: { type: string; count: number }[];
}

export function getSpeciesSkillTraining(species: Species | undefined, choices: SpeciesChoices): SpeciesSkillTraining {
    const training: SpeciesSkillTraining = { career: 0, specialization: 0, nonCareer: 0, skillType: [] };
    if (!species) return training;
    for (const { option } of getSelectedOptions(species, choices)) {
        for (const item of option.startingSkillTraining ?? []) {
            const count = item.skillCount ?? 0;
            const requirement = item.requirement ?? {};
            if (requirement.career) training.career += count;
            if (requirement.specialization) training.specialization += count;
            if (requirement.nonCareer) training.nonCareer += count;
            if (requirement.fromSkillType) training.skillType.push({ type: normalizeSkillType(requirement.skillType), count });
        }
    }
    return training;
}

/** OggDude writes skill types as 'stKnowledge' in requirements and 'Knowledge' in modifiers. */
export function normalizeSkillType(type: string | undefined): string {
    return (type ?? '').replace(/^st/i, '').toLowerCase() || 'all';
}

export function skillMatchesType(skill: Skill, type: string): boolean {
    return type === 'all' || normalizeSkillType(skill.typeValue) === type;
}

function modifierTargets(modifier: SkillModifier, skills: readonly Skill[]): string[] {
    if (modifier.key) return [modifier.key];
    if (!modifier.skillType) return [];
    const type = normalizeSkillType(modifier.skillType);
    return skills.filter(skill => skillMatchesType(skill, type)).map(skill => skill.key);
}

/** Free species ranks per skill, and the skills the species makes career skills. */
export function getSpeciesSkillGrants(species: Species | undefined, choices: SpeciesChoices, skills: readonly Skill[]) {
    const ranks = new Map<string, number>();
    const careerKeys = new Set<string>();
    if (!species) return { ranks, careerKeys };
    const modifiers = [...species.skillModifiers ?? [], ...getSelectedOptions(species, choices).flatMap(({ option }) => option.skillModifiers ?? [])];
    for (const modifier of modifiers) {
        for (const key of modifierTargets(modifier, skills)) {
            // As in OggDude, a starting rank replaces what earlier modifiers gave, then RankAdd adds to it.
            const start = (modifier.rankStart ?? 0) > 0 ? modifier.rankStart! : ranks.get(key) ?? 0;
            const value = start + (modifier.rankAdd ?? 0);
            if (value > 0) ranks.set(key, value);
            if (modifier.isCareer) careerKeys.add(key);
        }
    }
    for (const key of [...choices.nonCareerSkills, ...choices.optionSkills]) ranks.set(key, (ranks.get(key) ?? 0) + 1);
    return { ranks, careerKeys };
}

/** Starting XP from the species, its sub-species and the selected options. */
export function getSpeciesExperience(species: Species, choices: SpeciesChoices): number {
    return (species.startingAttrs?.experience ?? 0)
        + getSelectedOptions(species, choices).reduce((sum, { option }) => sum + (option.experience ?? 0), 0);
}

function talentModifierRanks(modifier: TalentModifier): number {
    let ranks = ((modifier.rankStart ?? 0) > 0 ? modifier.rankStart! : 0) + (modifier.rankAdd ?? 0);
    if ((modifier.rankLimit ?? 0) > 0) ranks = Math.min(ranks, modifier.rankLimit!);
    return Math.max(ranks, 1);
}

/** Talents the species grants for free (OggDude's SpeciesTalents), with the ranks of ranked talents. */
export function getSpeciesTalents(species: Species | undefined, choices: SpeciesChoices): { key: string; ranks: number }[] {
    if (!species) return [];
    const modifiers = [...species.talentModifiers ?? [], ...getSelectedOptions(species, choices).flatMap(({ option }) => option.talentModifiers ?? [])];
    const talents = new Map<string, number>();
    for (const modifier of modifiers) {
        if (!modifier.key) continue;
        talents.set(modifier.key, (talents.get(modifier.key) ?? 0) + talentModifierRanks(modifier));
    }
    return [...talents].map(([key, ranks]) => ({ key, ranks }));
}
