import type { Career } from '@/types/career';
import type { Skill } from '@/types/skill';
import type { Specialization } from '@/types/specialization';
import { optionsFrom, type FilterGroup } from '@/lib/filters';

export const FORCE_CAREER = 'Has a Force rating';

/** The careers page's filters. Careers are few and already grouped by book, so these only look at what a career gives. */
export function careerFilterGroups(careers: readonly Career[], skills: readonly Skill[], specializations: readonly Specialization[]): FilterGroup<Career>[] {
    const skillName = (key: string) => skills.find(skill => skill.key === key)?.name ?? key;
    const specSkills = (career: Career) => [...new Set(career.specializations
        .flatMap(key => specializations.find(spec => spec.key === key)?.careerSkills ?? []))];
    const features = (career: Career) => (career.attributes?.forceRating ?? career.forceRating ?? 0) > 0 ? [FORCE_CAREER] : [];
    return [
        { key: 'skills', label: 'Career skills', options: optionsFrom(careers, career => career.careerSkills, skillName), values: career => career.careerSkills },
        { key: 'specializationSkills', label: 'Skills from its specializations', options: optionsFrom(careers, specSkills, skillName), values: specSkills },
        { key: 'features', label: 'Features', options: optionsFrom(careers, features), values: features },
    ];
}
