import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Character } from '@/types/character';
import { createDefaultCharacter } from '@/types/defaultCharacter';

const KEY = 'swrpg-character';
const save = (character: unknown, version = 0) => JSON.stringify({ state: { character }, version });
const savedNames = () => Object.keys(localStorage).filter(key => key.startsWith(KEY))
    .map(key => (JSON.parse(localStorage.getItem(key)!).state.character as Character).name).sort();

/** Start the app as a page load does, with what the browser holds now. */
async function loadApp() {
    vi.resetModules();
    const store = await import('@/stores/characterStore');
    const storage = await import('@/stores/characterStorage');
    return { ...store, ...storage, character: () => store.useCharacterStore.getState().character, openId: () => storage.useSaveStatus.getState().openId };
}

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });

describe('characters in the browser', () => {
    it('starts without an open character when there are none, and saves nothing', async () => {
        const app = await loadApp();
        expect(app.openId()).toBeNull();
        expect(app.listSavedCharacters()).toEqual([]);
    });

    it('moves the character from before there were several, and opens it', async () => {
        localStorage.setItem(KEY, save(createDefaultCharacter('Old')));
        const app = await loadApp();
        expect(app.character().name).toBe('Old');
        expect(localStorage.getItem(KEY)).toBeNull();
        expect(app.listSavedCharacters()).toMatchObject([{ id: app.openId(), character: { name: 'Old' } }]);

        const again = await loadApp();
        expect(again.listSavedCharacters()).toHaveLength(1);
    });

    it('keeps the old character where it is when there is no room for a copy', async () => {
        localStorage.setItem(KEY, save(createDefaultCharacter('Old')));
        const refusal = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('Full', 'QuotaExceededError'); });
        const app = await loadApp();
        refusal.mockRestore();
        expect(app.character().name).toBe('Old');
        app.useCharacterStore.getState().updateCharacter({ name: 'Renamed' });
        expect(savedNames()).toEqual(['Renamed']);
    });

    it('creates characters next to each other and saves changes only in the open one', async () => {
        const app = await loadApp();
        app.createCharacter('Leia');
        const leia = app.openId()!;
        app.createCharacter('Han');
        expect(app.openCharacter(leia)).toBe(true);
        app.useCharacterStore.getState().updateCharacter({ name: 'General Leia' });
        expect(savedNames()).toEqual(['General Leia', 'Han']);
    });

    it('opens a character without changing its save', async () => {
        const app = await loadApp();
        app.createCharacter('Leia');
        const id = app.openId()!;
        const before = localStorage.getItem(app.characterKey(id));
        app.createCharacter('Han');
        app.openCharacter(id);
        expect(localStorage.getItem(app.characterKey(id))).toBe(before);
    });

    it('lists the last changed character first', async () => {
        const now = vi.spyOn(Date, 'now');
        const app = await loadApp();
        now.mockReturnValue(1000);
        app.createCharacter('Leia');
        const leia = app.openId()!;
        now.mockReturnValue(2000);
        app.createCharacter('Han');
        expect(app.listSavedCharacters().map(item => item.character?.name)).toEqual(['Han', 'Leia']);
        now.mockReturnValue(3000);
        app.openCharacter(leia);
        app.useCharacterStore.getState().grantExperience(5);
        expect(app.listSavedCharacters().map(item => item.character?.name)).toEqual(['Leia', 'Han']);
        now.mockRestore();
    });

    it('opens this tab\'s own character after a reload, and the last opened one in a new tab', async () => {
        const app = await loadApp();
        app.createCharacter('Leia');
        const leia = app.openId()!;
        app.createCharacter('Han');
        sessionStorage.setItem('swrpg-open-character', leia); // the other tab opened Han
        expect((await loadApp()).character().name).toBe('Leia');
        sessionStorage.clear();
        expect((await loadApp()).character().name).toBe('Han');
    });

    it('closes a character that is deleted here or in another tab, and does not save it again', async () => {
        const app = await loadApp();
        app.createCharacter('Leia');
        app.deleteCharacter(app.openId()!);
        expect(app.openId()).toBeNull();
        expect(savedNames()).toEqual([]);

        app.createCharacter('Han');
        const key = app.characterKey(app.openId()!);
        localStorage.removeItem(key);
        window.dispatchEvent(new StorageEvent('storage', { key, newValue: null }));
        expect(app.openId()).toBeNull();
        expect((await loadApp()).openId()).toBeNull();
        expect(savedNames()).toEqual([]);
    });

    it('works without localStorage until the page is reloaded', async () => {
        const blocked = vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => { throw new DOMException('Denied', 'SecurityError'); });
        const log = vi.spyOn(console, 'error').mockImplementation(() => { });
        const app = await loadApp();
        app.createCharacter('Leia');
        expect(app.openId()).not.toBeNull();
        expect(app.character().name).toBe('Leia');
        expect(app.useSaveStatus.getState().failed).toBe(true);
        expect(app.listSavedCharacters()).toEqual([]);
        blocked.mockRestore();
        log.mockRestore();
    });
});

describe('a character that can\'t be read', () => {
    it.each([
        ['an empty character', save({}), 'missing or damaged: name'],
        ['text that is not JSON', '{"state":', 'damaged and can\'t be read'],
        ['nothing but null', 'null', 'doesn\'t contain a character'],
        ['a save from a newer version', save(createDefaultCharacter('New'), 99), 'saved by a newer version'],
    ])('explains why it cannot open %s, and never overwrites it', async (_, text, reason) => {
        localStorage.setItem(`${KEY}.broken`, text);
        const app = await loadApp();
        expect(app.listSavedCharacters()).toMatchObject([{ id: 'broken', unreadable: { text, reason: expect.stringContaining(reason) } }]);
        expect(app.openCharacter('broken')).toBe(false);
        app.createCharacter('Leia');
        expect(localStorage.getItem(`${KEY}.broken`)).toBe(text);
        expect(app.listSavedCharacters()).toHaveLength(2);
    });

    it('is not overwritten when it was the open character', async () => {
        localStorage.setItem(KEY, save({ name: 'Broken' }));
        const app = await loadApp();
        app.useCharacterStore.getState().grantExperience(5);
        expect(app.listSavedCharacters()).toMatchObject([{ unreadable: { text: save({ name: 'Broken' }) } }]);
    });
});

describe('importing a character', () => {
    it('refuses a file without a valid character and keeps the current one', async () => {
        const app = await loadApp();
        const before = app.character();
        expect(app.useCharacterStore.getState().importCharacter('{"name":"OggDude"}')).toMatchObject({ ok: false, code: 'invalid-character' });
        expect(app.character()).toBe(before);
    });
});
