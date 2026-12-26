import type { Character } from '@/types/character';

export type CreditsResult = { ok: true; character: Character } | { ok: false; message: string };

/** Give a character credits, or take some away with a negative amount. */
export function addCredits(character: Character, amount: number): CreditsResult {
    if (!Number.isSafeInteger(amount) || amount === 0) return { ok: false, message: 'Enter a whole number of credits.' };
    const credits = character.credits + amount;
    if (!Number.isSafeInteger(credits)) return { ok: false, message: 'That is more than the app can count.' };
    if (amount < 0 && credits < 0 && !character.unlimitedExperience) return { ok: false, message: `You only have ${character.credits.toLocaleString('en')} credits.` };
    return { ok: true, character: { ...character, credits } };
}
