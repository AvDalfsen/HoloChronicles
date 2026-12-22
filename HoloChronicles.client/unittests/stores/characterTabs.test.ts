import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useCharacterStore } from '@/stores/characterStore';
import { createDefaultCharacter } from '@/types/defaultCharacter';
import type { Character } from '@/types/character';

const KEY = 'swrpg-character';
const store = () => useCharacterStore.getState();
const saved = () => JSON.parse(localStorage.getItem(KEY)!).state.character as Character;

/** What the browser does here when another tab saves: the storage already holds the new value when the event arrives. */
function saveInOtherTab(character: Character) {
    const newValue = JSON.stringify({ state: { character }, version: 0 });
    localStorage.setItem(KEY, newValue);
    window.dispatchEvent(new StorageEvent('storage', { key: KEY, newValue }));
}

beforeEach(() => {
    localStorage.clear();
    store().resetCharacter('Shared');
});

describe('a character that is open in two tabs', () => {
    it('shows what the other tab saved', () => {
        saveInOtherTab({ ...createDefaultCharacter('Renamed elsewhere') });
        expect(store().character.name).toBe('Renamed elsewhere');
    });

    it('keeps experience granted in both tabs', () => {
        const start = store().character;
        store().grantExperience(100);
        const withHundred = store().character;
        // Back to the starting character, while the other tab saves its 100 XP.
        useCharacterStore.setState({ character: start });
        saveInOtherTab(withHundred);
        store().grantExperience(7);

        const granted = (character: Character) => character.experience.experienceRanks.purchasedRanks;
        expect(granted(saved()) - granted(start)).toBe(107);
    });

    it('does not save again, so that tabs cannot keep triggering each other', () => {
        const write = vi.spyOn(Storage.prototype, 'setItem');
        saveInOtherTab(createDefaultCharacter('Other'));
        expect(write).toHaveBeenCalledTimes(1); // the other tab's own save
        write.mockRestore();
    });

    it('refuses a confirmation that was opened before the other tab saved', () => {
        const before = store().character;
        saveInOtherTab(createDefaultCharacter('Other'));
        const result = store().changeCareer('SMUG', { skills: [], careers: [], specializations: [] }, before);
        expect(result).toMatchObject({ ok: false, code: 'stale-plan' });
    });

    it('ignores other keys and a removed character', () => {
        const before = store().character;
        localStorage.removeItem(KEY);
        window.dispatchEvent(new StorageEvent('storage', { key: KEY, newValue: null }));
        window.dispatchEvent(new StorageEvent('storage', { key: 'theme', newValue: 'hoth' }));
        expect(store().character).toBe(before);
    });
});
