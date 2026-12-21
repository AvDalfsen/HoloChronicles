import type { Character } from '@/types/character';

export function getExperienceSummary(character: Character) {
    const { experienceRanks, usedExperience } = character.experience;
    const total = experienceRanks.speciesRanks
        + experienceRanks.startingRanks
        + experienceRanks.purchasedRanks;

    return { total, spent: usedExperience, available: total - usedExperience };
}

export type GrantExperienceResult =
    | { ok: true; character: Character }
    | { ok: false; code: 'invalid-amount' | 'invalid-character'; message: string };

/**
 * Add earned XP (OggDude's PurchasedRanks). Starting XP comes only from the species
 * and from Obligation or Duty choices, so it isn't granted here.
 */
export function grantExperience(character: Character, amount: number): GrantExperienceResult {
    if (!Number.isSafeInteger(amount) || amount <= 0) {
        return { ok: false, code: 'invalid-amount', message: 'Enter a whole, positive amount of XP.' };
    }
    const purchasedRanks = character.experience.experienceRanks.purchasedRanks + amount;
    if (!Number.isSafeInteger(purchasedRanks)) {
        return { ok: false, code: 'invalid-character', message: 'The XP total is outside the supported range.' };
    }
    const next = {
        ...character,
        experience: { ...character.experience, experienceRanks: { ...character.experience.experienceRanks, purchasedRanks } },
    };
    return { ok: true, character: { ...next, xp: getExperienceSummary(next).available } };
}
