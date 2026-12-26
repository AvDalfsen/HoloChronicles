import type { Option, Species, StartingChars } from '@/types/species';
import type { Skill } from '@/types/skill';
import { completeSpecies } from '@/domain/character/species';
import { optionsFrom, type FilterGroup } from '@/lib/filters';
import { bookFilterGroup, officialBooksOnly } from '@/lib/officialBooks';

const CHARACTERISTICS: [keyof StartingChars, string][] = [
    ['brawn', 'Brawn'], ['agility', 'Agility'], ['intellect', 'Intellect'],
    ['cunning', 'Cunning'], ['willpower', 'Willpower'], ['presence', 'Presence'],
];

/** The species itself, or each of its sub-species applied: filters match a species when any version matches. */
function versions(species: Species): Species[] {
    const subs = species.subSpeciesList ?? [];
    return subs.length ? subs.map(sub => completeSpecies(species, sub.key)) : [species];
}

function allOptions(species: Species): Option[] {
    return versions(species).flatMap(version => version.optionChoices ?? []).flatMap(choice => choice.options ?? []);
}

/** Skills a species can start with a free rank in, from its modifiers, its sub-species and any of its options. */
function freeSkillKeys(species: Species): string[] {
    const modifiers = [...versions(species).flatMap(version => version.skillModifiers ?? []), ...allOptions(species).flatMap(option => option.skillModifiers ?? [])];
    return [...new Set(modifiers.filter(modifier => modifier.key && (modifier.rankStart ?? 0) + (modifier.rankAdd ?? 0) > 0).map(modifier => modifier.key!))];
}

export const FEATURES = {
    subSpecies: 'Has sub-species',
    talent: 'Starts with a talent',
    weapon: 'Natural weapon',
    skillPicks: 'Free skill picks',
    careerPicks: 'Extra career skill picks',
    choices: 'Choice of abilities',
    noForce: 'Cannot be Force-sensitive',
} as const;

function features(species: Species): string[] {
    const list: string[] = [];
    const all = versions(species);
    const options = allOptions(species);
    const training = options.flatMap(option => option.startingSkillTraining ?? []);
    if ((species.subSpeciesList?.length ?? 0) > 0) list.push(FEATURES.subSpecies);
    if (all.some(version => (version.talentModifiers?.length ?? 0) > 0) || options.some(option => (option.talentModifiers?.length ?? 0) > 0)) list.push(FEATURES.talent);
    if (all.some(version => (version.weaponModifiers?.length ?? 0) > 0)) list.push(FEATURES.weapon);
    if (training.some(item => item.requirement?.nonCareer || item.requirement?.fromSkillType)) list.push(FEATURES.skillPicks);
    if (training.some(item => item.requirement?.career || item.requirement?.specialization)) list.push(FEATURES.careerPicks);
    if (all.some(version => version.optionChoices?.some(choice => (choice.options?.length ?? 0) > 1))) list.push(FEATURES.choices);
    if (species.noForceAbilities) list.push(FEATURES.noForce);
    return list;
}

/** The species page's filters, built from the data so every chip matches at least one species. */
export function speciesFilterGroups(species: readonly Species[], skills: readonly Skill[]): FilterGroup<Species>[] {
    const skillName = (key: string) => skills.find(skill => skill.key === key)?.name ?? key;
    const featureOrder = Object.values(FEATURES) as string[];
    const numeric = (a: string, b: string) => Number(a) - Number(b);
    const experience = (item: Species) => versions(item).map(version => version.startingAttrs?.experience ?? 0);
    const allExperience = species.length ? species.flatMap(experience) : [0];

    return [
        bookFilterGroup(species),
        ...CHARACTERISTICS.map(([key, label]): FilterGroup<Species> => {
            const values = (item: Species) => [...new Set(versions(item).map(version => String(version.startingChars?.[key] ?? 0)))];
            return { key, label, section: 'Characteristics (including sub-species)', layout: 'row', options: optionsFrom(species, values, undefined, numeric), values };
        }),
        {
            key: 'experience', label: 'Starting XP', layout: 'row',
            options: optionsFrom(species, item => experience(item).map(String), undefined, numeric),
            values: item => experience(item).map(String),
            range: { min: Math.min(...allExperience), max: Math.max(...allExperience), step: 5, numbers: experience },
        },
        { key: 'skills', label: 'Free skill ranks', options: optionsFrom(species, freeSkillKeys, skillName), values: freeSkillKeys },
        {
            key: 'features', label: 'Features',
            options: optionsFrom(species, features, undefined, (a, b) => featureOrder.indexOf(a) - featureOrder.indexOf(b)), values: features,
        },
    ];
}

export const speciesFilterDefault = officialBooksOnly<Species>;
