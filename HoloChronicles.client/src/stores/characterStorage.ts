import { create } from 'zustand';
import type { PersistStorage } from 'zustand/middleware';
import type { Character } from '@/types/character';
import { readCharacter } from '@/domain/character/validation';

/** The localStorage key that holds the saved character. */
export const CHARACTER_KEY = 'swrpg-character';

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
    /** A saved character that can't be opened: its text as it was saved, and why. It's kept until the player deletes it. */
    unreadable: { text: string; reason: string } | null;
}

export const useSaveStatus = create<SaveStatus>()(() => ({ failed: false, unreadable: null }));

type SavedState = { character: Character };

function readSave(text: string): { ok: true; character: Character } | { ok: false; message: string } {
    let save: { state?: { character?: unknown }; version?: unknown } | null;
    try {
        save = JSON.parse(text);
    } catch {
        return { ok: false, message: 'It\'s damaged and can\'t be read.' };
    }
    const version = typeof save?.version === 'number' ? save.version : 0;
    if (version > SAVE_VERSION) return { ok: false, message: 'It was saved by a newer version of HoloChronicles. Reload the page to get that version.' };
    try {
        return readCharacter(UPGRADES.slice(version).reduce((character, upgrade) => upgrade(character), save?.state?.character));
    } catch {
        return { ok: false, message: 'It couldn\'t be converted to this version of HoloChronicles.' };
    }
}

/** Saves the character in localStorage, and records in useSaveStatus what goes wrong. */
export const characterStorage: PersistStorage<SavedState> = {
    getItem: key => {
        const text = localStorage.getItem(key);
        if (text === null) return null;
        const save = readSave(text);
        useSaveStatus.setState({ unreadable: save.ok ? null : { text, reason: save.message } });
        return save.ok ? { state: { character: save.character }, version: SAVE_VERSION } : null;
    },
    setItem: (key, value) => {
        if (useSaveStatus.getState().unreadable) return; // never overwrite a character that the player may still want
        try {
            localStorage.setItem(key, JSON.stringify(value));
            useSaveStatus.setState({ failed: false });
        } catch (error) {
            // The storage is full or blocked.
            console.error('The character couldn\'t be saved:', error);
            useSaveStatus.setState({ failed: true });
        }
    },
    removeItem: key => localStorage.removeItem(key),
};
