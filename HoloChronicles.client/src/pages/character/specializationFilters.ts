import type { Career } from '@/types/career';
import type { Skill } from '@/types/skill';
import type { Specialization } from '@/types/specialization';
import type { Talent } from '@/types/talent';
import { includeAll, optionsFrom, type FilterGroup, type FilterState } from '@/lib/filters';
import { bookAbbreviation, bookLine, compareBooks, sourceBook } from '@/lib/sourceBooks';

export const UNIVERSAL = 'Universal';

export const SPECIALIZATION_FEATURES = {
    forceRating: 'Gives a Force rating',
    forceTalents: 'Has Force talents',
    noSkills: 'No career skills',
} as const;

/** The talent filter's sections, in this order, from OggDude's ActivationValue. */
const ACTIVATION_SECTIONS: Record<string, string> = {
    taPassive: 'Passive',
    taAction: 'Action',
    taManeuver: 'Maneuver',
    taIncidental: 'Incidental',
    taIncidentalOOT: 'Incidental (out of turn)',
};
const SECTION_ORDER = Object.values(ACTIVATION_SECTIONS);

export function talentKeys(spec: Specialization): string[] {
    return [...new Set(spec.talentRows.flatMap(row => row.talents).filter(Boolean))];
}

/** The specializations page's filters, built from the data so every chip matches at least one specialization. */
export function specializationFilterGroups(specs: readonly Specialization[], careers: readonly Career[], skills: readonly Skill[],
    talents: readonly Talent[]): FilterGroup<Specialization>[] {
    const books = (item: Specialization) => (item.sources?.length ? item.sources.map(sourceBook) : ['No source']);
    const skillName = (key: string) => skills.find(skill => skill.key === key)?.name ?? key;
    const talentName = (key: string) => talents.find(talent => talent.key === key)?.name ?? key;
    const careerName = (key: string) => careers.find(career => career.key === key)?.name ?? key;
    const homes = (item: Specialization) => [
        ...careers.filter(career => career.specializations.includes(item.key)).map(career => career.key),
        ...(item.universal ? [UNIVERSAL] : []),
    ];
    const featureOrder = Object.values(SPECIALIZATION_FEATURES) as string[];
    const features = (item: Specialization) => {
        const list: string[] = [];
        if (item.attributes?.forceRating) list.push(SPECIALIZATION_FEATURES.forceRating);
        if (talentKeys(item).some(key => talents.find(talent => talent.key === key)?.forceTalent)) list.push(SPECIALIZATION_FEATURES.forceTalents);
        if (item.careerSkills.length === 0) list.push(SPECIALIZATION_FEATURES.noSkills);
        return list;
    };

    return [
        {
            key: 'source', label: 'Source', values: books, selectAll: true, primary: true,
            options: optionsFrom(specs, books, undefined, compareBooks).map(option => ({ ...option, short: bookAbbreviation(option.value), category: bookLine(option.value) })),
        },
        { key: 'skills', label: 'Career skills', options: optionsFrom(specs, item => item.careerSkills, skillName), values: item => item.careerSkills },
        {
            key: 'career', label: 'Career', values: homes,
            options: optionsFrom(specs, homes, value => value === UNIVERSAL ? UNIVERSAL : careerName(value),
                (a, b) => a === UNIVERSAL ? 1 : b === UNIVERSAL ? -1 : careerName(a).localeCompare(careerName(b))),
        },
        {
            key: 'features', label: 'Features', values: features,
            options: optionsFrom(specs, features, undefined, (a, b) => featureOrder.indexOf(a) - featureOrder.indexOf(b)),
        },
        {
            key: 'talents', label: 'Talents', values: talentKeys,
            options: optionsFrom(specs, talentKeys, talentName).map(option => {
                const talent = talents.find(item => item.key === option.value);
                return {
                    ...option,
                    category: ACTIVATION_SECTIONS[talent?.activationValue ?? 'taPassive'] ?? 'Passive',
                    tag: talent?.forceTalent ? 'Force talent' : undefined,
                };
            }).sort((a, b) => SECTION_ORDER.indexOf(a.category) - SECTION_ORDER.indexOf(b.category)),
        },
    ];
}

/** The talents page's filters: the specializations page's source and talent groups, plus its two Force features. */
export function talentTreeFilterGroups(specs: readonly Specialization[], talents: readonly Talent[]): FilterGroup<Specialization>[] {
    const forceFeatures: string[] = [SPECIALIZATION_FEATURES.forceRating, SPECIALIZATION_FEATURES.forceTalents];
    return specializationFilterGroups(specs, [], [], talents)
        .filter(group => group.key === 'source' || group.key === 'talents' || group.key === 'features')
        .map(group => group.key !== 'features' ? group
            : { ...group, options: group.options.filter(option => forceFeatures.includes(option.value)) });
}

/** Without a saved default, every official book is selected, as on the species page. */
export function specializationFilterDefault(groups: readonly FilterGroup<Specialization>[]): FilterState {
    const source = groups.find(group => group.key === 'source');
    if (!source) return {};
    const official = includeAll(source);
    for (const option of source.options) if (option.category === 'Unofficial') delete official.chips[option.value];
    return { source: official };
}
