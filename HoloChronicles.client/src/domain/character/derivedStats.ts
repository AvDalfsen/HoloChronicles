import type { Character, CharacteristicKey } from '@/types/character';
import type { Species } from '@/types/species';
import { getExperienceSummary } from './experience';
import { capEffectiveRank } from './rankLimits';

export const CHARACTERISTIC_KEYS: readonly CharacteristicKey[] = [
    'brawn', 'agility', 'intellect', 'cunning', 'willpower', 'presence',
];

// These are dataset keys, so changing a display name cannot change its meaning.
const definitionKeys = new Map<string, CharacteristicKey>([
    ['BR', 'brawn'], ['AG', 'agility'], ['INT', 'intellect'], ['CUN', 'cunning'],
    ['WIL', 'willpower'], ['PR', 'presence'],
]);

export function getCharacteristicKey(definitionKey: string | undefined) {
    return definitionKey ? definitionKeys.get(definitionKey) : undefined;
}

/** Ranks that talents such as Dedication add. */
export function getTalentBonus(character: Character, key: CharacteristicKey): number {
    return character.talents.flatMap(sheet => sheet.talents).flatMap(talent => talent.bonuses ?? [])
        .reduce((sum, bonus) => sum + (bonus.characteristic === key ? bonus.ranks : 0), 0);
}

export function recalculateTotalCharacteristic(character: Character, key: CharacteristicKey): number {
    const value = character.characteristics[key];
    const cybernetics = value.cybernetics ?? 0;
    const total = (value.species ?? 0) + (value.bought ?? 0) + (value.gear ?? 0) + getTalentBonus(character, key) + cybernetics;
    return capEffectiveRank('characteristic', total, cybernetics);
}

export function recalculateSoak(character: Character, species?: Species): number {
    return recalculateTotalCharacteristic(character, 'brawn') + (species?.startingAttrs.soakValue ?? 0) + (character.equipmentStats?.soak ?? 0);
}

/**
 * The rating a threshold is built from: the species value plus ranks bought with XP. Brawn's share of wound threshold
 * and Willpower's share of strain threshold are fixed when character creation ends (EotE CRB, character creation), so
 * later raises from talents such as Dedication, cybernetics or gear never count. Characteristics can only be bought
 * during creation, which is what lets bought ranks stand for the creation value without a creation phase.
 */
export function creationRating(character: Character, key: CharacteristicKey): number {
    const value = character.characteristics[key];
    return (value.species ?? 0) + (value.bought ?? 0);
}

export function recalculateWoundThreshold(character: Character, species?: Species): number {
    return creationRating(character, 'brawn') + (species?.startingAttrs.woundThreshold ?? 0);
}

export function recalculateStrainThreshold(character: Character, species?: Species): number {
    return creationRating(character, 'willpower') + (species?.startingAttrs.strainThreshold ?? 0) + (character.equipmentStats?.strain ?? 0);
}

export function deriveCharacteristicStats(character: Character, species: Species): Character {
    const characteristics = { ...character.characteristics };
    for (const key of CHARACTERISTIC_KEYS) {
        characteristics[key] = {
            ...character.characteristics[key],
            total: recalculateTotalCharacteristic(character, key),
        };
    }

    return {
        ...character,
        characteristics,
        soak: recalculateSoak(character, species),
        wounds: { ...character.wounds, threshold: recalculateWoundThreshold(character, species) },
        strain: { ...character.strain, threshold: recalculateStrainThreshold(character, species) },
        xp: getExperienceSummary(character).available,
    };
}
