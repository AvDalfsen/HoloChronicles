import { create } from 'zustand';
import type { PersistStorage } from 'zustand/middleware';
import type { Character } from '@/types/character';
import { readCharacter } from '@/domain/character/validation';
import { newRandomId } from '@/lib/randomId';

/**
 * Every character has its own localStorage entry: this key, a dot and the character's id. An entry without an id comes
 * from the time when the browser held only one character.
 */
export const CHARACTER_KEY = 'swrpg-character';
/** Holds the id of the open character: per tab in sessionStorage, and the last one of all tabs in localStorage. */
const OPEN_KEY = 'swrpg-open-character';

export const characterKey = (id: string) => id ? `${CHARACTER_KEY}.${id}` : CHARACTER_KEY;

/** The id in a localStorage key, or null when the key belongs to something else. */
function characterId(key: string): string | null {
    if (key === CHARACTER_KEY) return '';
    return key.startsWith(`${CHARACTER_KEY}.`) ? key.slice(CHARACTER_KEY.length + 1) : null;
}

/**
 * The shape in which characters are saved. When an older save needs changes to fit a new version of the app, raise this
 * and add the change to UPGRADES.
 * 1: characters are checked when they're loaded. The shape is the same as in 0.
 */
export const SAVE_VERSION = 1;

/** UPGRADES[n] turns a character saved in version n into one of version n + 1. */
const UPGRADES: ((character: unknown) => unknown)[] = [
    character => character,
];

interface SaveStatus {
    /** Whether the last attempt to save failed, so that the screen is ahead of the saved copy. */
    failed: boolean;
    /** Whether the open character's entry can't be read. It's never overwritten then. */
    unreadable: boolean;
    /** The character that this tab has open. */
    openId: string | null;
}

export const useSaveStatus = create<SaveStatus>()(() => ({ failed: false, unreadable: false, openId: findOpenCharacter() }));

/** Remember which character this tab has open, also after a reload. A new tab starts with the last one. */
export function rememberOpenCharacter(id: string | null): void {
    useSaveStatus.setState({ openId: id, failed: false, unreadable: false });
    try {
        if (id === null) sessionStorage.removeItem(OPEN_KEY);
        else {
            sessionStorage.setItem(OPEN_KEY, id);
            localStorage.setItem(OPEN_KEY, id);
        }
    } catch {
        // Storage is full or blocked, so a reload of this tab goes back to the list of characters.
    }
}

function findOpenCharacter(): string | null {
    try {
        const adopted = giveOldSaveAnId();
        const id = sessionStorage.getItem(OPEN_KEY) ?? adopted ?? localStorage.getItem(OPEN_KEY);
        return id !== null && localStorage.getItem(characterKey(id)) !== null ? id : null;
    } catch {
        return null;
    }
}

/** Move the character from before there were ids to its own entry. */
function giveOldSaveAnId(): string | null {
    const text = localStorage.getItem(CHARACTER_KEY);
    if (text === null) return null;
    const id = newRandomId();
    try {
        localStorage.setItem(characterKey(id), text);
    } catch {
        return ''; // no room for a second copy, so it stays where it is
    }
    localStorage.removeItem(CHARACTER_KEY);
    return id;
}

type SavedState = { character: Character };

type ReadResult = { ok: true; character: Character } | { ok: false; message: string };

function readSave(text: string): ReadResult {
    let save: { state?: { character?: unknown }; version?: unknown } | null;
    try {
        save = JSON.parse(text);
    } catch {
        return { ok: false, message: 'It\'s damaged and can\'t be read.' };
    }
    return upgradeCharacter(save?.state?.character, typeof save?.version === 'number' ? save.version : 0);
}

/** Check a character that was saved or exported in this version, and convert it to the current one. */
export function upgradeCharacter(character: unknown, version: number): ReadResult {
    if (version > SAVE_VERSION) return { ok: false, message: 'It was saved by a newer version of HoloChronicles. Reload the page to get that version.' };
    try {
        return readCharacter(UPGRADES.slice(version).reduce((current, upgrade) => upgrade(current), character));
    } catch {
        return { ok: false, message: 'It couldn\'t be converted to this version of HoloChronicles.' };
    }
}

/** Save a character next to the others, without opening it. Answers its id, or null when the browser refuses. */
export function addCharacter(character: Character): string | null {
    const id = newRandomId();
    try {
        localStorage.setItem(characterKey(id), JSON.stringify({ state: { character }, version: SAVE_VERSION, savedAt: Date.now() }));
        return id;
    } catch (error) {
        console.error('The character couldn\'t be saved:', error);
        return null;
    }
}

export type SavedCharacter = { id: string; /** When it was last saved, in milliseconds. */ savedAt: number } & (
    | { character: Character; unreadable?: undefined }
    /** One that can't be opened: its text as it was saved, and why. */
    | { character?: undefined; unreadable: { text: string; reason: string } });

/** Every character in this browser, the last saved one first. */
export function listSavedCharacters(): SavedCharacter[] {
    const saved: SavedCharacter[] = [];
    try {
        for (const key of Object.keys(localStorage)) {
            const id = characterId(key);
            const text = localStorage.getItem(key);
            if (id === null || text === null) continue;
            const save = readSave(text);
            saved.push(save.ok ? { id, savedAt: readSavedAt(text), character: save.character }
                : { id, savedAt: 0, unreadable: { text, reason: save.message } });
        }
    } catch {
        // The browser blocks localStorage, so it holds no characters.
    }
    return saved.sort((a, b) => b.savedAt - a.savedAt);
}

/** 0 for a character saved before this was recorded. */
function readSavedAt(text: string): number {
    const { savedAt } = JSON.parse(text) as { savedAt?: unknown };
    return typeof savedAt === 'number' ? savedAt : 0;
}

/** Whether a storage event is about a saved character. */
export const isCharacterEvent = (event: StorageEvent) => event.key === null || characterId(event.key) !== null;

/** Saves the character in localStorage, and records in useSaveStatus what goes wrong. */
export const characterStorage: PersistStorage<SavedState> = {
    getItem: key => {
        const text = localStorage.getItem(key);
        if (text === null) return null;
        const save = readSave(text);
        useSaveStatus.setState({ unreadable: !save.ok });
        return save.ok ? { state: { character: save.character }, version: SAVE_VERSION } : null;
    },
    setItem: (key, value) => {
        if (useSaveStatus.getState().unreadable) return; // never overwrite a character that the player may still want
        try {
            localStorage.setItem(key, JSON.stringify({ ...value, savedAt: Date.now() }));
            useSaveStatus.setState({ failed: false });
        } catch (error) {
            // The storage is full or blocked.
            console.error('The character couldn\'t be saved:', error);
            useSaveStatus.setState({ failed: true });
        }
    },
    removeItem: key => localStorage.removeItem(key),
};
