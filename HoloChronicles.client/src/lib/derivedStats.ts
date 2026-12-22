import { Character } from '@/types/character';
import { Species } from '@/types/species';
import { CharacterState } from '@/stores/characterStore';
import { deriveCharacteristicStats } from '@/domain/character/derivedStats';
import { deriveEffectsFromTalents } from '@/lib/derivedStatsFunctions/talentEffects'
import { getLoadedData } from '@/api/cache';
import { SPECIES_CACHE_KEY } from '@/pages/utils/fetcher';
import { getCharacterSpecies } from '@/domain/character/species';

export function applyDerivedStats(state: CharacterState, changes: Partial<Character>, changedBaseStat: String, updatedCharacter: Character, originalCharacter: Character): Character {
    const selectedSpecies = getSelectedSpeciesFromCache(updatedCharacter)

    if (!selectedSpecies) {
        console.error('No Species found in cache with key from Character.');
        return updatedCharacter;
    }

    if (changedBaseStat === 'characteristics') {
        updatedCharacter = deriveCharacteristicStats(updatedCharacter, selectedSpecies)
    }
    else if (changedBaseStat === 'talents') {
        updatedCharacter = deriveEffectsFromTalents(state, changes, updatedCharacter, originalCharacter, selectedSpecies)
    }

    return updatedCharacter;
}

export function getSelectedSpeciesFromCache(character: Character): Species | null {
    // The pages that change talents or characteristics load the species first.
    const species = getLoadedData<Species[]>(SPECIES_CACHE_KEY);
    return species && (getCharacterSpecies(character, species) ?? null);
}
