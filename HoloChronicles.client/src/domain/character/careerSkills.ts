import type { Character } from '@/types/character';
import type { Career } from '@/types/career';
import type { Skill } from '@/types/skill';
import type { Species } from '@/types/species';
import type { Specialization } from '@/types/specialization';
import { getOwnedSpecializationKeys } from './specializationSelections';
import { getCharacterSpecies, getSpeciesChoices, getSpeciesSkillGrants } from './species';

export interface CareerSkillDefinitions {
    careers: readonly Career[];
    specializations: readonly Specialization[];
    /** Optional: species can make skills career skills (a Cerean's Knowledge skills). */
    species?: readonly Species[];
    /** Needed with species, for species modifiers that name a skill type. */
    skills?: readonly Skill[];
}

export function resolveCareerSkillKeys(character: Character, definitions: CareerSkillDefinitions) {
    const career = definitions.careers.find(item => item.key === character.career);
    if (character.career && !career) {
        return { ok: false as const, message: 'The selected career definition is missing. Restore it before changing character choices.' };
    }
    const keys = new Set(career?.careerSkills ?? []);
    for (const key of getOwnedSpecializationKeys(character)) {
        const specialization = definitions.specializations.find(item => item.key === key);
        if (!specialization) {
            return { ok: false as const, message: 'A selected specialization definition is missing. Restore it before changing character choices.' };
        }
        specialization.careerSkills.forEach(skill => keys.add(skill));
    }
    if (definitions.species) {
        const species = getCharacterSpecies(character, definitions.species);
        getSpeciesSkillGrants(species, getSpeciesChoices(character), definitions.skills ?? []).careerKeys.forEach(skill => keys.add(skill));
    }
    return { ok: true as const, keys };
}
