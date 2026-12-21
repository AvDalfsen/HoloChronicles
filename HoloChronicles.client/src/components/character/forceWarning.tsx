import type { Character } from '@/types/character';
import type { Species } from '@/types/species';
import { completeSpecies, getCharacterSpecies, getSpeciesChoices, getSubSpeciesKey } from '@/domain/character/species';

/** A Force rating does a character no good if their species can never become Force-sensitive. */
export function ForceWarning({ subject, forceRating, character, species }: {
    subject: 'career' | 'specialization'; forceRating: number; character: Character; species: readonly Species[];
}) {
    const own = getCharacterSpecies(character, species);
    if (!own || !forceRating) return null;
    const complete = completeSpecies(own, getSubSpeciesKey(own, getSpeciesChoices(character)));
    if (!complete.noForceAbilities) return null;
    return <p role="note" className="callout text-sm">
        Your species ({complete.name}) cannot become Force-sensitive, so this {subject}'s Force rating and Force talents won't
        work for you. Check with your GM before choosing it.
    </p>;
}
