import type { Character } from '@/types/character';
import type { Career } from '@/types/career';
import type { Specialization } from '@/types/specialization';
import { getOwnedSpecializationKeys } from './specializationSelections';

export interface ForceRatingDefinitions {
    careers: readonly Career[];
    specializations: readonly Specialization[];
}

export const careerForceRating = (career: Career | undefined) => career?.attributes?.forceRating ?? career?.forceRating ?? 0;
const specializationForceRating = (specialization: Specialization | undefined) =>
    specialization?.attributes?.forceRating ?? 0;

/** The Force rating from the career and owned specializations. As in OggDude these don't add up: a Force-sensitive
 * character gains nothing from another source, so the highest one counts. */
function getGrantedForceRating(character: Character, definitions: ForceRatingDefinitions): number {
    const owned = new Set(getOwnedSpecializationKeys(character));
    return Math.max(0,
        careerForceRating(definitions.careers.find(item => item.key === character.career)),
        ...definitions.specializations.filter(item => owned.has(item.key)).map(specializationForceRating));
}

/** The Force rating after a career or specialization change. A rating above what the old choices grant is kept on top.
 * One below it (saved before specializations granted a rating) is corrected. Null when a rating is invalid. */
export function getUpdatedForceRating(before: Character, after: Character, definitions: ForceRatingDefinitions): number | null {
    const granted = getGrantedForceRating(before, definitions);
    const updated = getGrantedForceRating(after, definitions);
    const forceRating = Math.max(0, before.forceRating - granted) + updated;
    return [before.forceRating, granted, updated, forceRating].every(value => Number.isSafeInteger(value) && value >= 0) ? forceRating : null;
}
