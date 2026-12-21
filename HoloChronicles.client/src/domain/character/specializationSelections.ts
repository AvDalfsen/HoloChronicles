import type { Character } from '@/types/character';
import type { Career } from '@/types/career';
import type { Specialization } from '@/types/specialization';

/** The character's specialization list reserves slot zero for the free starting specialization.
 * An empty slot must not count as an owned specialization. */
export function getStartingSpecializationKey(character: Character): string | null {
    return character.specializations[0] || null;
}

export function getOwnedSpecializationKeys(character: Character): string[] {
    return character.specializations.filter(Boolean);
}

export function getPaidSpecializationKeys(character: Character): string[] {
    return character.specializations.slice(1).filter(Boolean);
}

export function replaceStartingSpecialization(character: Character, key: string | null): string[] {
    const additional = getPaidSpecializationKeys(character);
    return key || additional.length ? [key ?? '', ...additional] : [];
}

export function getSpecializationSurcharge(specialization: Specialization, career?: Career): number {
    return career?.specializations.includes(specialization.key) || specialization.universal ? 0 : 10;
}

function getSpecializationTierCost(paidCount: number): number {
    // The free starting slot is reserved even during a rebuild with no starting choice.
    return (paidCount + 1) * 10;
}

export function getSpecializationPurchaseCost(character: Character, specialization: Specialization, career?: Career): number {
    return getSpecializationTierCost(getPaidSpecializationKeys(character).length + 1)
        + getSpecializationSurcharge(specialization, career);
}

export function isNonCareerSpecialization(character: Character, key: string): boolean {
    return character.nonCareerSpecializations?.includes(key) ?? false;
}

/** Refund the top tier plus the surcharge recorded when this specialization was bought. */
export function getSpecializationSaleRefund(character: Character, specialization: Specialization): number {
    return getSpecializationTierCost(getPaidSpecializationKeys(character).length)
        + (isNonCareerSpecialization(character, specialization.key) ? 10 : 0);
}

export function getSpecializationGroups(character: Character, specializations: readonly Specialization[], career?: Career) {
    const startingKey = getStartingSpecializationKey(character);
    const owned = new Set(getOwnedSpecializationKeys(character));
    return [
        { label: 'Starting Specialization', specs: specializations.filter(spec => spec.key === startingKey) },
        { label: 'Purchased Specializations', specs: specializations.filter(spec => owned.has(spec.key) && spec.key !== startingKey) },
        { label: 'Career Specializations', specs: specializations.filter(spec => career?.specializations.includes(spec.key) && !owned.has(spec.key)) },
        { label: 'Universal Specializations', specs: specializations.filter(spec => spec.universal && !career?.specializations.includes(spec.key) && !owned.has(spec.key)) },
        { label: 'Non-Career Specializations', specs: specializations.filter(spec => !spec.universal && !career?.specializations.includes(spec.key) && !owned.has(spec.key)) },
    ];
}
