// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { Character, CharacteristicKey } from '@/types/character';
import { createDefaultCharacter } from '@/types/defaultCharacter';
import { planCharacteristicPurchaseChange } from '@/domain/character/characteristics';
import { deriveCharacteristicStats, recalculateTotalCharacteristic } from '@/domain/character/derivedStats';
import { getExperienceSummary } from '@/domain/character/experience';
import { humanSpecies } from '../../fixtures/character';

function apply(character: Character, key: CharacteristicKey, delta: 1 | -1) {
    const result = planCharacteristicPurchaseChange(character, { key, delta }, humanSpecies);
    if (!result.ok) throw new Error(result.message);
    return result;
}

function freeze(value: object) {
    Object.values(value).forEach(item => {
        if (item && typeof item === 'object') freeze(item);
    });
    Object.freeze(value);
}

describe('creation characteristic operations without browser storage', () => {
    it('charges 30 XP for Brawn 2 to 3 and evaluates the complete result immutably', () => {
        const character = createDefaultCharacter();
        character.wounds.current = 4;
        freeze(character);
        const result = apply(character, 'brawn', 1);

        expect(result.xpChange).toBe(30);
        expect(result.character.characteristics.brawn).toMatchObject({ bought: 1, total: 3 });
        expect(getExperienceSummary(result.character)).toEqual({ total: 110, spent: 30, available: 80 });
        expect(result.character.xp).toBe(80);
        expect(result.character.wounds).toEqual({ current: 4, threshold: 13 });
        expect(result.character.soak).toBe(3);
        expect(result.character.strain.threshold).toBe(12);
        expect(character.characteristics.brawn.bought).toBe(0);
        expect(character.experience.usedExperience).toBe(0);
    });

    it('uses training contributions for price and cap, and recomputes stale totals', () => {
        const character = createDefaultCharacter();
        character.characteristics.brawn.gear = 2;
        character.characteristics.brawn.cybernetics = 1;
        character.characteristics.brawn.total = 99;
        const result = apply(character, 'brawn', 1);
        expect(result.xpChange).toBe(30);
        expect(result.character.characteristics.brawn.total).toBe(6);
    });

    it('caps the effective characteristic at six without losing source contributions', () => {
        const character = createDefaultCharacter();
        character.characteristics.brawn = { species: 3, bought: 2, gear: 4, cybernetics: 0, total: 99 };
        character.wounds.current = 4;
        freeze(character);
        const result = deriveCharacteristicStats(character, humanSpecies);

        expect(result.characteristics.brawn).toEqual({ species: 3, bought: 2, gear: 4, cybernetics: 0, total: 6 });
        expect(recalculateTotalCharacteristic(character, 'brawn')).toBe(6);
        expect(result.soak).toBe(6);
        expect(result.wounds.current).toBe(4);
        expect(character.characteristics.brawn.total).toBe(99);
        expect(result.experience).toBe(character.experience);
    });

    it('builds wound and strain thresholds from species and bought ranks only, while soak follows the current Brawn', () => {
        const character = createDefaultCharacter();
        character.characteristics.brawn = { species: 2, bought: 1, gear: 1, cybernetics: 1, total: 99 };
        character.characteristics.willpower = { species: 2, bought: 2, gear: 0, cybernetics: 1, total: 99 };
        const result = deriveCharacteristicStats(character, humanSpecies);
        expect(result.wounds.threshold).toBe(humanSpecies.startingAttrs.woundThreshold + 3);
        expect(result.strain.threshold).toBe(humanSpecies.startingAttrs.strainThreshold + 4);
        expect(result.soak).toBe(5 + (humanSpecies.startingAttrs.soakValue ?? 0));
    });

    it('allows a cybernetic total of seven and restores the six-rank ceiling when that bonus is removed', () => {
        const character = createDefaultCharacter();
        character.characteristics.willpower = { species: 3, bought: 2, gear: 2, cybernetics: 2, total: 99 };
        const result = deriveCharacteristicStats(character, humanSpecies);
        expect(result.characteristics.willpower.total).toBe(7);
        expect(result.characteristics.willpower.cybernetics).toBe(2);

        const withoutCybernetics = {
            ...result,
            characteristics: { ...result.characteristics, willpower: { ...result.characteristics.willpower, cybernetics: 0 } },
        };
        expect(deriveCharacteristicStats(withoutCybernetics, humanSpecies).characteristics.willpower.total).toBe(6);
    });

    it('buys and undoes a training rank at its actual price while the effective total is already capped', () => {
        const character = createDefaultCharacter();
        character.characteristics.brawn.gear = 5;
        character.characteristics.brawn.cybernetics = 1;
        const purchased = apply(character, 'brawn', 1);
        expect(purchased.xpChange).toBe(30);
        expect(purchased.character.characteristics.brawn).toMatchObject({ bought: 1, gear: 5, cybernetics: 1, total: 7 });

        const undone = apply(purchased.character, 'brawn', -1);
        expect(undone.xpChange).toBe(-30);
        expect(undone.character.characteristics.brawn).toMatchObject({ bought: 0, gear: 5, cybernetics: 1, total: 7 });
        expect(undone.character.experience.usedExperience).toBe(0);
    });

    it('rejects unaffordable purchases using experience inputs rather than stale cached XP', () => {
        const character = createDefaultCharacter();
        character.experience.usedExperience = 90;
        character.xp = 1000;
        const before = structuredClone(character);
        expect(planCharacteristicPurchaseChange(character, { key: 'brawn', delta: 1 }, humanSpecies))
            .toMatchObject({ ok: false, code: 'insufficient-xp' });
        expect(character).toEqual(before);
    });

    it('spends more XP than there is with unlimited XP, and refunds it, but keeps the rank limit', () => {
        let character: Character = { ...createDefaultCharacter(), unlimitedExperience: true };
        const { species } = character.characteristics.brawn;
        for (let rank = species; rank < 5; rank++) character = apply(character, 'brawn', 1).character;
        for (let rank = species; rank < 5; rank++) character = apply(character, 'agility', 1).character;
        expect(getExperienceSummary(character).available).toBeLessThan(0);
        expect(planCharacteristicPurchaseChange(character, { key: 'brawn', delta: 1 }, humanSpecies)).toMatchObject({ ok: false, code: 'rank-limit' });
        // Switched off again: nothing is undone, but only refunds are possible.
        character = { ...character, unlimitedExperience: undefined };
        expect(planCharacteristicPurchaseChange(character, { key: 'cunning', delta: 1 }, humanSpecies)).toMatchObject({ ok: false, code: 'insufficient-xp' });
        expect(planCharacteristicPurchaseChange(character, { key: 'brawn', delta: -1 }, humanSpecies)).toMatchObject({ ok: true, xpChange: -50 });
    });

    it('allows spending exactly the remaining XP', () => {
        const character = createDefaultCharacter();
        character.experience.usedExperience = 80;
        expect(getExperienceSummary(apply(character, 'brawn', 1).character).available).toBe(0);
    });

    it.each([5, 6])('rejects increases at training rank %i', rank => {
        const character = createDefaultCharacter();
        character.characteristics.brawn.bought = rank - 2;
        expect(planCharacteristicPurchaseChange(character, { key: 'brawn', delta: 1 }, humanSpecies))
            .toMatchObject({ ok: false, code: 'rank-limit' });
    });

    it('cannot undo a species rank', () => {
        expect(planCharacteristicPurchaseChange(createDefaultCharacter(), { key: 'brawn', delta: -1 }, humanSpecies))
            .toMatchObject({ ok: false, code: 'no-purchase' });
    });

    it('refunds the highest rank first and restores the initial character', () => {
        const original = createDefaultCharacter();
        const first = apply(original, 'brawn', 1).character;
        const second = apply(first, 'brawn', 1).character;
        expect(second.experience.usedExperience).toBe(70);
        const undoSecond = apply(second, 'brawn', -1);
        expect(undoSecond.xpChange).toBe(-40);
        const undoFirst = apply(undoSecond.character, 'brawn', -1);
        expect(undoFirst.xpChange).toBe(-30);
        expect(undoFirst.character).toEqual(original);
    });

    it('recalculates the refund from the current species rank', () => {
        const purchased = apply(createDefaultCharacter(), 'brawn', 1).character;
        purchased.characteristics.brawn.species = 3;
        purchased.experience.usedExperience = 40;
        const result = apply(purchased, 'brawn', -1);
        expect(result.xpChange).toBe(-40);
        expect(result.character.experience.usedExperience).toBe(0);
        expect(result.character.characteristics.brawn.total).toBe(3);
    });

    it('undoes imported ranks that come without purchase history', () => {
        const imported = createDefaultCharacter();
        imported.characteristics.brawn.bought = 1;
        imported.experience.usedExperience = 30;
        const purchased = apply(imported, 'brawn', 1);
        expect(purchased.xpChange).toBe(40);
        const undoSecond = apply(purchased.character, 'brawn', -1);
        const undoFirst = apply(undoSecond.character, 'brawn', -1);
        expect([undoSecond.xpChange, undoFirst.xpChange]).toEqual([-40, -30]);
        expect(undoFirst.character.characteristics.brawn.bought).toBe(0);
        expect(undoFirst.character.experience.usedExperience).toBe(0);
    });

    it('rejects a refund exceeding the spent XP', () => {
        const character = createDefaultCharacter();
        character.characteristics.brawn.bought = 1;
        character.experience.usedExperience = 20;
        expect(planCharacteristicPurchaseChange(character, { key: 'brawn', delta: -1 }, humanSpecies))
            .toMatchObject({ ok: false, code: 'invalid-character' });
    });

    it('rejects a species context for another character', () => {
        expect(planCharacteristicPurchaseChange(createDefaultCharacter(), { key: 'brawn', delta: 1 }, { ...humanSpecies, key: 'OTHER' }))
            .toMatchObject({ ok: false, code: 'species-mismatch' });
    });

    it('updates Willpower-derived strain independently of Brawn', () => {
        const result = apply(createDefaultCharacter(), 'willpower', 1).character;
        expect(result.strain.threshold).toBe(13);
        expect(result.wounds.threshold).toBe(12);
    });

    it('recalculates thresholds for species with identical starting characteristics', () => {
        const result = deriveCharacteristicStats(createDefaultCharacter(), {
            ...humanSpecies,
            startingAttrs: { experience: 110, woundThreshold: 15, strainThreshold: 17, soakValue: 3 },
        });
        expect(result.wounds.threshold).toBe(17);
        expect(result.strain.threshold).toBe(19);
        expect(result.soak).toBe(5);
    });
});
